/* BigCat Learning Hub — engagement backend (Cloudflare Worker + D1).
 *
 * Endpoints (all JSON, CORS-restricted to the hub origin):
 *   POST /subscribe   { email }                     -> capture an email (dedup by PK)
 *   POST /vote        { poll, choice, session }      -> one vote per ACCOUNT (login required)
 *   GET  /poll?id=... [&voter=...]                   -> tallies for a poll (public)
 *   POST /poll        { id, session }                -> tallies + this account's own choice
 *   GET  /comments?page=...                          -> approved comments for a page (public)
 *   POST /comment     { page, body, session, website } -> post a comment (login required;
 *                                                       the name shown is the account's)
 *   POST /auth-register{ email, password, name }     -> create account, email a verify link
 *   POST /auth-name   { session, name }              -> change public display name
 *   POST /auth-verify  { token }                     -> activate an account
 *   POST /auth-login   { email, password }           -> { session }
 *   POST /auth-me      { session }                   -> { email }
 *   POST /auth-logout  { session }                   -> end this session
 *   POST /auth-forgot  { email }                     -> email a reset link
 *   POST /auth-reset   { token, password }           -> set a new password
 *   POST /notes-add    { session, id, page, title, lang, text, ts } -> upsert a note
 *   POST /notes-list   { session }                   -> that account's notes, newest first
 *   POST /notes-delete { session, id }               -> delete one of that account's notes
 *   POST /reads-list   { session }                   -> pages this account has finished
 *   POST /reads-set    { session, page, read }       -> mark / unmark one page as read
 *   POST /reads-thought{ session, page, thought }    -> article-level thought
 *   POST /quiz-history { session }                   -> this account's quiz record, per question
 *   POST /quiz-reads   { admin }                     -> per-article reader counts for the quiz bank
 *   POST /quiz-answer  { session, qid, page, correct } -> record one answer
 *   Notes are private per account: every note is scoped to the session's user,
 *   so one account can never read or delete another's. POST-only keeps
 *   passwords and session tokens out of URLs and logs.
 *
 * Storage is a single D1 database bound as `DB` (see wrangler.toml + schema.sql).
 * Comments replace Giscus — no GitHub login required. Spam defenses: honeypot,
 * per-IP rate limit, and optional Cloudflare Turnstile (bind TURNSTILE_SECRET).
 */

const ALLOWED_ORIGINS = new Set([
  "https://cissy0802.github.io",
  "https://hub.cissychen.com", // custom-domain hub mirror (English-default)
  "http://localhost:8000", // local preview
  "http://127.0.0.1:8000",
]);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Comment tuning.
const MODERATE = false; // true => new comments start hidden (approved=0) until you approve
const RATE_WINDOW_MS = 60000; // per-IP window
const RATE_MAX = 3; // max comments per IP per window
const VOTE_RATE_WINDOW_MS = 60000; // per-IP window for votes
const VOTE_RATE_MAX = 30; // generous for a human on the ideas list, fatal for a script
const BODY_MAX = 2000;
const NAME_MAX = 40;
const IP_SALT = "bigcat-comments-v1"; // just so stored hashes aren't raw IPs

// Accounts.
const DISPLAY_NAME_MAX = 40;
// Public display name for an account. Never expose the email: fall back to its
// local part only when the account has no name set yet.
function publicName(user) {
  var n = String((user && user.display_name) || "").trim();
  if (n) return n.slice(0, DISPLAY_NAME_MAX);
  var e = String((user && user.email) || "");
  var local = e.split("@")[0] || "";
  return local ? local.slice(0, DISPLAY_NAME_MAX) : "匿名 · Anonymous";
}
const PBKDF2_ITER = 100000; // Workers refuses anything above this
const PW_MIN = 8;
const SESSION_TTL = 90 * 24 * 3600 * 1000; // 90 days
const RESET_TTL = 60 * 60 * 1000; // reset links die after an hour
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX = 10; // failed logins per IP per window

// Double opt-in (only active once RESEND_API_KEY is bound as a secret).
const SITE_BASE = "https://hub.cissychen.com"; // where /confirm.html lives
const FROM_EMAIL = "BigCat <hi@cissychen.com>"; // needs cissychen.com verified in Resend

function cors(origin) {
  const allow = ALLOWED_ORIGINS.has(origin) ? origin : "https://cissy0802.github.io";
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "GET, HEAD, POST, PUT, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Admin-Token",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(data, status, origin, extraHeaders) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...cors(origin), ...(extraHeaders || {}) },
  });
}

