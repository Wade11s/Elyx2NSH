# Cape / Elyx / Doop 对比：设计完成后的 design-to-code

> 依据各家官网、文档与 GitHub 仓库（抓取时间：2026-12）。三款都是「agent-native 设计画布」，但**设计产物形态不同**，这决定了 design-to-code 的路径完全不同。

## 一句话结论

| 工具 | 设计产物 | design-to-code 的本质 |
| --- | --- | --- |
| **Cape** | 本地文件夹里的 **真 HTML + CSS**（每 frame 一套） | 设计文件就是可运行的 Web 代码，agent 直接读改写，再"搬"进项目组件 |
| **Elyx** | 自有标记语言 **`.elyx`** 纯文本，放在代码仓库里 | 符号化的设计语言 + CLI 导出（`elyx css` / `elyx tokens`）+ 双向 code 链接，agent 做**语义翻译** |
| **Doop** | 云端 canvas 上的 frame = **sandbox iframe 里的真 HTML** | HTML 即交付物：`styleguide.md` + Copy HTML + ready-for-dev 审批 + GitHub PR |

---

## 1. Cape（cape.so，HeroUI 出品）

**定位**：给 agent 用的最快设计画布。原生 macOS（Rust，~50MB，macOS 26+），Beta v0.3.10。

**设计产物**
- 一个 Cape 项目 = Mac 上的一个文件夹，每个 frame 是真实的 `index.html` + `style.css`。
- token / theme 落成 CSS 变量，可整项目或单 frame 换主题。
- 可以从 Figma / Paper 粘贴单个 frame 过来继续编辑。

**agent 接入**：本地 MCP（`http://localhost:4510/mcp`，端口 4510–4525）+ 免费账号的 Remote MCP（claude.ai / ChatGPT / Codex）。

**MCP 工具（决定了它能做什么）**
- 读：`read_page` / `read_selection` / `read_frame`（取 HTML+CSS，可指定 selector）/ `read_layers` / `read_styles`（computed style）/ `read_tokens` / `read_image` / `get_screenshot`
- 写：`write_frame`（整帧自包含 HTML 文档）/ `edit_frame` / `set_tokens` + `apply_tokens`
- 其它：`read_comments` / `answer_comment`、`generate_image`、`export_frame`（PNG）、`finish_working`

**design-to-code 路径**
1. 设计完成 → frame 已经是 HTML/CSS 文件。
2. agent 用 `read_frame` / `read_styles` / `get_screenshot` 拿到结构+计算样式+视觉对照。
3. 官方 workflow「Build a Cape frame with Codex：把选中的设计对齐到仓库里已有的组件」——即**由 agent 把 HTML 翻译成你项目的组件代码**，Cape 本身不产出组件、不产出 token 映射表。
4. 没有 Git 集成、没有 design↔code 双向链接、没有漂移检测、没有签核状态。`export_frame` 只有 PNG。

**价格**：Free 全功能本地 + 无限本地 MCP 调用；Pro $10/月（跨 Mac 同步、团队编辑、图像/SVG 生成额度）。

**风险**：Beta；仅 macOS；自家 benchmark（"比 Figma 省 52% token"）是厂商自测，样本仅 4 次运行。

---

## 2. Elyx（elyx.design，2026-12 出 beta）

**定位**：design-as-code。设计是仓库里的纯文本 `.elyx` 文件，配一个编辑器 + 免费 CLI。macOS / Windows / Linux。

**设计产物**
- 新造的一门设计标记语言（`.elyx`）：stack/grid 布局（≈ flexbox / grid）、token、`@context`（主题/语言/断点）、`@variant`、组件实例与 override、`connections`（流程跳转）。
- 文件与代码同仓，设计系统可以拆成多项目依赖（`elyx.json` + `elyx.lock`）。
- **Code components**：真实 React 组件直接跑在画布上（`elyx code convert` / `elyx code preview` 反向把 tsx 转成 Elyx）。

**agent 接入**：免费 CLI 即可，**不需要 MCP**。官方发两个 skill：`elyx`（读写/校验/渲染/评论）和 `elyx-code`（设计↔代码翻译的方向、概念映射表、更新既有对应关系的规则），另有 Claude Code / Codex / Cursor 插件。

