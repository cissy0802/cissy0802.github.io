#!/usr/bin/env python3
"""Regenerate index.html (中文) AND index.en.html (English) for the BigCat Learning Hub.

Fetches each repo's latest commit date via the GitHub REST API, then renders BOTH
language versions from a single source of truth (CARDS below carry both desc_zh and
desc_en). Run from repo root:  python3 generate_hub.py

In CI, set GITHUB_TOKEN env var to raise rate limit (5000/hr instead of 60/hr).
"""

import datetime
import json
import os
import re
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

# Matches content files: *-day1.html, *-week1.html, *-book1.html,
# or older date-based pattern *-YYYY-MM-DD.html (mental-models legacy).
CONTENT_RE = re.compile(r'-(day|week|book|topic)\d+\.html$|-\d{4}-\d{2}-\d{2}\.html$')

# (accent_class, emoji, title_zh, subtitle_en, desc_zh, desc_en, repo, section)
CARDS = [
    # 思维 · Thinking
    ("mental", "📚", "思维模型", "Mental Models",
     "决策、认知、系统思维、博弈、概率、心理学——每天 3-4 个模型，构建跨学科心智工具箱。",
     "Decision, cognition, systems thinking, game theory, probability, psychology — 3-4 models per day to build a cross-disciplinary toolkit.",
     "mental-models", "thinking"),
    ("meta", "🧠", "元知识", "Meta Knowledge",
     "神经科学、行为经济学、复杂系统、社会学、管理学、量子物理——跨学科的世界模型工具箱。",
     "Neuroscience, behavioral economics, complex systems, sociology, management, quantum physics — a cross-disciplinary world-model toolkit.",
     "meta-knowledge", "thinking"),
    # 技术 · Tech
    ("super", "⚡", "AI 超级个体实战", "Super Individual",
     "AI 工具栈、Prompt 库、PKM、自动化、Agent——AI 时代个人生产力的战术手册。",
     "AI tool stack, prompt library, PKM, automation, agents — a tactical handbook for personal productivity in the AI era.",
     "super-individual", "tech"),
    ("aiml", "🤖", "AI / ML", "AI & ML",
     "LLM、Agent、RAG、强化学习、多模态、可解释性——深入技术原理，构建 AI 超级个体能力。",
     "LLMs, agents, RAG, reinforcement learning, multimodal, interpretability — deep technical principles to build super-individual AI capabilities.",
     "ai-ml", "tech"),
    ("sysd", "🏗️", "System Design", "System Design",
     "分布式系统、架构 trade-off、真实案例拆解、面试题示范——给资深工程师的 system design 训练。",
     "Distributed systems, architecture trade-offs, real-world case studies, interview demos — system design training for senior engineers.",
     "system-design", "tech"),
    ("papers", "📄", "IT 论文精读", "CS Papers",
     "计算机 / AI 里程碑论文精读——问题、核心思想、方法、影响一次讲透，配自绘示意图，读这页≈读懂论文。",
     "Milestone CS/AI papers, distilled — the problem, key idea, method and impact in one read, with hand-drawn diagrams; read this page instead of the paper.",
     "cs-papers-deepread", "tech"),
    ("csbooks", "📚", "专业书籍精读", "CS Books",
     "计算机 / 软件经典好书逐章精读——一章一页讲透核心概念与关键权衡，读这页≈读懂这一章。",
     "Great CS/software books, chapter by chapter — core concepts and key trade-offs, one chapter per page; read this page instead of the chapter.",
     "chapter-deepread", "tech"),
    ("aidev", "🛠️", "AI-native 转型笔记", "AI-Native Transformation",
     "先进 AI lab 和一线团队自己是怎么变成 AI-native 的——评审、组织、度量、agent 运维、护栏——按类别沉淀、每日修订，以及别的组织能借走什么。",
     "How frontier AI labs and leading teams actually turned AI-native — review, org design, measurement, agent ops, guardrails — kept by category, revised daily, with what other orgs can borrow.",
     "ai-dev-daily", "tech"),
    # 职场 · Career
    ("leadership", "🎯", "领导力实践", "Leadership",
     "1:1、反馈、难对话、招聘、coaching——具体话术与检查表，技术 leader 的处方性 craft。",
     "1:1s, feedback, hard conversations, hiring, coaching — concrete scripts and checklists; prescriptive craft for tech leaders.",
     "leadership", "career"),
    ("sales", "🤝", "销售实战", "Sales",
     "发现需求、建立信任、讲价值、处理异议、成交，以及卖自己——实战话术，配上「为什么有效」的心理学与研究证据。",
     "Discovery, trust, pitching, objections, closing — and selling yourself. Real scripts, with the psychology and evidence behind why they work.",
     "sales", "career"),
    ("writing", "✍️", "写作与表达", "Writing",
     "Zinsser、Orwell、金字塔原理、备忘录、AI 时代写作——超级个体的表达工具箱。",
     "Zinsser, Orwell, Pyramid Principle, memos, writing in the AI era — the super-individual's expression toolkit.",
     "writing", "career"),
    # 生活 · Life
    ("health", "🫀", "健康长寿", "Health & Longevity",
     "循证医学、长寿科学、女性健康、运动营养睡眠——可执行的健康协议，不是养生鸡汤。",
     "Evidence-based medicine, longevity science, women's health, exercise, nutrition, sleep — actionable protocols, not wellness fluff.",
     "health-longevity", "life"),
    ("parenting", "👶", "育儿与教育", "Parenting",
     "循证育儿、儿童脑科学、AI 时代教育——具体话术与场景，妈妈视角。",
     "Evidence-based parenting, child neuroscience, education for the AI era — concrete scripts and scenarios from a mother's perspective.",
     "parenting", "life"),
    ("psych", "🧩", "心理学", "Psychology",
     "人格、依恋、创伤、认知、治疗——理解自己与他人的内在世界。",
     "Personality, attachment, trauma, cognition, therapy — understanding the inner world of yourself and others.",
     "psychology", "life"),
    ("family", "🧺", "一起做", "Doing Together",
     "烹饪、园艺、小实验、手工、自然观察——和孩子一起动手的日常实践，每期分龄三段。",
     "Cooking, gardening, kitchen science, crafts — hands-on family practice with the kids, age-tiered and sibling-friendly.",
     "family-craft", "life"),
    ("finance", "💵", "个人理财", "Personal Finance",
     "现金流、税、保险、买房、退休、股权薪酬——管好守住规划自己的钱，可执行不清谈、不荐股。",
     "Cash flow, tax, insurance, housing, retirement, equity comp — manage, protect and plan your own money; actionable, no stock picks.",
     "personal-finance", "life"),
    # 人文 · Humanities
    ("philosophy", "📜", "哲学经典", "Philosophy",
     "东西方哲学经典，从柏拉图到庄子，从康德到王阳明，跨越时空的思想对话。",
     "Eastern and Western classics, from Plato to Zhuangzi, Kant to Wang Yangming — a dialogue of ideas across time and space.",
     "philosophy", "humanities"),
    ("buddhism", "🪷", "佛经", "Buddhism",
     "经藏智慧，般若、中观、唯识、禅宗、华严、净土，四部经典，闻思修行。",
     "Wisdom from the Tripitaka — Prajna, Madhyamaka, Yogacara, Chan, Huayan, Pure Land — four classics per issue, hearing, reflection, practice.",
     "buddhism", "humanities"),
    ("religions", "🕊️", "世界宗教", "World Religions",
     "犹太教、基督教、伊斯兰、印度教、道教…每期一个传统，讲清历史、分布、信仰体系与信徒实践——中立比较，不传教。",
     "Judaism, Christianity, Islam, Hinduism, Daoism… one tradition per issue — history, distribution, beliefs and practice; neutral and comparative.",
     "world-religions", "humanities"),
    ("art", "🎨", "艺术与审美", "Art & Aesthetics",
     "看画、听乐、读影、赏建筑——怎么看怎么听的感受力训练，东西方兼顾。",
     "How to look at paintings, listen to music, read film, appreciate architecture — training perception, East and West in balance.",
     "art-aesthetics", "humanities"),
    ("bio", "👩‍💼", "人物传记", "Biographies",
     "领导者、科学家、思想家、女性领袖——关键决策、生涯转折、争议与阴面，深度学习一个人。",
     "Leaders, scientists, thinkers, women leaders — key decisions, career turning points, controversies and shadow sides; deep study of one person.",
     "biographies", "humanities"),
    ("book", "📖", "好书推荐", "Book Recommendations",
     "每期 4 本同主题相关好书——思想脉络、阅读顺序、金句与争议，覆盖商业、科学、文学、哲学。",
     "4 thematically linked books per issue — intellectual lineage, reading order, key quotes and controversies; business, science, literature, philosophy.",
     "book-recommendations", "humanities"),
    ("deepread", "📰", "好书精读", "Deep Reading",
     "每天精读一本好书——把它反复在讲的几个核心概念彻底讲透，读完这页≈读完原书。",
     "One book a day, read closely — the few core concepts it keeps circling, made clear; read this page instead of the whole book.",
     "deep-reading", "humanities"),
    ("novel", "📕", "小说精读", "Novels",
     "把故事讲成故事，然后一起想——一部小说一页，全剧透复述、伏笔在行文里回收，再摊开它逼你想的两难。",
     "The story told whole, then the hard questions — one novel per page: a full-spoiler retelling with its foreshadowing paid off in the prose, then the dilemmas it forces on you.",
     "novel-deepread", "humanities"),
    # 探索 · Explore
    ("math", "📐", "数学之美", "Mathematics",
     "概率、微积分、线代、拓扑、信息论——数学之美与跨学科的优雅工具。",
     "Probability, calculus, linear algebra, topology, information theory — the beauty of mathematics and elegant cross-disciplinary tools.",
     "mathematics", "science"),
    ("history", "🏛️", "历史大事件", "History",
     "冷战转折、技术史、商业史、地缘政治——具体事件与反事实思考，Munger 的最佳教材。",
     "Cold War turning points, history of technology, business history, geopolitics — specific events and counterfactual thinking, Munger's favorite textbook.",
     "history", "explore"),
    ("investing", "📈", "投资经典", "Investing",
     "Buffett、Munger、Howard Marks、Klarman、Damodaran——投资决策思维的深度训练。",
     "Buffett, Munger, Howard Marks, Klarman, Damodaran — deep training in investment decision thinking.",
     "investing", "explore"),
    ("civics", "🌍", "政治·法律·地缘", "Civics & Geopolitics",
     "制度、法律、国际关系、地缘——中立、多视角、不站队的世界运作框架。",
     "Institutions, law, international relations, geography of power — how the world is governed and divided, neutral and multi-perspective.",
     "civics-geopolitics", "explore"),
    ("neuro", "🧠", "神经科学", "Neuroscience",
     "脑作为物理+计算系统的机制层——认知与意识优先，AI 对读贯穿每一期。",
     "The brain as a physical & computational system — cognition and consciousness first, with an AI cross-read running through every topic.",
     "neuroscience", "science"),
    ("physics", "⚛️", "物理", "Physics",
     "从经典力学到量子到涌现——物理世界怎么运作的连贯机制主线，直觉优先，每期挂一条 AI/复杂系统对读线。",
     "From classical mechanics to the quantum to emergence — how the physical world works, one deep mechanistic path; intuition first, with an AI / complex-systems cross-read each issue.",
     "physics", "science"),
    ("complexity", "🌀", "复杂性科学", "Complexity Science",
     "涌现、混沌、自组织临界、网络、幂律、韧性——局部规则怎么长出整体行为、为什么预测不了、以及能拿它怎么办。",
     "Emergence, chaos, self-organized criticality, networks, power laws, resilience — how local rules grow into global behavior, why it resists prediction, and what to do about it.",
     "complexity-science", "science"),
    ("evolution", "🧬", "进化生物学", "Evolutionary Biology",
     "自然选择的逻辑、演化博弈、生命史、行为与心智的演化——机制与证据，从分子到心智，破除「进化=进步」迷思。",
     "The logic of natural selection, evolutionary games, the history of life, the evolution of behavior and mind — mechanism and evidence from molecules to minds, minus the “evolution = progress” myth.",
     "evolutionary-biology", "science"),
    ("socanthro", "🏺", "社会学与人类学", "Sociology & Anthropology",
     "分层、网络、仪式、亲属、消费、运动——群体与文化如何塑造人，经典理论 + 田野民族志 + 当代映照，学理化多视角。",
     "Stratification, networks, ritual, kinship, consumption, movements — how groups and culture shape us; classic theory, ethnography and contemporary echoes, scholarly and multi-perspective.",
     "sociology-anthropology", "explore"),
    ("linguistics", "🔤", "语言学", "Linguistics",
     "声音、结构、意义、习得、变化——语言这台机器怎么运转、孩子怎么从零破解它，以及人和机器处理语言到底像不像。",
     "Sound, structure, meaning, acquisition, change — how the machinery of language runs, how a child cracks it from scratch, and how far machine language processing really resembles ours.",
     "linguistics", "explore"),
    ("blogs", "🖋️", "博客精读", "Blog Deep-Read",
     "一期提纯一个头脑——他十年没放下的问题、只有他给得出的答案、他怎么想问题、他哪里可能错了。",
     "One mind per issue, distilled — the question a blogger hasn't let go of in ten years, the answers only they give, how they think, and where they may be wrong.",
     "blog-deepread", "explore"),
    ("talks", "🎤", "演讲精读", "Talk Deep-Read",
     "一场演讲是一个想法的入口：讲透演讲，挖出台上没装下的研究，再追这个想法后来站住了、被推翻，还是被传歪了。",
     "A talk is a doorway to one idea: explain the talk, dig up the research it left out, then follow what became of the idea — held up, overturned, or garbled in the retelling.",
     "talk-deepread", "explore"),
    ("nobel", "🏅", "诺奖精读", "Nobel Prizes, Explained",
     "一期讲透一个诺贝尔奖：发现了什么、为什么是突破、对普通人意味着什么，再连到 AI、复杂性与哲学。",
     "One Nobel Prize per issue: what was found, why it was a breakthrough, what it means for the rest of us — then on to AI, complexity and philosophy.",
     "nobel-prizes", "science"),
    ("podcasts", "🎧", "播客精读", "Podcast Deep-Read",
     "一期聊透一场长播客：挑出真正有论证的几条主线讲完，拿证据核对嘉宾最要紧的说法，再连到 AI、复杂性与哲学。",
     "One long podcast episode per issue: the few threads that actually carry an argument, the guests' biggest claims checked against the evidence, then on to AI, complexity and philosophy.",
     "podcast-deepread", "explore"),
]