async function hashIp(ip) {
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(IP_SALT + "|" + ip)
  );
  return [...new Uint8Array(buf)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 32);
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors(origin) });
    }

    try {
      // ---- Subscribe ---------------------------------------------------
      // { email, list }  — `list` tags which tab they subscribed under
      // (e.g. "mental-models", or "hub" for the landing). One row per
      // (email, list), so an address can subscribe to several tabs.
      if (url.pathname === "/subscribe" && request.method === "POST") {
        const body = await request.json().catch(() => ({}));
        const email = String(body.email || "").trim().toLowerCase();
        if (!EMAIL_RE.test(email) || email.length > 254) {
          return json({ ok: false, error: "invalid_email" }, 400, origin);
        }
        // list slug: letters/digits/dash, default "hub".
        let list = String(body.list || "hub").trim().toLowerCase().slice(0, 64);
        if (!/^[a-z0-9][a-z0-9-]*$/.test(list)) list = "hub";
        // language of the page they subscribed from → language of their emails.
        const lang = String(body.lang || "").toLowerCase().startsWith("en") ? "en" : "zh";

        // Double opt-in only when an email sender is configured; otherwise
        // fall back to immediate confirmed subscription (current behaviour).
        const doubleOptIn = !!env.RESEND_API_KEY;

        // Already confirmed on this list? Nothing to do.
        const existing = await env.DB.prepare(
          "SELECT confirmed FROM subscriptions WHERE email = ? AND list = ?"
        )
          .bind(email, list)
          .first();
        if (existing && existing.confirmed === 1) {
          return json({ ok: true, already: true, list, pending: false }, 200, origin);
        }

        if (!doubleOptIn) {
          await env.DB.prepare(
            "INSERT INTO subscriptions (email, list, ts, confirmed, token, lang) VALUES (?1, ?2, ?3, 1, NULL, ?4) " +
              "ON CONFLICT(email, list) DO UPDATE SET confirmed = 1, lang = ?4"
          )
            .bind(email, list, Date.now(), lang)
            .run();
          return json({ ok: true, already: false, list, pending: false }, 200, origin);
        }

        // Pending: store token, email a confirmation link.
        const token = crypto.randomUUID().replace(/-/g, "");
        await env.DB.prepare(
          "INSERT INTO subscriptions (email, list, ts, confirmed, token, lang) VALUES (?1, ?2, ?3, 0, ?4, ?5) " +
            "ON CONFLICT(email, list) DO UPDATE SET token = ?4, ts = ?3, lang = ?5"
        )
          .bind(email, list, Date.now(), token, lang)
          .run();
        const sent = await sendConfirmEmail(env, email, list, token, lang);
        if (!sent) {
          // Couldn't email (e.g. Resend domain not verified yet) — confirm now
          // so the subscriber isn't stranded in an unconfirmable pending state.
          await env.DB.prepare(
            "UPDATE subscriptions SET confirmed = 1, token = NULL WHERE email = ? AND list = ?"
          )
            .bind(email, list)
            .run();
          return json({ ok: true, already: false, list, pending: false, sent: false }, 200, origin);
        }
        return json({ ok: true, already: false, list, pending: true, sent: true }, 200, origin);
      }

      // ---- Confirm a subscription (double opt-in link target) ----------
      if (url.pathname === "/confirm" && request.method === "GET") {
        const token = String(url.searchParams.get("t") || "").trim().slice(0, 64);
        if (!token || !/^[a-f0-9]{16,64}$/.test(token)) {
          return json({ ok: false, error: "bad_token" }, 400, origin);
        }
        const res = await env.DB.prepare(
          "UPDATE subscriptions SET confirmed = 1, token = NULL WHERE token = ?"
        )
          .bind(token)
          .run();
        const ok = res.meta.changes > 0;
        return json({ ok, confirmed: ok }, ok ? 200 : 404, origin);
      }

      // ---- Unsubscribe (signed link from a newsletter) -----------------
      if (url.pathname === "/unsubscribe" && (request.method === "GET" || request.method === "POST")) {
        const e = String(url.searchParams.get("e") || "").trim().toLowerCase().slice(0, 254);
        const l = String(url.searchParams.get("l") || "").trim().toLowerCase().slice(0, 64);
        const tk = String(url.searchParams.get("t") || "").trim().slice(0, 64);
        if (!e || !l || !tk) return json({ ok: false, error: "bad_request" }, 400, origin);
        const expect = await unsubToken(env, e, l);
        if (tk !== expect) return json({ ok: false, error: "bad_token" }, 403, origin);
        const res = await env.DB.prepare(
          "DELETE FROM subscriptions WHERE email = ? AND list = ?"
        )
          .bind(e, l)
          .run();
        return json({ ok: true, removed: res.meta.changes > 0 }, 200, origin);
      }

      // ---- Read counts for filling the quiz bank (admin only) ----------
      // quiz-tools/bank.py in the cloud routine: which articles have readers,
      // and which the priority account (worker secret QUIZ_PRIORITY_USER) read.
      if (url.pathname === "/quiz-reads" && request.method === "POST") {
        const body = await request.json().catch(() => ({}));
        if (!env.ADMIN_TOKEN || body.admin !== env.ADMIN_TOKEN) {
          return json({ ok: false, error: "unauthorized" }, 401, origin);
        }
        if (!/^[0-9a-f-]{36}$/.test(env.QUIZ_PRIORITY_USER || "")) {
          return json({ ok: false, error: "no_priority_user" }, 500, origin);
        }
        const { results } = await env.DB.prepare(
          "SELECT page, count(*) n, max(user_id = ?) mine FROM reads WHERE is_read = 1 GROUP BY page"
        )
          .bind(env.QUIZ_PRIORITY_USER)
          .all();
        return json({ ok: true, results }, 200, origin);
      }

      // ---- Send a newsletter to a list (admin only) --------------------
      if (url.pathname === "/send" && request.method === "POST") {
        const body = await request.json().catch(() => ({}));
        if (!env.ADMIN_TOKEN || body.admin !== env.ADMIN_TOKEN) {
          return json({ ok: false, error: "unauthorized" }, 401, origin);
        }
        const list = String(body.list || "").trim().toLowerCase().slice(0, 64);
        if (!/^[a-z0-9][a-z0-9-]*$/.test(list)) {
          return json({ ok: false, error: "bad_list" }, 400, origin);
        }
        const subject = String(body.subject || "").trim().slice(0, 200);
        const html = String(body.html || "");
        if (!subject || !html) return json({ ok: false, error: "missing_fields" }, 400, origin);
        if (!env.RESEND_API_KEY) return json({ ok: false, error: "no_sender" }, 400, origin);

        // Optional language filter: "en" or "zh" targets only that language's subscribers.
        const langFilter = String(body.lang || "").toLowerCase();
        const useLang = langFilter === "en" || langFilter === "zh";
        const { results } = await (useLang
          ? env.DB.prepare(
              "SELECT email FROM subscriptions WHERE list = ? AND confirmed = 1 AND lang = ?"
            ).bind(list, langFilter)
          : env.DB.prepare(
              "SELECT email FROM subscriptions WHERE list = ? AND confirmed = 1"
            ).bind(list)
        ).all();
        const emails = results.map((r) => r.email);
        if (body.dry) {
          return json({ ok: true, dry: true, list, recipients: emails.length }, 200, origin);
        }
        if (!emails.length) return json({ ok: true, sent: 0, list }, 200, origin);

        let sent = 0;
        for (let i = 0; i < emails.length; i += 100) {
          const chunk = emails.slice(i, i + 100);
          const batch = [];
          for (const e of chunk) {
            const tk = await unsubToken(env, e, list);
            const api = new URL(request.url).origin;
            const q =
              "?e=" + encodeURIComponent(e) + "&l=" + encodeURIComponent(list) + "&t=" + tk;
            const humanUnsub = SITE_BASE + "/unsubscribe.html" + q;
            const machineUnsub = api + "/unsubscribe" + q;
            const footer = unsubFooter(list, humanUnsub);
            const fullHtml = html.includes("</body>")
              ? html.replace("</body>", footer + "</body>")
              : html + footer;
            batch.push({
              from: FROM_EMAIL,
              to: e,
              subject,
              html: fullHtml,
              headers: {
                "List-Unsubscribe": "<" + machineUnsub + ">",
                "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
              },
            });
          }
          const r = await fetch("https://api.resend.com/emails/batch", {
            method: "POST",
            headers: {
              Authorization: "Bearer " + env.RESEND_API_KEY,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(batch),
          });
          if (r.ok) sent += chunk.length;
        }
        return json({ ok: true, sent, total: emails.length, list }, 200, origin);
      }

      // ---- Vote --------------------------------------------------------
      if (url.pathname === "/vote" && request.method === "POST") {
        const body = await request.json().catch(() => ({}));
        const poll = String(body.poll || "").trim().slice(0, 64);
        const choice = String(body.choice || "").trim().slice(0, 128);
        // Voting requires an account, and the voter id IS the account id — so
        // it's genuinely one vote per person (clearing localStorage no longer
        // buys another). Votes cast before accounts existed keep their old
        // random ids and still count.
        const votingUser = await sessionUser(env, body.session);
        if (!votingUser) {
          return json({ ok: false, error: "login_required" }, 401, origin);
        }
        const voter = votingUser.id;
        if (!poll || !choice) {
          return json({ ok: false, error: "missing_fields" }, 400, origin);
        }

        // Per-IP rate limit: still a cheap backstop against a scripted loop
        // driving one account down the whole ideas list.
        const vIp = request.headers.get("CF-Connecting-IP") || "0.0.0.0";
        const vIphash = await hashIp(vIp);
        const vRl = await env.DB.prepare(
          "SELECT COUNT(*) AS n FROM votes WHERE iphash = ? AND ts > ?"
        )
          .bind(vIphash, Date.now() - VOTE_RATE_WINDOW_MS)
          .first();
        if (vRl && vRl.n >= VOTE_RATE_MAX) {
          return json({ ok: false, error: "rate_limited" }, 429, origin);
        }

        await env.DB.prepare(
          "INSERT INTO votes (poll, choice, voter, ts, iphash) VALUES (?1, ?2, ?3, ?4, ?5) " +
            "ON CONFLICT(poll, voter) DO UPDATE SET choice = ?2, ts = ?4, iphash = ?5"
        )
          .bind(poll, choice, voter, Date.now(), vIphash)
          .run();
        const tally = await tallyPoll(env, poll);
        return json({ ok: true, poll, choice, tally }, 200, origin);
      }

      // ---- Poll tallies ------------------------------------------------
      // GET  /poll?id=…[&voter=…]  tallies, readable by anyone (voter kept for
      //                            pre-account clients that still hold one).
      // POST /poll {id, session}   tallies + this ACCOUNT's own choice; POST so
      //                            the session token never lands in a URL/log.
      if (url.pathname === "/poll" && (request.method === "GET" || request.method === "POST")) {
        let poll, voter;
        if (request.method === "POST") {
          const body = await request.json().catch(() => ({}));
          poll = String(body.id || "").trim().slice(0, 64);
          const me = await sessionUser(env, body.session);
          voter = me ? me.id : "";
        } else {
          poll = String(url.searchParams.get("id") || "").trim().slice(0, 64);
          voter = String(url.searchParams.get("voter") || "").trim().slice(0, 64);
        }
        if (!poll) return json({ ok: false, error: "missing_id" }, 400, origin);
        const tally = await tallyPoll(env, poll);
        let mine = null;
        if (voter) {
          const row = await env.DB.prepare(
            "SELECT choice FROM votes WHERE poll = ? AND voter = ?"
          )
            .bind(poll, voter)
            .first();
          mine = row ? row.choice : null;
        }
        return json({ ok: true, poll, tally, mine }, 200, origin);
      }

      // ---- Batch net votes by poll prefix (for thinker-arena ranking) --
      // GET /votes-net?prefix=topic:  ->  { "topic:foo": {up,down,net}, ... }
      // choice "up"/"down"; net = up - down. Used by ideas.js + refresh_votes.py.
      if (url.pathname === "/votes-net" && request.method === "GET") {
        const prefix = String(url.searchParams.get("prefix") || "").trim().slice(0, 64);
        if (!prefix) return json({ ok: false, error: "missing_prefix" }, 400, origin);
        const { results } = await env.DB.prepare(
          "SELECT poll, choice, COUNT(*) AS n FROM votes WHERE poll LIKE ?1 GROUP BY poll, choice"
        )
          .bind(prefix + "%")
          .all();
        const votes = {};
        for (const r of results) {
          const p = votes[r.poll] || (votes[r.poll] = { up: 0, down: 0, net: 0 });
          if (r.choice === "up") p.up = r.n;
          else if (r.choice === "down") p.down = r.n;
        }
        for (const k in votes) votes[k].net = votes[k].up - votes[k].down;
        return json({ ok: true, prefix, votes }, 200, origin);
      }

      // ---- List comments -----------------------------------------------
      if (url.pathname === "/comments" && request.method === "GET") {
        const page = String(url.searchParams.get("page") || "").trim().slice(0, 200);
        if (!page) return json({ ok: false, error: "missing_page" }, 400, origin);
        const { results } = await env.DB.prepare(
          "SELECT id, name, body, ts FROM comments WHERE page = ? AND approved = 1 " +
            "ORDER BY ts ASC LIMIT 500"
        )
          .bind(page)
          .all();
        return json({ ok: true, page, comments: results }, 200, origin);
      }

      // ---- Post a comment ----------------------------------------------
      if (url.pathname === "/comment" && request.method === "POST") {
        const body = await request.json().catch(() => ({}));

        // Honeypot: real users never see/fill `website`. Bots do -> silent drop.
        if (String(body.website || "").trim() !== "") {
          return json({ ok: true, dropped: true }, 200, origin);
        }

        // Commenting requires an account. The displayed name comes from that
        // account, never from the request body — so nobody can post under
        // someone else's name, and the email is never exposed.
        const commenter = await sessionUser(env, body.session);
        if (!commenter) {
          return json({ ok: false, error: "login_required" }, 401, origin);
        }
        const page = String(body.page || "").trim().slice(0, 200);
        const name = commenter.name.slice(0, NAME_MAX);
        const text = String(body.body || "").trim().slice(0, BODY_MAX);
        if (!page || !text) {
          return json({ ok: false, error: "missing_fields" }, 400, origin);
        }

        // Optional Turnstile verification (only if the secret is bound).
        if (env.TURNSTILE_SECRET) {
          const ip0 = request.headers.get("CF-Connecting-IP") || "";
          const fd = new FormData();
          fd.append("secret", env.TURNSTILE_SECRET);
          fd.append("response", String(body.token || ""));
          if (ip0) fd.append("remoteip", ip0);
          const v = await fetch(
            "https://challenges.cloudflare.com/turnstile/v0/siteverify",
            { method: "POST", body: fd }
          )
            .then((r) => r.json())
            .catch(() => ({ success: false }));
          if (!v.success) {
            return json({ ok: false, error: "captcha_failed" }, 403, origin);
          }
        }

        const ip = request.headers.get("CF-Connecting-IP") || "0.0.0.0";
        const iphash = await hashIp(ip);

        // Per-IP rate limit.
        const rl = await env.DB.prepare(
          "SELECT COUNT(*) AS n FROM comments WHERE iphash = ? AND ts > ?"
        )
          .bind(iphash, Date.now() - RATE_WINDOW_MS)
          .first();
        if (rl && rl.n >= RATE_MAX) {
          return json({ ok: false, error: "rate_limited" }, 429, origin);
        }

        const ts = Date.now();
        const approved = MODERATE ? 0 : 1;
        const ins = await env.DB.prepare(
          "INSERT INTO comments (page, name, body, ts, approved, iphash) " +
            "VALUES (?1, ?2, ?3, ?4, ?5, ?6)"
        )
          .bind(page, name, text, ts, approved, iphash)
          .run();

        return json(
          {
            ok: true,
            approved: !!approved,
            comment: approved
              ? { id: ins.meta.last_row_id, name, body: text, ts }
              : null,
          },
          200,
          origin
        );
      }

      // ---- Accounts ----------------------------------------------------
      // POST-only throughout, so passwords and session tokens never appear in
      // a URL, a referrer or an access log.
      if (url.pathname.startsWith("/auth-")) {
        if (request.method !== "POST") {
          return json({ ok: false, error: "method_not_allowed" }, 405, origin);
        }
        const body = await request.json().catch(() => ({}));
        const lang = String(body.lang || "").toLowerCase().startsWith("en") ? "en" : "zh";

        // ---- Register: always answers the same way, so the endpoint can't
        // be used to enumerate which addresses have accounts.
        if (url.pathname === "/auth-register") {
          const email = String(body.email || "").trim().toLowerCase();
          const password = String(body.password || "");
          if (!EMAIL_RE.test(email) || email.length > 254) {
            return json({ ok: false, error: "invalid_email" }, 400, origin);
          }
          if (password.length < PW_MIN || password.length > 200) {
            return json({ ok: false, error: "weak_password", min: PW_MIN }, 400, origin);
          }
          // Public display name for comments (optional; blank falls back to the
          // email's local part). Strip control chars so it can't fake markup.
          const dispName = String(body.name || "")
            .replace(/[\x00-\x1f<>]/g, "")
            .trim()
            .slice(0, DISPLAY_NAME_MAX);
          if (!env.RESEND_API_KEY) {
            return json({ ok: false, error: "no_sender" }, 503, origin);
          }

          const existing = await env.DB.prepare(
            "SELECT id, verified FROM users WHERE email = ?"
          )
            .bind(email)
            .first();

          if (existing && existing.verified === 1) {
            // Already a live account: say nothing revealing, but do tell the
            // real owner (by email) that someone tried to re-register.
            await sendAuthEmail(env, email, "exists", null, lang);
          } else {
            const vtoken = randomToken(24);
            const pwhash = await hashPassword(env, password);
            if (existing) {
              await env.DB.prepare(
                "UPDATE users SET pwhash = ?2, vtoken = ?3, created = ?4, " +
                  "display_name = CASE WHEN ?5 <> '' THEN ?5 ELSE display_name END " +
                  "WHERE id = ?1"
              )
                .bind(existing.id, pwhash, vtoken, Date.now(), dispName)
                .run();
            } else {
              await env.DB.prepare(
                "INSERT INTO users (id, email, pwhash, verified, vtoken, created, display_name) " +
                  "VALUES (?1, ?2, ?3, 0, ?4, ?5, ?6)"
              )
                .bind(crypto.randomUUID(), email, pwhash, vtoken, Date.now(), dispName)
                .run();
            }
            await sendAuthEmail(env, email, "verify", vtoken, lang);
          }
          return json({ ok: true, pending: true }, 200, origin);
        }

        // ---- Verify an account (target of the emailed link)
        if (url.pathname === "/auth-verify") {
          const t = String(body.token || "").trim();
          if (!/^[a-f0-9]{16,64}$/.test(t)) {
            return json({ ok: false, error: "bad_token" }, 400, origin);
          }
          const row = await env.DB.prepare("SELECT id FROM users WHERE vtoken = ?")
            .bind(t)
            .first();
          if (!row) return json({ ok: false, error: "bad_token" }, 404, origin);
          await env.DB.prepare(
            "UPDATE users SET verified = 1, vtoken = NULL WHERE id = ?"
          )
            .bind(row.id)
            .run();
          const session = await newSession(env, row.id);
          return json({ ok: true, session }, 200, origin);
        }

        // ---- Log in
        if (url.pathname === "/auth-login") {
          const email = String(body.email || "").trim().toLowerCase();
          const password = String(body.password || "");
          const iphash = await hashIp(request.headers.get("CF-Connecting-IP") || "0.0.0.0");

          const rl = await env.DB.prepare(
            "SELECT COUNT(*) AS n FROM auth_attempts WHERE iphash = ? AND ts > ?"
          )
            .bind(iphash, Date.now() - LOGIN_WINDOW_MS)
            .first();
          if (rl && rl.n >= LOGIN_MAX) {
            return json({ ok: false, error: "rate_limited" }, 429, origin);
          }

          const user = await env.DB.prepare(
            "SELECT id, pwhash, verified FROM users WHERE email = ?"
          )
            .bind(email)
            .first();
          // Hash even when the user doesn't exist, so a missing account and a
          // wrong password take the same time to answer.
          const ok = await verifyPassword(
            env,
            password,
            user ? user.pwhash : "pbkdf2$" + PBKDF2_ITER + "$" + b64(new Uint8Array(16)) + "$x"
          );
          if (!user || !ok) {
            await env.DB.prepare("INSERT INTO auth_attempts (iphash, ts) VALUES (?, ?)")
              .bind(iphash, Date.now())
              .run();
            return json({ ok: false, error: "bad_credentials" }, 401, origin);
          }
          if (user.verified !== 1) {
            return json({ ok: false, error: "unverified" }, 403, origin);
          }
          const session = await newSession(env, user.id);
          return json({ ok: true, session, email }, 200, origin);
        }

        // ---- Who am I
        if (url.pathname === "/auth-me") {
          const me = await sessionUser(env, body.session);
          if (!me) return json({ ok: false, error: "unauthorized" }, 401, origin);
          return json({ ok: true, email: me.email, name: me.name }, 200, origin);
        }

        // ---- Change the public display name used on comments
        if (url.pathname === "/auth-name") {
          const me = await sessionUser(env, body.session);
          if (!me) return json({ ok: false, error: "unauthorized" }, 401, origin);
          const name = String(body.name || "")
            .replace(/[\x00-\x1f<>]/g, "")
            .trim()
            .slice(0, DISPLAY_NAME_MAX);
          if (!name) return json({ ok: false, error: "missing_fields" }, 400, origin);
          await env.DB.prepare("UPDATE users SET display_name = ?2 WHERE id = ?1")
            .bind(me.id, name)
            .run();
          return json({ ok: true, name }, 200, origin);
        }

        // ---- Log out (this session only)
        if (url.pathname === "/auth-logout") {
          const s = String(body.session || "").trim();
          if (/^[a-f0-9]{16,128}$/.test(s)) {
            await env.DB.prepare("DELETE FROM sessions WHERE token = ?")
              .bind(await sha256hex(s))
              .run();
          }
          return json({ ok: true }, 200, origin);
        }

        // ---- Forgot password: same answer whether or not the account exists.
        if (url.pathname === "/auth-forgot") {
          const email = String(body.email || "").trim().toLowerCase();
          if (EMAIL_RE.test(email) && env.RESEND_API_KEY) {
            const user = await env.DB.prepare(
              "SELECT id FROM users WHERE email = ? AND verified = 1"
            )
              .bind(email)
              .first();
            if (user) {
              const rtoken = randomToken(24);
              await env.DB.prepare(
                "UPDATE users SET rtoken = ?2, rexpires = ?3 WHERE id = ?1"
              )
                .bind(user.id, rtoken, Date.now() + RESET_TTL)
                .run();
              await sendAuthEmail(env, email, "reset", rtoken, lang);
            }
          }
          return json({ ok: true, sent: true }, 200, origin);
        }

        // ---- Set a new password from a reset link
        if (url.pathname === "/auth-reset") {
          const t = String(body.token || "").trim();
          const password = String(body.password || "");
          if (!/^[a-f0-9]{16,64}$/.test(t)) {
            return json({ ok: false, error: "bad_token" }, 400, origin);
          }
          if (password.length < PW_MIN || password.length > 200) {
            return json({ ok: false, error: "weak_password", min: PW_MIN }, 400, origin);
          }
          const row = await env.DB.prepare(
            "SELECT id, rexpires FROM users WHERE rtoken = ?"
          )
            .bind(t)
            .first();
          if (!row || !row.rexpires || row.rexpires < Date.now()) {
            return json({ ok: false, error: "bad_token" }, 404, origin);
          }
          const pwhash = await hashPassword(env, password);
          await env.DB.prepare(
            "UPDATE users SET pwhash = ?2, rtoken = NULL, rexpires = NULL, verified = 1 WHERE id = ?1"
          )
            .bind(row.id, pwhash)
            .run();
          // A password change logs every other device out.
          await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(row.id).run();
          const session = await newSession(env, row.id);
          return json({ ok: true, session }, 200, origin);
        }
      }

      // ---- Read markers (private per account) --------------------------
      // POST /reads-list {session}              -> { pages: [path, ...] }
      // POST /reads-set  {session, page, read}  -> mark / unmark one page
      if (url.pathname.startsWith("/reads-")) {
        if (request.method !== "POST") {
          return json({ ok: false, error: "method_not_allowed" }, 405, origin);
        }
        const body = await request.json().catch(() => ({}));
        const me = await sessionUser(env, body.session);
        if (!me) return json({ ok: false, error: "unauthorized" }, 401, origin);

        if (url.pathname === "/reads-list") {
          const { results } = await env.DB.prepare(
            "SELECT page, ts, is_read, thought FROM reads WHERE user_id = ? " +
              "ORDER BY ts DESC LIMIT 5000"
          )
            .bind(me.id)
            .all();
          return json({ ok: true, reads: results }, 200, origin);
        }

        // A row holds this account's state for one page: the read flag and an
        // article-level thought. Drop the row once neither is set.
        const cleanupRead = async (page) => {
          await env.DB.prepare(
            "DELETE FROM reads WHERE user_id = ? AND page = ? AND is_read = 0 AND thought = ''"
          )
            .bind(me.id, page)
            .run();
        };

        if (url.pathname === "/reads-set") {
          const page = String(body.page || "").trim().slice(0, 200);
          if (!page) return json({ ok: false, error: "missing_fields" }, 400, origin);
          const flag = body.read === false ? 0 : 1;
          await env.DB.prepare(
            "INSERT INTO reads (user_id, page, ts, is_read) VALUES (?1, ?2, ?3, ?4) " +
              "ON CONFLICT(user_id, page) DO UPDATE SET ts = ?3, is_read = ?4"
          )
            .bind(me.id, page, Number(body.ts) || Date.now(), flag)
            .run();
          if (!flag) await cleanupRead(page);
          return json({ ok: true, page, read: !!flag }, 200, origin);
        }

        // Article-level thought — your take on the piece as a whole, separate
        // from the per-highlight comments stored on notes.
        if (url.pathname === "/reads-thought") {
          const page = String(body.page || "").trim().slice(0, 200);
          if (!page) return json({ ok: false, error: "missing_fields" }, 400, origin);
          const thought = String(body.thought || "").slice(0, 4000);
          await env.DB.prepare(
            "INSERT INTO reads (user_id, page, ts, is_read, thought) " +
              "VALUES (?1, ?2, ?3, 0, ?4) " +
              "ON CONFLICT(user_id, page) DO UPDATE SET thought = ?4, ts = ?3"
          )
            .bind(me.id, page, Number(body.ts) || Date.now(), thought)
            .run();
          if (!thought) await cleanupRead(page);
          return json({ ok: true, page, thought }, 200, origin);
        }
      }

      // ---- Quiz record (private per account) ----------------------------
      // The questions themselves are static files under /quiz/; this only keeps
      // what each account has answered, so "random 10" can prefer unseen ones.
      if (url.pathname.startsWith("/quiz-")) {
        if (request.method !== "POST") {
          return json({ ok: false, error: "method_not_allowed" }, 405, origin);
        }
        const body = await request.json().catch(() => ({}));
        const me = await sessionUser(env, body.session);
        if (!me) return json({ ok: false, error: "unauthorized" }, 401, origin);

        if (url.pathname === "/quiz-history") {
          const { results } = await env.DB.prepare(
            "SELECT qid, page, right_n, wrong_n, last_correct, ts FROM quiz_answers " +
              "WHERE user_id = ? ORDER BY ts DESC LIMIT 20000"
          )
            .bind(me.id)
            .all();
          return json({ ok: true, answers: results }, 200, origin);
        }

        if (url.pathname === "/quiz-answer") {
          const qid = String(body.qid || "");
          const page = String(body.page || "").trim().slice(0, 200);
          if (!/^[a-f0-9]{10}$/.test(qid) || !page || typeof body.correct !== "boolean") {
            return json({ ok: false, error: "missing_fields" }, 400, origin);
          }
          const ok = body.correct ? 1 : 0;
          await env.DB.prepare(
            "INSERT INTO quiz_answers (user_id, qid, page, right_n, wrong_n, last_correct, ts) " +
              "VALUES (?1, ?2, ?3, ?4, ?5, ?4, ?6) " +
              "ON CONFLICT(user_id, qid) DO UPDATE SET right_n = right_n + ?4, " +
              "wrong_n = wrong_n + ?5, last_correct = ?4, ts = ?6"
          )
            .bind(me.id, qid, page, ok, 1 - ok, Date.now())
            .run();
          return json({ ok: true }, 200, origin);
        }
      }

      // ---- Notes (private per account) ---------------------------------
      // Every statement filters on the session's user_id, so one account can
      // never read, overwrite or delete another account's notes.
      if (url.pathname.startsWith("/notes-")) {
        if (request.method !== "POST") {
          return json({ ok: false, error: "method_not_allowed" }, 405, origin);
        }
        const body = await request.json().catch(() => ({}));
        const me = await sessionUser(env, body.session);
        if (!me) return json({ ok: false, error: "unauthorized" }, 401, origin);

        if (url.pathname === "/notes-list") {
          const { results } = await env.DB.prepare(
            "SELECT id, page, title, lang, text, prefix, suffix, comment, ts " +
              "FROM notes WHERE user_id = ? ORDER BY ts DESC LIMIT 2000"
          )
            .bind(me.id)
            .all();
          return json({ ok: true, notes: results }, 200, origin);
        }

        if (url.pathname === "/notes-add") {
          const id = String(body.id || "").trim().slice(0, 64);
          const page = String(body.page || "").trim().slice(0, 200);
          const text = String(body.text || "").trim().slice(0, 4000);
          if (!id || !page || !text) {
            return json({ ok: false, error: "missing_fields" }, 400, origin);
          }
          const title = String(body.title || "").trim().slice(0, 300);
          const nlang = String(body.lang || "").toLowerCase().startsWith("en") ? "en" : "zh";
          const prefix = String(body.prefix || "").slice(0, 200);
          const suffix = String(body.suffix || "").slice(0, 200);
          const comment = String(body.comment || "").trim().slice(0, 4000);
          const ts = Number(body.ts) || Date.now();
          // The WHERE on the upsert stops a guessed id from overwriting
          // someone else's note.
          await env.DB.prepare(
            "INSERT INTO notes (id, user_id, page, title, lang, text, prefix, suffix, comment, ts) " +
              "VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10) " +
              "ON CONFLICT(id) DO UPDATE SET comment = ?9, ts = ?10 WHERE notes.user_id = ?2"
          )
            .bind(id, me.id, page, title, nlang, text, prefix, suffix, comment, ts)
            .run();
          return json({ ok: true, id }, 200, origin);
        }

        if (url.pathname === "/notes-delete") {
          const id = String(body.id || "").trim().slice(0, 64);
          if (!id) return json({ ok: false, error: "missing_id" }, 400, origin);
          const res = await env.DB.prepare(
            "DELETE FROM notes WHERE id = ? AND user_id = ?"
          )
            .bind(id, me.id)
            .run();
          return json({ ok: true, deleted: res.meta.changes > 0 }, 200, origin);
        }
      }

      // ---- Owner-only Reflections & Private TTS ------------------------
      if (url.pathname.startsWith("/reflections")) {
        const noStore = { "Cache-Control": "no-store" };

        // Signed private audio stream: GET/HEAD /reflections-audio/<16-hex>.mp3?exp=&sig=
        const audioGetM = /^\/reflections-audio\/([0-9a-f]{16})\.mp3$/.exec(url.pathname);
        if (audioGetM) {
          if (request.method !== "GET" && request.method !== "HEAD") {
            return json({ ok: false, error: "method_not_allowed" }, 405, origin, noStore);
          }
          const hash = audioGetM[1];
          const expMs = Number(url.searchParams.get("exp") || 0);
          const sig = String(url.searchParams.get("sig") || "");
          if (!(await verifyAudioToken(env, hash, expMs, sig))) {
            return new Response("Forbidden\n", {
              status: 403,
              headers: { "Content-Type": "text/plain; charset=utf-8", ...cors(origin), "Cache-Control": "private, no-store" },
            });
          }
          if (!env.PRIVATE) {
            return new Response("Private bucket not configured\n", {
              status: 500,
              headers: { "Content-Type": "text/plain; charset=utf-8", ...cors(origin), "Cache-Control": "private, no-store" },
            });
          }
          const range = request.headers.get("Range");
          const obj = await env.PRIVATE.get(`reflections/zh/${hash}.mp3`, {
            range: range ? request.headers : undefined,
          });
          if (!obj) {
            return new Response("Not found\n", {
              status: 404,
              headers: { "Content-Type": "text/plain; charset=utf-8", ...cors(origin), "Cache-Control": "private, no-store" },
            });
          }
          const h = new Headers(cors(origin));
          obj.writeHttpMetadata(h);
          h.set("ETag", obj.httpEtag);
          h.set("Content-Type", "audio/mpeg");
          h.set("Accept-Ranges", "bytes");
          h.set("Cache-Control", "private, no-store");
          h.set("Access-Control-Expose-Headers", "Content-Length, Content-Range, ETag");

          let status = 200;
          if (range && obj.range && typeof obj.range.offset === "number" && typeof obj.range.length === "number") {
            const start = obj.range.offset;
            const end = start + obj.range.length - 1;
            h.set("Content-Range", `bytes ${start}-${end}/${obj.size}`);
            h.set("Content-Length", String(obj.range.length));
            status = 206;
          }
          return new Response(request.method === "HEAD" ? null : obj.body, { status, headers: h });
        }

        // Admin binary upload: PUT /reflections-audio-put/<16-hex>.mp3
        const audioPutM = /^\/reflections-audio-put\/([0-9a-f]{16})\.mp3$/.exec(url.pathname);
        if (audioPutM) {
          if (request.method !== "PUT") {
            return json({ ok: false, error: "method_not_allowed" }, 405, origin, noStore);
          }
          if (!isAdminReq(env, request, null)) {
            return json({ ok: false, error: "unauthorized" }, 401, origin, noStore);
          }
          if (!env.PRIVATE) {
            return json({ ok: false, error: "private_bucket_missing" }, 500, origin, noStore);
          }
          const hash = audioPutM[1];
          const bytes = await request.arrayBuffer();
          if (!bytes.byteLength) {
            return json({ ok: false, error: "empty_body" }, 400, origin, noStore);
          }
          await env.PRIVATE.put(`reflections/zh/${hash}.mp3`, bytes, {
            httpMetadata: { contentType: "audio/mpeg" },
          });
          return json({ ok: true, hash, bytes: bytes.byteLength }, 200, origin, noStore);
        }

        if (request.method !== "POST") {
          return json({ ok: false, error: "method_not_allowed" }, 405, origin, noStore);
        }
        const body = await request.json().catch(() => ({}));

        // Admin JSON endpoints
        if (url.pathname === "/reflections-upsert") {
          if (!isAdminReq(env, request, body)) {
            return json({ ok: false, error: "unauthorized" }, 401, origin, noStore);
          }
          const id = String(body.id || "").trim().slice(0, 120);
          const title = String(body.title || "").trim().slice(0, 300);
          const html = String(body.html || "");
          if (!/^[a-z0-9][a-z0-9-]*$/.test(id) || !title || !html) {
            return json({ ok: false, error: "missing_fields" }, 400, origin, noStore);
          }
          const kind = body.kind === "principle" ? "principle" : "entry";
          const date = String(body.date || "").trim().slice(0, 32);
          const tagsJson = JSON.stringify(Array.isArray(body.tags) ? body.tags.slice(0, 30) : []);
          const status = String(body.status || "active").trim().slice(0, 32);
          const revisitAt = String(body.revisit_at || "").trim().slice(0, 32);
          const summary = String(body.summary || "").trim().slice(0, 500);
          const segmentsJson = JSON.stringify(Array.isArray(body.segments) ? body.segments : []);
          const now = Date.now();

          await env.DB.prepare(
            "INSERT INTO reflections (id, kind, date, title, tags_json, status, revisit_at, summary, html, segments_json, updated_ts) " +
              "VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11) " +
              "ON CONFLICT(id) DO UPDATE SET kind=?2, date=?3, title=?4, tags_json=?5, status=?6, revisit_at=?7, summary=?8, html=?9, segments_json=?10, updated_ts=?11"
          )
            .bind(id, kind, date, title, tagsJson, status, revisitAt, summary, html, segmentsJson, now)
            .run();

          await env.DB.prepare("DELETE FROM reflection_links WHERE reflection_id = ?").bind(id).run();
          const links = Array.isArray(body.links) ? body.links : [];
          for (const lk of links) {
            const page = canonicalHubPage(lk && lk.page ? lk.page : lk && lk.url ? lk.url : "");
            if (!page || page === "/") continue;
            const ltitle = String((lk && lk.title) || "").trim().slice(0, 300);
            const rel = ["direct", "blind-spot", "support"].includes(lk && lk.relation) ? lk.relation : "direct";
            const why = String((lk && lk.why) || "").trim().slice(0, 500);
            await env.DB.prepare(
              "INSERT OR REPLACE INTO reflection_links (reflection_id, page, title, relation, why) VALUES (?1, ?2, ?3, ?4, ?5)"
            )
              .bind(id, page, ltitle, rel, why)
              .run();
          }
          return json({ ok: true, id, links: links.length }, 200, origin, noStore);
        }

        if (url.pathname === "/reflections-delete") {
          if (!isAdminReq(env, request, body)) {
            return json({ ok: false, error: "unauthorized" }, 401, origin, noStore);
          }
          const id = String(body.id || "").trim().slice(0, 120);
          if (!id) return json({ ok: false, error: "missing_id" }, 400, origin, noStore);
          await env.DB.prepare("DELETE FROM reflection_links WHERE reflection_id = ?").bind(id).run();
          const res = await env.DB.prepare("DELETE FROM reflections WHERE id = ?").bind(id).run();
          return json({ ok: true, deleted: res.meta.changes > 0 }, 200, origin, noStore);
        }

        if (url.pathname === "/reflections-audio-has") {
          if (!isAdminReq(env, request, body)) {
            return json({ ok: false, error: "unauthorized" }, 401, origin, noStore);
          }
          if (!env.PRIVATE) {
            return json({ ok: false, error: "private_bucket_missing" }, 500, origin, noStore);
          }
          const reqHashes = new Set(
            (Array.isArray(body.hashes) ? body.hashes : []).filter((h) => /^[0-9a-f]{16}$/.test(String(h)))
          );
          const found = [];
          let cursor;
          do {
            const listed = await env.PRIVATE.list({ prefix: "reflections/zh/", cursor });
            for (const o of listed.objects || []) {
              const m = /^reflections\/zh\/([0-9a-f]{16})\.mp3$/.exec(o.key);
              if (m && (reqHashes.size === 0 || reqHashes.has(m[1]))) {
                found.push(m[1]);
              }
            }
            cursor = listed.truncated ? listed.cursor : undefined;
          } while (cursor);
          return json({ ok: true, existing: found }, 200, origin, noStore);
        }

        // Owner-only read endpoints
        const gate = await isOwnerSession(env, body.session);
        if (gate.status !== 200) {
          return json({ ok: false, error: gate.error }, gate.status, origin, noStore);
        }

        if (url.pathname === "/reflections-list") {
          const { results } = await env.DB.prepare(
            "SELECT r.id, r.kind, r.date, r.title, r.tags_json, r.status, r.revisit_at, r.summary, r.segments_json, r.updated_ts, " +
              "(SELECT COUNT(*) FROM reflection_links rl WHERE rl.reflection_id = r.id) AS links_count " +
              "FROM reflections r ORDER BY CASE WHEN r.kind = 'principle' THEN 0 ELSE 1 END, r.date DESC, r.updated_ts DESC"
          ).all();
          const items = results.map((r) => {
            let tags = [];
            let segs = [];
            try { tags = JSON.parse(r.tags_json || "[]"); } catch (e) {}
            try { segs = JSON.parse(r.segments_json || "[]"); } catch (e) {}
            return {
              id: r.id,
              kind: r.kind,
              date: r.date,
              title: r.title,
              tags,
              status: r.status,
              revisit_at: r.revisit_at,
              summary: r.summary,
              links_count: Number(r.links_count || 0),
              tts_count: segs.length,
              updated_ts: r.updated_ts,
            };
          });
          return json({ ok: true, items }, 200, origin, noStore);
        }

        if (url.pathname === "/reflections-get") {
          const id = String(body.id || "").trim().slice(0, 120);
          if (!id) return json({ ok: false, error: "missing_id" }, 400, origin, noStore);
          const row = await env.DB.prepare(
            "SELECT id, kind, date, title, tags_json, status, revisit_at, summary, html, segments_json, updated_ts " +
              "FROM reflections WHERE id = ?"
          )
            .bind(id)
            .first();
          if (!row) return json({ ok: false, error: "not_found" }, 404, origin, noStore);
          const { results: links } = await env.DB.prepare(
            "SELECT page, title, relation, why FROM reflection_links WHERE reflection_id = ?"
          )
            .bind(id)
            .all();
          let tags = [];
          let segments = [];
          try { tags = JSON.parse(row.tags_json || "[]"); } catch (e) {}
          try { segments = JSON.parse(row.segments_json || "[]"); } catch (e) {}
          const expMs = Date.now() + 60 * 60 * 1000;
          const audio_urls = {};
          for (const seg of segments) {
            const h = String((seg && seg.hash) || "");
            if (/^[0-9a-f]{16}$/.test(h)) {
              const sig = await signAudioToken(env, h, expMs);
              if (sig) {
                audio_urls[h] = `${url.origin}/reflections-audio/${h}.mp3?exp=${expMs}&sig=${sig}`;
              }
            }
          }
          return json(
            {
              ok: true,
              item: {
                id: row.id,
                kind: row.kind,
                date: row.date,
                title: row.title,
                tags,
                status: row.status,
                revisit_at: row.revisit_at,
                summary: row.summary,
                html: row.html,
                segments,
                updated_ts: row.updated_ts,
              },
              links,
              audio_urls,
            },
            200,
            origin,
            noStore
          );
        }

        if (url.pathname === "/reflections-for-page") {
          const page = canonicalHubPage(body.page || "");
          if (!page || page === "/") return json({ ok: true, reflections: [] }, 200, origin, noStore);
          const { results } = await env.DB.prepare(
            "SELECT r.id, r.kind, r.date, r.title, rl.relation, rl.why " +
              "FROM reflection_links rl JOIN reflections r ON r.id = rl.reflection_id " +
              "WHERE rl.page = ? ORDER BY CASE WHEN r.kind = 'principle' THEN 0 ELSE 1 END, r.date DESC"
          )
            .bind(page)
            .all();
          return json({ ok: true, reflections: results }, 200, origin, noStore);
        }
      }

      return json({ ok: false, error: "not_found" }, 404, origin);
    } catch (err) {
      return json({ ok: false, error: "server_error", detail: String(err) }, 500, origin);
    }
  },
};