**design-to-code 路径（最"工程化"的一条）**
1. `elyx tree` / `find` → 拿到**解析后**的层树（layout、token 绑定、instanceOf、override），而不是原始文本猜测。
2. `elyx css` → 直接写出一份样式表：每个渲染层一个 class，stack→flexbox，token→CSS 自定义属性带 fallback（`var(--ms-gap-xlarge, 20px)`）；`--format json` 给结构化规则。
3. `elyx tokens` → token JSON；Vite 项目用 `@elyx-design/vite-plugin-tokens` 直接产出**带类型的** CSS 变量，和设计同源更新。
4. 组件映射不是靠猜：code component 上挂 `meta.code`，设计师可 **Go to React Source**，代码侧用一行注释回指 `.elyx` 文件与层；agent 能顺着链接找实现。
5. 治理：设计走 Git（分支、review、worktree、冲突解决），CI 里跑 `elyx diagnostics`；`elyx-code` skill 明确要求"更新要改既有实现，而不是重新造一遍"。
6. 官方的立场很直接：**不做 developer handoff**——"当设计与代码并排放着，它就是 agent 最好的上下文"。

**价格**：编辑器 + CLI 免费；Pro €20/月（Jets 多 agent 并行、share link、评论）。

**风险**：必须学一门新 DSL；`.elyx` 不是可运行代码，落地一定经过一次"翻译"，质量取决于 agent + skill + 你项目的 token/组件规范；编辑器闭源。

---

## 3. Doop（doop.design，开源，AGPL-3.0）

**定位**：Paper.design 的开源替代，**多人协作**画布，人和 agent 同时设计。Web + macOS/Windows/Linux 桌面端 + iOS/iPad。

**设计产物**
- Canvas（`/c/<id>`）装 Frames，**每个 frame 在 sandbox iframe 里渲染真 HTML**。
- 可自托管：一个 Docker + Postgres，`bun run dev` 零配置。

**agent 接入**：`https://doop.design/mcp`（streamable HTTP + OAuth，一条命令接 Claude Code / Codex / Cursor / ChatGPT）；也可用 `doop` CLI（`npm i -g @doop-design/cli`）；有内置 Doop Agent（六个角色，跑在你自己的模型账号上）。

**design-to-code 路径（最"交付流程"的一条）**
1. **Ready for dev 审批**：审批绑定到**具体版本**，HTML 或尺寸一变立刻变回 `Needs review`；agent 通过 `get_canvas` / `get_frame` 读 `approvalStatus`，也能 `set_frame_approval`（记在你名下、标注 via Claude Code，agent 不会自己批准）。官方建议 prompt："实现 Checkout 画布上所有 ready for dev 的 frame，用画布的 styleguide.md 做 token；跳过 needs review 的并告诉我"。
2. **styleguide.md**：`/api/canvases/<id>/styleguide.md` = token 表格 + `:root` CSS + 画布上所有 style guide，直接丢进仓库当 `DESIGN.md`。
3. **token 导出**：JSON / CSS / **Tailwind v4 `@theme`**（`--color-*`、`--spacing-*`、`--radius-*`、`--font-*` 命名直接对齐）/ Markdown。
4. **代码本身**：Copy HTML；CLI 的 `pull → 本地 designs/*.html 编辑 → push` 循环（带版本冲突检测，exit 3，`doop diff` / `--force`）；`doop wait` 阻塞等人给反馈。
5. **GitHub PR**：pricing 表里"Canvas to code — GitHub pull requests"，直接从画布开 PR。
6. 其它导出：PNG / JPG / PDF / 分层 PSD / Canva / **可编辑 Figma 图层**（给不写代码的干系人）。
7. 每 frame 独立版本历史（50 版，可按 burst 回滚）+ 设计记忆（钉住范本 frame、沉淀风格规则供所有 agent 遵守）。

**价格**：Free（无限 canvas/frame/agent，自带 agent）+ Organization $20/editor/月；自托管社区版 $0（AGPL），企业版商业授权（SSO/SCIM/审计）。