# BigCat's Thinking Hub —— 互动型思想实验，链到自建静态站(非每日内容仓库，故无 commit 日期)。
# (accent_class, emoji, title_zh, subtitle_en, desc_zh, desc_en, href, badge_zh, badge_en)
THINKING_CARDS = [
    ("thinker", "⚖️", "思想家圆桌辩论", "Thinker Roundtable",
     "古今中外 150+ 位思想家就一个问题数轮辩论，立场表态、古文白话，最后 Claude / GPT / Gemini 三家 AI 收尾。",
     "150+ thinkers across eras and traditions debate one question over several rounds — taking sides, classical texts glossed in plain language, closed by a three-way Claude / GPT / Gemini AI panel.",
     "/thinker-arena/", "圆桌", "Roundtable"),
]

# Deep Research —— 多 agent 调研 + 对抗式核查的研究报告站(独立静态站,非每日 routine)。
# Tuple shape identical to THINKING_CARDS.
RESEARCH_CARDS = [
    ("research", "🔬", "深度研究", "Deep Research",
     "多 agent 调研 + 对抗式事实核查的研究报告——每篇易读版 + 深入版。",
     "Multi-agent research with adversarial fact-checking — plain and deep editions.",
     "/deep-research/", "研究", "Research"),
]

# 跨站合成 —— 把已发布的存量连成网络的季度长文(手写,非每日 routine,故用徽章而非日期)。
# Tuple shape identical to THINKING_CARDS. 整个站一张卡,加新文章不用动这里。
SYNTHESIS_CARDS = [
    ("synthesis", "🔗", "跨站合成", "Cross-Site Synthesis",
     "同一个概念在几个站里为什么是同一件事,以及从哪里开始不是了——每一节都深链回源页。",
     "Why one concept is the same thing across several sites, and where it stops being the same — every section links back to its source page.",
     "/synthesis/", "合成", "Synthesis"),
]