// ---- accounts: hashing, sessions, helpers --------------------------------

function b64(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
function unb64(str) {
  const bin = atob(str);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function randomToken(n) {
  return [...crypto.getRandomValues(new Uint8Array(n || 32))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
async function sha256hex(str) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
// Length-independent compare, so an attacker can't time their way to a token.
function safeEqual(a, b) {
  a = String(a);
  b = String(b);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// The pepper is a Worker secret, never in the database — so dumping D1 alone
// doesn't let anyone mount an offline dictionary attack on these hashes.
async function pepperPassword(env, password) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(env.AUTH_PEPPER || "bigcat-unpeppered"),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(password));
  return new Uint8Array(sig);
}
async function derivePw(env, password, salt, iterations) {
  const peppered = await pepperPassword(env, password);
  const key = await crypto.subtle.importKey("raw", peppered, { name: "PBKDF2" }, false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    key,
    256
  );
  return new Uint8Array(bits);
}
async function hashPassword(env, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const h = await derivePw(env, password, salt, PBKDF2_ITER);
  return "pbkdf2$" + PBKDF2_ITER + "$" + b64(salt) + "$" + b64(h);
}
async function verifyPassword(env, password, stored) {
  const p = String(stored || "").split("$");
  if (p.length !== 4 || p[0] !== "pbkdf2") return false;
  const iter = parseInt(p[1], 10);
  if (!(iter > 0 && iter <= PBKDF2_ITER)) return false;
  let salt;
  try {
    salt = unb64(p[2]);
  } catch (e) {
    return false;
  }
  const h = await derivePw(env, password, salt, iter);
  return safeEqual(b64(h), p[3]);
}

async function newSession(env, userId) {
  const raw = randomToken(32);
  const now = Date.now();
  await env.DB.prepare(
    "INSERT INTO sessions (token, user_id, created, expires) VALUES (?1, ?2, ?3, ?4)"
  )
    .bind(await sha256hex(raw), userId, now, now + SESSION_TTL)
    .run();
  return raw;
}
// Resolves a session secret to its account, or null. Expired rows are treated
// as absent (a nightly cleanup isn't worth a cron here).
async function sessionUser(env, raw) {
  const s = String(raw || "").trim();
  if (!/^[a-f0-9]{16,128}$/.test(s)) return null;
  const row = await env.DB.prepare(
    "SELECT s.user_id AS id, s.expires AS expires, u.email AS email, " +
      "u.display_name AS display_name " +
      "FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?"
  )
    .bind(await sha256hex(s))
    .first();
  if (!row || row.expires < Date.now()) return null;
  return { id: row.id, email: row.email, name: publicName(row) };
}

async function unsubToken(env, email, list) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(env.ADMIN_TOKEN || "bigcat-unsub"),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(email.toLowerCase() + "|" + list)
  );
  return [...new Uint8Array(sig)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 32);
}

function unsubFooter(list, link) {
  const label = list === "hub" ? "BigCat's Learning Hub" : list;
  return (
    '<hr style="border:none;border-top:1px solid #eee;margin:26px 0 12px">' +
    '<p style="font-size:12px;color:#999;line-height:1.6;font-family:-apple-system,sans-serif">' +
    "你收到这封邮件是因为订阅了 <b>" + label + "</b>。" +
    '<a href="' + link + '" style="color:#999">退订</a> · ' +
    'You subscribed to <b>' + label + '</b>. <a href="' + link + '" style="color:#999">Unsubscribe</a></p>'
  );
}

async function sendConfirmEmail(env, email, list, token, lang) {
  const link = SITE_BASE + "/confirm.html?t=" + token;
  const en = lang === "en";
  const label = list === "hub" ? "BigCat's Learning Hub" : list;
  const wrap = (inner) =>
    '<div style="font-family:-apple-system,sans-serif;max-width:480px;margin:0 auto;color:#222">' +
    inner +
    "</div>";
  const subject = en
    ? "Confirm your subscription (" + label + ")"
    : "确认订阅 · " + label;
  const btn =
    '<p><a href="' + link + '" style="display:inline-block;background:#7b61ff;color:#fff;' +
    'padding:11px 22px;border-radius:8px;text-decoration:none;font-weight:700">' +
    (en ? "Confirm subscription" : "确认订阅") +
    "</a></p>";
  const html = en
    ? wrap(
        "<h2>Confirm your subscription</h2>" +
          "<p>You (or someone) subscribed to <b>" + label + "</b>. Click to confirm — we won't email you until you do.</p>" +
          btn +
          '<p style="font-size:12px;color:#888">Not you? Just ignore this email.</p>'
      )
    : wrap(
        "<h2>确认订阅</h2>" +
          "<p>你（或有人用这个邮箱）订阅了 <b>" + label + "</b>。点下面确认，之后才会给你发邮件。</p>" +
          btn +
          '<p style="font-size:12px;color:#888">没订阅过就忽略这封邮件。</p>'
      );
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + env.RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from: FROM_EMAIL, to: email, subject, html }),
    });
    return r.ok;
  } catch (e) {
    return false;
  }
}

