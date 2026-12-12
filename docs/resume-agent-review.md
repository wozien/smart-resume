# 简历 Agent 现状分析、弊端与产品/UX 优化建议

> **分析范围**：基于当前代码库（Agent 后端路由、Prompt 与工具定义、三列工作区前端、个人中心简历概况、设置页与导出链路）进行梳理。
> **聚焦维度**：Agent 能力设计、数据/状态一致性、产品功能闭环与 UX 交互体验（暂不涉及网站性能层面）。

---

## 一、当前简历 Agent 实现思路概览

项目整体采用 **「Markdown 单一真源 + 单工具 Agent Loop + 三列对话/产物工作台（Artifacts 形态）」** 的轻量架构，核心链路如下：

```mermaid
flowchart LR
    A[首页对话输入舱 / 导入 .md] -->|POST /api/resumes| B[创建简历记录]
    B -->|sessionStorage 暂存首句| C[进入三列工作区 /resumes/id]
    C -->|useChat POST /messages| D[后端 streamText + BYOK]
    D -->|body 为空 -> 创建模式\nbody 非空 -> 润色模式| E[buildSystemPrompt]
    D -->|唯一工具| F[writeResumeBody 全量覆写 DB]
    F -->|旧正文存入 previousBody| G[(PostgreSQL resumes)]
    D -->|onFinish 重新拉取 GET /resumes/id| H[刷新右侧预览 / CodeMirror 源码]
```

### 核心模块与设计要点

| 维度 | 实现方式 | 关键文件 |
| --- | --- | --- |
| **内容真源** | 整篇 Markdown 存在 `resumes.body`，按 `## ` 二级标题解析文首与 5 个约定章节（个人总结、工作经历、教育经历、项目经历、技能）并映射到单栏/双栏槽位 | `src/db/schema.ts`、`src/lib/resume-sections.ts`、`docs/adr/0001-markdown-as-resume-body.md` |
| **对话与模式切换** | 每份简历绑定一条 `resume_messages` 记录；每次请求根据 `resume.body` 是否为空动态切换「创建采访」与「全文润色」系统提示词 | `src/lib/resume-prompts.ts`、`docs/adr/0004-one-conversation-per-resume.md` |
| **Agent 与模型** | BYOK 模式（用户自配 OpenAI 兼容接口与密钥）；基于 Vercel AI SDK `streamText` + `stopWhen: stepCountIs(4)`，仅提供单一工具 `writeResumeBody` 全量覆写正文 | `src/app/api/resumes/[id]/messages/route.ts`、`docs/adr/0005-user-owned-model-config.md` |
| **修订与回滚** | 仅在 AI 调 `writeResumeBody` 前将旧 `body` 写入 `resumes.previousBody`；点击「恢复修订」时互换 `body` 与 `previousBody` | `src/app/api/resumes/[id]/restore/route.ts` |
| **三列工作台** | 左栏（简历列表）、中栏（Agent 对话）、右栏（预览 / CodeMirror 源码切换 + 模板切换 + PDF/Word 导出）；右栏在 `useChat.onFinish` 后重新拉取刷新 | `src/components/workspace-page.tsx`、`src/components/agent-chat-pane.tsx`、`src/components/resume-artifact-pane.tsx` |

---

## 二、当前实现的核心弊端

### 1. Agent 架构与工具设计局限

#### 1.1 仅支持“整篇全量覆盖”，局部润色风险高
- **代码位置**：`src/app/api/resumes/[id]/messages/route.ts`（`writeResumeBody` 工具定义）
- **问题**：无论用户是“从零生成”还是“只把第二段项目经历的某一句加上指标”，模型都必须输出整篇 Markdown。在长内容或弱模型下极易出现：
  - 偷懒省略未改段落（输出 `……其余部分不变`）；
  - 误删已有经历或改乱用户手工调好的排版格式。