CSS_VARS = {
    "mental":     ("#00d4ff", "#0096c7"),
    "aiml":       ("#ff6ec4", "#7b61ff"),
    "meta":       ("#52b788", "linear-gradient(90deg,#e85a4f,#f7a072,#52b788,#3a86ff)"),
    "book":       ("#a87a3e", "#6b4423"),
    "deepread":   ("#3f8b7f", "#2f5d57"),
    "novel":      ("#c88cf0", "#f0a868"),
    "blogs":      ("#6ea8fe", "#5eead4"),
    "talks":      ("#5ee6a8", "#e8d46b"),
    "nobel":      ("#e8c26a", "#d9825b"),
    "aidev":      ("#4fd1c5", "#63b3ed"),
    "podcasts":   ("#ff8a65", "#d96ba8"),
    "csbooks":    ("#4a90b0", "#2f6480"),
    "sysd":       ("#64c8ff", "#5eead4"),
    "papers":     ("#f0b429", "#e8794b"),
    "health":     ("#3aa17e", "#0d6e6e"),
    "history":    ("#a35d2b", "#5a3a1e"),
    "parenting":  ("#e07a9b", "#c45a8e"),
    "writing":    ("#e8e4d8", "#a8a294"),
    "bio":        ("#d4af37", "#f4e3a1"),
    "philosophy": ("#a29bfe", "#6c5ce7"),
    "buddhism":   ("#b8956a", "#8a6d3b"),
    "religions":  ("#8a93c8", "#565f9c"),
    "investing":  ("#b8893a", "#7a5c1f"),
    "finance":    ("#0f766e", "#0b5850"),
    "super":      ("#ff6ec4", "linear-gradient(90deg,#ff6ec4,#7b61ff,#00d4ff)"),
    "leadership": ("#a8702d", "#5c3a18"),
    "sales":      ("#1f7a5c", "#123f30"),
    "psych":      ("#a85aa8", "#7a3e8c"),
    "math":       ("#3a6088", "#1e3a5f"),
    "art":        ("#e76f51", "#9b2d30"),
    "civics":     ("#6ea8d8", "#1f3a5f"),
    "neuro":      ("#a78bfa", "#e879f9"),
    "physics":    ("#5b9bff", "#2f6df6"),
    "complexity": ("#e0895e", "#a693cd"),
    "evolution":  ("#4a9d5f", "#1e5a34"),
    "socanthro":  ("#b06a4a", "#7c3a2d"),
    "linguistics":("#9dbf46", "#5a7526"),
    "family":     ("#ffd166", "#e8743b"),
    "thinker":    ("#a29bfe", "linear-gradient(90deg,#a29bfe,#7b61ff,#ff6ec4)"),
    "research":   ("#4cc9f0", "linear-gradient(90deg,#4cc9f0,#7b61ff)"),
    "synthesis":  ("#7b61ff", "linear-gradient(90deg,#00d4ff,#7b61ff,#ff6ec4)"),
}