// Account emails: verification, password reset, and the "someone tried to
// register your address" notice that keeps /auth-register non-enumerable.
async function sendAuthEmail(env, email, kind, token, lang) {
  if (!env.RESEND_API_KEY) return false;
  const en = lang === "en";
  const acct = SITE_BASE + (en ? "/account.en.html" : "/account.html");
  const wrap = (inner) =>
    '<div style="font-family:-apple-system,sans-serif;max-width:480px;margin:0 auto;color:#222">' +
    inner +
    "</div>";
  const button = (href, label) =>
    '<p><a href="' + href + '" style="display:inline-block;background:#7b61ff;color:#fff;' +
    'padding:11px 22px;border-radius:8px;text-decoration:none;font-weight:700">' + label + "</a></p>";

  let subject, html;
  if (kind === "verify") {
    const link = acct + "?verify=" + token;
    subject = en ? "Verify your BigCat Hub account" : "验证你的 BigCat Hub 账号";
    html = en
      ? wrap("<h2>Verify your account</h2><p>Click to activate your account and start saving notes.</p>" +
          button(link, "Verify account") +
          '<p style="font-size:12px;color:#888">Didn\'t sign up? Ignore this email.</p>')
      : wrap("<h2>验证你的账号</h2><p>点击激活账号，之后就可以保存划线笔记了。</p>" +
          button(link, "验证账号") +
          '<p style="font-size:12px;color:#888">不是你注册的？忽略这封邮件即可。</p>');
  } else if (kind === "reset") {
    const link = acct + "?reset=" + token;
    subject = en ? "Reset your BigCat Hub password" : "重置 BigCat Hub 密码";
    html = en
      ? wrap("<h2>Reset your password</h2><p>This link works once and expires in an hour.</p>" +
          button(link, "Set a new password") +
          '<p style="font-size:12px;color:#888">Didn\'t ask for this? Ignore this email; your password is unchanged.</p>')
      : wrap("<h2>重置密码</h2><p>这个链接只能用一次，一小时后失效。</p>" +
          button(link, "设置新密码") +
          '<p style="font-size:12px;color:#888">不是你申请的？忽略即可，密码不会改变。</p>');
  } else {
    const link = acct;
    subject = en ? "You already have a BigCat Hub account" : "你已经有 BigCat Hub 账号了";
    html = en
      ? wrap("<h2>You already have an account</h2><p>Someone tried to register with this address. Just log in — or reset your password if you've forgotten it.</p>" +
          button(link, "Log in"))
      : wrap("<h2>你已经有账号了</h2><p>有人用这个邮箱尝试注册。直接登录即可——忘记密码就用「忘记密码」重置。</p>" +
          button(link, "登录"));
  }

  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + env.RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from: FROM_EMAIL, to: email, subject, html }),
    });
    return r.ok;
  } catch (e) {
    return false;
  }
}

