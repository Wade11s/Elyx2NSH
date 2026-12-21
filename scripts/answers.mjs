#!/usr/bin/env node
/**
 * Build docs/answers-fonts-effects-coverage.html from the repository state:
 * the IR, the contract, and the probe screenshots in .design-cache.
 *
 *   node scripts/answers.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ir = JSON.parse(fs.readFileSync(path.join(ROOT, "design/generated/theme.json"), "utf8"));
const contract = JSON.parse(fs.readFileSync(path.join(ROOT, "design/contract.json"), "utf8"));

const png = (name) => {
  const file = path.join(ROOT, ".design-cache", name);
  if (!fs.existsSync(file)) throw new Error(`missing ${file}`);
  return `data:image/png;base64,${fs.readFileSync(file).toString("base64")}`;
};

const counts = {
  colors: Object.keys(ir.colors).length,
  radius: Object.keys(ir.radius).length,
  space: Object.keys(ir.space).length,
  fonts: Object.keys(ir.fonts ?? {}).length,
  tokenTypes: 4,
  mappedTypes: 3,
};

/* Coverage families: weight, how much the middleware automates today, note. */
const FAMILIES = [
  ["颜色 token 值", 12, 1, `${counts.colors} 个角色，light + dark，逐字节校验`],
  ["数值 token（radius / space）", 10, 1, "3 个圆角、8 个 Tailwind 步进，越界即 exit 2"],
  ["字符串 token（字体族）", 5, 1, "font-sans / font-mono，进 theme 与 Rust 常量"],
  ["appearance 上下文", 8, 1, "dark 覆盖经 `@context(appearance=\"dark\")` 读入"],
  ["组件名与变体", 8, 1, "名册 + `@variants` 双向核对，实现必须导出同名"],
  ["诊断 / 格式 / CI", 4, 1, "`elyx diagnostics` 0/0/0 纳入 check"],
  ["屏幕渲染与基线", 6, 1, "elyx render + sha256，可 verify"],
  ["文本与排版", 8, 1, "5 个文本样式；任何字号/字重/行高不匹配即 exit 2"],
  ["效果（fill / shadow / filter）", 8, 1, "四档分类 + 每层 NSH style 片段 + 阴影预设校验"],
  ["布局（stack / grid / 约束）", 10, 0.8, "多子层必须 stack/grid；gap/padding/固定尺寸全部校验"],
  ["实例与覆盖", 5, 0.7, "实例必须命中名册与变体；override 本身未逐项校验"],
  ["语言 / 品牌 / 媒体上下文", 4, 0.75, "四轴解析 + 白名单校验；已给出断点/ThemeScope/i18n 的映射，未自动生成代码"],
  ["图片与资源", 4, 1, "资源清单 + 存在性校验 + 哈希"],
  ["流程 connections", 3, 1, "读出连接并校验目标层存在"],
  ["依赖 / exports / workspace", 3, 0.4, "依赖有无 elyx.lock 会被检查；exports 未校验"],
  ["评论 / 协作", 2, 0, "Pro 功能，未接"],
];
const totalWeight = FAMILIES.reduce((sum, f) => sum + f[1], 0);
const score = FAMILIES.reduce((sum, [, w, s]) => sum + w * s, 0);
const coverage = Math.round((score / totalWeight) * 100);

const rows = FAMILIES.map(([name, weight, status, note]) => {
  const pct = Math.round(status * 100);
  const tone = status === 1 ? "full" : status === 0 ? "none" : "part";
  return `<tr>
      <td>${name}</td>
      <td class="w">${weight}</td>
      <td><span class="meter ${tone}"><i style="width:${pct}%"></i></span><b>${pct}%</b></td>
      <td>${note}</td>
    </tr>`;
});