SITE_ORIGIN = "https://hub.cissychen.com"
FAVICON = ("data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 "
           "viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>🐱</text></svg>")

# Per-language chrome strings.
I18N = {
    "zh": {
        "html_lang": "zh-CN",
        "fname": "index.zh.html",
        "desc": "30 个主题站的 AI 驱动第二大脑：思维模型、哲学、神经科学、AI 与系统设计、健康长寿、育儿、投资、艺术、历史——每日自动更新，中英双语 + TTS 朗读。",
        "tagline": "每日学习 · 跨界思考 · 超级个体",
        "search_prompt": '🔍 按 <kbd>/</kbd> 或点击右下角搜索全站',
        "toggle": '<a href="index.zh.html" class="active">中文</a>\n  <a href="index.en.html">EN</a>',
        "notes_link": '<div class="top-links"><a class="notes-link" href="notes.html">📝 我的笔记</a><a class="notes-link quiz-link" href="quiz.html">🧠 随机 10 题</a></div>',
        "blog": '<a href="blog-pipeline.html">🛠 这个 Hub 是怎么搭的</a>',
        "about": '关于作者：BigCat，Staff 技术 / AI 工程师',
        "copyright": '© 2026 BigCat（Cissy Chen）· 保留所有权利 All Rights Reserved',
    },
    "en": {
        "html_lang": "en",
        "fname": "index.en.html",
        "desc": "An AI-driven second brain of 30 topic sites — mental models, philosophy, neuroscience, AI & system design, health, parenting, investing, art, history — updated daily, bilingual with TTS.",
        "tagline": "Daily learning · Cross-domain thinking · Super-individual",
        "search_prompt": '🔍 Press <kbd>/</kbd> or click the search button (bottom right) to search the whole site',
        "toggle": '<a href="index.zh.html">中文</a>\n  <a href="index.en.html" class="active">EN</a>',
        "notes_link": '<div class="top-links"><a class="notes-link" href="notes.en.html">📝 My Notes</a><a class="notes-link quiz-link" href="quiz.en.html">🧠 Random 10</a></div>',
        "blog": '<a href="blog-pipeline.en.html">🛠 how this hub is built</a>',
        "about": 'About the builder: BigCat, staff tech / AI engineer',
        "copyright": '© 2026 BigCat (Cissy Chen) · All Rights Reserved',
    },
}