#### 1.2 无变更审核门禁（无 Diff 预览），直接覆盖落库
- **代码位置**：`src/app/api/resumes/[id]/messages/route.ts`（工具 `execute` 直接 `db.update`）
- **问题**：AI 一执行工具就直接覆写正文，用户无法直观对比改前/改后差异（Diff），也不能选择「接受 / 拒绝 / 部分采纳」，只能事后盲目点「恢复修订」。

#### 1.3 单层修订历史且“恢复修订”语义混乱
- **代码位置**：`src/db/schema.ts`（`previousBody` 单字段）、`src/app/api/resumes/[id]/restore/route.ts`、`src/components/resume-artifact-pane.tsx`
- **问题**：
  - 仅保留最近 1 次 AI 改写前的正文，连续让 AI 润色 2 轮就会永久丢失最初版本；
  - 恢复接口是把 `body` 与 `previousBody` 互换，但按钮文案始终显示「恢复修订」，用户点完后无法分辨当前是第几版，也分不清再点一次是“继续回退”还是“撤销恢复”。

#### 1.4 System Prompt 过于单薄，缺乏简历领域规范与防幻觉约束
- **代码位置**：`src/lib/resume-prompts.ts`（全文 26 行）
- **问题**：
  - **无防编造铁律**：简历场景最忌讳模型自行编造业绩数字、公司或技术栈，当前 Prompt 未作任何限制；
  - **无采访节奏约束**：创建模式仅写“先用简短问题采访用户”，模型经常一次性抛出十几条问卷，造成用户压迫感与流失；
  - **无写作/格式规范**：未约定公司/职位/时间行格式、STAR 法则写法、条目字数控制及禁用多余一级标题等规则，导致不同模型产出排版质量波动大。

---

### 2. 对话流与状态同步缺陷

#### 2.1 手动编辑与 AI 改写存在静默覆盖竞态
- **代码位置**：`src/components/workspace-page.tsx`（`handleBodyChange` 600ms 防抖保存、`useChat.onFinish` 全量 `setBody(fresh.body)`）
- **问题**：
  - 用户在右侧改完源码后 600ms 内立刻发消息，服务端读取的仍是旧正文；
  - AI 流式生成期间如果用户在右侧手动改字，对话结束时的 `onFinish` 会直接拉取服务端正文并静默覆盖用户刚敲的内容。

#### 2.2 缺少中止生成（Stop）与失败重试机制
- **代码位置**：`src/components/agent-chat-pane.tsx`（生成中禁用提交按钮）、`src/app/api/resumes/[id]/messages/route.ts`（调用模型前先插入用户消息）
- **问题**：
  - 未接入 `useChat().stop()`，AI 方向跑偏或卡顿时用户只能干等（最长 60s）；
  - 用户消息在调用模型之前即已入库，一旦模型接口报错（Key 失效、限流、超长），刷新后会残留孤立的未回复用户消息，且没有「重新生成 / 编辑重发」入口。

#### 2.3 工具调用卡片刷新即丢失，流式生成过程右侧不联动
- **代码位置**：`src/app/api/resumes/[id]/messages/route.ts`（`onFinish` 仅存 `text`）、`src/components/agent-chat-pane.tsx`（`WriteResumeToolCard`）
- **问题**：
  - `resume_messages` 表只持久化最终纯文本，不存 tool call 元数据。刷新页面后，对话中的「已将最新正文写入右侧简历」操作卡片全部消失；若该轮模型只调用工具未附带文字，仅剩一句生硬的“已根据对话更新正文。”；
  - 前端虽已收到 `tool-writeResumeBody` 的流式 `input.markdown`，却只拿来统计字数，右侧预览要等到整轮结束重新拉取才更新，缺乏即时反馈。

#### 2.4 长对话上下文无清理与隔离出口
- **代码位置**：`src/app/api/resumes/[id]/messages/route.ts`（全量传递 `messages`）
- **问题**：多轮打磨后，历史消息堆满过时草稿与已推翻的讨论，容易与最新正文产生指令冲突；界面未提供“清空对话重新开启润色（保留正文）”的出口。