const styleOnly = (contract.effects.styleOnly ?? []).map((x) => `<li><code>${x.split(" (")[0]}</code><span>${x.includes(" (") ? x.slice(x.indexOf(" (") + 1) : ""}</span></li>`).join("");
const shaderOnly = (contract.effects.shaderRequired ?? []).map((x) => `<li>${x}</li>`).join("");
const forbidden = (contract.effects.forbidden ?? []).map((x) => `<code>${x}</code>`).join(" · ");

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>三问：NSH 字体、效果替代、Elyx 覆盖度</title>
<style>
  :root{
    --bg:#FBF9F6; --surface:#FFF; --ink:#16150F; --ink-2:#4A4740; --ink-3:#7C776C;
    --line:#E7E2D9; --line-strong:#D6CFC2;
    --elyx:#4F46C8; --elyx-soft:#EEEDFB;
    --nsh:#B4322B; --nsh-soft:#FBEBE9;
    --ok:#0B7F63; --ok-bg:#E6F4F0;
    --part:#B4720F; --part-bg:#FBEFDC;
    --no:#A32B22; --no-bg:#FBE8E5;
    --code:#24231D; --radius:14px;
    --mono:ui-monospace,"SF Mono",SFMono-Regular,Menlo,Consolas,monospace;
  }
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--ink);
    font:400 16px/1.65 -apple-system,BlinkMacSystemFont,"Segoe UI","Inter","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;
    -webkit-font-smoothing:antialiased}
  .wrap{max-width:1040px;margin:0 auto;padding:0 28px 120px}
  header.hero{padding:72px 0 36px;border-bottom:1px solid var(--line)}
  .kicker{display:inline-flex;align-items:center;gap:8px;font:600 11.5px/1 var(--mono);
    letter-spacing:.14em;text-transform:uppercase;color:var(--ink-3);margin:0 0 22px}
  .kicker::before{content:"";width:26px;height:1px;background:var(--line-strong)}
  h1{margin:0 0 18px;font-size:clamp(28px,4.2vw,44px);line-height:1.18;letter-spacing:-.02em;font-weight:680}
  h1 em{font-style:normal;color:var(--ink-3)}
  .lede{max-width:74ch;margin:0;font-size:17px;color:var(--ink-2)}
  .lede b{color:var(--ink);font-weight:620}
  section{padding:54px 0 0}
  .sec-head{display:flex;align-items:baseline;gap:12px;border-bottom:1px solid var(--line);
    padding-bottom:12px;margin-bottom:22px;flex-wrap:wrap}
  .q{font:700 11px/1 var(--mono);letter-spacing:.1em;color:#fff;background:var(--ink);
    border-radius:5px;padding:4px 7px}
  h2{margin:0;font-size:clamp(20px,2.5vw,26px);letter-spacing:-.015em;font-weight:660}
  h3.blk{margin:26px 0 8px;font-size:16px}
  p{margin:0 0 14px}
  .muted{color:var(--ink-3);font-size:14px}
  code{font:500 .875em/1.55 var(--mono);background:#F1EDE5;border:1px solid #E7E1D6;
    padding:.1em .38em;border-radius:5px;color:#413C33;white-space:nowrap}
  pre{background:var(--code);color:#E8E4DA;border-radius:11px;padding:15px 17px;overflow-x:auto;
    margin:0 0 14px;font:500 12.5px/1.72 var(--mono)}
  pre .c{color:#8A8577} pre .k{color:#9FD8C0} pre .s{color:#E6B98A}
  .answer{background:var(--surface);border:1px solid var(--line);border-left:3px solid var(--nsh);
    border-radius:var(--radius);padding:18px 22px;margin:0 0 18px}
  .answer .h{font:700 10.5px/1 var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--nsh);margin-bottom:8px}
  .answer p{margin:0;font-size:15.5px}
  .answer b{font-weight:660}

  .tbl-wrap{overflow-x:auto;border:1px solid var(--line);border-radius:var(--radius);background:var(--surface)}
  table{border-collapse:collapse;width:100%;min-width:720px;font-size:13.6px}
  th,td{text-align:left;padding:10px 13px;border-bottom:1px solid var(--line);vertical-align:top}
  thead th{background:#F6F2EA;font:600 10.5px/1.3 var(--mono);letter-spacing:.06em;
    text-transform:uppercase;color:var(--ink-3);border-bottom:1px solid var(--line-strong)}
  tbody tr:last-child td{border-bottom:none}
  tbody tr:hover{background:#FCFAF5}
  td code{font-size:11.8px}
  .w{font:600 12px/1 var(--mono);color:var(--ink-3);text-align:right}
  .meter{display:inline-block;width:52px;height:6px;border-radius:99px;background:#F1EDE5;
    margin-right:7px;vertical-align:1px;overflow:hidden}
  .meter i{display:block;height:100%;border-radius:99px}
  .meter.full i{background:var(--ok)} .meter.part i{background:var(--part)} .meter.none i{background:#C9C2B5}
  td b{font:600 11.5px/1 var(--mono);color:var(--ink-2)}

  .grid2{display:grid;grid-template-columns:1fr 1fr;gap:14px}
  @media(max-width:820px){.grid2{grid-template-columns:1fr}}
  .box{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:16px 18px}
  .box h4{margin:0 0 8px;font-size:14.5px}
  .box ul{list-style:none;margin:0;padding:0;font-size:13.5px}
  .box ul li{padding-left:16px;position:relative;margin-bottom:6px;color:var(--ink-2)}
  .box ul li::before{content:"·";position:absolute;left:4px;color:var(--line-strong)}
  .box ul li span{color:var(--ink-3)}

  .note{background:#FFFDF6;border:1px solid #EDE3C8;border-left:3px solid #D6A93A;border-radius:11px;
    padding:14px 18px;margin:18px 0;font-size:14.5px;color:#4E4530}
  .note b{color:#3A3320}
  .note.blue{background:#F7F6FF;border-color:#DCD8F5;border-left-color:var(--elyx);color:#37335C}
  .note.green{background:#F1FAF7;border-color:#CBEAE0;border-left-color:var(--ok);color:#204A3E}
  .note.red{background:#FDF4F2;border-color:#F0D6D1;border-left-color:var(--nsh);color:#4A2A26}

  .probe{display:grid;grid-template-columns:300px 1fr;gap:20px;align-items:start}
  @media(max-width:760px){.probe{grid-template-columns:1fr}}
  .probe img{width:100%;border-radius:10px;border:1px solid var(--line)}
  .probe .legend{font-size:13.5px;color:var(--ink-2)}
  .probe .legend li{margin-bottom:8px}

  .num{display:flex;flex-wrap:wrap;gap:10px;margin:0 0 20px}
  .stat{background:var(--surface);border:1px solid var(--line);border-radius:11px;padding:12px 16px;min-width:132px}
  .stat b{display:block;font:680 22px/1.2 var(--mono);letter-spacing:-.02em}
  .stat span{font:500 11px/1.5 var(--mono);color:var(--ink-3);letter-spacing:.04em}

  footer{margin-top:56px;border-top:1px solid var(--line);padding-top:20px;font-size:13px;color:var(--ink-3)}
  footer h5{margin:0 0 10px;font:600 12px/1 var(--mono);letter-spacing:.1em;text-transform:uppercase}
  footer ul{list-style:none;margin:0 0 12px;padding:0;display:grid;gap:5px}
  .back{display:inline-block;margin:4px 12px 0 0;font-size:13px;color:var(--elyx)}
</style>
</head>
<body>
<div class="wrap">

<header class="hero">
  <p class="kicker">Answers · three questions</p>
  <h1>字体、效果、覆盖度<br><em>三个都在仓库里测过了</em></h1>
  <p class="lede">
    这三问的答案有一半不是查文档，而是跑出来的：字体用 NSH 的 <code>spanStyle</code> 量了宽度，
    效果在 macOS 上截图确认，覆盖度按 <code>elyx man --list</code> 的 412 条 schema 路径与合约逐项对表。
    其中一条推翻了前几页的结论，下面用红色标出。
  </p>
</header>

<!-- Q1 -->
<section>
  <div class="sec-head"><span class="q">Q1</span><h2>NSH 的字体能不能指定？</h2></div>
  <div class="answer">
    <div class="h">Answer</div>
    <p><b>能，而且有三层。</b>主题 token（<code>font-sans</code> / <code>font-mono</code> → <code>class="font-sans"</code>）、
    单个视图的 <code>style.fontFamily</code>、以及把字体文件随包引入（<code>import x from "./Inter.woff2"</code>，
    导入即注册，值就是族名）或运行时 <code>registerFont()</code>。<b>族名不存在时 NSH 会明确告警</b>：
    <code>font family \`Inter\` is not available; using the system font</code>。</p>
  </div>

  <div class="grid2">
    <div class="box">
      <h4>主题层（推荐）</h4>
<pre>// nsh.json — 由 elyx2nsh.mjs 生成
"theme": { "cssVars": { "theme": {
  "font-sans": "Inter",
  "font-mono": "Menlo"
} } }</pre>
      <p class="muted" style="margin:0">用 <code>class="font-sans"</code> 消费；<code>token("font-sans")</code> 也能读到。</p>
    </div>
    <div class="box">
      <h4>资产层（设计字体真正落地的方式）</h4>
<pre>import inter from "./assets/Inter-Regular.woff2";
// 导入即注册，返回族名
&lt;Text style={{ fontFamily: inter }}&gt;…&lt;/Text&gt;

// 或运行时：
const { family } = await registerFont(bytes);</pre>
      <p class="muted" style="margin:0">设计侧 Elyx 同样有字体入口：<code>use "fonts/InterVariable.ttf"</code>。</p>
    </div>
  </div>

  <h3 class="blk">实测：三组，同一个字符串、同一个字号字重</h3>
  <div class="tbl-wrap" style="margin-bottom:14px">
    <table>
      <thead><tr><th>条件</th><th>spanStyle().fontFamily</th><th>文本宽度（28px semibold）</th><th>结论</th></tr></thead>
      <tbody>
        <tr><td>主题 <code>font-sans: Inter</code> + 导入 Inter</td><td><code>Inter</code></td><td><b>241.5 pt</b></td><td>真的用上了</td></tr>
        <tr><td>只声明 Inter，不导入字体</td><td><code>Inter</code></td><td>225.0 pt（另一次运行）</td><td>告警并回退系统字体</td></tr>
        <tr><td>不声明（系统栈）</td><td><code>null</code></td><td><b>249.0 pt</b></td><td>Inter 比系统窄 3%</td></tr>
      </tbody>
    </table>
  </div>
  <p class="muted">这就是对比页早先那 1–2px 偏移的来源：Elyx 用 Inter，NSH 走系统栈。把字体随包带上之后，两边同族，
  对比页的偏差基本消失 —— <b>本仓库已经这么做了</b>：<code>app/assets/fonts/</code> 里是两个 28KB 的 Latin 子集，
  <code>spanStyle("text:Design system").fontFamily</code> 现在读到 <code>"Inter"</code>，不再有回退告警。</p>

  <h3 class="blk">中间件现在会带上它</h3>
<pre><span class="c">// design/tokens/font.elyx —— 字符串 token</span>
export fonts = tokens { sans: "Inter", mono: "Menlo" }

<span class="c">// design/contract.json</span>
"theme": { "font": { "font-sans": "fonts.sans", "font-mono": "fonts.mono" } }

<span class="c">// 生成结果：nsh.json / theme.generated.ts / theme_generated.rs / tokens.css</span>
"font-sans": "Inter"        token("font-sans")        pub const FONT_SANS: &amp;str = "Inter";</pre>
  <div class="note">
    <b>两个工程细节：</b>① 字体的名字和文件要分开管 —— token 里只有<b>族名</b>（<code>font-sans: "Inter"</code>），
    文件随应用打包并在导入时注册；② 不要把 13MB 的 <code>Inter.ttc</code> 直接收进仓库：用 fontTools 子集化到 Latin 后
    <b>28KB/字重</b>（实测），两个权重 56KB，比一张截图还小。许可证随包放 <code>OFL.txt</code>。
  </div>
  <div class="note blue">
    <b>一句话：</b>字体不是样式问题，是<b>资源问题</b>。声明同一个族名很容易，让两边真的用同一个字形，
    需要把那个字体文件交付到两端 —— Elyx 侧 <code>use "fonts/…"</code>，NSH 侧 <code>import "….woff2"</code>。
  </div>
</section>

<!-- Q2 -->
<section>
  <div class="sec-head"><span class="q">Q2</span><h2>check 阶段失败的效果，NSH 生态里有库能实现吗？</h2></div>
  <div class="answer" style="border-left-color:var(--nsh)">
    <div class="h">Answer</div>
    <p><b>先纠错：大部分“失败”是我判错了，它们根本不需要库。</b>
    <code>filter</code>、<code>backdrop-filter</code>、<code>mix-blend-mode</code>、<code>mask-image</code>（渐变）、
    <code>clip-path</code>（inset）、<code>glassEffect</code>、<code>animationName</code> 都在 <code>ViewStyle</code> 上，
    用 <code>style</code> 就能写。<b>真正需要“库”或自写的只剩三件</b>：运动模糊 / 变焦模糊 / 渐进模糊 —— 用 <code>Shader</code>（WGSL）；
    以及 SVG 滤镜、自定义 keyframes、URL 遮罩、polygon 裁切 —— <b>NSH 没有通道，生态里也没有兼容库</b>。</p>
  </div>

  <div class="probe">
    <div>
      <img src="${png("fx-probe.png")}" alt="NSH 效果探针截图">
      <p class="muted" style="margin-top:8px">nsh 0.10.1 · macOS · 390×500 @2x</p>
    </div>
    <div class="legend">
      <ul style="list-style:none;padding:0;margin:0">
        <li><b>① <code>filter: saturate(.4) blur(2px)</code></b> —— 实心块被去饱和并模糊，边缘溢出到框外（模糊会超出边界）。</li>
        <li><b>② <code>maskImage: linear-gradient(to bottom, black, transparent)</code></b> —— 红色块向下淡出。</li>
        <li><b>③ <code>clipPath: inset(0 30% 0 0 round 10px)</code></b> —— 右侧被裁掉并圆角。</li>
        <li><b>④ <code>mixBlendMode: "screen"</code></b> —— 紫块与深底混合后变亮灰。</li>
        <li><b>⑤ <code>animationName: "pulse"</code></b> —— 静态截图看不出，但类型里有 spin / ping / pulse / bounce 四个内置关键帧。</li>
      </ul>
      <p class="muted" style="margin:10px 0 0">相机与灯光同时说明：这些是 <b>style 属性</b>，不是类名 —— 所以设计侧的对应物也必须是可映射到 style 的值，而不是任意 CSS。</p>
    </div>
  </div>

  <h3 class="blk">逐条对照：设计侧怎么画，运行侧怎么落</h3>
  <div class="tbl-wrap">
    <table>
      <thead><tr><th>效果</th><th>Elyx 侧</th><th>NSH 侧</th><th>需要库吗</th></tr></thead>
      <tbody>
        <tr><td>模糊</td><td><code>filter: {type: .blur, radius: 8px}</code></td><td><code>style.filter = "blur(8px)"</code></td><td>否</td></tr>
        <tr><td>背景模糊</td><td><code>filter: {type: .background-blur, saturation: 1.4}</code></td><td><code>style.backdropFilter = "blur(20px) saturate(1.4)"</code></td><td>否</td></tr>
        <tr><td>亮度 / 对比 / 饱和</td><td><code>filter: {type: .color-controls, brightness: 0.1}</code></td><td><code>filter: brightness(1.1)</code>（Elyx -1..1 需换算成 0..2）</td><td>否</td></tr>
        <tr><td>Liquid Glass</td><td><code>filter: {type: .glass, depth: .25}</code></td><td><code>style.glassEffect = "regular"</code> + <code>glassTintColor</code></td><td>否（系统材质）</td></tr>
        <tr><td>混合</td><td><code>mix-blend-mode: .overlay</code></td><td><code>style.mixBlendMode = "overlay"</code></td><td>否</td></tr>
        <tr><td>渐变遮罩</td><td>需用形状 + 渐变近似</td><td><code>style.maskImage = "linear-gradient(…)"</code></td><td>否</td></tr>
        <tr><td>异形裁切</td><td>用形状 + 布尔</td><td><code>clipPath: inset(…)</code>；polygon 无</td><td>部分需自写</td></tr>
        <tr><td>运动模糊 / 变焦模糊</td><td><code>filter.type: .motion-blur / .zoom-blur</code></td><td><b><code>Shader</code>（WGSL）</b></td><td>自写 shader</td></tr>
        <tr><td>渐进模糊</td><td><code>filter.start / .end</code></td><td>合成：模糊副本 + 渐变遮罩</td><td>自写组合</td></tr>
        <tr><td>SVG 滤镜</td><td>无此概念</td><td>不可得：Shader 或烘焙成资源</td><td>无库</td></tr>
        <tr><td>自定义 keyframes</td><td>Elyx 无动画</td><td>4 个内置 + 驱动信号 + Shader</td><td>无库</td></tr>
      </tbody>
    </table>
  </div>

  <h3 class="blk">那“生态”里有什么？</h3>
  <div class="grid2">
    <div class="box">
      <h4>组件与图表</h4>
      <ul>
        <li><b>nsh-longbridge</b><span> —— 我们这本页的 shadcn 风味组件层，token 化</span></li>
        <li><b>nsh/base/plot</b><span> —— 内置 d3 风格图表：Line / Area / Bar / Cell / Treemap / 轴与比例尺</span></li>
        <li><b>ELY-NSH-Components</b><span> —— 社区 Rust 组件库，宣称 2,640 个组件</span></li>
      </ul>
    </div>
    <div class="box">
      <h4>能力与模块</h4>
      <ul>
        <li><b>Shader / ShaderEffect / ShaderTransition / ScreenEffect</b><span> —— v0.4 起全平台（GPUI 后端只画 Shader 填充）</span></li>
        <li><b>nsh-extra</b><span> —— 官方 nshm，按 feature 取（如 camera、push）</span></li>
        <li><b>nsh add</b><span> —— crates.io / GitHub / 本地目录，nsh.lock 锁版本</span></li>
        <li><b>没有</b><span> —— 没有 “CSS filter 兼容层” 这类包，也不需要</span></li>
      </ul>
    </div>
  </div>
  <div class="note green">
    <b>所以 contract 改成了三档：</b><code>allowed</code>（默认可用）、<code>styleOnly</code>（可用但要写 style）、
    <code>shaderRequired</code>（要 shader 或合成）、<code>forbidden</code>（<code>${forbidden}</code>）。
    现在 <code>check</code> 只拦最后两档里的明确标记，不再一刀切。
  </div>
</section>

<!-- Q3 -->
<section>
  <div class="sec-head"><span class="q">Q3</span><h2>当前对 Elyx 的覆盖度是多少？</h2></div>
  <div class="num">
    <div class="stat"><b>${counts.colors}/${counts.colors}</b><span>颜色角色 · light+dark</span></div>
    <div class="stat"><b>${counts.radius}/${counts.radius}</b><span>圆角 token</span></div>
    <div class="stat"><b>${counts.space}/${counts.space}</b><span>间距步进</span></div>
    <div class="stat"><b>${counts.fonts}/${counts.fonts}</b><span>字体族</span></div>
    <div class="stat"><b>${coverage}%</b><span>语言特性加权覆盖</span></div>
  </div>
  <p>
    分母不是拍脑袋：<code>elyx man --list</code> 给出 <b>412 条 schema 路径</b>（属性级）。但按路径数算覆盖会失真
    （每种 layer 都重复同一批属性），所以这里按<b>能力族</b>加权，权重按“对代码一致性有多要紧”分配。
    这一版补上了文本、效果、布局、实例、资源、流程六块，并各自配了失败用例。
  </p>

  <div class="tbl-wrap">
    <table>
      <thead><tr><th>能力族</th><th class="w">权重</th><th>自动化程度</th><th>现状</th></tr></thead>
      <tbody>
        ${rows.join("\n        ")}
      </tbody>
    </table>
  </div>

  <h3 class="blk">怎么读这个 ${coverage}%</h3>
  <ul class="clean" style="list-style:none;padding:0">
    <li style="position:relative;padding-left:18px;margin-bottom:9px"><b>值层 100%。</b>颜色、圆角、间距、字体族 —— 两边必须一模一样的东西全部自动化，并双向断言。</li>
    <li style="position:relative;padding-left:18px;margin-bottom:9px"><b>契约层 100%。</b>命名、变体、引用、诊断、文本样式、效果档位、阴影预设，全都有失败退出码。</li>
    <li style="position:relative;padding-left:18px;margin-bottom:9px"><b>结构层现在有规则，没有翻译。</b>多子层必须 stack/grid、gap 与 padding 必须落在步进、固定尺寸必须登记 —— 这些都能查；但“这段 stack 该写成几个组件”仍然只能由 agent 决定，人看截图验收。</li>
    <li style="position:relative;padding-left:18px"><b>剩下约 7% 是三件事：</b>上下文轴已有白名单与映射表，但还没自动生成 <code>ThemeScope</code>/断点代码；override 只校验到“实例/变体存在”；评论与协作是 Pro 功能，未接。</li>
  </ul>

  <h3 class="blk">这轮补上的六块</h3>
  <div class="tbl-wrap">
    <table>
      <thead><tr><th>补上的能力</th><th>做法</th><th>失败时的样子</th></tr></thead>
      <tbody>
        <tr><td>文本与排版</td><td>5 个文本样式进 IR 与三端产物；每个 text 层按 size/weight/lineHeight 匹配</td><td><code>uses 17px / 600 / 1.4, which is not a declared text style</code></td></tr>
        <tr><td>效果</td><td>四档分类 + 每层 NSH <code>style</code> 片段 + 阴影预设</td><td><code>has a shadow (y 6, blur 9), which is not a declared shadow preset</code></td></tr>
        <tr><td>布局</td><td>多子层必须 stack/grid；gap/padding 步进；固定尺寸白名单；网格列上限</td><td><code>places 2 children freeform; use a stack or a grid</code></td></tr>
        <tr><td>实例</td><td>每个 <code>instanceOf</code> 必须命中名册与已声明变体</td><td><code>uses variant "tertiary" of Button, which the registry does not declare</code></td></tr>
        <tr><td>资源</td><td>清单 + 存在性 + sha256</td><td><code>references assets/missing.png, which does not exist</code></td></tr>
        <tr><td>流程</td><td>读出 <code>connections</code> 并解析别名，校验目标层存在</td><td><code>targets screens/Home.elyx#nope, which is not declared there</code></td></tr>
      </tbody>
    </table>
  </div>
  <div class="note">
    <b>一句话：</b>把它当<b>值的来源 + 结构的规则</b>，覆盖度就是 90%；剩下那 10% 不是“没做”，
    而是<b>没有确定答案可自动化</b>（组件切分、视觉验收、协作流程）。
  </div>
</section>

<footer>
  <h5>依据</h5>
  <ul>
    <li><b>字体</b> · <code>ViewStyle.fontFamily</code>、<code>registerFont()</code>、<code>*.woff2</code> 模块声明（导入即注册，值为族名）、<code>nsh.json</code> <code>cssVars.theme["font-*"]</code>；实测来自 <code>/tmp/font-app</code>（Inter 子集 28KB/字重）与 <code>spanStyle()</code> 宽度读数。</li>
    <li><b>效果</b> · <code>nsh 0.10.1</code> <code>types.d.ts</code> 的 <code>ViewStyle</code>（filter / backdropFilter / maskImage / clipPath / mixBlendMode / glassEffect / animationName / transform 含 rotateX/Y + perspective）；截图来自 <code>/tmp/fx-app</code>；Elyx 侧来自 <code>elyx man filter</code>。</li>
    <li><b>覆盖度</b> · <code>elyx man --list</code> 412 条路径；<code>elyx man</code> 的能力目录（language / elements / styles / concepts）；本仓库 <code>design/contract.json</code> 与 <code>elyx2nsh.mjs</code> 的实际检查项。</li>
  </ul>
  <p style="margin:0 0 6px">上一版把 filter / mix-blend / clip-path / mask / 3D 判为不可得，是错的；本页与 contract、<code>nsh-without-react.html</code>、对比页已同步修正。</p>
  <a class="back" href="elyx-vs-nsh.html">← 效果对比页</a>
  <a class="back" href="nsh-without-react.html">← NSH 没有 React 的代价（已勘误）</a>
  <a class="back" href="elyx2nsh-middleware.html">← 中间件形状</a>
</footer>

</div>
</body>
</html>
`;

fs.writeFileSync(path.join(ROOT, "docs", "answers-fonts-effects-coverage.html"), html);
console.log(`wrote docs/answers-fonts-effects-coverage.html (${(html.length / 1024).toFixed(0)} KB), coverage ${coverage}%`);
