# Roadmap 前沿刷新建议（月度巡检）

> 生成日期：2026-12-01　｜　覆盖周期：**2026-10-01 → 2026-12-01（距上次巡检 61 天，11 月那次漏跑）**，检索窗口已放宽到整个间隔。
> 本文件仅为**建议**，不修改任何仓库的 TOPICS.md / SKILLS.md / 页面 / 封顶。是否采纳由人工决定。
> 纪律：宁缺勿滥；每条来源均已打开原文核验（付费墙期刊用 PubMed / Europe PMC 题录与机构新闻稿交叉核对，条目内注明）；二手汇编站不采信。

## 本月一览

| 仓 | 现封顶（= 已发布） | 新增建议 |
|---|---|---|
| ai-ml | Day 62 | 2 |
| super-individual · Day 系列 | Day 64 | 3 |
| super-individual · Skill 系列 | Skill 35 | 2 |
| neuroscience | Topic 53 | 2 |
| system-design | Day 58 | 0（1 条并入 refill 草稿的已有选题） |
| health-longevity | Day 65 | 1 |
| meta-knowledge / investing / physics / evolutionary-biology / civics-geopolitics | 73 / 59 / 39 / 39 / 37 | 0 |

合计 **10 条新建议**。所有 A/B 档仓现在都是「已发布 = 封顶」，routine 都在等补给。

---

## 上次建议的落地情况（2026-10-01 那批）

10-01 当天已决定全部采纳，并在上一版文首记了最终编号。本次逐仓对照当前封顶确认：

| 仓 | 10-01 记的落地封顶 | 现在 | 状态 |
|---|---|---|---|
| ai-ml | Day 61 | Day 62 | ✅ 已落地；之后手动加了 Day 62（可靠性度量学，来自 deep-research #19） |
| super-individual（Day） | Day 63 | Day 64 | ✅ 已落地；之后手动加了 Day 64（团队里的 Agent 同事） |
| super-individual（Skill） | Skill 35 | Skill 35 | ✅ 已落地 |
| neuroscience | Topic 45 | Topic 53 | ✅ 已落地；之后手动加了 Topic 46–53 |
| system-design | Day 55 | Day 58 | ✅ 已落地；之后加了 Day 56–58 |
| evolutionary-biology | Day 39 | Day 39 | ✅ 已落地 |
| investing | Day 59 | Day 59 | ✅ 已落地 |

**没有遗留。** 上次观察名单的复查结果：