---

### 3. 产品核心链路断层

#### 3.1 个人中心「简历概况」成为数据孤岛
- **代码位置**：`src/components/account-page.tsx`、`src/components/resume-overview-panel.tsx`、`docs/adr/0006-user-resume-overview.md`
- **问题**：用户在个人中心花费大量时间填好了结构化的基本信息、工作经历、项目经历、教育与技能，但在新建简历或与 Agent 对话时完全无法复用——既不能一键复制初始化到新简历，Agent 也读不到，造成显著重复劳动。

#### 3.2 网页预览与文件导出严重“所见非所得”
- **代码位置**：`src/components/settings-page.tsx`、`src/components/resume-preview.tsx`、`src/lib/export-pdf.ts`、`src/lib/export-docx.ts`
- **问题**：
  - **样式配置不生效于导出**：设置页提供的 5 种主题色、3 种字体、字号、行高、字间距、章节间距全部仅存于 `localStorage` 并只影响网页预览；
  - **PDF 导出降级严重**：`export-pdf.ts` 写死了靛蓝色与固定字号，且 `stripMd()` 剥离了粗体、斜体、超链接等 Markdown 富文本样式；
  - **Word 导出忽略模板**：`export-docx.ts` 的 `_templateId` 参数完全未使用，双栏模板导出 Word 仍退化为单栏；
  - **缺少 A4 分页与页数指示**：求职者最核心的“有没有超出一页纸”诉求在右侧预览中完全不可见。

#### 3.3 简历导入仅支持 `.md`，脱离真实求职者习惯
- **代码位置**：`src/components/app-shell.tsx`、`src/components/app-frame.tsx`
- **问题**：仅接受 `.md` 文件上传。绝大多数求职者手头只有旧版 PDF / Word（`.docx`）简历或招聘网站导出的简历，无法直接导入润色，冷启动门槛过高。

#### 3.4 左右双栏缺乏内容级联动
- **代码位置**：`src/components/resume-preview.tsx`、`src/components/markdown-source-editor.tsx`
- **问题**：用户在右侧预览中看到某段经历写得不够好，无法点击该章节或划词直接发起“定向润色”，只能回到对话框费力用自然语言描述位置（如“帮我改工作经历里第二家公司的第三条”）。

---

### 4. 关键 UX 细节缺口

| 编号 | 缺陷点 | 现状位置 | 体验影响 |
| --- | --- | --- | --- |
| U1 | **无“复制简历”功能** | `src/components/app-frame.tsx` | 违背“一职一简历、复制改写”的高频场景，侧边栏只有新建和删除，无法基于已有简历快速派生投递新岗位的版本 |
| U2 | **标题命名粗糙** | `src/components/app-shell.tsx`（`deriveTitleFromPrompt`） | 首页输入首句硬截断前 18 字当标题（如 `我想从零创建一份中文简历，请一步步…`），侧边栏列表辨识度差 |
| U3 | **BYOK 模型配置摩擦大** | `src/components/settings-page.tsx` | 缺少主流服务商（DeepSeek / OpenAI / 通义千问 / 硅基流动 / OpenRouter 等）的快捷预设，无「测试连接」按钮；首页未配模型时提交会先建出垃圾空白简历再跳转拦截 |
| U4 | **侧边栏信息密度不足** | `src/components/app-frame.tsx` | 简历较多时缺少搜索、更新时间、内容状态标识（空稿/已成稿）和目标岗位标签 |
| U5 | **空状态操作校验前置不足** | `src/components/resume-artifact-pane.tsx` | 正文为空时「导出」按钮未禁用，点击发请求报错后才弹出 toast 提示 |

---

## 三、产品功能与 UX 优化建议

### P0：筑牢 Agent 核心可用性与信任感（优先落地）

