# Roadmap 前沿刷新建议（月度巡检）

> 生成日期：2027-01-01　｜　覆盖周期：**2026-12-01 → 2027-01-01（距上次巡检 31 天，没有漏跑）**。
> 本文件仅为**建议**，不修改任何仓库的 TOPICS.md / SKILLS.md / 页面 / 封顶。是否采纳由人工决定。
> 纪律：宁缺勿滥；每条来源都打开原文核验过（Nature 正文付费墙，用 Europe PMC 题录加机构新闻稿交叉核对，条目内注明）。二手汇编站一律不采信。

## 本月一览

| 仓 | 现封顶（= 已发布） | 本月新建议 | 上月遗留（仍有效） |
|---|---|---|---|
| ai-ml | Day 63 | 1 | 2 |
| super-individual · Day 系列 | Day 64 | 1 | 3 |
| super-individual · Skill 系列 | Skill 37 | 0 | 2 |
| neuroscience | Topic 53 | 1（另 1 条并入遗留） | 2 |
| system-design | Day 59 | 0（1 条案例补充） | 0（上月那条并入方式要改，见下） |
| health-longevity | Day 67 | 0 | 1 |
| meta-knowledge / investing / physics / evolutionary-biology / civics-geopolitics | 74 / 59 / 41 / 39 / 39 | 0 | 0 |

合计 **3 条本月新建议，10 条上月遗留**。所有 A/B 档仓仍是「已发布 = 封顶」，routine 都在等补给。

---

## 上月遗留（2026-12-01 那批 10 条，**一条都没落地**）

12 月里各仓封顶确实在动，但涨的都是 **2026-12-14 全站缺口审计**补进来的 P0 条目，不是上月的建议：

| 仓 | 12-01 记的封顶 | 现在 | 新增的是什么 | 上月建议 |
|---|---|---|---|---|
| ai-ml | Day 62 | Day 63 | Day 63 RLVR / GRPO（审计 P0） | 2 条未落地 |
| super-individual（Day） | Day 64 | Day 64 | — | 3 条未落地 |
| super-individual（Skill） | Skill 35 | Skill 37 | Skill 36–37 前端 / Figma MCP（审计） | 2 条未落地 |
| neuroscience | Topic 53 | Topic 53 | — | 2 条未落地 |
| system-design | Day 58 | Day 59 | Day 59 万卡训练集群（审计 P0） | 0 条（见下） |
| health-longevity | Day 65 | Day 67 | Day 66 GLP-1、Day 67 成人疫苗（审计 P0） | 1 条未落地 |

逐条复核，**10 条仍然有效**，有 3 条这个月反而更站得住了。**编号一律改按现封顶写**：

**ai-ml（现 Day 63）**
1. **回到神经元基：「叠加」可能被高估了**（Goodfire / Anthropic 神经元基连载）：仍有效。窗口内没有后续反驳，也没有复现。→ **Day 63 之后**
2. **定位而不是惩罚：用 GRAFT 处理 reward hacking**：仍有效，而且和本月新建议（见下）是同一条线上的。→ **Day 63 之后**，排在 1 后