def gh_get(url: str):
    req = urllib.request.Request(url, headers={
        "Accept": "application/vnd.github+json",
        "User-Agent": "bigcat-hub-generator",
    })
    token = os.environ.get("GITHUB_TOKEN")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode())


# Dynamic cap: TOPICS.md is the single source of truth. A routine is "已完结 / Completed"
# once its published pages cover its TOPICS.md roadmap — no static cap numbers to keep
# in sync. Add new TOPICS (e.g. back-fed from deep-research) and the badge automatically
# un-marks; the routine reopens. Mirrors the verify-routine-caps task.
#
# "Published" is read from the repo's file listing, NOT from "Add #N" commit messages:
# a hand-made commit (leadership Day 73) or a burst of backfill commits pushing the last
# "Add #N" out of the 50-commit window both silently dropped the badge before.
PAGE_RE = re.compile(r"^(.+)-[a-z]+(\d+)\.html$")  # {slug}-{kind}{N}.html, zh pages only


def _raw_topics(repo: str):
    try:
        req = urllib.request.Request(
            f"https://raw.githubusercontent.com/cissy0802/{repo}/main/TOPICS.md",
            headers={"User-Agent": "bigcat-hub-generator"})
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.read().decode("utf-8", "replace")
    except (urllib.error.URLError, urllib.error.HTTPError):
        return None


def roadmap_done(repo: str) -> bool:
    """True when every planned item in TOPICS.md has a published page. Two roadmap shapes:
    numbered ("- Day 51: …" → highest published N must reach the highest planned N) and
    curated slug lists ("(slug: `x`)" → every slug must have an x-<kind>N.html page).
    A repo with neither (or no TOPICS.md) is never marked done."""
    text = _raw_topics(repo)
    if not text:
        return False
    try:
        tree = gh_get(f"https://api.github.com/repos/cissy0802/{repo}/git/trees/main")
    except (urllib.error.URLError, urllib.error.HTTPError) as e:
        print(f"  WARN {repo}: file listing failed ({e}) — 已完结 badge dropped this run")
        return False
    pages = [m.groups() for t in tree.get("tree", [])
             if not t["path"].endswith(".en.html") and (m := PAGE_RE.match(t["path"]))]
    # only line-leading list items (matches the verify-caps regex) — avoids inline
    # prose mentions like "已在 Day 4/22 覆盖" inflating the max.
    nums = [int(m) for m in re.findall(r"(?im)^[-*#]*\s*(?:day|week|issue|topic)\s*(\d+)", text)]
    if nums:
        return max((int(n) for _, n in pages), default=0) >= max(nums)
    slugs = re.findall(r"slug: `([^`]+)`", text)
    published = {slug for slug, _ in pages}
    return bool(slugs) and all(s in published for s in slugs)


def latest_commit_date(repo: str):
    """Return (date, is_done). date = YYYY-MM-DD of the latest commit that added a
    content file (matches CONTENT_RE). is_done = roadmap_done(repo). Falls back to newest commit date."""
    try:
        commits = gh_get(f"https://api.github.com/repos/cissy0802/{repo}/commits?per_page=50")
    except (urllib.error.URLError, urllib.error.HTTPError) as e:
        print(f"  WARN {repo}: {e}")
        return "", False
    if not commits:
        return "", False
    done = roadmap_done(repo)
    # date: latest commit that ADDED a content file.
    # Fast path (0 extra calls): publish.sh stamps every content commit as "Add #N: …",
    # so the newest message matching that IS the newest content-add commit. The old
    # per-commit detail loop (1 API call per commit, worst case 50/repo) made a full
    # regeneration take 10+ minutes; it survives below only as a capped fallback for
    # repos that never used the "Add #N" message format (legacy date-based repos).
    for c in commits:
        if re.match(r"Add #\d+", c["commit"]["message"]):
            return c["commit"]["committer"]["date"][:10], done
    for c in commits[:15]:  # fallback, capped: don't re-create the 50-call worst case
        try:
            detail = gh_get(f"https://api.github.com/repos/cissy0802/{repo}/commits/{c['sha']}")
        except (urllib.error.URLError, urllib.error.HTTPError):
            continue
        for f in detail.get("files", []):
            if f.get("status") == "added" and CONTENT_RE.search(f.get("filename", "")):
                return c["commit"]["committer"]["date"][:10], done
    return commits[0]["commit"]["committer"]["date"][:10], done