#### 1. 升级 Agent 工具集：局部精准修改 + Diff 审核流 + 多版本修订
- **细粒度工具拆分**：
  - 保留 `writeResumeBody` 仅用于首次生成或整篇重构；
  - 新增 `updateSection(sectionName, content)`、`replaceResumeSnippet(oldText, newText)`、`updateResumeTitle(title)`，让润色精准落到具体章节或句子，避免误伤未改内容。
- **变更提案与 Diff 预览（Human-in-the-loop）**：
  - Agent 提出修改后先作为「待确认提案」展示，右侧切换或弹出 **Inline / Split Diff 视图**高亮增删改句子；
  - 提供「全部接受 / 逐块接受 / 放弃」操作，用户确认后再正式写入正文。
- **多版本修订历史（Timeline）**：
  - 将单字段 `previousBody` 演进为 `resume_revisions` 表（记录每次 AI 修改或手动保存里程碑的内容、变更摘要、时间、关联消息 ID）；
  - 右栏顶栏提供「修订历史」抽屉，支持任意历史版本预览、与当前版对比及一键恢复。

#### 2. 补齐对话基础操控与状态防竞态
- **中止与重试**：生成中将发送按钮变为「停止生成」（调用 `useChat().stop()`）；为消息气泡补齐「重新生成」「编辑并重发」「复制」操作；优化失败消息处理，避免数据库残留孤立用户消息。
- **持久化工具卡片**：在 `resume_messages` 中增加结构化 `parts` / `metadata`（JSONB）存储工具调用记录与关联的 `revisionId`，页面刷新后依然能看到修改摘要卡片并一键跳转对比。
- **防覆盖保护**：
  - 发送消息前先强制 flush 正在防抖中的源码保存，确保服务端读到最新正文；
  - AI 写入变更期间给右侧源码加只读提示或合并提醒，彻底消除手动编辑被静默覆盖的风险。

#### 3. 打通「简历概况」到工作台（兼容 ADR-0006 复制原则）
- **一键初始化新简历**：首页和侧边栏「新建」旁增加「从简历概况创建」，将个人中心已填好的结构化经历一次性渲染为标准 Markdown 复制到新简历（仍保持简历独立，不产生主档联动耦合）。
- **按需引用工具**：为 Agent 增加只读工具 `readUserOverview`（或在输入框增加 `@简历概况` 引用开关），当用户要求“从概况里挑两段与后端相关的项目补充进来”时，Agent 可按需检索并针对性改写。

---

### P1：提升简历写作专业度与双栏协作体验

#### 4. 实现左右双栏深度联动（Copilot 级交互）
- **章节悬浮工具条**：右侧预览/源码的每个 `## 章节` 悬停出现轻操作条（「AI 诊断」「STAR 法则强化」「精简内容」「按 JD 改写」），点击后自动附带该章节上下文送入对话框。
- **划词微调（Inline Ask）**：在预览或源码选中任意一句/一段，弹出快捷指令条（强化动词 / 量化成果 / 缩短篇幅 / 自定义指令），实现指哪改哪。
- **流式草稿实时预览**：`writeResumeBody` 流式输出期间，右侧预览实时渲染正在生成的内容（配合“AI 正在撰写预览”标识），消除干等黑盒感。

#### 5. 重构简历领域 Prompt 与引导式采访体验
- **防编造与占位符策略**：在 System Prompt 明确约束严禁虚构真实数据或经历；需要量化时给出带占位符的示例改写（如 `将接口 P99 延迟从 [X]ms 降至 [Y]ms`），并主动追问用户真实指标。
- **分步采访与进度可视化**：创建模式下约束每轮聚焦 1 个维度（1~2 个具体问题），结合结构化状态输出在对话顶栏展示收集进度（如 `基本信息 ✓ · 工作/项目 1/2 · 教育 ✓ · 技能 待补充`），降低用户回答负担。
- **自动更新简历标题**：首次出稿后，Agent 自动调用 `updateResumeTitle` 将标题规范为「姓名 - 目标岗位」（如 `张三 - 高级前端工程师`）。