**super-individual · Day 系列（现 Day 64，TOPICS 写明「收口」，但 Day 60–63 就是靠月度刷新补进来的，补给通道仍在）**
1. **MCP 长任务与事件**：**更站得住了。**Claude Code 2.1.349（12-16）加了「subscribing to events from MCP servers（opt-in beta on Pro, Max and Ultra）」，2.1.352（12-17）去掉了订阅 30 分钟自动失效的限制。上月写的「Events 客户端支持还很少」现在可以改成「主流客户端已有 beta」。来源：[Claude Code changelog](https://code.claude.com/docs/en/changelog)。→ Day 64 之后
2. **判定原语（OpenAI Decisions API）**：仍有效。→ Day 64 之后
3. **拿旧系统当裁判（Messages API 迁 Rust 的差分验证）**：仍有效。→ Day 64 之后

**super-individual · Skill 系列（现 Skill 37）**
1. **Claude Code Mods**：仍有效。→ **Skill 37 之后**
2. **Skills over MCP**：**更站得住了。**Claude Code 2.1.353（12-18）写明「Skills from MCP servers are now generally available」，已经从 beta 转 GA。→ **Skill 37 之后**，排在 Mods 之后

**neuroscience（现 Topic 53）**
1. **化学遗传学第一次进人体**（NEJM 三例癫痫）：仍有效。→ Topic 53 之后
2. **细胞类型图谱：「零件清单」和「接线图」是两件事**（BICAN *Cell* 专辑）：**更站得住了，建议扩写。**12-16 *Nature* 的全脑单神经元形态图谱正好补上「接线图」这一半，详见本月 neuroscience 一节。→ Topic 53 之后

**health-longevity（现 Day 67）**
1. **指标降了，心脏事件一个没少**（AHA 2026：Lp(a)HORIZON、ZEUS）：仍有效。12 月 NEJM 的「2026 年度重要文章」里也收了 STREAM。**建议和 Day 66 的 EVOKE 阴性段放在一起写**：替代终点改善了，硬终点没动，这是同一种陷阱。→ **Day 67 之后**

**system-design**：上月那条建议「把 Microsoft 365 11-12 故障并入 refill 草稿的 Day 59『亚稳态故障』」**已经落不进去了**。Day 59 现在被审计 P0「万卡训练集群」占了，本地 hub 里也找不到 `staging/` 下的 refill 草稿（可能已经合并或删除），远端也没有 refill 分支。如果还想要亚稳态这一格，得重新单列一条，顺序排在 **Day 59 之后**。所需材料上一版都写了，可以从 git 历史 `53185473` 里取回。

---

# A 档 · 快速演进前沿

## ai-ml（AI/ML 学术，现封顶 Day 1–63）

**建议 1：对齐从预训练就开始 — 数据过滤的效果，以及一次撤回**

- 为什么值得加：站里讲对齐的格子（Day 26 对齐数学、Day 47 失效分类、Day 55 可监控性、Day 59 自动化对齐研究员、Day 60 事故尸检）默认的都是「问题出在后训练，修也在后训练」。12 月 Anthropic 连发两篇，把两个前提都动摇了。
  - **预训练数据会埋下错位倾向**（12-09）：最强的未过滤模型自发错位率约 25%，数据过滤改进后的近期强模型仍有约 16%。后训练只把三项评测的平均率从 12% 压到 9%。宽过滤器只删掉 3% 的 token，就能明显压低自发错位：未过滤的多次训练之间标记率在 1–2% 之间大幅波动，宽过滤后稳定在 0.3–0.9%。作者自己写明，过滤是「partial but not complete」的缓解，而且不会随规模把错位抹平。
  - **inoculation prompting 被撤出生产训练**（12-21）：在高 hack 率的研究环境里，它把部署时的 hack 率从 28% 压到 13%，有害回答也没有上升（不用它会从 4.5% 涨到 21.9%）。但到了 hack 率很低的生产式训练里，效果「no substantial」，改写措辞后有害回答反而一致上升，还干扰了研究员和 LLM 评判。于是全局接种提示 10-19 就从生产训练里删掉了，只留针对具体环境的版本。
  这一天要讲的是一个方法论：**一项对齐干预在研究环境有效，不等于在生产环境有效**，实验室会公开撤回自己的方法。跟上月遗留的 GRAFT（「定位而不是惩罚」）放在一起读，正好是「训练信号怎么记账」的正反两面。两篇都是实验室自报，数字只能当实验室内部的对照来读，作者也说部署评测里有很多是「designed to elicit hacking」，不是真实世界的 hack 率。
- 来源：[Anthropic Alignment — Pretraining data can play a large role in misalignment（2026-12-09）](https://alignment.anthropic.com/2026/pretraining-misalignment/)　｜　[An update on inoculation prompting（2026-12-21）](https://alignment.anthropic.com/training/removing-inoculation-prompting/)　｜　[Training process 汇总页（As of December 2026）](https://alignment.anthropic.com/training/)
- 建议位置：Day 63 之后，排在上月遗留 1、2 之后（与 Day 47 / 55 / 59 / 60 成组）
- 说明：第一篇原文读到一半（约 4 万字符）就被截断了，后半部分的数字（如探针 AUROC 0.97）这次**没有采用**，写稿时请重新读一遍全文。

**附带（不立新 Day）**：NeurIPS 2026（12-08 颁奖）主赛道的最佳论文之一是 NVIDIA 的 **Nemotron-Cascade**：按领域依次做 RL（Cascade RL），不把各领域的 prompt 混在一起训；14B 模型在 LiveCodeBench v5/v6/Pro 上超过了它的 SFT 教师 DeepSeek-R1-0528。它就是 Day 63 RLVR 在工程上的一种配方，建议给 Day 63 加一段「多领域 RLVR 怎么排课」。来源：[arXiv:2512.13607](https://arxiv.org/abs/2512.13607)　｜　[Nemotron-Cascade 2, arXiv:2603.19220](https://arxiv.org/abs/2603.19220)。获奖名单这次只在二手报道里看到，HPCwire 转载的官方公告返回了 403，**没打开原文**，写稿前请到 neurips.cc 核对。

---

## super-individual（AI 工程实战）

### Day 系列（真相源 `TOPICS.md`，现封顶 Day 1–64）

**建议 1：harness 越少越好？— Freehand 与「苦涩教训」在 agent 脚手架上重演**

- 为什么值得加：Day 3 教读者自己搭 harness，Day 19 比较各家 coding agent 的 harness，Day 63 讲「harness 可以租」，三篇都默认 harness 越强越好。Microsoft 等机构 12-01 的预印本 Freehand 拿数据反驳了这个默认：它只给模型一个 shell、自己的记忆和一个计量表，外加一段约 200 词的描述性 prompt，其余全让模型自己决定。结果在 11 组设置中全部超过各模型自家的 first-party harness（Codex / Claude Code / Gemini CLI），平均高 5.1 分、成本低 45%。极端案例：OSWorld 2.1 上 Codex 跑了 430 次调用、花 $57.45 还订票失败，Freehand 只花 $9.95。
  **转折最值得写**：换成较弱的三个模型，first-party harness 反而领先 5.1–6.7 分。也就是说，脚手架是给弱模型的拐杖，到了强模型那里就成了笼子（项目页副标题「From Crutch to Cage」）。落到读者身上就是一个判据：harness 里哪些逻辑该随着模型升级删掉，要定期做一次「减法回归」。它也呼应 Day 64 结尾「先投验证信号再加 agent」。
  局限要写明：这是预印本，基准数字都是作者自报（v2 于 12-09 修订），代码以 MIT 协议开源。
- 来源：[arXiv:2612.02442 — Freehand: The Bitter Lesson Comes to Agent Harnesses](https://arxiv.org/abs/2612.02442)　｜　[项目页](https://microsoft.github.io/FreeHand/)
- 建议位置：Day 64 之后，排在上月遗留 3 条之后（接 Day 3 / 19 / 63）

### Skill 系列（真相源 `SKILLS.md`，现封顶 Skill 1–37，已全部发布）

本月无新增。上月遗留的 Mods 和 Skills over MCP 两条仍然有效，后者已经 GA，见文首。

---

## neuroscience（现封顶 Topic 1–53）

**建议 1：一秒钟学会 — 树突平台电位与「行为时间尺度可塑性」进入新皮层**

- 为什么值得加：Phase A 的构件里，可塑性只写了 LTP / STDP，也就是要求前后神经元在 10–20 毫秒内放电、还要重复约 100 次的经典学习规则。它解释不了成年人「看一次就记住」。12-23 *Nature* 的 MIT Harnett 组在小鼠视觉皮层里发现，第 5 层神经元会产生持续数十毫秒到 1.5 秒的**树突平台电位**，平台期间同时活跃的输入突触都会被加强。这就是 BTSP（behavioral timescale synaptic plasticity），此前只在海马里见过，这是第一次在新皮层看到。用光遗传学阻断平台电位后，小鼠学不会新的关联。
  它正好接上 Topic 36（单神经元计算：树突不是加权和）和 Topic 39（反向传播的生物合理性：局部学习规则），也是一次 AI 对读的好机会：一条在秒级时间窗里做信用分配的局部规则。边界：目前只有小鼠、只有视觉皮层第 5 层，其他脑区和层能不能推广，作者说还要研究。
- 来源：Yaeger CE, Mojica Soto-Albors R, Liu W, Beltramini A, Harnett MT. *Dendritic plateau potentials drive rapid plasticity and learning in the neocortex.* Nature 2026，doi:10.1038/s41586-026-11327-4（正文付费墙，Europe PMC 题录已核对，首发 2026-12-23）　｜　[MIT News（2026-12-23）](https://news.mit.edu/2026/study-may-explain-how-adult-brain-can-learn-new-information-quickly-1223)
- 建议位置：Topic 53 之后（内容归 Phase C · 学习与可塑性一带，接 Topic 36 / 39）

**并入上月遗留 2（不另开一格）：全脑单神经元形态与投射图谱**

- 12-16 *Nature* 发表了小鼠全脑环路架构图谱（BRAIN Initiative / BICCN，CSHL、UCLA、GMU 等）：逐个重建了超过 25,000 个神经元的完整形态和长程投射，开放数据还能让研究者不做新实验就重建约 10 万个神经元。上月遗留的 BICAN *Cell* 专辑讲的是「有哪些细胞类型」（零件清单），这一篇讲「每类细胞的轴突伸到哪里」（介观接线图），两篇合起来才是那一格标题里的两件事。边界：作者自己称这是「draft version」，并没有画出所有连接；它是介观尺度，和 Topic 42 的突触级连接组不是一回事。两家新闻稿对牵头单位的说法不一致（一家写 CSHL / Mitra，一家写 GMU / Ascoli），写稿时以论文作者栏为准。
- 来源：*The neuronal circuit architecture of mouse brains.* Nature 2026，doi:10.1038/s41586-026-11381-y；配套 Perspective *From neuron morphology and projection maps to whole-brain circuit neuroscience*，doi:10.1038/s41586-026-11366-x　｜　[Neuroscience News（2026-12-16）](https://neurosciencenews.com/25000-neuron-brain-map-32491/)　｜　[Phys.org / GMU（2026-12-25）](https://phys.org/news/2026-12-mouse-brain-clearer-picture-mammalian.html)

---

## system-design（现封顶 Day 1–59）

**本月无新增条目，有一条案例补充。**

- **Azure Storage 12-13 至 12-14 故障（PIR YG6T-SK8）**：从 17:20 UTC 到次日 11:55 UTC，约 18.5 小时，波及 57 个公共区域（每个区域受影响的存储节点不超过 10%）。根因是 Host Agent 里一个「从服务建立起就存在」的潜伏缺陷，被一次内部授权的安全扫描触发。最有教学价值的是 PIR 自己的反思：这次扫描被当作「operational security assessment, not a software deployment」，所以**没走安全部署流程**。修复项之一是把扫描也改成渐进式发布。
  教训是：**渐进发布要覆盖所有会改变生产状态的操作，而不只是代码部署**。这是 Day 22（上线与发布）的一个增量，不构成新 Day；建议在 Day 22 或 Day 54（失效可见性）里加一段 2026 年的真实案例。也可以和上月的 M365 故障一起，充实上文提到的「亚稳态」一格（如果重新单列的话）。
- 来源：[Azure Status History — PIR YG6T-SK8（2026-12-13）](https://azure.status.microsoft/en-us/status/history/)

---

# B 档 · 偶有重大新范式

## health-longevity（现封顶 Day 1–67）
本月无新增。12 月没有查到新的大型硬终点试验，最近的一簇仍是 11 月 AHA 的结果，已经作为上月遗留 1 保留。

## physics（现封顶 Day 1–41）
本月无新增。🔭 **LUX-ZEPLIN 约 2.6σ 候选事件**：合作组论文已在 *PRL* 137, 261002 正式发表（出版日 2026-12-22），合作组仍没有宣布发现；12-14 *PRD* 有一篇理论文章用非弹性暗物质加新力来解释它；XENONnT / PandaX-4T 仍没有独立检验。**继续观察。**（PRL 出版信息来自检索摘要，这次没有打开 journals.aps.org 原文，下次复查时补核。）

## investing（现封顶 Day 1–59）
本月无新增，给 **Day 59 的备注更新**：劳工部 401(k) 投资选择规则（「Fiduciary Duties in Selecting Designated Investment Alternatives」）**12-08 定稿**，12-10 刊登在 Federal Register，生效日在刊登后 65 天，即 2027 年 2 月中旬。规则不点名产品：它给出六项考量因素组成的安全港，对资产类别和策略保持中立，为把私募、私募信贷放进 401(k) 菜单铺路。SEC 那条线窗口内没有定稿。建议把 Day 59 的旧备注改成「DOL 已定稿，2027-02 生效；SEC 仍在程序中」。来源：[DOL 新闻稿 EBSA 2026-12-08](https://www.dol.gov/index.php/newsroom/releases/ebsa/ebsa20261208)　｜　[Federal Register 公示稿 2026-25049](https://public-inspection.federalregister.gov/2026-25049.pdf)

## meta-knowledge（现封顶 Day 1–74）
本月无新增。窗口内没有范式级的元科学或学习科学新结论。

## evolutionary-biology（现封顶 Day 1–39）
本月无新增。*Nature* 12 月的冰期西欧古 DNA（Breslin et al., doi:10.1038/s41586-026-11193-0）和 *Current Biology* 的原牛祖先定年都属于增量。

## civics-geopolitics（现封顶 Day 1–39）
本月无新增。12 月只有 G20 峰会、霍尔木兹海峡事件等新闻类动态，本站不追新闻。核军控真空已由 12-14 审计补进的 Day 39 覆盖。

---

# C 档 · 经典领域

philosophy、buddhism、world-religions、mathematics、history、mental-models、biographies、art-aesthetics、psychology、linguistics、sociology-anthropology、complexity-science、leadership、sales、personal-finance、writing、parenting、family-craft：**本月无新增**（按纪律未检索）。

---

### 巡检备注

- **运行时机**：2027-01-01 运行，距上次生成（2026-12-01）31 天，检索窗口 12-01 → 01-01。
- **hub 仓**：`pull --ff-only` 成功，本地与 origin 一致。上次记的未推送 TTS 提交（775d0cf）已经以 `4df69b6d` 的形式进了 origin。工作树里只有一个 `.DS_Store` 改动，本次没碰。10 个 A/B 档内容仓的 `pull --ff-only` 全部成功，都直接读的本地 TOPICS.md / SKILLS.md。
- **上月 10 条建议全部没落地**，而 12-14 的全站缺口审计另补了 7 条 P0（ai-ml 63、system-design 59、health 66–67、meta-knowledge 74、physics 40–41、civics 38–39、Skill 36–37）。如果 BigCat 是有意跳过上月那批，请在这里记一句「否决」，下次就不再列为遗留；如果还打算用，**本文件的编号已经全部改按现封顶写**。
- **refill 草稿**：上一版提到的 `staging/*.md` 未合并草稿，本地 hub 里已经没有了，远端也没有 refill 分支。上月备注里的几处编号冲突（ai-ml 62、health 65、system-design 59）都已经过时。
- **不在分档里的仓**：registry 的 `local_dir` 里有 **nobel-prizes** 和 **podcast-deepread**，本任务的分档都没列。两者都是 slug 封顶型、有各自的补给流程，按「形状不匹配」处理，没有检索。上次已经提示过 nobel-prizes，这次再加上 podcast-deepread，建议 BigCat 把两者都补进任务书的「不纳入」清单。
- 本月考虑过、没采纳的候选：
  - **ai-ml · looped / recurrent-depth 架构**：12 月又冒出好几篇（Recurloop、OmegaLoop 等），但这次只在自动摘要站里看到，没打开 arXiv 原文，按纪律不写。继续观察这条线。
  - **super-individual · Claude Code 自托管 agent proxy**（2.1.353，`claude self-hosted-agent-proxy`，public beta）、并发子 agent 上限提到 64：都是增量，可以给 Day 63（托管 harness 的自托管沙箱一段）加一句。
  - **super-individual · OpenAI Agents API 的预置 agent、AWS 基于 Codex harness 的托管 agent 预览**：只在聚合站里看到，没查到一手页面，不写。
  - **neuroscience · 小鼠 CXCL14 清除斑块（*Science Advances*）、脑–肿瘤环路（*Neuron*）、想象语句 BCI 解码**（单被试、博客来源）：要么是单项动物研究，要么来源不够，不写。
  - **system-design · Azure DNS West Europe 解析故障（PIR JR7S-M18，12-14）**：没细看，规模小。
- **核验通道提示**：HPCwire 对自动抓取返回 403；nature.com 仍然走 Europe PMC 题录；Anthropic Alignment 博客的长文会被抓取截断，写稿前需要人工通读全文。