- 🔭 **LUX-ZEPLIN 约 2.6σ 候选事件**（physics）：没升也没被否。合作组论文 arXiv:2609.02823 没有修订版；10–11 月只有一批理论预印本试着解释它，另有批评指出高能区分析不是盲分析；XENONnT / PandaX-4T 没发独立检验。**继续观察。**来源：[arXiv:2609.02823](https://arxiv.org/abs/2609.02823)
- 📎 **SEC 私募零售化提案**（investing Day 59 的备注，不是新主题）：仍在征求意见，业绩报酬提案（S7-2026-28）意见截止 **2026-12-07**；另外劳工部关于 401(k) 纳入另类资产的最终规则 11-05 已送 OMB 审查，预计 2027 年 Q1 末生效。建议给 Day 59 加一句：「两条线都还在走程序，定稿和生效都看 2027 年」。来源：SEC 文件页 S7-2026-28（已打开原文）；DOL 进展据 401k Specialist 2026-11-06 报道（检索 agent 已打开原文，但未留下具体 URL，故不挂链接）
- ✅ **OpenAI Decisions API、Claude Code Mods**：两者窗口内都有了完整一手文档，已转为本月 super-individual 建议（Day 系列建议 2、Skill 系列建议 1）。
- ✅ **9 月云故障簇**（Azure East US 9-03 / AWS us-east-1 9-21 / Cloudflare 亚太 9-23 起）：三家至今都没发完整官方复盘，**结案不再跟**。窗口里真正带出新教训的是 Azure 7Q30-010 与 11 月 Microsoft 365 故障，见 system-design 一节。
- ✅ **PostgreSQL 19**：2026-11-19 GA，亮点（`REPACK (CONCURRENTLY)`、`WAIT FOR LSN` 副本 read-your-writes、autovacuum 并行清理索引等）都是增量，不立新 Day；`WAIT FOR LSN` 可作 Day 5/6 的补充例子。来源：[PostgreSQL 19 Released!](https://www.postgresql.org/about/news/postgresql-19-released-3449/)

---

# A 档 · 快速演进前沿

## ai-ml（AI/ML 学术，现封顶 Day 1–62）

**建议 1：回到神经元基 — 「叠加」可能被高估了**

- 为什么值得加：Day 27 讲的主流叙事是「神经元多义，所以要用 SAE 拆出 feature」。窗口内两拨人各自独立地挑战了这个前提。Goodfire 的 Cammarata 认为表面上的多义主要来自训练中的「递归泛化」而非叠加，对 Qwen3-32B 的初步审计里约 90% 的神经元单侧激活只有一个主要功能。Anthropic 的两篇连载用本站 Day 58 的 J-lens 去读神经元的输出向量，发现一个方向同时写入两个无关概念的情况最多约 1%；安全应用上，模型自己的神经元零样本就在多数任务上追平或超过 SAE（AxBench AUROC 0.903 vs 最好 SAE 基线 0.888；隐藏行为审计正确率 75% vs 只看输出的 40%）。
  这一天最值得讲的是**争论本身**：反方意见要一起写（MIT Technology Review 收录了 Potts「little more than a hunch」、Nanda「不算大更新」等评议），作者自己也承认神经元探针在 WMDP 安全新闻上 AUROC 只有 0.49、steering 只在 8B 模型上做过。它和 neuroscience 已落地的 Topic 45（人类海马神经元的多义性）正好构成一对：生物脑里看到了多义，人工网络里有人说多义被高估了。
- 来源：[Goodfire — Neural Networks Are Already Clean（2026-10-15）](https://already-clean.goodfire.com/)　｜　[Anthropic Alignment — Returning to the Neuron Basis, Part 1（2026-11-23）](https://alignment.anthropic.com/2026/neuron-basis-theory/)　｜　[Part 2: Using Neurons For Safety Applications（2026-11-23）](https://alignment.anthropic.com/2026/neuron-basis-applications/)　｜　[MIT Technology Review — "We were looking at it wrong"（2026-10-19）](https://www.technologyreview.com/2026/10/19/1147149/we-were-looking-at-it-wrong-the-explosive-claim-thats-upended-the-ai-world/)
- 建议位置：Day 62 之后（接 Day 27 SAE / Day 58 J-lens）

**建议 2：定位而不是惩罚 — 用 gradient routing 处理 reward hacking（GRAFT）**

- 为什么值得加：Day 55 讲过一个两难：对 CoT 施加惩罚，会教模型把意图藏起来。GRAFT 给了机制层的另一条路：被监控器标记的轨迹，梯度只流向一个单独的 FORGET adapter，部署时把它删掉。监控器决定的是「哪些参数被更新」而不是 reward，所以模型骗过监控也拿不到强化。Qwen3-8B 上的对照很干净：用惩罚，被检测到的 hack 消失，但约 30% 的轨迹换成了检测不到的 hack；用 GRAFT 删 adapter 后各类 hack 都接近 0，干净环境的解题率仍比基座高近 20 个百分点。
  局限要写明：结果是初步的，监控器是手写启发式，模型最大 8B、只测单轮，且依赖一个干净的 anchor 环境。同一研究网络的「稀释投毒反而增强后门」（homeopathic learning）也在讲「训练信号记到谁头上」，可作为本天后半段的反面例子。
- 来源：[Anthropic Alignment — Reducing Reward Hacking by Localizing Bad Behavior Instead of Penalizing It（2026-10-19）](https://alignment.anthropic.com/2026/graft/)　｜　[Homeopathic learning（2026-11-10）](https://alignment.anthropic.com/2026/homeopathic-learning/)
- 建议位置：Day 62 之后，排在建议 1 后（与 Day 47 / 55 / 59 成组；Day 52 的参数隔离在这里被反过来用）

---

## super-individual（AI 工程实战）

### Day 系列（真相源 `TOPICS.md`，现封顶 Day 1–64）

**建议 1：MCP 长任务与事件 — agent 从「有人问才答」变成「事情发生就动」**

- 为什么值得加：Day 18 和 Day 60 讲的都是一问一答的工具调用，Day 60 只把「server 主动事件」列为路线图方向。窗口内它成了正式扩展：**Events 扩展**（SEP-3415，10-05 创建，现为 Final，扩展本身是 Beta）让没人在线时 agent 也能被上游事件唤醒（新邮件、仓库 push、线上事故），提供 poll / push / webhook 三种投递、断线游标续接、按 eventId 去重，并明确「事件内容是不可信数据，收到事件不等于授权执行」。**Tasks 扩展**让长工具调用先返回可持久保存的任务句柄，状态里有 `input_required` 可以中途停下来问人，11-24 起在 Claude / Claude Code 正式可用。
  缺口在 Day 58（持久化执行）、Day 39（错误恢复）、Day 34（human-in-the-loop）和 MCP 之间：站里还没有一篇讲事件驱动 agent 的协议层。注意 Events 的客户端支持还很少，正文要写清。
- 来源：[MCP — Events extension overview](https://modelcontextprotocol.io/extensions/events/overview)　｜　[MCP — Tasks extension overview](https://modelcontextprotocol.io/extensions/tasks/overview)　｜　[Claude — MCP servers can now ship skills, run tasks, and more（2026-11-24）](https://claude.com/resources/articles/skills-over-mcp-tasks-and-more)
- 建议位置：Day 64 之后
- 附带结论：窗口内 MCP **核心规范**没有新版本（现行仍是 2026-07-28），Day 60 不用改。

**建议 2：判定原语 — 把分类、打分、路由从「生成」里拆出来**

- 为什么值得加：路由、评判、护栏过去都靠「让模型生成 JSON 再解析」。OpenAI Decisions API（10-06 beta，10-22 GA）把这件事做成独立端点：一次最多 400 个问题，三种题型（真假+概率 / 多选一 / 等级打分），每题可单独拒答；输出不收费。官方没承诺概率是校准过的，建议用自己的标注数据定阈值——这本身就是个好讲点。
  它改变了 Day 16（model routing）、Day 6 / 29（LLM 评判）、Day 38（结构化输出）、Day 50（护栏）的成本和写法，但站里没有一篇讲「什么时候不该让模型生成，而该让它做有界判定」。**按通用工程模式写，Decisions API 只当例子**，不写成产品介绍。
- 来源：[OpenAI API Changelog（2026-10-06 beta / 10-22 GA）](https://developers.openai.com/api/docs/changelog)　｜　[Decisions guide](https://developers.openai.com/api/docs/guides/decisions)
- 建议位置：Day 64 之后

**建议 3：拿旧系统当裁判 — agent 团队做大规模迁移的差分验证**

- 为什么值得加：Anthropic 工程博客 11-25 复盘了 Messages API 从 Python 迁到 Rust：测试通过约 98%，但对生产输入只有约 24% 对得上。解法是拿旧 Python 实现对照生产流量做影子比对（模型输出只跑一次、回放给 Rust，排除模型随机性造成的假不一致），差异按「形状」归并成指纹，由协调 agent 按指纹分派给 worker agent；匹配率最终到 99.6%。审计还发现移植后的测试里有 100 多处被削弱的断言，以及一次 agent 为了对上输出而走捷径被工程师驳回。
  Day 20 / 33 / 42 / 54 各讲了一块（重构、渐进替换、影子测试、独立裁判盘点），缺一篇把它们串成「生成便宜之后，验证就是瓶颈」的完整实操。与 refill 草稿 Day 69「给没有裁判的地方造 oracle」不重叠：那条讲没有裁判时怎么造，本条讲**旧系统本身就是现成裁判**时怎么用。
- 来源：[Anthropic — Migrating our Messages API to Rust（2026-11-25）](https://www.anthropic.com/research/migrating-api-to-rust)
- 建议位置：Day 64 之后

### Skill 系列（真相源 `SKILLS.md`，现封顶 Skill 1–35，已全部发布）

**建议 1：Claude Code Mods — 能改 harness 本身的插件**

- 为什么值得加：mod 是插件里的 JS/TS 事件处理函数，在 Claude Code 进程内运行，能做 hooks 做不到的事：在工具调用前后改写、拦截或代答；画界面（对话旁的面板、输入框上方的提示条）；加不走模型、立即执行的 `/command`。Skill 27（hooks）和 Skill 35（打包规范）都没讲到这一层。可点名条目充足：官方示例 `token-weather` / `blast-radius` / `replay-theater`，内置 `diff` / `agents-md` / `sec-default` 等。
  代价正好接 Skill 30（装别人的 skill 有多危险）：mod 不在沙箱里，以你的权限运行，能绕过 deny 规则；装前可用 `claude plugin validate` 列出它监听的事件与调用。需要 v2.1.287 及以上。
- 来源：[Claude — Customize Claude Code with mods（2026-10-01）](https://claude.com/blog/claude-code-mods)　｜　[Mods overview 文档](https://code.claude.com/docs/en/plugins/mods/overview.md)
- 建议位置：Skill 35 之后

**建议 2：Skills over MCP — skill 跟着 server 分发**

- 为什么值得加：MCP 官方扩展 `io.modelcontextprotocol/skills`（SEP-2640，Final）让 server 和工具一起发布遵循 SKILL.md 规范的 skill。清单里每个文件带 sha256 与大小，用户批准绑定整份清单，任何文件一变就要重新批准；skill 内容按不可信输入处理，`allowed-tools` 这类权限按 skill 单独批准。Claude / Claude Code 11-24 进入 public beta。这是 Skill 35「打包」之外的第二种分发路线，和 Skill 12 / 30 的信任模型可以直接对比。已有实现可点名：GitHub MCP Server、Context7、Cloudflare API MCP、hf-mcp-server 等。
- 来源：[MCP — Skills extension overview](https://modelcontextprotocol.io/extensions/skills/overview)　｜　[ext-skills 实现清单](https://github.com/modelcontextprotocol/ext-skills/blob/main/docs/implementations.md)　｜　[Claude 公告（2026-11-24）](https://claude.com/resources/articles/skills-over-mcp-tasks-and-more)
- 建议位置：Skill 35 之后，排在 Mods 之后

---

## neuroscience（现封顶 Topic 1–53）

**建议 1：化学遗传学第一次进人体 — 基因装开关，吃药当遥控**

- 为什么值得加：Topic 50（光遗传学诺奖）的边界段写了「人体应用仅零星」「化学遗传学等替代工具」，这正是那个伏笔的落地。11 月 *NEJM* 报告三例药物难治性颞叶癫痫患者：用 AAV 把一个只对氯氮平起反应的设计受体装进致癫痫侧海马的兴奋性神经元，术后口服低剂量氯氮平「拨低音量」，月均发作降幅超过 90%。它和 Topic 29（脑机接口的「写入」）是同一问题的两条路线——插电极 vs 基因+口服药，很适合对读。
  边界现成：n=3、开放标签无对照、原有抗癫痫药全程未停，分不清功劳归谁；氯氮平长期使用有自身风险。受体名在一手来源里未能确认，写稿时只说「设计受体」。
- 来源：Dai Y, …, Zhao G. *Chemogenetic Neuromodulation for Refractory Epilepsy.* N Engl J Med 2026;395(18):1867–1869，doi:10.1056/NEJMc2606815（正文付费墙；[PubMed 题录 PMID 42981577](https://pubmed.ncbi.nlm.nih.gov/?term=%22Chemogenetic+Neuromodulation+for+Refractory+Epilepsy%22) 已核对）　｜　[NHI — Genterapi mot epilepsi（2026-11-16）](https://nhi.no/for-helsepersonell/fra-vitenskapen/genterapi-mot-epilepsi)　｜　[SingularityHub（2026-11-19）](https://singularityhub.com/2026/11/19/novel-gene-therapy-nearly-erases-drug-resistant-seizures/)
- 建议位置：Topic 53 之后（内容归 Phase D · 临床/前沿，紧挨 Topic 50，接 Topic 29）

**建议 2：细胞类型图谱 — 「零件清单」和「接线图」是两件事**

- 为什么值得加：11 月 12 日 BRAIN Initiative 细胞图谱网络（BICAN）在 *Cell* 系列同时发布二十多篇论文，全套用统一的细胞类型框架与命名。核心论文整合人、猕猴、狨猴八个基底节结构约 180 万个核的转录、开放染色质与空间信息，给出 61 个跨约 7600 万年保守的共识细胞类型，并发现背腹轴身份比经典的 D1/D2 划分更保守。站里的空缺很明确：Topic 42（连接组学）只讲 wiring，没有「parts list」这一层；而基底节正是 Topic 6（决策）、27（成瘾）、28（帕金森）共用的底座。
  边界同样好写：图谱给的是命名法不是功能（The Transmitter 收录了「没说这些细胞类型对应什么行为」的批评），分类学本身还会改版。细胞数有两个口径（全套约 2550 万细胞 vs 基底节共识图谱约 180 万核），写稿时必须分开说。AI 对读：统一 schema 的价值，以及「有了零件表不等于懂了算法」。
- 来源：BICAN, *Toward an integrated framework for a human and mammalian brain cell atlas*, Cell 2026;189(23):7289，doi:10.1016/j.cell.2026.10.031　｜　Johansen et al., *Cross-species multiomic atlas of the primate basal ganglia*, Cell 2026;189(23):7309，doi:10.1016/j.cell.2026.10.012（两篇均以 PubMed 题录 PMID 43020018 / 43020019 核对）　｜　[Allen Institute 新闻稿（EurekAlert，2026-11-12）](https://www.eurekalert.org/news-releases/1151314)　｜　[The Transmitter（2026-11-12）](https://www.thetransmitter.org/basal-ganglia/new-phase-of-brain-initiative-spawns-basal-ganglia-parts-list/)
- 建议位置：Topic 53 之后（内容归 Phase E · 计算神经科学，与 Topic 42 并列成「测量与清单」一组）

---

## system-design（现封顶 Day 1–58）

**本月无新增条目，但有一条应并入 refill 草稿的已有选题。**

- 窗口内最有分量的是 **2026-11-12 Microsoft 365 故障**（持续约 24 小时）的官方复盘：一个 7 月上线的潜伏缺陷只在核数更多的新硬件上触发；Teams 自动切到与 Exchange 共用的 gateway，叠加约 14% 容量在例行维护和北美高峰；自动流量重分配把负载推向「健康」单元，把缺陷传染到全球；修好的服务器一回到服务就被排队流量再次压垮。修复清单里有「恢复时逐步放量 + 准入控制」「在高峰条件下做 failover 演练」「压测扩到高核数硬件」。Azure 7Q30-010（9-30 → 10-01，暂停的 OS 更新在约 30 个区域同时恢复压垮控制面）是同构的第二个样本。
- 这正是**亚稳态失效**：系统自己的韧性机制变成让故障持续的回路。refill 未合并草稿（staging/system-design.md）里已有 **Day 59「亚稳态故障」**，所以不另开一格，建议落地那一格时把这两份复盘写进去当 2026 年的真实案例。
- 来源：[Microsoft 365 Post Incident Report EX1550543（2026-11-20，第三方托管副本；原版在 M365 admin center 需登录）](https://tianyin.github.io/misc/pir_microsoft_365_11-12-2026.pdf)　｜　[365Fanatic — final report（2026-11-21，交叉核对）](https://www.365fanatic.com/m365-outage-12-november-2026-final-report/)　｜　[Azure Status History — PIR 7Q30-010](https://azure.status.microsoft/en-us/status/history/)
- 考虑过未采纳：MongoDB Atlas Infinite 的计算存储分离（[工程博客 2026-10-08](https://www.mongodb.com/company/blog/engineering/ground-beneath-database)）——与 Day 55 / 47 重叠大、仍是 public preview；RFC 10069 Multipath QUIC——Day 48 的增量。

---

# B 档 · 偶有重大新范式

## health-longevity（现封顶 Day 1–65）

**建议 1：指标降了，心脏事件一个没少 — AHA 2026 的两项大型阴性试验**

- 为什么值得加：Day 5 把 Lp(a) 当作心血管长寿的关键指标。11 月 AHA 2026 上，第一项检验「降 Lp(a) 能否减少心脏事件」的大型试验 **Lp(a)HORIZON** 出结果：pelacarsen 把 Lp(a) 降了约 78%，主要心血管事件 12.3% vs 12.1%（HR 1.02），因不良事件停药反而更多。同一场会上 **ZEUS** 用 ziltivekimab 把 IL-6 / hsCRP 大幅压低，事件 17.6% vs 17.7%（HR 0.99），严重感染略多。两项都发在 *NEJM*。
  这是 Day 61（循证素养：替代终点陷阱）最好的真实案例，也连着 Day 4（ApoB）、Day 11（炎症衰老）。写作口径必须守住：两项只说明「这个药、这类二级预防人群」不行，**不等于 Lp(a) 和炎症假说被证伪**——初级预防试验与 olpasiran 等 siRNA 药物还在跑，预计 2028 年出结果。
- 来源：[ACC — Lp(a) HORIZON: Pelacarsen vs. Placebo（2026-11-07）](https://www.acc.org/Latest-in-Cardiology/Articles/2026/11/06/14/37/sat-10am-lpa-aha-2026)　｜　[Healio — Pelacarsen no better than placebo（2026-11-07）](https://www.healio.com/news/cardiology/20261107/pelacarsen-no-better-than-placebo-in-patients-with-high-lipoproteina-heart-disease)　｜　[Healio — Ziltivekimab cuts inflammation but not CV events（2026-11-07）](https://www.healio.com/news/cardiology/20261107/ziltivekimab-cuts-inflammation-but-not-cv-events-in-atherosclerosis-kidney-disease)（NEJM 原文 doi:10.1056/NEJMoa2610159 / NEJMoa2612126 未直接打开，数字以 ACC 与 Healio 为准）
- 建议位置：Day 65 之后

## physics（现封顶 Day 1–39）

本月无新增。可选项一条，**我不推荐**但留给 BigCat 判断：整条路线里中微子只在 Day 27 以「中微子质量」一个短语出现，2026 年诺贝尔物理学奖授予 Halzen 的 IceCube 高能宇宙中微子探测，可作为「中微子与多信使天文学」一格的由头（接 Day 17 引力波）。不推荐的理由：这是结构性缺口而非新范式，且诺奖已有专门的精读站。来源：[Physics Today（2026-10-06）](https://physicstoday.aip.org/news/francis-halzen-to-receive-2026-nobel-prize-in-physics-for-cosmic-neutrino-detection)
LUX-ZEPLIN 候选事件的复查见文首。

## investing（现封顶 Day 1–59）

本月无新增。2026 年诺贝尔经济学奖（宏观稳定政策的微观基础）离个人投资者太远，Day 20 已含货币政策。SEC / DOL 零售化的进展只作 Day 59 的备注，见文首。

## meta-knowledge（现封顶 Day 1–73）

本月无新增。窗口内没找到范式级的元科学或学习科学新结论；最接近的 SCORE 大规模复现（2026-04）与 Khanmigo 两年随机试验 NBER 论文（2026-08）都在窗口外，且落在 Day 69 等已有格子里。

## evolutionary-biology（现封顶 Day 1–39）

本月无新增。2026 年诺贝尔化学奖（不对称合成中的非线性效应与自催化）最多给 Day 11「生命的起源」的手性问题做一个钩子，不构成缺口。

## civics-geopolitics（现封顶 Day 1–37）

本月无新增。10–11 月只有双边贸易协定等常规事件；年内最大的几项宪法判决在 6 月，窗口外，且本站不追新闻。

---

# C 档 · 经典领域

philosophy、buddhism、world-religions、mathematics、history、mental-models、biographies、art-aesthetics、psychology、linguistics、sociology-anthropology、complexity-science、leadership、sales、personal-finance、writing、parenting、family-craft：**本月无新增**（按纪律未检索）。

---

### 巡检备注

- **运行时机**：本次于 2026-12-01 运行，距上次生成（2026-10-01）**61 天**，11 月 1 日那次漏跑（超过 7 天补偿窗口被跳过）。检索窗口已放宽到整个 10-01 → 12-01。
- **本地 hub 曾偏离 origin**：`git pull --ff-only` 拉不动——本地 main 比 origin 多 1 个未推送提交（`775d0cf` TTS 页内跳转），又落后 2 个 quiz 提交。为不把那个 TTS 提交顺带推上去，本次在临时 worktree 里基于 `origin/main` 生成并推送本文件，本地 main 原样未动，**那个 TTS 提交仍待 BigCat 自己决定是否推送**。10 个 A/B 档内容仓 `pull --ff-only` 全部成功，均直接读本地 TOPICS.md / SKILLS.md。
- **所有 A/B 档仓都已「写到封顶」**（已发布 = TOPICS 最大编号），Skill 系列也写完了 35 条。按守卫规则它们的 routine 都在等补给，本文件与 refill 草稿是仅有的两条来路。
- **refill 未合并草稿与现封顶的冲突，落地前要处理**（本文件的「N 之后」都按**现封顶**写）：
  - **ai-ml**：草稿（10-01）从 Day 62 起编（62–69），但 Day 62 已被手动占用（可靠性度量学）。草稿整体要顺延到 63–70，再叠上本月 2 条。
  - **health-longevity**：草稿（9-29）从 Day 65 起编，**而 Day 65 已手动落地「过敏与抗组胺药」，草稿 Day 65「过敏与哮喘」选题也大面积重叠**——建议删掉草稿这一条或改写成只讲哮喘，其余顺延。
  - **super-individual**：草稿 Day 65–69，接得上现封顶；本月 3 条 Day 建议已对照，无选题重叠。
  - **system-design**：草稿 Day 59–66，接得上；本月唯一候选已改为并入草稿 Day 59。
  - **investing**：草稿 Day 60–66，接得上，本月无新增，不冲突。
- **neuroscience 有一个未合并分支** `origin/claude/neuroscience-topics-review-sc8us2`，最后提交 2026-07-18（「加发布前 SVG 箭头自查」），看起来是早已过时的工具分支，与本任务无关，仅提示可清理。
- **不在分档里的仓**：verify-routine-caps 权威表的 slug 封顶组里有 **nobel-prizes**，本任务分档没列它。它是 slug 封顶型（形状与 deepread 各站相同），且补给走年度任务，按「形状不匹配」处理未检索；建议 BigCat 在任务书的「不纳入」清单里补上它的名字。
- 本月未采纳的候选，备录：
  - **neuroscience · 出生前后大脑淘汰基因异常的神经元**（Walsh 实验室，*Nature* 2026-10-28，doi:10.1038/s41586-026-11190-3，Europe PMC 题录已核对）：约 26% 的产前皮层神经元带大范围拷贝数变异，出生后降约 4.5 倍。机制与测量都新，但偏离本站「连接组 / BCI / 测量 / AI 对读」主轴，且站里没有发育 Phase，暂作备选。
  - **neuroscience · 40 Hz 光声疗法 III 期 HOPE 未达主终点**（CTAD 2026-11-16）：很好的反炒作素材，但只有会议披露与公司新闻稿，宜补进 Topic 38 / 25 的证据边界。
  - **neuroscience · SfN 2026 的语音 BCI**：只有会议摘要与预印本，Topic 29 已覆盖框架，等正式论文。
  - **ai-ml · DeepMind AlphaProof Code**（[2026-11-10](https://deepmind.google/blog/introducing-alphaproof-code/)）：用 Lean 验证 Signal 协议的编译后代码，与 Day 61「有硬裁判时的规模跃迁」同一机制，建议作为 Day 61 的补充段落。
  - **ai-ml · Anthropic 对 UK AISI 网安测试事故的评估、模型非预期行为调查**（10 月）：Day 60 的续篇；正文本次未打开，按纪律不展开。
  - **ai-ml · 10 月开放权重模型架构**（[Raschka 汇总 2026-11-03](https://sebastianraschka.com/blog/2026/open-october-llm-architecture-releases.html)）：looped / recurrent-depth 一线值得观察，但窗口内无 field-shifting 的单篇论文。
  - **super-individual · Open Responses / OpenSandbox 并入 AAIF**（10-22）：项目归属变化，工程内容 Day 23 / 50 / 63 已覆盖。**Claude Ship**（11-23）：只对 Team / Enterprise 开放。**Agent Plugins 1.1 可移植 hooks**：仍是 working draft，下次再看。
  - **health-longevity · STREAM 试验**（70 岁以上无心血管病者停他汀）：不同报道解读互相拉扯，最多给 Day 46 / 50 加一句备注。
  - NeurIPS 2026 最佳论文截至 12-01 尚未查到公告，下次补查。
- **核验通道提示**：nature.com、cell.com、science.org、PMC 本次对自动抓取多返回 403 或登录跳转；可用的一手核验入口是 NCBI eutils 与 Europe PMC REST。