#### 6. 消除“所见非所得”并降低导入门槛
- **预览与导出样式统一**：
  - 将用户选定的主题色、字体、字号、行高、间距随导出请求一并下发（或采用统一的 HTML/Print 渲染管线生成 PDF），确保 PDF/Word 完整保留加粗、链接、主题色与双栏布局；
  - 导出按钮在空正文时直接置灰并给出 Tooltip 提示。
- **A4 分页预览与“一页纸压缩”**：
  - 在右侧预览叠加 A4 纸张比例与分页虚线提示（展示“当前约 1.2 页”）；
  - 超出 1 页时提供一键按钮「帮我智能压缩到 1 页内」，触发 Agent 识别冗余表述并精简。
- **多格式简历导入**：支持上传 **PDF / Word（`.docx`）** 或直接粘贴纯文本旧简历，服务端提取纯文本后自动交由 Agent 清洗整理为规范的 5 章节 Markdown。

---

### P2：求职场景的差异化增值能力

#### 7. 「岗位 JD 靶向定制」完整闭环
- **复制派生简历**：侧边栏简历项增加「复制简历」操作，方便用户基于主简历快速派生不同岗位投递版本。
- **简历级目标 JD 面板**：每份简历可绑定一段目标岗位 JD（持久化在 `resumes` 表），Agent 每次润色自动读取该 JD：
  - 输出 **JD 匹配度诊断卡片**（命中关键词、缺失技能、经历相关性建议）；
  - 给出可勾选的优化清单（如“前置 A 项目、弱化 B 经历、补充 K8s/高并发关键词”），一键执行改写。

#### 8. BYOK 模型配置与侧边栏管理打磨
- **模型配置向导化**：
  - 增加常见兼容服务商快捷预设（OpenAI / DeepSeek / 通义千问 / 豆包 / 硅基流动 / OpenRouter 等一键填充 `BaseURL` 与推荐模型名）；
  - 新增「测试连通性」按钮，保存前即可验证 Key 与模型名是否可用；
  - 未配置模型时在首页直接弹窗引导配置，不提前创建空白废简历。
- **简历列表与对话管理**：
  - 侧边栏支持按标题/岗位搜索、展示更新时间与空稿状态、支持快捷重命名与复制；
  - 对话顶栏增加「清空对话（保留正文）」按钮，方便用户随时清理长上下文开启新一轮独立润色。

---

## 四、建议迭代路线图汇总

| 优先级 | 改造方向 | 对应解决痛点 | 预期价值 |
| --- | --- | --- | --- |
| **P0** | 局部修改工具 + Diff 确认流 + 多版本修订历史 | 1.1、1.2、1.3 | 消除 AI 乱改/丢稿焦虑，大幅提升用户信任感 |
| **P0** | 对话 Stop / 重试 + 工具卡片持久化 + 防手改覆盖 | 2.1、2.2、2.3 | 补齐现代 AI 产品基础交互及数据一致性 |
| **P0** | 打通个人中心「简历概况」（一键初始化 + 按需读取） | 3.1 | 激活已有功能资产，减少重复输入 |
| **P1** | 右侧章节快捷菜单 / 划词微调 + 流式预览 | 2.3、3.4 | 从“左右割裂”升级为真正的双栏 Copilot |
| **P1** | 简历领域 Prompt 强化 + 引导式采访进度 + 自动命名 | 1.4、U2 | 显著提升首稿质量与新手留存率 |
| **P1** | 预览/导出样式统一 + A4 分页线 + PDF/Word 导入 | 3.2、3.3、U5 | 补齐“导入 → 润色 → 所见即所得导出”商业闭环 |
| **P2** | 复制简历 + 目标 JD 面板与匹配度诊断 | U1 | 打造“一职一简历”核心差异化竞争力 |
| **P2** | BYOK 预设与连通测试 + 侧边栏搜索/清对话 | 2.4、U3、U4 | 降低首次上手门槛，提升多份简历管理效率 |
