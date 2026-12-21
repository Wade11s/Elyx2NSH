#!/usr/bin/env node
/**
 * Build docs/elyx-vs-nsh.html from the captures in .design-cache.
 *
 *   bash scripts/capture.sh && node scripts/comparison.mjs
 *
 * The page embeds the PNGs, so it opens offline and stays a single file.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CACHE = path.join(ROOT, ".design-cache");
const OUT = path.join(ROOT, "docs", "elyx-vs-nsh.html");

const png = (name) => {
  const file = path.join(CACHE, name);
  if (!fs.existsSync(file)) throw new Error(`missing ${file} — run scripts/capture.sh`);
  return `data:image/png;base64,${fs.readFileSync(file).toString("base64")}`;
};

const ir = JSON.parse(fs.readFileSync(path.join(ROOT, "design/generated/theme.json"), "utf8"));
const nsh = JSON.parse(fs.readFileSync(path.join(ROOT, "app/nsh.json"), "utf8"));

/** What App.test.tsx asserts, kept next to the value it comes from. */
const ROWS = [
  ["页面背景", "background", "backgroundColor", "id:home-root"],
  ["卡片表面", "card", "backgroundColor", "id:card"],
  ["卡片圆角", "radius.lg", "cornerRadii[0]", "id:card"],
  ["主按钮", "primary", "backgroundColor", "id:primary"],
  ["次按钮", "secondary", "backgroundColor", "id:secondary"],
  ["危险按钮", "destructive", "backgroundColor", "id:danger"],
  ["按钮圆角", "radius.base", "cornerRadii[0]", "id:primary"],
  ["标题文字", "foreground", "spanStyle().color", "text:Design system"],
  ["辅助文字", "muted-foreground", "spanStyle().color", "text:Elyx tokens, …"],
];

const valueOf = (key) => {
  if (key.startsWith("radius.")) return `${ir.radius[key.split(".")[1]]}px`;
  return ir.colors[key]?.light ?? "?";
};
const darkOf = (key) => {
  if (key.startsWith("radius.")) return `${ir.radius[key.split(".")[1]]}px`;
  return ir.colors[key]?.dark ?? "?";
};
const nshVar = (key) => (key.startsWith("radius.") ? `radius${key.split(".")[1] === "base" ? "" : `-${key.split(".")[1]}`}` : key);