# A card whose accent_class has no CSS_VARS entry renders with NO coloured left
# stripe: the base rule is `background:var(--accent)`, and with --accent never
# defined that declaration is invalid at computed-value time, so the 4px bar is
# simply invisible. Nothing errors, nothing warns — the card just looks slightly
# plain, which is why it has now been missed twice (mental-models early on, then
# linguistics). Fail the build instead.
def check_accents() -> None:
    used = [c[0] for c in CARDS + THINKING_CARDS + RESEARCH_CARDS + SYNTHESIS_CARDS]
    missing = sorted({k for k in used if k not in CSS_VARS})
    if missing:
        raise SystemExit(
            "generate_hub: CSS_VARS has no colour pair for accent class "
            + ", ".join(repr(k) for k in missing)
            + " — add one, or that card ships with no coloured left stripe.")


def card_css() -> str:
    lines = []
    for key, (accent, grad) in CSS_VARS.items():
        bg = grad if grad.startswith("linear-gradient") else f"linear-gradient(90deg,{accent},{grad})"
        lines.append(f".card.{key}{{--accent:{accent}}}")
        lines.append(f".card.{key}::before{{background:{bg}}}")
    return "\n".join(lines)


def _amp(s: str) -> str:
    return s.replace("&", "&amp;")


def card_html(c, meta, lang: str) -> str:
    accent_class, emoji, title_zh, subtitle_en, desc_zh, desc_en, repo, _section = c
    date_str, done = meta
    base = f"/{repo}/"
    if lang == "zh":
        href = base
        title_row = f'<span class="title">{title_zh}</span><span class="subtitle-en">{_amp(subtitle_en)}</span>'
        desc = desc_zh
    else:
        href = base + "index.en.html"
        title_row = f'<span class="title">{_amp(subtitle_en)}</span>'
        desc = desc_en
    return f"""  <a class="card {accent_class}" href="{href}">
    <span class="emoji">{emoji}</span>
    <div class="body">
      <div class="title-row">{title_row}</div>
      <div class="desc">{desc}</div>
    </div>
    <div class="meta">
      {'<span class="updated" style="color:#3fb955;font-weight:600" title="收口完结">✓ ' + ('已完结' if lang == 'zh' else 'Completed') + '</span>' if done else f'<span class="updated">{date_str or "—"}</span>'}
    </div>
  </a>"""


def thinking_card_html(c, lang: str) -> str:
    accent_class, emoji, title_zh, subtitle_en, desc_zh, desc_en, href, badge_zh, badge_en = c
    if lang == "zh":
        title_row = f'<span class="title">{title_zh}</span><span class="subtitle-en">{_amp(subtitle_en)}</span>'
        desc, badge = desc_zh, badge_zh
    else:
        title_row = f'<span class="title">{_amp(subtitle_en)}</span>'
        desc, badge = desc_en, badge_en
        # English page lives at index.en.html (same split-file convention as the
        # other sites); zh stays at the bare dir (index.html).
        href = href + "index.en.html"
    return f"""  <a class="card {accent_class}" href="{href}">
    <span class="emoji">{emoji}</span>
    <div class="body">
      <div class="title-row">{title_row}</div>
      <div class="desc">{desc}</div>
    </div>
    <div class="meta">
      <span class="updated">{badge}</span>
    </div>
  </a>"""


def section(label_en: str, label_zh: str, cards_html: list[str], lang: str) -> str:
    body = "\n\n".join(cards_html)
    label = f"{label_zh} · {label_en}" if lang == "zh" else label_en
    return f'  <div class="section-label">// {label}</div>\n\n{body}'


def group_label(label_zh: str, label_en: str, lang: str) -> str:
    label = f"{label_zh} · {label_en}" if lang == "zh" else label_en
    return f'  <div class="group-label">{label}</div>'