**风险**：AGPL 的网络 copyleft（改后对外提供服务需开源）；"设计质量"取决于 agent 写的 HTML——它不强制设计系统约束，靠 style guide 与审批兜底；文档生态比 Elyx 浅。

---

## 关键维度横向对比

| 维度 | Cape | Elyx | Doop |
| --- | --- | --- | --- |
| 产物形态 | HTML+CSS 文件（真代码） | `.elyx` DSL（符号化） | 云端 frame 内的真 HTML |
| 落地需不需要"翻译" | 需要（HTML→你的组件） | 需要（DSL→CSS/组件，有工具链辅助） | 需要（HTML→你的组件，但 HTML 已在仓库/PR 里） |
| agent 入口 | MCP（本地/远程） | **CLI + skills**，无需 MCP | MCP + CLI + 内置 agent |
| token → 代码 | CSS 变量（`read_tokens`） | `elyx tokens` + Vite 插件产出**带类型**变量 | styleguide.md / JSON / CSS / **Tailwind @theme** |
| 组件映射 | 无（靠 agent 读仓库） | **code components + `meta.code` 双向链接** | 无（靠 styleguide + 仓库约定） |
| 漂移/一致性治理 | 无 | Git + `elyx diagnostics` + CI + drift check 实践 | ready-for-dev 版本绑定 + 审批失效 + 版本历史 |
| 签核/交付闸门 | 无 | review 流程（Git） | **强：`approvalStatus` 暴露给 agent** |
| 多人协作 | Pro 同步 + 评论 | Pro 评论 + share link | **原生实时多人**（光标/跟随/线程评论/活动流） |
| 原型/流程 | 无 | `connections` 声明（agent 可读） | 可点原型 + `data-doop-*` 属性，agent 可写 |
| 平台 | macOS only | macOS/Win/Linux | Web + 全平台桌面 + iOS |
| 开源/自托管 | 闭源 | 编辑器闭源，CLI 免费 | **AGPL，可自托管** |
| 价格（编辑） | $0 / $10 | 免费 / €20 Pro | $0 / $20 Org（自托管 $0） |
| 反向（code→design） | 粘贴 Figma/Paper | `elyx code convert`（tsx→Elyx） | 网页/整站导入、Figma/PSD/Canva 导入 |

## 怎么选

- **只要"设计完立刻变代码"，人少、追求速度** → **Cape**。帧就是 HTML/CSS 文件 + MCP 直读，是三者中最短的路径；代价是没有任何工程治理（无 Git、无链接、无签核），且 Beta + 仅 macOS。
- **设计系统要长期与代码同源、要 review/CI/多品牌主题** → **Elyx**。唯一提供"设计↔代码双向链接 + 带类型 token 管线 + Git 工作流 + 明确翻译规范（skill）"的方案；代价是新 DSL 的学习与生态成本。
- **团队协作 + 交付闸门（谁批准了什么版本）+ 想自托管** → **Doop**。ready-for-dev 版本绑定、styleguide.md 当 DESIGN.md、Tailwind 直出、GitHub PR，是三者中唯一把"设计签字 → 实现"做成产品机制的；代价是 AGPL 与仍需 agent 做落地翻译。

## 一个务实的组合判断

三者其实解决不同环节，可以叠：Cape/Doop 做**快速探索与多方案**，Elyx 做**沉淀到设计系统并和代码双向锚定**。如果只能选一个、且团队已经在用 agent 写前端：**Doop**（流程最完整、开源可控）或 **Elyx**（治理最严谨、产物最可读）优先于 Cape；Cape 更像"带画布的 agent 前端生成器"，而不是 design system 基础设施。

## 来源

- Cape：https://cape.so · /pricing · /docs · /docs/mcp · /docs/tools · /docs/mcp-tool-reference · /workflows · /compare
- Elyx：https://elyx.design/docs · /docs/ai/elyx-cli · /docs/ai/elyx-skills-plugin · /docs/editor/exporting-designs · /docs/reference/designing-elyx-in-elyx · /docs/pro/accounts-and-pro · /llms.txt
- Doop：https://doop.design/docs · /docs/get-started · /docs/cli · /docs/handoff · /docs/tokens · /pricing · https://github.com/doop-design/doop