async function tallyPoll(env, poll) {
  const { results } = await env.DB.prepare(
    "SELECT choice, COUNT(*) AS n FROM votes WHERE poll = ? GROUP BY choice"
  )
    .bind(poll)
    .all();
  const tally = {};
  for (const r of results) tally[r.choice] = r.n;
  return tally;
}

// ---- Owner-only Reflections helpers --------------------------------------

async function isOwnerSession(env, sessionRaw) {
  const me = await sessionUser(env, sessionRaw);
  if (!me) return { status: 401, error: "unauthorized" };
  const ownerId = String(env.QUIZ_PRIORITY_USER || "").trim();
  if (!/^[0-9a-f-]{36}$/.test(ownerId)) {
    return { status: 500, error: "owner_not_configured" };
  }
  if (!safeEqual(me.id, ownerId)) {
    return { status: 403, error: "forbidden" };
  }
  return { status: 200, user: me };
}

function isAdminReq(env, request, body) {
  if (!env.ADMIN_TOKEN) return false;
  const hdr = request.headers.get("X-Admin-Token") || "";
  const tok = hdr || (body && body.admin) || "";
  return Boolean(tok) && safeEqual(tok, env.ADMIN_TOKEN);
}

function canonicalHubPage(raw) {
  let s = String(raw || "").trim();
  s = s.replace(/^https?:\/\/[^/]+/i, "");
  s = s.split("#")[0];
  const qIdx = s.indexOf("?");
  let path = qIdx >= 0 ? s.slice(0, qIdx) : s;
  const qs = qIdx >= 0 ? s.slice(qIdx) : "";
  if (!path.startsWith("/")) path = "/" + path;
  if (path === "/thinker-arena/debate.en.html") path = "/thinker-arena/debate.html";
  else path = path.replace(/\.en\.html$/, ".html");
  path = path.replace(/-(plain|deep)\.html$/, "-deep.html");
  if (path.startsWith("/thinker-arena/debate.html") && qs) {
    const p = new URLSearchParams(qs.slice(1));
    const d = p.get("d");
    return d ? `/thinker-arena/debate.html?d=${d}` : path;
  }
  return path.slice(0, 220);
}

async function signAudioToken(env, hash, expMs) {
  if (!env.ADMIN_TOKEN) return "";
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(env.ADMIN_TOKEN),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`reflections-audio-v1|${hash}|${expMs}`)
  );
  return [...new Uint8Array(sig)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 32);
}

async function verifyAudioToken(env, hash, expMs, sig) {
  if (!env.ADMIN_TOKEN) return false;
  if (!/^[0-9a-f]{16}$/.test(hash) || !/^[0-9a-f]{32}$/.test(sig)) return false;
  if (!Number.isFinite(expMs)) return false;
  const now = Date.now();
  if (expMs < now || expMs > now + 2 * 60 * 60 * 1000) return false;
  const expect = await signAudioToken(env, hash, expMs);
  return Boolean(expect) && safeEqual(sig, expect);
}