def render_page(lang: str, grid: str, today: str) -> str:
    t = I18N[lang]
    return f"""<!DOCTYPE html>
<html lang="{t['html_lang']}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>BigCat's Learning Hub</title>
<meta name="description" content="{t['desc']}">
<link rel="canonical" href="{SITE_ORIGIN}/{t['fname']}">
<link rel="alternate" hreflang="zh" href="{SITE_ORIGIN}/index.zh.html">
<link rel="alternate" hreflang="en" href="{SITE_ORIGIN}/index.en.html">
<link rel="alternate" hreflang="x-default" href="{SITE_ORIGIN}/index.en.html">
<meta property="og:type" content="website">
<meta property="og:site_name" content="BigCat's Learning Hub">
<meta property="og:title" content="BigCat's Learning Hub">
<meta property="og:description" content="{t['desc']}">
<meta property="og:url" content="{SITE_ORIGIN}/{t['fname']}">
<link rel="icon" href="{FAVICON}">
<link rel="manifest" href="/manifest.webmanifest">
<meta name="theme-color" content="#1a1a2e">
<link rel="apple-touch-icon" href="/icons/icon-192.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<script defer src="/offline.js"></script>
<script defer src="/reads.js"></script>
<script defer src="/scroll-memory.js"></script>
<script defer src="/reflections-badge.js"></script>
<style>
*{{margin:0;padding:0;box-sizing:border-box}}
body{{font-family:-apple-system,"SF Pro Display","Noto Serif SC","Songti SC",sans-serif;background:linear-gradient(135deg,#1a1a2e 0%,#16213e 50%,#0a0e1a 100%);color:#e4e6eb;line-height:1.7;min-height:100vh}}
.container{{max-width:980px;margin:0 auto;padding:48px 24px 80px}}
header{{text-align:center;padding:48px 0 48px}}
header h1{{font-size:2.6rem;font-weight:800;background:linear-gradient(135deg,#00d4ff 0%,#7b61ff 50%,#ff6ec4 100%);-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text;letter-spacing:2px;margin-bottom:12px}}
header .tagline{{font-size:1.1rem;color:#a0a8c0;font-weight:300;letter-spacing:1px}}
header .subtitle{{font-size:0.85rem;color:#7b61ff;margin-top:8px;font-family:"SF Mono",Menlo,monospace}}
.lang-toggle{{position:fixed;top:18px;right:18px;background:rgba(255,255,255,0.06);backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,0.1);border-radius:18px;padding:5px;display:flex;gap:0;z-index:100;font-family:"SF Mono",Menlo,monospace;font-size:0.78rem}}
.lang-toggle a{{padding:5px 12px;border-radius:14px;color:#a0a8c0;text-decoration:none;transition:all 0.15s}}
.lang-toggle a.active{{background:#7b61ff;color:#fff;font-weight:700}}
.lang-toggle a:not(.active):hover{{background:rgba(255,255,255,0.08);color:#fff}}
.notes-link{{position:fixed;top:18px;left:18px;background:rgba(255,255,255,0.06);backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,0.1);border-radius:18px;padding:8px 14px;z-index:100;font-family:"SF Mono",Menlo,monospace;font-size:0.78rem;color:#a0a8c0;text-decoration:none;transition:all 0.15s}}
.notes-link:hover{{background:#7b61ff;color:#fff}}
.top-links{{position:fixed;top:18px;left:18px;display:flex;flex-wrap:wrap;gap:8px;max-width:calc(100vw - 140px);z-index:100}}
.top-links .notes-link{{position:static}}
.list{{display:flex;flex-direction:column;gap:10px;margin-top:24px}}
.card{{display:grid;grid-template-columns:auto 1fr auto;gap:22px;align-items:center;padding:16px 22px;background:rgba(255,255,255,0.04);backdrop-filter:blur(10px);border-radius:12px;border:1px solid rgba(255,255,255,0.08);text-decoration:none;color:inherit;transition:all 0.2s ease;position:relative;overflow:hidden}}
.card::before{{content:"";position:absolute;top:0;left:0;bottom:0;width:4px;background:var(--accent);opacity:0.85}}
.card:hover{{transform:translateX(3px);background:rgba(255,255,255,0.07);border-color:rgba(255,255,255,0.15);box-shadow:0 4px 16px rgba(0,0,0,0.3)}}
.card .emoji{{font-size:1.7rem;flex-shrink:0;padding-left:6px}}
.card .body{{min-width:0;overflow:hidden}}
.card .title-row{{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:3px}}
.card .title{{font-size:1.1rem;font-weight:700;color:#fff}}
.card .subtitle-en{{font-size:0.74rem;color:#7b61ff;font-family:"SF Mono",Menlo,monospace;letter-spacing:0.3px;opacity:0.85}}
.card .desc{{font-size:0.88rem;color:#a8b0c0;line-height:1.5;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}}
.card .meta{{display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex-shrink:0;font-family:"SF Mono",Menlo,monospace}}
.card .updated{{font-size:0.72rem;color:#6a7080;letter-spacing:0.3px}}
{card_css()}
.group-label{{font-size:1.02rem;font-weight:700;color:#b9a8ff;letter-spacing:2.5px;text-transform:uppercase;margin-top:42px;margin-bottom:6px;font-family:"SF Mono",Menlo,monospace}}
.group-label:first-of-type{{margin-top:12px}}
.section-label{{font-size:0.78rem;color:#7b61ff;letter-spacing:2px;text-transform:uppercase;margin-top:24px;margin-bottom:2px;font-family:"SF Mono",Menlo,monospace;opacity:0.75}}
.section-label:first-of-type{{margin-top:6px}}
.search-prompt{{margin:24px auto 0;max-width:520px;text-align:center;padding:14px 18px;background:rgba(255,255,255,0.04);border:1px solid rgba(123,97,255,0.25);border-radius:10px;font-size:0.88rem;color:#a0a8c0;font-family:"SF Mono",Menlo,monospace}}
.search-prompt kbd{{background:rgba(123,97,255,0.25);color:#fff;padding:2px 8px;border-radius:5px;font-family:inherit;font-size:0.85rem}}
footer{{text-align:center;padding:48px 0 12px;font-size:0.78rem;color:#5a6378}}
footer a{{color:#7b61ff;text-decoration:none}}
footer a:hover{{color:#00d4ff}}
@media(max-width:700px){{
  header h1{{font-size:1.8rem}}
  .container{{padding:32px 16px 60px}}
  .card{{grid-template-columns:auto 1fr;gap:6px 14px;padding:14px 18px}}
  .card .emoji{{grid-row:1/3;align-self:center}}
  .card .body{{grid-column:2}}
  /* meta wraps to its own row under the desc instead of being hidden —
     otherwise 已完结 / last-updated never show on phones. */
  .card .meta{{grid-column:2;flex-direction:row;align-items:center;gap:10px}}
  .card .desc{{-webkit-line-clamp:unset;font-size:0.85rem}}
  .lang-toggle{{top:10px;right:10px}}
  .notes-link{{top:10px;left:10px;padding:6px 11px}}
  .top-links{{top:10px;left:10px;gap:6px}}
  header{{padding-top:60px}}
}}
</style>
</head>
<body>
<div class="lang-toggle">
  {t['toggle']}
</div>
{t['notes_link']}
<div class="container">
<header>
  <h1>BigCat's Learning Hub</h1>
  <div class="tagline">{t['tagline']}</div>
  <div class="search-prompt">{t['search_prompt']}</div>
</header>

<div class="list">
{grid}
</div>

<footer>
  {t['blog']}<br>
  {t['about']}<br>
  BigCat · refreshed {today} · <a href="https://github.com/cissy0802">GitHub</a> · <a href="mailto:cissy@cissychen.com">cissy@cissychen.com</a><br>
  {t['copyright']}
</footer>
</div>
<script src="/search.js" defer></script>
<script src="/engage.js" defer></script>
<script src="/comments.js" defer></script>
</body>
</html>
"""


