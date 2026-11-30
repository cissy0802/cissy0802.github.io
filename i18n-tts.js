/* BigCat Learning Hub — i18n + TTS
 *
 * THREE MODES detected at load:
 *
 * 1. SPLIT mode (new, default for clean pages):
 *    - Page has <html lang="zh-CN"> or <html lang="en"> AND no data-zh attrs
 *    - Each language lives in its own file: foo.html (zh) / foo.en.html (en)
 *    - Lang toggle = navigate to the other file
 *    - TTS reads current page lang only
 *
 * 2. FULL mode (legacy embedded):
 *    - <html data-i18n-mode="full"> + data-zh / data-en attributes everywhere
 *    - Lang toggle = swap innerHTML in place
 *
 * 3. LEGACY mode (oldest pages):
 *    - Bilingual sections labeled by class/text, show/hide by language
 */
(function () {
  'use strict';

  // The article's own stylesheets, as they stand before anything is injected:
  // swapped out together with the article when playback moves to the next one.
  let pageStyles = Array.from(document.head.querySelectorAll('style, link[rel="stylesheet"]'));

  const LANG_KEY = 'mmd-lang';
  const RATE_KEY = 'mmd-tts-rate';
  const RATES = [0.75, 1, 1.25, 1.5, 1.75, 2];

  // ---------- Where baked MP3s live ----------------------------------------
  // Most repos still ship audio/ inside the repo (relative URL). Migrated repos
  // serve it from R2 through the bigcat-audio Worker instead, to keep the repo
  // and its GitHub Pages site under the 1GB limit.
  //
  // THREE PLACES MUST AGREE — update all of them when migrating a repo:
  //   i18n-tts.js  (here)      playback
  //   offline.js   R2_AUDIO_*  offline download
  //   sw.js        AUDIO_ORIGIN  lets the cross-origin MP3 reach the cache
  const R2_AUDIO_ORIGIN = 'https://bigcat-audio.cissychen.workers.dev';
  const R2_AUDIO_REPOS = {
    'ai-ml': 1,
    'art-aesthetics': 1,
    'biographies': 1,
    'blog-deepread': 1,
    'book-recommendations': 1,
    'buddhism': 1,
    'chapter-deepread': 1,
    'civics-geopolitics': 1,
    'complexity-science': 1,
    'cs-papers-deepread': 1,
    'deep-reading': 1,
    'deep-research': 1,
    'evolutionary-biology': 1,
    'family-craft': 1,
    'health-longevity': 1,
    'history': 1,
    'investing': 1,
    'leadership': 1,
    'linguistics': 1,
    'mathematics': 1,
    'mental-models': 1,
    'meta-knowledge': 1,
    'neuroscience': 1,
    'nobel-prizes': 1,
    'podcast-deepread': 1,
    'ai-dev-daily': 1,
    'novel-deepread': 1,
    'parenting': 1,
    'personal-finance': 1,
    'philosophy': 1,
    'physics': 1,
    'psychology': 1,
    'sales': 1,
    'sociology-anthropology': 1,
    'super-individual': 1,
    'synthesis': 1,
    'system-design': 1,
    'talk-deepread': 1,
    'world-religions': 1,
    'writing': 1,
  };

  // First path segment = repo slug ("/personal-finance/foo.html" → "personal-finance").
  function repoSlugOf(pathname) {
    const m = /^\/([^/]+)\//.exec(pathname);
    return m ? m[1] : '';
  }

  function audioUrl(lang, hash) {
    const repo = repoSlugOf(location.pathname);
    if (R2_AUDIO_REPOS[repo]) {
      return R2_AUDIO_ORIGIN + '/' + repo + '/' + lang + '/' + hash + '.mp3';
    }
    return 'audio/' + lang + '/' + hash + '.mp3';
  }

  const fullMode = document.documentElement.getAttribute('data-i18n-mode') === 'full';
  const hasDataZh = document.querySelector('[data-zh][data-en]') !== null;
  const splitMode = !fullMode && !hasDataZh;

  // In split mode, page's own lang attribute is authoritative; localStorage is irrelevant.
  let currentLang;
  if (splitMode) {
    currentLang = (document.documentElement.lang || 'zh').toLowerCase().startsWith('en') ? 'en' : 'zh';
  } else {
    currentLang = localStorage.getItem(LANG_KEY) || 'zh';
  }

  // ---------- Split-mode lang toggle: navigate to other file ----------
  function otherLangUrl() {
    const p = window.location.pathname;
    // index.html -> index.en.html and vice versa
    // foo-day9.html -> foo-day9.en.html
    // foo-day9.en.html -> foo-day9.html
    if (/\.en\.html$/.test(p)) return p.replace(/\.en\.html$/, '.html');
    if (/\.html$/.test(p))     return p.replace(/\.html$/, '.en.html');
    // Bare dir like /repo/ -> /repo/index.en.html etc.
    if (p.endsWith('/')) return p + (currentLang === 'zh' ? 'index.en.html' : 'index.html');
    return p;
  }

  // ---------- Language ----------
  function applyLang(lang) {
    currentLang = lang;
    localStorage.setItem(LANG_KEY, lang);
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';

    if (fullMode) {
      document.querySelectorAll('[data-zh][data-en]').forEach((el) => {
        const html = el.getAttribute('data-' + lang);
        if (html != null && el.innerHTML !== html) el.innerHTML = html;
      });
      // Hide sections not wanted in this language
      document.querySelectorAll('[data-hide-in]').forEach((el) => {
        el.style.display = el.getAttribute('data-hide-in') === lang ? 'none' : '';
      });
    } else {
      // Legacy fallback: toggle bilingual sections by their label text
      const isEn = lang === 'en';
      document.querySelectorAll('.section').forEach((section) => {
        const label = section.querySelector('.section-label');
        if (!label) return;
        const t = label.textContent;
        if (/中文/.test(t)) section.style.display = isEn ? 'none' : '';
        else if (/English\s+Summary/i.test(t)) section.style.display = isEn ? '' : '';
      });
      document.querySelectorAll('.prompt-item').forEach((item) => {
        const lab = item.querySelector('.lang');
        if (!lab) return;
        const t = lab.textContent;
        if (/中文/.test(t)) item.style.display = isEn ? 'none' : '';
        else if (/English/i.test(t)) item.style.display = '';
      });
    }

    updateLangButton();
    if (tts.playing) tts.stop();
    rebuildSegments();
  }

  // ---------- TTS ----------
  const tts = {
    segments: [],
    idx: -1,
    playing: false,
    paused: false,
    rate: parseFloat(localStorage.getItem(RATE_KEY)) || 1,
    utter: null,
    audio: null,      // = player while the current segment is baked audio, else null
    // Set while playing an article AFTER this page (auto-continue): its
    // segments are plain {hash, text} objects, not elements of this page.
    remote: null,     // { url, title }
    _next: null,      // Promise<{url,title,segs}|null> for the article after the current one

    play() {
      if (this.paused) {
        if (this.audio) this.audio.play().catch(() => {});
        else if ('speechSynthesis' in window) speechSynthesis.resume();
        this.paused = false;
        updatePlayButton();
        return;
      }
      if (!this.segments.length) rebuildSegments();
      if (!this.segments.length) return;
      if (this.idx < 0 || this.idx >= this.segments.length) this.idx = 0;
      this.playing = true;
      // Start resolving the next article now, while the screen is on: once the
      // phone is locked, a fetch started at the very end of the article may
      // never get to run.
      if (!this._next) this._next = nextArticle(this.remote ? this.remote.url : location.href);
      this.speakCurrent();
      updatePlayButton();
    },

    speakCurrent() {
      if (this.idx >= this.segments.length) {
        this._continueToNextArticle();
        return;
      }
      const seg = this.segments[this.idx];
      document.querySelectorAll('.tts-active, .tts-active-ring').forEach((el) => {
        el.classList.remove('tts-active', 'tts-active-ring');
      });
      if (isEl(seg)) {
        // Gradient-clipped text (background-clip:text + transparent fill) is
        // painted BY its background, so our highlight background would erase
        // the glyphs. Those get a ring-only variant.
        seg.classList.add(usesTextClip(seg) ? 'tts-active-ring' : 'tts-active');
        // After an in-page jump the browser has already put the reader at the
        // link target, which may be deep inside this section: don't pull the
        // page back up to the section heading.
        if (!this._keepScroll) seg.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      this._keepScroll = false;
      updateProgress();
      updateMediaSession();
      updateNowPlaying();

      // Tear down any in-flight audio/utterance from the previous segment
      this._cancelPlayback();

      const hash = segHash(seg);
      if (hash) {
        const url = audioUrl(currentLang, hash);
        // ONE element for the whole session, src swapped per segment. iOS only
        // lets an element start with sound from a tap; an element that is
        // already playing may move on to a new src from `ended`, but a fresh
        // `new Audio()` may not. With a new element per segment, playback died
        // at the first segment boundary after the screen locked.
        const audio = player();
        audio._priming = false;
        try { audio.pause(); } catch (e) {}
        const myToken = ++this._token;
        const isStale = () => myToken !== this._token;
        audio.onended = () => {
          if (isStale() || !this.playing || audio._priming) return;
          this.idx++;
          this.speakCurrent();
        };
        // A blob: source that fails (to load, or to start with the screen
        // locked) is retried from the network before giving up: the Web
        // Speech fallback cannot make a sound while the phone is locked, so
        // falling straight to it stalled auto-play at the segment boundary.
        const fail = (why) => {
          if (isStale()) return;
          noteFailure(why, audio.src);
          if (audio.src.startsWith('blob:')) { start(url); return; }
          console.warn(`[mmd-tts] ${url} unavailable (${why}), falling back to Web Speech`);
          this.speakWebSpeech(seg, isStale);
        };
        audio.onerror = () => fail('error ' + (audio.error ? audio.error.code : '?'));
        audio.onloadedmetadata = () => {
          if (isStale()) return;
          setSeekEnabled(true);
          if (isFinite(audio.duration) && audio.duration > 0) {
            updateSeek(0, audio.duration);
          } else {
            // Azure mp3s often ship without a duration in the header, so the
            // browser reports Infinity/NaN until the file is fully scanned.
            // Probe for the real duration so seek math has something to work with.
            primeDuration(audio, isStale);
          }
        };
        audio.ondurationchange = () => {
          if (isStale() || audio._priming) return;
          if (isFinite(audio.duration) && audio.duration > 0) {
            setSeekEnabled(true);
            if (!isScrubbing) updateSeek(audio.currentTime, audio.duration);
          }
        };
        audio.ontimeupdate = () => {
          if (isStale() || isScrubbing || audio._priming) return;
          updateSeek(audio.currentTime, durationOf(audio));
          updatePositionState(audio);
        };
        this.audio = audio;
        const start = (src) => {
          if (isStale()) return;
          if (audio.src !== new URL(src, location.href).href) audio.src = src;
          else { try { audio.currentTime = 0; } catch (e) {} }
          audio.playbackRate = this.rate;
          if (audio.readyState >= 1) {
            setSeekEnabled(true);
            if (isFinite(audio.duration) && audio.duration > 0) updateSeek(0, audio.duration);
            else primeDuration(audio, isStale);
          }
          audio.play().then(() => { audio._unlocked = true; },
            (e) => fail('play() ' + (e?.name || e?.message || e)));
        };
        // Downloaded already → play from memory, no network in the gap.
        // Still downloading → wait a little, but only when that is safe: the
        // first play must start inside the tap that asked for it (iOS), and
        // with the screen locked a pause between segments can end the audio
        // session, so in those cases stream instead.
        const ready = loader.ready(url);
        if (ready) start(ready);
        else if (audio._unlocked && !document.hidden && loader.pending(url)) {
          loader.wait(url, 3000).then((b) => start(b || url));
        } else start(url);
        this._prefetch(3);
        return;
      }
      // Web Speech cannot run with the screen locked, and nobody is watching
      // the highlight of an article that is not on screen: skip unbaked
      // segments of a continued article instead of stalling on them.
      if (!isEl(seg)) {
        this.idx++;
        this.speakCurrent();
        return;
      }
      // No baked audio for this segment → Web Speech (no seek support)
      setSeekEnabled(false);
      updateSeek(0, 0);
      const myToken = ++this._token;
      this.speakWebSpeech(seg, () => myToken !== this._token);
    },

    seekTo(fraction) {
      const dur = durationOf(this.audio);
      if (!this.audio || !dur) return;
      const t = Math.max(0, Math.min(dur, fraction * dur));
      if (!isFinite(t)) return;
      try { this.audio.currentTime = t; } catch (e) {}
      updateSeek(t, dur);
    },

    skip(deltaSeconds) {
      const dur = durationOf(this.audio);
      if (!this.audio || !dur) return;
      const t = Math.max(0, Math.min(dur, this.audio.currentTime + deltaSeconds));
      if (!isFinite(t)) return;
      try { this.audio.currentTime = t; } catch (e) {}
      updateSeek(t, dur);
    },

    _chunker: null,

    speakWebSpeech(seg, isStale) {
      if (!('speechSynthesis' in window)) return;
      const text = segText(seg);
      if (!text) {
        if (isStale && isStale()) return;
        this.idx++;
        this.speakCurrent();
        return;
      }
      // iOS Safari silently truncates utterances past ~200 chars. Chunk long
      // text at sentence boundaries so every part is read on all platforms.
      const chunks = chunkForSpeech(text, 160);
      const lang = currentLang === 'zh' ? 'zh-CN' : 'en-US';
      const voice = pickVoice(lang);
      const rate = this.rate;
      const playing = () => (isStale ? !isStale() : true) && this.playing;
      // iOS Safari's u.onend is famously unreliable — it sometimes never
      // fires after a chunk completes. Poll speechSynthesis.speaking as a
      // fallback so we always advance.
      let pollTimer = null;
      const clearPoll = () => { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } };
      if (this._chunker) this._chunker.cancelled = true;
      const chunker = this._chunker = { cancelled: false };
      const speakChunk = (i) => {
        clearPoll();
        if (chunker.cancelled || !playing()) return;
        if (i >= chunks.length) {
          this.idx++;
          this.speakCurrent();
          return;
        }
        const u = new SpeechSynthesisUtterance(chunks[i]);
        u.lang = lang;
        u.rate = rate;
        if (voice) u.voice = voice;
        let advanced = false;
        const advance = () => {
          if (advanced) return;
          advanced = true;
          clearPoll();
          if (chunker.cancelled || !playing()) return;
          speakChunk(i + 1);
        };
        u.onend = advance;
        u.onerror = (e) => {
          if (!playing()) return;
          if (e.error && e.error !== 'interrupted' && e.error !== 'canceled') advance();
        };
        this.utter = u;
        speechSynthesis.speak(u);
        // Fallback poll — if the engine stops speaking without firing onend
        // (iOS bug), treat that as end after 400ms of continuous silence.
        let stopStreak = 0;
        pollTimer = setInterval(() => {
          if (advanced) { clearPoll(); return; }
          if (speechSynthesis.speaking || speechSynthesis.pending) {
            stopStreak = 0;
          } else {
            stopStreak += 200;
            if (stopStreak >= 400) advance();
          }
        }, 200);
      };
      speechSynthesis.cancel();
      speakChunk(0);
    },

    _token: 0,

    _cancelPlayback() {
      // Invalidate any pending callbacks from the previous segment
      this._token++;
      // Pause only: the element is reused for the next segment (see player()).
      if (this.audio) {
        try { this.audio.pause(); } catch (e) {}
        this.audio = null;
      }
      if ('speechSynthesis' in window) speechSynthesis.cancel();
    },

    // End of the current article: keep going with the next one from the
    // repo's index, inside this page, so it also works with the screen locked
    // (navigating away would stop the audio, and the new page could not start
    // sound without a tap).
    _continueToNextArticle() {
      const p = this._next;
      if (!p) { this.stop(); return; }
      const myToken = ++this._token;
      p.then((next) => {
        if (myToken !== this._token || !this.playing) return;
        if (!next || !next.segs.length) { this.stop(); return; }
        // Put the next article on screen, in this page, and read it from its
        // own elements. If that fails for any reason, keep playing it anyway
        // from the parsed copy, with the "now playing" link as before.
        let swapped = false;
        try { swapped = swapArticle(next); } catch (e) { console.warn('[mmd-tts] page swap failed', e); }
        if (swapped) {
          this.remote = null;
          this.softNav = true;
          rebuildSegments();
          if (!this.segments.some(segHash)) this.segments = next.segs;
        } else {
          this.remote = { url: next.url, title: next.title };
          this.segments = next.segs;
        }
        this.idx = 0;
        this._next = nextArticle(next.url);
        this.speakCurrent();
      }, () => this.stop());
    },

    // Warm the next few segments while the current one plays. Without this the
    // MP3 only starts downloading once the previous segment ends, which reads
    // as a gap between sections now that audio comes from R2 rather than the
    // same origin as the page. Keyed by URL, not index: rebuildSegments() can
    // renumber segments mid-session, and a stale index would hand back the
    // wrong section's audio.
    // Download the next `count` segments into memory while this one plays,
    // and — near the end of the article — the opening of the next article.
    _prefetch(count) {
      const urls = [];
      for (let i = 1; i <= count; i++) {
        const seg = this.segments[this.idx + i];
        if (!seg) break;
        const hash = segHash(seg);
        if (hash) urls.push(audioUrl(currentLang, hash));
      }
      loader.want(urls);
      if (urls.length < count && this._next) {
        const more = count - urls.length;
        this._next.then((n) => {
          if (!n || !this.playing) return;
          loader.want(urls.concat(n.segs.slice(0, more).map((x) => audioUrl(currentLang, x.hash))));
        });
      }
    },

    pause() {
      if (!this.playing || this.paused) return;
      if (this.audio) {
        this.audio.pause();
      } else if ('speechSynthesis' in window) {
        speechSynthesis.pause();
      }
      this.paused = true;
      updatePlayButton();
    },

    stop() {
      this.playing = false;
      this.paused = false;
      this.idx = -1;
      this._cancelPlayback();
      if (_player) { _player.removeAttribute('src'); _player.load?.(); }
      this._next = null;
      if (this.remote) {
        // Back to this page's own segments.
        this.remote = null;
        rebuildSegments();
      }
      if (this.softNav) {
        // The page now shows a later article, but comments, notes, reads and
        // the download bar were removed when it was swapped in (they were bound
        // to the first one). Playback is over: load it properly.
        this.softNav = false;
        location.reload();
        return;
      }
      updateNowPlaying();
      updateMediaSession();
      document.querySelectorAll('.tts-active, .tts-active-ring').forEach((el) => {
        el.classList.remove('tts-active', 'tts-active-ring');
      });
      updatePlayButton();
      updateProgress();
      setSeekEnabled(false);
      updateSeek(0, 0);
    },

    next() {
      if (!this.segments.length) return;
      if (this.idx >= this.segments.length - 1 && this._next) {
        this.playing = true;
        this.paused = false;
        this.idx = this.segments.length;
        this._cancelPlayback();
        this._continueToNextArticle();
        updatePlayButton();
        return;
      }
      this.idx = Math.min(this.idx + 1, this.segments.length - 1);
      this.playing = true;
      this.paused = false;
      this.speakCurrent();
      updatePlayButton();
    },

    // The reader followed an in-page link (a novel's seed ① → payoff ①, the
    // ↑ back to it, a table of contents, or Back after one of those): the
    // cursor follows the page. Playing → play from there; paused or stopped →
    // only move the cursor, so ▶ starts where the reader now is.
    jumpTo(i) {
      if (this.remote || i < 0 || i >= this.segments.length || i === this.idx) return;
      this.idx = i;
      if (this.playing && !this.paused) {
        this._keepScroll = true;
        this.speakCurrent();
        return;
      }
      if (this.paused) {
        this._cancelPlayback();
        this.paused = false;
        this.playing = false;
        updatePlayButton();
      }
      const seg = this.segments[i];
      document.querySelectorAll('.tts-active, .tts-active-ring').forEach((el) => {
        el.classList.remove('tts-active', 'tts-active-ring');
      });
      if (isEl(seg)) seg.classList.add(usesTextClip(seg) ? 'tts-active-ring' : 'tts-active');
      updateProgress();
      loader.want(this.segments.slice(i, i + 2).map(segHash).filter(Boolean)
        .map((h) => audioUrl(currentLang, h)));
    },
    prev() {
      if (!this.segments.length) return;
      this.idx = Math.max(0, this.idx - 1);
      this.playing = true;
      this.paused = false;
      this.speakCurrent();
      updatePlayButton();
    },

    setRate(r) {
      this.rate = r;
      localStorage.setItem(RATE_KEY, String(r));
      updateRateLabel();
      // Audio supports live rate changes; Web Speech needs a restart
      if (this.audio && !this.audio.paused) {
        this.audio.playbackRate = r;
      } else if (this.playing && !this.paused && !this.audio) {
        this.speakCurrent();
      }
    },
  };

  // ---------- Segment downloader ----------
  // MP3s are fetched whole into memory and played from blob: URLs, so moving
  // to the next segment never waits on the network. (Warming the HTTP cache
  // was not enough: Safari's media loader reads in ranges through its own
  // path and does not reliably reuse what fetch() put there.) One download at
  // a time, in the order wanted, so on a weak connection the segment needed
  // next gets all of the bandwidth.
  const loader = {
    entries: new Map(),   // url -> { state: 'queued'|'loading'|'done', blobUrl, size, waiters }
    queue: [],
    busy: false,
    bytes: 0,
    LIMIT: 80 * 1024 * 1024,
    ready(url) { const e = this.entries.get(url); return e && e.state === 'done' ? e.blobUrl : null; },
    pending(url) { const e = this.entries.get(url); return !!e && e.state !== 'done'; },
    // Resolves with the blob URL, or null after `ms` (caller then streams).
    wait(url, ms) {
      const e = this.entries.get(url);
      if (!e) return Promise.resolve(null);
      if (e.state === 'done') return Promise.resolve(e.blobUrl);
      return new Promise((res) => {
        const t = setTimeout(() => res(null), ms);
        e.waiters.push((b) => { clearTimeout(t); res(b); });
      });
    },
    // Replace the queue with these URLs, in this order (already loaded or
    // loading ones are skipped; the one in flight is never aborted).
    want(urls) {
      if (navigator.connection && navigator.connection.saveData) return;
      this.queue = [];
      for (const u of urls) {
        if (!this.entries.has(u)) this.entries.set(u, { state: 'queued', waiters: [] });
        if (this.entries.get(u).state === 'queued') this.queue.push(u);
      }
      this._pump();
    },
    _pump() {
      if (this.busy) return;
      const url = this.queue.shift();
      if (!url) return;
      const e = this.entries.get(url);
      if (!e || e.state !== 'queued') { this._pump(); return; }
      this.busy = true;
      e.state = 'loading';
      // Retried once past the HTTP cache: an MP3 an <audio> element fetched
      // earlier (no Origin, so no CORS headers, and no Vary: Origin) sits in
      // the browser cache in a form a CORS fetch rejects.
      const get = (opts) => fetch(url, Object.assign({ mode: 'cors', credentials: 'omit' }, opts));
      get({}).catch(() => get({ cache: 'reload' }))
        .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); })
        .then((b) => {
          e.blobUrl = URL.createObjectURL(b.type ? b : new Blob([b], { type: 'audio/mpeg' }));
          e.size = b.size;
          e.state = 'done';
          this.bytes += b.size;
          e.waiters.splice(0).forEach((f) => f(e.blobUrl));
          this._evict();
        })
        .catch(() => {
          e.waiters.splice(0).forEach((f) => f(null));
          this.entries.delete(url);   // let a later want() retry it
        })
        .finally(() => { this.busy = false; this._pump(); });
    },
    // Oldest first, never the one on the player right now.
    _evict() {
      for (const [u, e] of this.entries) {
        if (this.bytes <= this.LIMIT) break;
        if (e.state !== 'done' || (_player && _player.src === e.blobUrl)) continue;
        URL.revokeObjectURL(e.blobUrl);
        this.bytes -= e.size;
        this.entries.delete(u);
      }
    },
  };

  // ---------- One audio element for the whole session ----------
  let _player = null;
  function player() {
    if (!_player) {
      _player = new Audio();
      _player.preload = 'auto';
      // Keep the button / lock-screen state honest when the OS pauses or
      // resumes us (headphones unplugged, a call, the lock-screen control).
      _player.addEventListener('pause', () => {
        // _player.paused re-checked: the pause() that _cancelPlayback issues
        // between segments dispatches its event after the next src is
        // already playing, and must not read as the user pausing.
        if (_player.paused && tts.audio === _player && tts.playing && !tts.paused && !_player.ended && !_player._priming) {
          tts.paused = true; updatePlayButton();
        }
      });
      _player.addEventListener('play', () => {
        if (tts.audio === _player && tts.paused) { tts.paused = false; updatePlayButton(); }
      });
    }
    return _player;
  }

  // A segment is an element of this page, or {hash, text, label} for an
  // article that auto-play continued into.
  function isEl(seg) { return !!seg && seg.nodeType === 1; }
  function segHash(seg) {
    if (!isEl(seg)) return seg.hash;
    return splitMode ? seg.getAttribute('data-tts') : seg.getAttribute('data-tts-' + currentLang);
  }
  function segText(seg) { return isEl(seg) ? seg.textContent.trim() : seg.text; }
  function segLabel(seg) {
    const t = isEl(seg) ? seg.textContent : seg.label;
    return (t || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  }

  // ---------- Auto-continue: the next article in this repo's index ----------
  // Every reading order the repo's index offers, main series first. The
  // .entry cards are the main series (day1 → dayN; unpublished ones have no
  // link). Other pages ride in their own rows of the same index — reference
  // cards (a.refcard), specials, Nobel's grid cells — so links outside the
  // cards are grouped by their class (or their parent's) into further series.
  // A sub-series with an index of its own (super-individual's skills.html) is
  // only reached through a link on the main index; those pages are read
  // later, and only when the playing article is in none of these lists.
  let _indexP = null;
  function indexList() {
    if (_indexP) return _indexP;
    const lang = splitMode && currentLang === 'en' ? 'en' : 'zh';
    const indexUrl = new URL(lang === 'en' ? 'index.en.html' : 'index.html', location.href).href;
    const dir = new URL('./', indexUrl).pathname;
    const article = (href, base) => {
      let u;
      try { u = new URL(href, base); } catch (e) { return null; }
      if (u.origin !== location.origin || !u.pathname.startsWith(dir)) return null;
      if (!/\.html$/.test(u.pathname) || /\/index(\.en)?\.html$/.test(u.pathname)) return null;
      if ((lang === 'en') !== /\.en\.html$/.test(u.pathname)) return null;
      return u.pathname;
    };
    const parse = (url) => fetch(url, { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.text() : ''))
      .then((html) => new DOMParser().parseFromString(html, 'text/html'));
    const series = (doc, base) => {
      const ENTRY = '.entry a[href], a.entry[href]';
      const main = [];
      for (const a of doc.querySelectorAll(ENTRY)) {
        const p = article(a.getAttribute('href'), base);
        if (p && !main.includes(p)) main.push(p);
      }
      const groups = new Map();
      for (const a of doc.querySelectorAll('a[href]')) {
        if (a.matches(ENTRY)) continue;
        const p = article(a.getAttribute('href'), base);
        if (!p || main.includes(p)) continue;
        const key = a.classList[0] || (a.parentElement && a.parentElement.classList[0]) || '';
        if (!groups.has(key)) groups.set(key, []);
        if (!groups.get(key).includes(p)) groups.get(key).push(p);
      }
      return [main, ...groups.values()].filter((l) => l.length);
    };
    _indexP = parse(indexUrl)
      .then((doc) => {
        const lists = series(doc, indexUrl);
        // Candidates for a sub-index: every same-folder page the index links
        // to, unnumbered names (skills.html) before numbered articles.
        const subs = [];
        for (const a of doc.querySelectorAll('a[href]')) {
          const p = article(a.getAttribute('href'), indexUrl);
          if (p && !subs.includes(p)) subs.push(p);
        }
        const numbered = (p) => /\d/.test(p.slice(dir.length));
        subs.sort((a, b) => numbered(a) - numbered(b));
        return { lists, subs, series, parse };
      })
      .catch(() => ({ lists: [], subs: [], series, parse }));
    return _indexP;
  }

  // The list `from` is in, reading a sub-index only if no list on the main
  // index has it (one fetch per candidate, at most a handful).
  function seriesOf(from) {
    return indexList().then(async (ix) => {
      const hit = ix.lists.find((l) => l.includes(from));
      if (hit) return hit;
      for (const sub of ix.subs.slice(0, 8)) {
        if (sub === from) continue;
        const url = new URL(sub, location.href).href;
        const doc = await ix.parse(url).catch(() => null);
        if (!doc) continue;
        const l = ix.series(doc, url).find((x) => x.includes(from));
        if (l) { ix.lists.push(l); return l; }
      }
      return [];
    });
  }

  function nextArticle(fromUrl) {
    const from = new URL(fromUrl, location.href).pathname;
    const load = (url) => fetch(url, { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.text() : ''))
      .then((html) => {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const attr = splitMode ? 'data-tts' : 'data-tts-' + currentLang;
        // No CSS in a parsed document, so visibility can't be measured the
        // way rebuildSegments() does; drop what is hidden by markup instead
        // (cs-papers' inactive 科普版/精读版 panel carries [hidden]).
        const segs = Array.from(doc.querySelectorAll('[' + attr + ']'))
          .filter((el) => !el.closest('nav, [hidden], .mmd-controls'))
          .map((el) => ({ hash: el.getAttribute(attr), text: el.textContent.trim(), label: el.textContent }))
          .filter((s) => s.hash);
        const h1 = doc.querySelector('h1');
        const title = ((h1 && h1.textContent) || doc.title || '').replace(/\s+/g, ' ').trim();
        return { url, title, segs, doc };
      });
    return seriesOf(from).then(async (list) => {
      const i = list.indexOf(from);
      if (i < 0) return null;
      // A page with no baked audio (a series' own index, an unbaked draft)
      // would end the session; step over a few of those.
      for (let j = i + 1; j < list.length && j <= i + 3; j++) {
        const next = await load(new URL(list[j], location.href).href).catch(() => null);
        if (next && next.segs.length) return next;
      }
      return null;
    }).catch(() => null);
  }

  // Site-wide UI that survives an article swap; everything else in <body> is
  // either the article itself or a widget bound to it.
  const KEEP_ON_SWAP = [
    'script', 'style', 'link', 'template', 'noscript',
    '.mmd-controls', '.mmd-lang-toggle', '.mmd-nowplaying',
    '#search-fab', '#search-overlay', '#bigcat-hub-btn', '#bigcat-index-btn', '.lb-overlay',
    // notes.js's selection bubble is page-independent; it re-binds to the new
    // article on the 'bigcat:article-swap' event below.
    '#note-bubble',
  ].join(',');

  // Show the next article in place of this one, without navigating: a real
  // navigation would stop the audio, and the new page could not start sound
  // again without a tap (iOS), least of all with the screen locked.
  function swapArticle(next) {
    const doc = next.doc;
    if (!doc || !doc.body) return false;
    const body = document.body;
    // Out: the current article and the widgets bound to it (comments,
    // subscribe, engage, read/notes buttons, download bar).
    Array.from(body.children).forEach((el) => { if (!el.matches(KEEP_ON_SWAP)) el.remove(); });
    // In: the next article's body, minus its scripts — the shared ones are
    // already running here and must not start a second time.
    const frag = document.createDocumentFragment();
    Array.from(doc.body.childNodes).forEach((n) => {
      if (n.nodeType === 1 && n.tagName === 'SCRIPT') return;
      frag.appendChild(document.importNode(n, true));
    });
    body.insertBefore(frag, body.firstChild);
    body.className = (doc.body.className + ' mmd-tts-on').trim();
    const bs = doc.body.getAttribute('style');
    if (bs) body.setAttribute('style', bs); else body.removeAttribute('style');
    // Its stylesheets replace the previous article's.
    pageStyles.forEach((el) => el.remove());
    pageStyles = Array.from(doc.head.querySelectorAll('style, link[rel="stylesheet"]')).map((el) => {
      const c = document.importNode(el, true);
      document.head.appendChild(c);
      return c;
    });
    document.title = doc.title;
    try { history.replaceState(null, '', next.url); } catch (e) {}
    window.scrollTo(0, 0);
    // Let page-independent widgets (notes.js) re-attach to the new article.
    try { window.dispatchEvent(new CustomEvent('bigcat:article-swap', { detail: { url: next.url } })); } catch (e) {}
    return true;
  }

  // ---------- Lock screen / notification controls ----------
  function articleTitle() {
    if (tts.remote) return tts.remote.title;
    const h1 = document.querySelector('h1');
    return ((h1 && h1.textContent) || document.title || '').replace(/\s+/g, ' ').trim();
  }

  let _msWired = false;
  function updateMediaSession() {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    if (!_msWired) {
      _msWired = true;
      const on = (action, fn) => { try { ms.setActionHandler(action, fn); } catch (e) {} };
      on('play', () => tts.play());
      on('pause', () => tts.pause());
      on('stop', () => tts.stop());
      on('previoustrack', () => tts.prev());
      on('nexttrack', () => tts.next());
      on('seekbackward', (d) => tts.skip(-((d && d.seekOffset) || 10)));
      on('seekforward', (d) => tts.skip((d && d.seekOffset) || 10));
      on('seekto', (d) => {
        const dur = durationOf(tts.audio);
        if (dur && d && isFinite(d.seekTime)) tts.seekTo(d.seekTime / dur);
      });
    }
    if (!tts.playing) {
      ms.metadata = null;
      ms.playbackState = 'none';
      return;
    }
    const seg = tts.segments[tts.idx];
    try {
      ms.metadata = new MediaMetadata({
        title: articleTitle(),
        artist: seg ? segLabel(seg) : '',
        album: 'BigCat · ' + (repoSlugOf(location.pathname) || 'hub'),
      });
    } catch (e) {}
    ms.playbackState = tts.paused ? 'paused' : 'playing';
  }

  function updatePositionState(audio) {
    if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
    const dur = durationOf(audio);
    if (!dur) return;
    try {
      navigator.mediaSession.setPositionState({
        duration: dur,
        playbackRate: audio.playbackRate || 1,
        position: Math.max(0, Math.min(dur, audio.currentTime || 0)),
      });
    } catch (e) {}
  }

  // While playing a continued article, the page on screen is still the old
  // one: say so, and offer a link that opens the right page at the right spot.
  function updateNowPlaying() {
    let el = document.querySelector('.mmd-nowplaying');
    if (!tts.remote || !tts.playing) { if (el) el.remove(); return; }
    if (!el) {
      el = document.createElement('a');
      el.className = 'mmd-nowplaying';
      document.body.appendChild(el);
    }
    el.href = tts.remote.url.split('#')[0] + '#tts-seg=' + Math.max(0, tts.idx);
    el.textContent = (currentLang === 'en' ? 'Now playing: ' : '正在播放下一篇：') + tts.remote.title + ' →';
  }

  // Chunk text at natural boundaries (sentence, then clause) so no piece
  // exceeds `max` chars. Works around iOS Safari's ~200-char utterance
  // truncation and generally reduces stalls on other engines too.
  function chunkForSpeech(text, max) {
    const out = [];
    // Split on sentence enders first (keep punctuation with the previous piece)
    const sentences = text.split(/(?<=[。！？!?\.])\s*/).filter(Boolean);
    let buf = '';
    const flush = () => { if (buf) { out.push(buf); buf = ''; } };
    for (const s of sentences) {
      if (s.length <= max) {
        if ((buf + s).length <= max) buf += s;
        else { flush(); buf = s; }
      } else {
        flush();
        // Sentence too long — split further on commas / semi-colons
        const parts = s.split(/(?<=[，,;；：:])\s*/).filter(Boolean);
        let sub = '';
        for (const p of parts) {
          if (p.length > max) {
            // Hard-cap: slice at max
            if (sub) { out.push(sub); sub = ''; }
            for (let i = 0; i < p.length; i += max) out.push(p.slice(i, i + max));
          } else if ((sub + p).length <= max) {
            sub += p;
          } else {
            out.push(sub);
            sub = p;
          }
        }
        if (sub) out.push(sub);
      }
    }
    flush();
    return out;
  }

  // True when an element's glyphs are painted by its own background
  // (gradient headings: background-clip:text + transparent text fill).
  // Overriding `background` on these makes the text vanish.
  function usesTextClip(el) {
    try {
      const cs = getComputedStyle(el);
      const clip = cs.webkitBackgroundClip || cs.backgroundClip;
      if (clip && clip.includes('text')) return true;
      const fill = cs.webkitTextFillColor;
      return !!fill && (fill === 'transparent' || fill === 'rgba(0, 0, 0, 0)');
    } catch (e) {
      return false;
    }
  }

  function pickVoice(lang) {
    const voices = speechSynthesis.getVoices();
    if (!voices.length) return null;
    const prefix = lang.slice(0, 2).toLowerCase();
    const preferred = {
      zh: ['Tingting', 'Sinji', 'Meijia', 'Mei-Jia', 'Microsoft Xiaoxiao', 'Google 普通话', 'Yaoyao'],
      en: ['Samantha', 'Karen', 'Daniel', 'Microsoft Aria', 'Google US English', 'Alex'],
    }[prefix] || [];
    for (const name of preferred) {
      const v = voices.find((x) => x.name && x.name.includes(name));
      if (v) return v;
    }
    return voices.find((v) => v.lang && v.lang.toLowerCase().startsWith(prefix)) || null;
  }

  function rebuildSegments() {
    const visible = (el) => {
      if (el.closest('.mmd-controls')) return false;
      if (el.closest('nav')) return false;
      if (!el.textContent.trim()) return false;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return false;
      // getComputedStyle only reports the element's own style, so a heading
      // inside a display:none ancestor still says display:block. Sites with
      // toggled panels (cs-papers' 科普版/精读版) would otherwise offer both
      // copies at once. getClientRects() is empty for anything not rendered.
      if (!el.getClientRects().length) return false;
      return true;
    };
    // Prefer per-group baked audio. Split-mode pages use simple `data-tts`
    // (one lang per page); legacy/embedded pages use `data-tts-zh` / `data-tts-en`.
    const ttsAttr = splitMode ? 'data-tts' : `data-tts-${currentLang}`;
    const tagged = document.querySelectorAll(`[${ttsAttr}]`);
    if (tagged.length > 0) {
      tts.segments = Array.from(tagged).filter(visible);
    } else {
      // Fallback for un-baked pages: read headings + paragraphs + leaf content
      // divs (summary/details, per-card section wrappers, prompt boxes, etc.).
      // A "leaf" div has no block-level children — its text is its own content
      // rather than aggregated from inner blocks.
      const BLOCK_TAGS = new Set(['DIV','P','H1','H2','H3','H4','H5','H6','UL','OL','LI','SECTION','ARTICLE','TABLE','TR','TD','TH','PRE','BLOCKQUOTE']);
      const isLeafDiv = (el) => {
        for (const c of el.children) if (BLOCK_TAGS.has(c.tagName)) return false;
        return true;
      };
      // A div with block children may ALSO carry bare direct text (e.g.
      // <div class="tryit"><div class="label">THIS WEEK</div>bare instruction
      // text<br/>思考：...</div>). That bare text isn't covered by any child
      // element, so we must still include the outer div. Check for any non-
      // whitespace text node child.
      const hasDirectText = (el) => {
        for (const n of el.childNodes) {
          if (n.nodeType === 3 && n.nodeValue.trim()) return true;
        }
        return false;
      };
      const nodes = document.querySelectorAll('h1, h2, h3, h4, p, li, summary, div, span, blockquote');
      tts.segments = Array.from(nodes).filter((el) => {
        if (!visible(el)) return false;
        // Same wrapper rule as DIV: a blockquote holding <p> children is
        // narrated through those children; one holding bare text is a leaf.
        if ((el.tagName === 'DIV' || el.tagName === 'BLOCKQUOTE') && !isLeafDiv(el) && !hasDirectText(el)) return false;
        // Spans are only useful when they're direct children of a non-leaf
        // div (e.g. <div class="sec"><span class="label">[Header]</span>
        // <p>...</p></div>) — the label text isn't inside the <p> so nothing
        // else would capture it. Otherwise the parent (leaf div / p / h*)
        // already narrates the span's text.
        if (el.tagName === 'SPAN') {
          const p = el.parentElement;
          if (!p || p.tagName !== 'DIV' || isLeafDiv(p)) return false;
          if (!el.textContent.trim()) return false;
        }
        return true;
      });
    }
    updateProgress();
  }

  // Which segment an in-page link target belongs to. Baked pages put one clip
  // on each heading and it narrates the whole section under it, so a target
  // in the body belongs to the LAST segment at or before it — not the next
  // one. A target that wraps segments (<section id=…>) starts at the first.
  function segIndexFor(target) {
    const segs = tts.segments;
    let at = -1;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (!isEl(s)) return -1;
      if (target.contains(s) && s !== target) return i;
      if (s === target || s.contains(target) ||
          (s.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING)) at = i;
      else break;
    }
    return at < 0 && segs.length ? 0 : at;
  }

  function followInPageJump(hash) {
    if (!hash || hash === '#' || /tts-seg=/.test(hash)) return;
    let id;
    try { id = decodeURIComponent(hash.slice(1)); } catch (e) { return; }
    const target = document.getElementById(id) || document.getElementsByName(id)[0];
    if (!target || target.closest('.mmd-controls')) return;
    tts.jumpTo(segIndexFor(target));
  }

  function wireInPageJumps() {
    // A new hash (link click, or Back/Forward between two of them).
    window.addEventListener('hashchange', () => followInPageJump(location.hash));
    // The same hash clicked again fires no hashchange, but the browser still
    // scrolls there: e.g. ① → payoff, read on, then ① again.
    document.addEventListener('click', (e) => {
      if (e.defaultPrevented || !e.target.closest) return;
      const a = e.target.closest('a[href*="#"]');
      if (!a || a.closest('.mmd-controls')) return;
      if (a.pathname !== location.pathname || a.search !== location.search) return;
      if (a.hash === location.hash) followInPageJump(a.hash);
    });
  }

  // ---------- UI ----------
  function injectStyles() {
    const css = `
body{padding-bottom:96px!important}
body.mmd-tts-on #search-fab{bottom:78px!important}
.mmd-controls{position:fixed;bottom:18px;right:18px;background:rgba(255,255,255,0.98);border-radius:28px;box-shadow:0 6px 24px rgba(0,0,0,0.15);padding:6px;display:flex;align-items:center;gap:2px;z-index:9999;font-family:-apple-system,"Noto Sans SC","Segoe UI",Roboto,sans-serif;border:1px solid rgba(0,0,0,0.06);user-select:none}
.mmd-controls button{background:transparent;border:none;cursor:pointer;padding:8px 11px;border-radius:18px;color:#2d3436;font-size:14px;font-weight:600;line-height:1;display:flex;align-items:center;justify-content:center;transition:background 0.15s,color 0.15s;min-width:36px;min-height:36px}
.mmd-controls button:hover{background:#f0f0f4}
.mmd-controls button.active{background:#6c5ce7;color:#fff}
.mmd-controls button:disabled{opacity:0.35;cursor:default}
.mmd-controls .sep{width:1px;height:18px;background:rgba(0,0,0,0.1);margin:0 3px}
.mmd-controls .rate{background:transparent;border:none;cursor:pointer;font-size:12px;color:#636e72;padding:6px 10px;border-radius:14px;font-weight:600;font-variant-numeric:tabular-nums;min-width:34px;text-align:center}
.mmd-controls .rate:hover{background:#f0f0f4}
.mmd-controls .progress{font-size:11px;color:#8a93a0;padding:0 6px;min-width:38px;text-align:center;font-variant-numeric:tabular-nums;letter-spacing:0.5px}
.mmd-controls .skip{font-size:11px;font-weight:700;letter-spacing:0;padding:8px 8px;min-width:auto}
.mmd-lang-toggle{position:fixed;top:16px;right:16px;z-index:10000;background:rgba(255,255,255,0.98);border-radius:22px;box-shadow:0 4px 16px rgba(0,0,0,0.12);padding:4px;display:flex;align-items:center;gap:0;font-family:-apple-system,"Noto Sans SC","Segoe UI",Roboto,sans-serif;border:1px solid rgba(0,0,0,0.06);user-select:none}
.mmd-lang-toggle button{background:transparent;border:none;cursor:pointer;font-size:13px;font-weight:700;letter-spacing:0.5px;padding:6px 14px;border-radius:18px;color:#636e72;transition:background 0.15s,color 0.15s;line-height:1;min-width:38px}
.mmd-lang-toggle button.active{background:#6c5ce7;color:#fff}
.mmd-lang-toggle button:not(.active):hover{background:#f0f0f4;color:#2d3436}
.mmd-controls .seek-wrap{display:flex;align-items:center;gap:6px;padding:0 4px;min-width:140px}
.mmd-controls .seek-bar{flex:1;height:18px;cursor:pointer;position:relative;display:flex;align-items:center;touch-action:none}
.mmd-controls .seek-bar.disabled{cursor:not-allowed;opacity:0.4}
.mmd-controls .seek-track{position:absolute;left:0;right:0;top:50%;height:4px;margin-top:-2px;background:rgba(0,0,0,0.12);border-radius:2px}
.mmd-controls .seek-fill{position:absolute;left:0;top:50%;height:4px;margin-top:-2px;background:#6c5ce7;border-radius:2px;width:0%;pointer-events:none}
.mmd-controls .seek-knob{position:absolute;top:50%;width:12px;height:12px;border-radius:50%;background:#6c5ce7;transform:translate(-50%,-50%);box-shadow:0 1px 3px rgba(0,0,0,0.25);left:0;opacity:0;transition:opacity 0.15s;pointer-events:none}
.mmd-controls .seek-bar:hover .seek-knob,.mmd-controls .seek-bar.scrubbing .seek-knob{opacity:1}
.mmd-controls .seek-time{font-size:11px;color:#8a93a0;font-variant-numeric:tabular-nums;min-width:36px;text-align:right}
.tts-active{background:rgba(108,92,231,0.10)!important;box-shadow:0 0 0 2px rgba(108,92,231,0.35),0 0 0 6px rgba(108,92,231,0.08);border-radius:6px;transition:background 0.2s,box-shadow 0.2s;scroll-margin-top:80px;scroll-margin-bottom:120px}
/* Ring-only highlight for gradient-clipped text: no background override,
   so the glyphs (which the gradient paints) stay visible. */
.tts-active-ring{box-shadow:0 0 0 2px rgba(108,92,231,0.35),0 0 0 6px rgba(108,92,231,0.08);border-radius:6px;transition:box-shadow 0.2s;scroll-margin-top:80px;scroll-margin-bottom:120px}
.mmd-nowplaying{position:fixed;bottom:76px;right:18px;max-width:min(420px,calc(100vw - 36px));z-index:9999;background:#6c5ce7;color:#fff!important;text-decoration:none!important;font:600 13px/1.4 -apple-system,"Noto Sans SC","Segoe UI",Roboto,sans-serif;padding:8px 14px;border-radius:16px;box-shadow:0 4px 16px rgba(0,0,0,0.18);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
@media(max-width:600px){
  .mmd-nowplaying{bottom:62px;right:10px;left:10px;max-width:none;text-align:center}
  .mmd-controls{bottom:10px;right:10px;left:10px;justify-content:center;border-radius:22px;padding:5px}
  .mmd-controls button{min-width:32px;min-height:32px;padding:6px 8px}
  .mmd-controls .progress{display:none}
  .mmd-controls .skip{padding:6px 5px;font-size:10px}
  .mmd-controls .seek-wrap{min-width:0;flex:1}
  .mmd-controls .seek-time{display:none}
  .mmd-lang-toggle{top:10px;right:10px}
  .mmd-lang-toggle button{padding:5px 10px;font-size:12px;min-width:32px}
}
`;
    const s = document.createElement('style');
    s.textContent = css;
    document.head.appendChild(s);
  }

  function injectControls() {
    // Top-right: language toggle (separated from playback controls).
    // Idempotent, same rule as index-button.js: some pages hard-code their own
    // toggle in the HTML (blog-pipeline, the synthesis essays). Injecting a
    // second one stacks two switchers in the same corner — worst on mobile,
    // where this bar sits at top:10px and a hand-written .lang-toggle at
    // top:18px, so they overlap by design.
    let langBar = null;
    if (!document.querySelector('.lang-toggle, .mmd-lang-toggle')) {
      langBar = document.createElement('div');
      langBar.className = 'mmd-lang-toggle';
      langBar.setAttribute('role', 'group');
      langBar.setAttribute('aria-label', 'Language toggle');
      langBar.innerHTML = `
        <button data-action="lang-zh" aria-label="中文">中文</button>
        <button data-action="lang-en" aria-label="English">EN</button>
      `;
      document.body.appendChild(langBar);
    }

    // Bottom-right: playback controls
    const bar = document.createElement('div');
    bar.className = 'mmd-controls';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Audio controls');
    bar.innerHTML = `
      <button data-action="prev" title="上一段 / Previous" aria-label="Previous segment">⏮</button>
      <button class="skip" data-action="back10" title="后退 10 秒 / Back 10s" aria-label="Back 10 seconds">−10</button>
      <button class="play-btn" data-action="play" title="播放 / 暂停" aria-label="Play or pause">▶</button>
      <button class="skip" data-action="fwd10" title="快进 10 秒 / Forward 10s" aria-label="Forward 10 seconds">+10</button>
      <button data-action="next" title="下一段 / Next" aria-label="Next segment">⏭</button>
      <button data-action="stop" title="停止 / Stop" aria-label="Stop">■</button>
      <span class="progress" aria-live="polite">0/0</span>
      <div class="seek-wrap">
        <div class="seek-bar disabled" role="slider" aria-label="Seek within current segment" tabindex="0" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
          <div class="seek-track"></div>
          <div class="seek-fill"></div>
          <div class="seek-knob"></div>
        </div>
        <span class="seek-time">0:00</span>
      </div>
      <span class="sep"></span>
      <button class="rate" data-action="rate" title="语速 / Speed" aria-label="Playback speed">1×</button>
    `;
    document.body.appendChild(bar);
    // TTS bar and the shared search FAB are both bottom-right; flag body so CSS
    // lifts #search-fab above the bar (scoped: only when the bar is present).
    document.body.classList.add('mmd-tts-on');

    if (langBar) langBar.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const targetLang = btn.dataset.action === 'lang-zh' ? 'zh' : 'en';
      if (splitMode) {
        // Navigate to the other-language file if it differs from current
        if (targetLang !== currentLang) window.location.assign(otherLangUrl());
      } else {
        applyLang(targetLang);
      }
    });

    bar.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      switch (btn.dataset.action) {
        case 'play': (tts.playing && !tts.paused) ? tts.pause() : tts.play(); break;
        case 'stop': tts.stop(); break;
        case 'next': tts.next(); break;
        case 'prev': tts.prev(); break;
        case 'back10': tts.skip(-10); break;
        case 'fwd10': tts.skip(10); break;
        case 'rate': {
          const i = RATES.indexOf(tts.rate);
          tts.setRate(RATES[(i + 1) % RATES.length]);
          break;
        }
      }
    });
  }

  function updatePlayButton() {
    const btn = document.querySelector('.mmd-controls .play-btn');
    if (!btn) return;
    btn.textContent = (tts.playing && !tts.paused) ? '⏸' : '▶';
    btn.classList.toggle('active', tts.playing && !tts.paused);
    if ('mediaSession' in navigator && tts.playing) {
      navigator.mediaSession.playbackState = tts.paused ? 'paused' : 'playing';
    }
  }

  function updateProgress() {
    const el = document.querySelector('.mmd-controls .progress');
    if (!el) return;
    const total = tts.segments.length;
    const cur = tts.idx >= 0 ? tts.idx + 1 : 0;
    el.textContent = `${cur}/${total}`;
  }

  function updateLangButton() {
    const zhBtn = document.querySelector('.mmd-lang-toggle [data-action="lang-zh"]');
    const enBtn = document.querySelector('.mmd-lang-toggle [data-action="lang-en"]');
    if (!zhBtn || !enBtn) return;
    zhBtn.classList.toggle('active', currentLang === 'zh');
    enBtn.classList.toggle('active', currentLang === 'en');
  }

  function updateRateLabel() {
    const el = document.querySelector('.mmd-controls .rate');
    if (el) el.textContent = `${tts.rate}×`;
  }

  // ---------- Seek bar ----------
  let isScrubbing = false;

  // Robust duration: audio.duration can be Infinity/NaN for header-less mp3s,
  // so fall back to the end of the seekable range when available.
  function durationOf(audio) {
    if (!audio) return 0;
    const d = audio.duration;
    if (isFinite(d) && d > 0) return d;
    try {
      const sk = audio.seekable;
      if (sk && sk.length) {
        const end = sk.end(sk.length - 1);
        if (isFinite(end) && end > 0) return end;
      }
    } catch (e) {}
    return 0;
  }

  // Force the browser to compute a real duration for streamed/header-less mp3s
  // by seeking far past the end; it clamps and fires durationchange with the
  // true length, after which we restore playback to the start.
  // Playback failures can only be seen on the phone, usually locked, so keep
  // the last few where they can be read back later: open any article with
  // #tts-log in the URL.
  const FAIL_KEY = 'mmd-tts-fails';
  function noteFailure(why, src) {
    try {
      const log = JSON.parse(localStorage.getItem(FAIL_KEY) || '[]');
      log.push({ t: new Date().toISOString(), why, hidden: document.hidden,
        src: src.startsWith('blob:') ? 'blob' : src.split('/').slice(-3).join('/') });
      localStorage.setItem(FAIL_KEY, JSON.stringify(log.slice(-20)));
    } catch (e) {}
  }
  if (location.hash === '#tts-log') {
    let log = '[]';
    try { log = localStorage.getItem(FAIL_KEY) || '[]'; } catch (e) {}
    const lines = JSON.parse(log)
      .map((x) => `${x.t.slice(5, 19)} ${x.hidden ? 'locked' : 'screen on'} ${x.src}: ${x.why}`);
    setTimeout(() => alert('TTS failures:\n' + (lines.join('\n') || '(none)')), 500);
  }

  function primeDuration(audio, isStale) {
    if (audio._priming || (isFinite(audio.duration) && audio.duration > 0)) return;
    audio._priming = true;
    const cleanup = () => {
      audio.removeEventListener('durationchange', onResolve);
      audio.removeEventListener('timeupdate', onResolve);
    };
    const onResolve = () => {
      if (isStale && isStale()) { cleanup(); audio._priming = false; return; }
      if (isFinite(audio.duration) && audio.duration > 0) {
        cleanup();
        try { audio.currentTime = 0; } catch (e) {}
        audio._priming = false;
        setSeekEnabled(true);
        if (!isScrubbing) updateSeek(0, audio.duration);
      }
    };
    audio.addEventListener('durationchange', onResolve);
    audio.addEventListener('timeupdate', onResolve);
    try { audio.currentTime = 1e7; } catch (e) { audio._priming = false; }
  }

  function fmtTime(s) {
    if (!isFinite(s) || s < 0) s = 0;
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, '0')}`;
  }

  function updateSeek(currentTime, duration) {
    const fill = document.querySelector('.mmd-controls .seek-fill');
    const knob = document.querySelector('.mmd-controls .seek-knob');
    const time = document.querySelector('.mmd-controls .seek-time');
    const bar = document.querySelector('.mmd-controls .seek-bar');
    if (!fill) return;
    const pct = duration > 0 ? (currentTime / duration) * 100 : 0;
    fill.style.width = pct + '%';
    if (knob) knob.style.left = pct + '%';
    if (time) time.textContent = duration > 0
      ? `${fmtTime(currentTime)} / ${fmtTime(duration)}`
      : '0:00';
    if (bar) bar.setAttribute('aria-valuenow', String(Math.round(pct)));
  }

  function setSeekEnabled(enabled) {
    const bar = document.querySelector('.mmd-controls .seek-bar');
    if (bar) bar.classList.toggle('disabled', !enabled);
  }

  function wireSeekBar() {
    const bar = document.querySelector('.mmd-controls .seek-bar');
    if (!bar) return;

    // clientX − rect.left (NOT offsetX, which is wrong once the pointer leaves
    // the bar), clamped to [0,1].
    const fractionFromX = (clientX) => {
      const rect = bar.getBoundingClientRect();
      if (!rect.width) return 0;
      return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    };

    const previewAt = (f) => {
      const dur = durationOf(tts.audio);
      if (dur > 0) updateSeek(f * dur, dur);
    };

    // Pointer Events unify mouse / touch / pen; setPointerCapture keeps the
    // drag alive even when the pointer slides outside the (small) bar.
    const onDown = (e) => {
      if (bar.classList.contains('disabled') || !tts.audio) return;
      e.preventDefault();
      isScrubbing = true;
      bar.classList.add('scrubbing');
      try { bar.setPointerCapture(e.pointerId); } catch (err) {}
      previewAt(fractionFromX(e.clientX));
    };
    const onMove = (e) => {
      if (!isScrubbing) return;
      e.preventDefault();
      previewAt(fractionFromX(e.clientX));
    };
    const onUp = (e) => {
      if (!isScrubbing) return;
      e.preventDefault();
      const f = fractionFromX(e.clientX);
      isScrubbing = false;
      bar.classList.remove('scrubbing');
      try { bar.releasePointerCapture(e.pointerId); } catch (err) {}
      tts.seekTo(f);
    };

    bar.addEventListener('pointerdown', onDown);
    bar.addEventListener('pointermove', onMove);
    bar.addEventListener('pointerup', onUp);
    bar.addEventListener('pointercancel', onUp);

    // Keyboard support (arrows = ±5s)
    bar.addEventListener('keydown', (e) => {
      if (!tts.audio || bar.classList.contains('disabled')) return;
      const dur = durationOf(tts.audio);
      if (!dur) return;
      const step = 5;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        tts.audio.currentTime = Math.max(0, tts.audio.currentTime - step);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        tts.audio.currentTime = Math.min(dur, tts.audio.currentTime + step);
      }
    });
  }

  // ---------- Init ----------
  function init() {
    injectStyles();
    injectControls();
    wireSeekBar();
    if (splitMode) {
      // In split mode the page is already the right language; just mark the
      // toggle UI to reflect that and skip attribute-based content swap.
      const zhBtn = document.querySelector('.mmd-lang-toggle [data-action="lang-zh"]');
      const enBtn = document.querySelector('.mmd-lang-toggle [data-action="lang-en"]');
      if (zhBtn && enBtn) {
        zhBtn.classList.toggle('active', currentLang === 'zh');
        enBtn.classList.toggle('active', currentLang === 'en');
      }
    } else {
      applyLang(currentLang);
    }
    updateRateLabel();
    rebuildSegments();
    wireInPageJumps();

    // Opened from the "now playing" link of an auto-continued article: put the
    // cursor on the segment that was playing, so ▶ carries on from there.
    // (Starting sound needs a tap, so it can't resume by itself.)
    const m = /(?:^#|&)tts-seg=(\d+)/.exec(location.hash);
    if (m && tts.segments.length) {
      const i = Math.min(parseInt(m[1], 10), tts.segments.length - 1);
      const seg = tts.segments[i];
      tts.idx = i;
      seg.classList.add(usesTextClip(seg) ? 'tts-active-ring' : 'tts-active');
      seg.scrollIntoView({ block: 'start' });
      updateProgress();
    }
    // Start downloading the first segments (or the resume point's) as soon as
    // the page opens, so ▶ plays at once.
    const from = Math.max(0, tts.idx);
    loader.want(tts.segments.slice(from, from + 2).map(segHash).filter(Boolean)
      .map((h) => audioUrl(currentLang, h)));

    // Pages with toggled panels (cs-papers' 科普版/精读版) swap the [hidden]
    // attribute; the segment list must follow or the bar keeps offering the
    // copy that is no longer on screen.
    const panels = document.querySelectorAll('[hidden], .mode');
    if (panels.length) {
      const obs = new MutationObserver(() => {
        if (tts.playing) return;
        rebuildSegments();
      });
      panels.forEach((el) => obs.observe(el, { attributes: true, attributeFilter: ['hidden', 'style', 'class'] }));
    }
    if ('speechSynthesis' in window && speechSynthesis.getVoices().length === 0) {
      speechSynthesis.addEventListener?.('voiceschanged', () => {}, { once: true });
    }
    window.addEventListener('beforeunload', () => {
      if ('speechSynthesis' in window) speechSynthesis.cancel();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