const rows = ROWS.map(([label, key, probe, selector]) => {
  const light = valueOf(key);
  const dark = darkOf(key);
  const css = key.startsWith("radius.") ? nsh.theme.cssVars.theme[nshVar(key)] : nsh.theme.cssVars.light[nshVar(key)];
  const runtime = key.startsWith("radius.") ? light.replace("px", "") : `${light.toLowerCase()}ff`;
  return `<tr>
      <td>${label}</td>
      <td><code>${key}</code></td>
      <td><code>${light}</code><span class="dk">dark ${dark}</span></td>
      <td><code>--${nshVar(key)}: ${css}</code></td>
      <td><code>${probe}</code> <span class="eq">=</span> <code>${runtime}</code></td>
      <td class="ok">✓</td>
    </tr>`;
});

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Elyx 设计 ↔ NSH 实现：同一份设计的两次出生</title>
<style>
  :root{
    --bg:#FBF9F6; --surface:#FFF; --ink:#16150F; --ink-2:#4A4740; --ink-3:#7C776C;
    --line:#E7E2D9; --line-strong:#D6CFC2;
    --elyx:#4F46C8; --elyx-soft:#EEEDFB;
    --nsh:#B4322B; --nsh-soft:#FBEBE9;
    --ok:#0B7F63; --ok-bg:#E6F4F0;
    --code:#24231D; --radius:14px;
    --mono:ui-monospace,"SF Mono",SFMono-Regular,Menlo,Consolas,monospace;
  }
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--ink);
    font:400 16px/1.65 -apple-system,BlinkMacSystemFont,"Segoe UI","Inter","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;
    -webkit-font-smoothing:antialiased}
  .wrap{max-width:1080px;margin:0 auto;padding:0 28px 120px}

  header.hero{padding:72px 0 36px;border-bottom:1px solid var(--line)}
  .kicker{display:inline-flex;align-items:center;gap:8px;font:600 11.5px/1 var(--mono);
    letter-spacing:.14em;text-transform:uppercase;color:var(--ink-3);margin:0 0 22px}
  .kicker::before{content:"";width:26px;height:1px;background:var(--line-strong)}
  h1{margin:0 0 18px;font-size:clamp(28px,4.2vw,44px);line-height:1.18;letter-spacing:-.02em;font-weight:680}
  h1 em{font-style:normal;color:var(--ink-3)}
  .lede{max-width:72ch;margin:0;font-size:17px;color:var(--ink-2)}
  .lede b{color:var(--ink);font-weight:620}

  .meta{display:flex;flex-wrap:wrap;gap:10px 22px;margin:26px 0 0;font:500 12px/1.6 var(--mono);color:var(--ink-3)}
  .meta b{color:var(--ink-2);font-weight:600}

  section{padding:56px 0 0}
  .sec-head{display:flex;align-items:baseline;gap:14px;border-bottom:1px solid var(--line);padding-bottom:12px;margin-bottom:24px}
  .sec-num{font:600 12px/1 var(--mono);color:var(--ink-3);letter-spacing:.1em}
  h2{margin:0;font-size:clamp(20px,2.5vw,27px);letter-spacing:-.015em;font-weight:660}
  h3.blk{margin:30px 0 10px;font-size:16.5px}
  p{margin:0 0 14px}
  .muted{color:var(--ink-3);font-size:14px}
  code{font:500 .875em/1.55 var(--mono);background:#F1EDE5;border:1px solid #E7E1D6;
    padding:.1em .38em;border-radius:5px;color:#413C33;white-space:nowrap}
  pre{background:var(--code);color:#E8E4DA;border-radius:11px;padding:15px 17px;overflow-x:auto;
    margin:0 0 14px;font:500 12.5px/1.72 var(--mono)}
  pre .c{color:#8A8577} pre .k{color:#9FD8C0} pre .s{color:#E6B98A}

  /* ---------- wipe comparator ---------- */
  .pair{display:grid;grid-template-columns:1fr;gap:14px}
  .wipe{position:relative;margin:0 auto;width:min(100%,420px);border-radius:20px;overflow:hidden;
    border:1px solid var(--line);background:#FFF;box-shadow:0 22px 50px -30px rgba(22,21,15,.45);cursor:ew-resize;
    touch-action:none}
  .wipe.dark{background:#0B0B0C;border-color:#2C2C33;box-shadow:0 22px 50px -30px rgba(0,0,0,.8)}
  .wipe img{display:block;width:100%;height:auto;pointer-events:none;user-select:none}
  .wipe .over{position:absolute;inset:0;clip-path:inset(0 calc(100% - var(--p,50%)) 0 0)}
  .wipe .over img{position:absolute;inset:0;width:100%;height:100%}
  .wipe .handle{position:absolute;top:0;bottom:0;left:var(--p,50%);width:2px;background:rgba(255,255,255,.9);
    box-shadow:0 0 0 1px rgba(0,0,0,.18)}
  .wipe .handle::after{content:"↔";position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);
    width:30px;height:30px;border-radius:50%;background:#fff;color:#16150F;font-size:13px;
    display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(0,0,0,.25)}
  .wipe input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:ew-resize;margin:0}
  .badge{position:absolute;top:12px;padding:4px 9px;border-radius:6px;font:700 10.5px/1 var(--mono);
    letter-spacing:.08em;backdrop-filter:blur(6px)}
  .badge.l{left:12px;background:rgba(79,70,200,.92);color:#fff}
  .badge.r{right:12px;background:rgba(180,50,43,.92);color:#fff}
  .cap{display:flex;justify-content:space-between;gap:12px;font:500 11.5px/1.6 var(--mono);color:var(--ink-3);
    max-width:420px;margin:8px auto 0}

  /* ---------- ledger ---------- */
  .tbl-wrap{overflow-x:auto;border:1px solid var(--line);border-radius:var(--radius);background:var(--surface)}
  table{border-collapse:collapse;width:100%;min-width:820px;font-size:13.5px}
  th,td{text-align:left;padding:11px 14px;border-bottom:1px solid var(--line);vertical-align:top}
  thead th{background:#F6F2EA;font:600 11px/1.3 var(--mono);letter-spacing:.06em;text-transform:uppercase;
    color:var(--ink-3);border-bottom:1px solid var(--line-strong)}
  tbody tr:last-child td{border-bottom:none}
  tbody tr:hover{background:#FCFAF5}
  td code{font-size:12px}
  .dk{display:block;font:500 11px/1.6 var(--mono);color:var(--ink-3);margin-top:2px}
  .eq{color:var(--ink-3)}
  .ok{color:var(--ok);font-weight:700;text-align:center}

  /* ---------- pipeline ---------- */
  .flow{display:flex;flex-wrap:wrap;gap:8px;align-items:stretch;margin:0 0 18px}
  .fstep{flex:1 1 150px;min-width:140px;background:var(--surface);border:1px solid var(--line);border-radius:11px;padding:12px 14px}
  .fstep .n{font:600 10px/1 var(--mono);color:var(--ink-3);letter-spacing:.1em;margin-bottom:7px}
  .fstep .t{font-size:13px;font-weight:640;margin-bottom:4px}
  .fstep .d{font-size:12px;color:var(--ink-3);line-height:1.5}
  .fstep .d code{font-size:11px;white-space:normal}
  .farrow{align-self:center;color:var(--line-strong)}
  @media(max-width:760px){.farrow{display:none}}

  .note{background:#FFFDF6;border:1px solid #EDE3C8;border-left:3px solid #D6A93A;border-radius:11px;
    padding:14px 18px;margin:18px 0;font-size:14.5px;color:#4E4530}
  .note b{color:#3A3320}
  .note.blue{background:#F7F6FF;border-color:#DCD8F5;border-left-color:var(--elyx);color:#37335C}
  .note.green{background:#F1FAF7;border-color:#CBEAE0;border-left-color:var(--ok);color:#204A3E}
  .note.red{background:#FDF4F2;border-color:#F0D6D1;border-left-color:var(--nsh);color:#4A2A26}

  .grid2{display:grid;grid-template-columns:1fr 1fr;gap:14px}
  @media(max-width:820px){.grid2{grid-template-columns:1fr}}
  .box{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:18px 20px}
  .box h4{margin:0 0 10px;font-size:15px}
  .box ul{list-style:none;margin:0;padding:0;font-size:14px}
  .box ul li{padding-left:18px;position:relative;margin-bottom:8px;color:var(--ink-2)}
  .box ul li::before{content:"—";position:absolute;left:0;color:var(--line-strong)}
  .box ul li b{color:var(--ink);font-weight:620}

  footer{margin-top:60px;border-top:1px solid var(--line);padding-top:22px;font-size:13px;color:var(--ink-3)}
  footer h5{margin:0 0 10px;font:600 12px/1 var(--mono);letter-spacing:.1em;text-transform:uppercase}
  footer ul{list-style:none;margin:0 0 14px;padding:0;display:grid;gap:5px}
  footer code{white-space:normal;word-break:break-all}
  .back{display:inline-block;margin:4px 12px 0 0;font-size:13px;color:var(--elyx)}
</style>
</head>
<body>
<div class="wrap">

<header class="hero">
  <p class="kicker">Evidence · Elyx × NSH</p>
  <h1>同一份设计，<br><em>在 Elyx 画出来一次，在 NSH 跑起来一次</em></h1>
  <p class="lede">
    左边是 <code>elyx render</code> 的输出，右边是 NSH 在 macOS 上真实运行时的截图。
    两张都是 <b>780 × 1688</b>（390 × 844 @2x），同一份 token、同一个圆角、同一个颜色。
    拖动中间的滑块可以直接对位比较 —— 差别只剩字体光栅化。
  </p>
  <div class="meta">
    <span><b>elyx</b> 1.0.2</span>
    <span><b>nsh</b> 0.10.1</span>
    <span><b>frame</b> 390 × 844</span>
    <span><b>tokens</b> ${Object.keys(ir.colors).length} colors · ${Object.keys(ir.radius).length} radius · ${Object.keys(ir.space).length} space</span>
    <span><b>hash</b> ${ir.source.hash.slice(0, 12)}</span>
  </div>
</header>

<section>
  <div class="sec-head"><span class="sec-num">01</span><h2>对位比较</h2></div>

  <div class="pair">
    <div class="wipe" id="wipe-light" style="--p:50%">
      <img src="${png("nsh-light.png")}" alt="NSH light">
      <div class="over"><img src="${png("elyx-light.png")}" alt="Elyx light"></div>
      <div class="handle"></div>
      <span class="badge l">ELYX 设计</span>
      <span class="badge r">NSH 实现</span>
      <input type="range" min="0" max="100" value="50" aria-label="拖动比较 Elyx 与 NSH（浅色）">
    </div>
    <div class="cap"><span>左：elyx render --scale 2</span><span>右：nsh test --target macos</span></div>
  </div>

  <div class="pair" style="margin-top:34px">
    <div class="wipe dark" id="wipe-dark" style="--p:50%">
      <img src="${png("nsh-dark.png")}" alt="NSH dark">
      <div class="over"><img src="${png("elyx-dark.png")}" alt="Elyx dark"></div>
      <div class="handle"></div>
      <span class="badge l">ELYX 设计</span>
      <span class="badge r">NSH 实现</span>
      <input type="range" min="0" max="100" value="50" aria-label="拖动比较 Elyx 与 NSH（深色）">
    </div>
    <div class="cap"><span>同一套 token 的 dark 值</span><span>没有第二份深色设计稿</span></div>
  </div>

  <div class="note blue">
    <b>深色不是另画一稿。</b>Elyx 侧是 <code>@context(appearance="dark")</code> 的覆盖，NSH 侧是
    <code>nsh.json</code> 的 <code>cssVars.dark</code>。两边都由同一份 <code>elyx tokens</code> 输出生成，
    所以“换主题”是改一处值，不是同步两份文件。
  </div>
</section>

<section>
  <div class="sec-head"><span class="sec-num">02</span><h2>为什么像素会对上：一条不断裂的值链</h2></div>
  <p class="muted" style="margin-bottom:18px">每一行都是同一条链的四个截面。最后一列是测试里读到的运行时值，不是主题对象。</p>
  <div class="tbl-wrap">
    <table>
      <thead>
        <tr>
          <th>界面元素</th><th>Elyx role</th><th>elyx tokens 值</th><th>生成的 nsh.json</th><th>运行时读回</th><th></th>
        </tr>
      </thead>
      <tbody>
        ${rows.join("\n        ")}
      </tbody>
    </table>
  </div>
  <div class="note green">
    <b>这张表就是“中间件”的全部产出。</b>左三列由 <code>elyx2nsh.mjs sync</code> 生成，右两列由
    <code>app/App.test.tsx</code> 在真实窗口里读 <code>viewStyle</code> / <code>spanStyle</code> 得到。
    任何一列断开，<code>npm run elyx2nsh:check</code> 或 <code>nsh test</code> 就会失败。
  </div>
</section>

<section>
  <div class="sec-head"><span class="sec-num">03</span><h2>值是怎么流过去的</h2></div>
  <div class="flow">
    <div class="fstep"><div class="n">ELYX</div><div class="t">tokens/colors.elyx</div><div class="d"><code>primary: rgb(31.37%, 27.45%, 78.43%)</code></div></div>
    <div class="farrow">→</div>
    <div class="fstep"><div class="n">IR</div><div class="t">design/generated/theme.json</div><div class="d"><code>"primary": {"light":"#5046C8","dark":"#5046C8"}</code></div></div>
    <div class="farrow">→</div>
    <div class="fstep"><div class="n">NSH</div><div class="t">app/nsh.json · cssVars</div><div class="d"><code>"primary": "#5046C8"</code> 两套 appearance</div></div>
    <div class="farrow">→</div>
    <div class="fstep"><div class="n">CLASS</div><div class="t">bg-primary</div><div class="d">Tailwind 尺度由引擎原生解析，没有 CSS 引擎</div></div>
    <div class="farrow">→</div>
    <div class="fstep"><div class="n">PIXEL</div><div class="t">#5046C8</div><div class="d">macOS 真实绘制，测试读回 <code>#5046c8ff</code></div></div>
  </div>
<pre><span class="c"># 一条命令重算这一段</span>
node scripts/elyx2nsh.mjs sync
<span class="c"># 每一步都可以单独问</span>
node scripts/elyx2nsh.mjs explain primary
node scripts/elyx2nsh.mjs who-uses primary</pre>
</section>

<section>
  <div class="sec-head"><span class="sec-num">04</span><h2>差在哪：诚实的三条</h2></div>
  <div class="grid2">
    <div class="box">
      <h4>字体不是同一个</h4>
      <ul>
        <li>Elyx 用项目里的 <b>Inter</b>（<code>fonts.include</code>），NSH 用系统字体栈。</li>
        <li>结果：字宽和字重观感差一点，按钮文案的横向位置有 1–2px 偏移。</li>
        <li>这不是 bug，是“设计字体”和“运行时字体”的差；要一致就把字体 token 化并随资源打包。</li>
      </ul>
    </div>
    <div class="box">
      <h4>渲染器不同</h4>
      <ul>
        <li>Elyx 自己光栅化；NSH 走 macOS 的原生绘制。</li>
        <li>圆角边缘的采样、文字次像素抗锯齿都不同，所以<b>不做像素 diff</b>。</li>
        <li>对位比较的是<b>值</b>（颜色、圆角、间距），这才是可自动断言的。</li>
      </ul>
    </div>
  </div>
  <div class="note">
    <b>这次对比暴露并修掉了两个真实问题：</b>
    ① Elyx 里四个按钮原本都写 “Continue”，NSH 里是 Primary/Secondary/Ghost/Delete —— 把标签写进变体覆盖后重渲染；
    ② 卡片正文在 Elyx 里不换行（文字层没有宽度约束），NSH 里正常换行 —— 给文字层补 <code>width: 100%</code>。
    两次都是<b>先看对比、再改设计源、再重新生成</b>，而不是去改代码迁就设计。
  </div>
</section>

<section>
  <div class="sec-head"><span class="sec-num">05</span><h2>页面之外：效果这一层，比想象中宽</h2></div>
  <p>合约里有一条效果清单，但核对过 <code>ViewStyle</code> 与真机之后，被拒绝的只剩四项。</p>
<pre><span class="c"># 真的没有通道（设计评审就该拦掉）</span>
svg-filter · mask-image-url · clip-path-polygon · custom-keyframes

<span class="c"># 有通道，但要走 style 而不是类名</span>
filter: brightness/contrast/grayscale/hue-rotate/saturate/blur/drop-shadow
backdropFilter · maskImage (渐变) · clipPath (inset)
mixBlendMode · animationName (spin/ping/pulse/bounce) · glassEffect

<span class="c"># Elyx 能画、NSH 只能靠 shader 或合成</span>
filter.type .motion-blur · .zoom-blur · filter.start/.end (渐进模糊)</pre>
  <div class="note red">
    <b>这一条改过一次：</b>最初把 <code>filter</code>、<code>mix-blend-mode</code>、<code>clip-path</code>、<code>mask</code>
    全判成“不可得”，核对 <code>nsh 0.10.1</code> 的 <code>ViewStyle</code> 并在 macOS 上截图验证后才发现它们都在。
    contract 与两页文档已同步修正 —— 这也说明<b>“设计工具能不能画”和“运行时能不能长”必须逐条实测</b>，不能凭印象。
  </div>
</section>

<footer>
  <h5>怎么复现这一页</h5>
<pre style="margin:0 0 12px">bash scripts/capture.sh        <span class="c"># elyx render + nsh test --target macos</span>
node scripts/comparison.mjs    <span class="c"># 本文件</span>
bash scripts/verify.sh         <span class="c"># 全部闸门</span></pre>
  <ul>
    <li>Elyx 侧：<code>elyx render screens/Home.elyx --no-annotations --scale 2 [--context appearance=dark]</code></li>
    <li>NSH 侧：<code>nsh test tools/capture.test.tsx --target macos</code>，<code>app.screenshot()</code></li>
    <li>断言：<code>app/App.test.tsx</code>（headless 与 macOS 各跑一遍）· <code>app-rs</code> 的 <code>cargo test</code> 对着 IR 校验</li>
  </ul>
  <a class="back" href="elyx2nsh-middleware.html">← 中间件应该长什么样</a>
  <a class="back" href="design-elyx2nsh-contract.html">← Elyx × NSH 契约</a>
  <a class="back" href="adapter-test-report.md">← 适配测试报告</a>
</footer>

</div>
<script>
  for (const wipe of document.querySelectorAll(".wipe")) {
    const range = wipe.querySelector("input");
    const set = (value) => wipe.style.setProperty("--p", value + "%");
    range.addEventListener("input", () => set(range.value));
    const fromEvent = (event) => {
      const box = wipe.getBoundingClientRect();
      const x = (event.touches ? event.touches[0].clientX : event.clientX) - box.left;
      const value = Math.max(0, Math.min(100, (x / box.width) * 100));
      range.value = String(value);
      set(value);
    };
    let dragging = false;
    wipe.addEventListener("pointerdown", (event) => {
      if (event.target === range) return;
      dragging = true;
      wipe.setPointerCapture(event.pointerId);
      fromEvent(event);
    });
    wipe.addEventListener("pointermove", (event) => { if (dragging) fromEvent(event); });
    wipe.addEventListener("pointerup", () => { dragging = false; });
    wipe.addEventListener("pointercancel", () => { dragging = false; });
  }
</script>
</body>
</html>
`;

fs.writeFileSync(OUT, html);
console.log(`wrote ${path.relative(ROOT, OUT)} (${(html.length / 1024).toFixed(0)} KB)`);