def main():
    check_accents()
    print("Fetching last commit dates...")
    repos = [c[6] for c in CARDS]
    # Repos are independent — fetch them concurrently (each is now ~2-3 small
    # requests thanks to the "Add #N" fast path). 8 workers keeps us politely
    # under GitHub's secondary rate limits while cutting wall-clock to seconds.
    with ThreadPoolExecutor(max_workers=8) as pool:
        dates = dict(zip(repos, pool.map(latest_commit_date, repos)))
    for repo in repos:
        _d, _done = dates[repo]
        print(f"  {repo}: {_d or 'N/A'}{' [已完结]' if _done else ''}")

    today = datetime.date.today().strftime("%Y-%m-%d")

    for lang, fname in (("zh", "index.zh.html"), ("en", "index.en.html")):
        def cards_for(sec):
            return [card_html(c, dates[c[6]], lang) for c in CARDS if c[7] == sec]
        thinking_cards = "\n\n".join(thinking_card_html(c, lang) for c in THINKING_CARDS)
        research_cards = "\n\n".join(thinking_card_html(c, lang) for c in RESEARCH_CARDS)
        synthesis_cards = "\n\n".join(thinking_card_html(c, lang) for c in SYNTHESIS_CARDS)
        brain = "\n\n".join([
            section("Thinking",   "思维",     cards_for("thinking"), lang),
            section("Tech",       "技术",     cards_for("tech"), lang),
            section("Career",     "职场",     cards_for("career"), lang),
            section("Life",       "生活",     cards_for("life"), lang),
            section("Humanities", "人文",     cards_for("humanities"), lang),
            section("Science",    "科学",     cards_for("science"), lang),
            section("Explore",    "探索",     cards_for("explore"), lang),
        ])
        grid = "\n\n".join([
            group_label("思想圆桌", "Thinking Hub", lang) + "\n\n" + thinking_cards,
            group_label("深度研究", "Deep Research", lang) + "\n\n" + research_cards,
            group_label("跨站合成", "Cross-Site Synthesis", lang) + "\n\n" + synthesis_cards,
            group_label("第二大脑", "Second Brain", lang) + "\n\n" + brain,
        ])
        html = render_page(lang, grid, today)
        Path(fname).write_text(html, encoding="utf-8")
        print(f"Written {fname} ({len(html)} bytes)")

    # index.html = English-default redirect stub (.com visitors land on English;
    # the Chinese hub lives at index.zh.html — the toggle and the shared ← Hub
    # button point there). data-pagefind-ignore keeps the stub out of site search.
    stub = """<!doctype html>
<html lang="en" data-pagefind-ignore>
<meta charset="utf-8">
<title>BigCat's Learning Hub</title>
<link rel="canonical" href="index.en.html">
<meta http-equiv="refresh" content="0;url=index.en.html">
<script>location.replace('index.en.html'+location.search+location.hash)</script>
<p>Redirecting to <a href="index.en.html">BigCat's Learning Hub</a>…</p>
</html>
"""
    Path("index.html").write_text(stub, encoding="utf-8")
    print(f"Written index.html (English-default redirect stub, {len(stub)} bytes)")

    # sitemap.xml — hub pages + every card's zh/en landing. Content pages get
    # discovered from the landings; regenerating here keeps the map in lockstep
    # with the card registry (no separate list to forget).
    urls = [
        f"{SITE_ORIGIN}/index.en.html",
        f"{SITE_ORIGIN}/index.zh.html",
        f"{SITE_ORIGIN}/blog-pipeline.html",
        f"{SITE_ORIGIN}/blog-pipeline.en.html",
    ]
    for c in THINKING_CARDS + RESEARCH_CARDS + SYNTHESIS_CARDS:
        href = c[6]
        if href.startswith("/"):
            urls.append(SITE_ORIGIN + href)
            urls.append(SITE_ORIGIN + href + "index.en.html")
    for c in CARDS:
        urls.append(f"{SITE_ORIGIN}/{c[6]}/")
        urls.append(f"{SITE_ORIGIN}/{c[6]}/index.en.html")
    body = "\n".join(f"  <url><loc>{u}</loc></url>" for u in urls)
    sitemap = ('<?xml version="1.0" encoding="UTF-8"?>\n'
               '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
               f"{body}\n</urlset>\n")
    Path("sitemap.xml").write_text(sitemap, encoding="utf-8")
    print(f"Written sitemap.xml ({len(urls)} URLs)")


if __name__ == "__main__":
    main()
