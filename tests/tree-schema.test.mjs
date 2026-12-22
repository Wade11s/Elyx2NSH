import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DESIGN = path.join(ROOT, "scripts", "elyx2nsh.mjs");

function run(args, root) {
  const result = spawnSync(process.execPath, [DESIGN, ...args, "--root", root], { encoding: "utf8" });
  return { code: result.status, out: `${result.stdout}${result.stderr}` };
}

/** A throwaway project with exactly the files a test needs. */
function project(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "e2n-tree-"));
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(dir, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, typeof content === "string" ? content : `${JSON.stringify(content, null, 2)}\n`);
  }
  return dir;
}

const read = (dir, file) => fs.readFileSync(path.join(dir, file), "utf8");
const json = (dir, file) => JSON.parse(read(dir, file));

function baseContract(overrides = {}) {
  return {
    version: 1,
    elyx: { project: "design", tokenFiles: ["tokens/colors.elyx"], screens: [] },
    theme: { colorRoles: {}, radius: {}, space: {}, font: {}, type: {}, inheritDark: [] },
    naming: { rolePattern: "^[a-z][a-z0-9]*(-[a-z0-9]+)*$", reserved: [] },
    scale: { spacing: [8, 13], radius: [8] },
    components: [],
    effects: { allowed: [], styleOnly: [], shaderRequired: [], forbidden: [], fills: ["solid"], filters: [], shaderFilters: [], shadows: {} },
    outputs: {
      ir: "design/generated/theme.json",
      manifest: "design/generated/manifest.json",
      designDoc: "design/generated/DESIGN.generated.md",
      css: "design/generated/tokens.css",
      registry: "design/generated/registry.json",
      baselines: "design/baselines",
      nshTheme: [],
    },
    layout: { requireManagedLayout: true, allowFreeformRefs: [], maxGridColumns: 4, sizes: [400, 200, 16, 100, 20, 300, 60] },
    contexts: { axes: { appearance: ["light", "dark"] }, breakpoints: {}, runtime: {} },
    ...overrides,
  };
}

const COLORS = `export colors = tokens {
  background: #FFFFFF,
  foreground: #161513
}
`;

/* ---------------------------------------------------------------- #18 token-bound values */

const TOKENS = `export fonts = tokens {
  ui: "Inter"
}

export fontSize = tokens {
  small: 12.5
}

export lineHeight = tokens {
  tight: 1.18
}

export weight = tokens {
  regular: 400
}

export radius = tokens {
  sm: 8
}

export metrics = tokens {
  border: 1
}
`;

const TOKENIZED_SCREEN = `import "tokens/colors.elyx" as colors
import "tokens/type.elyx" as t
import "assets/icon.svg" as searchIcon

export tokenized = frame {
  width: 400px,
  height: 200px,
  layout: {stack: {direction: .column, item-gap: 8px}},
  fill: colors.colors.background,
  children: [caption, glyph, box],

  caption = text {
    contents: "Token bound",
    fill: colors.colors.foreground,
    font-family: t.fonts.ui,
    font-size: t.fontSize.small,
    line-height: t.lineHeight.tight,
    font-style: "Regular"
  }

  glyph = asset {
    width: 16px,
    height: 16px,
    contents: searchIcon,
    fill: colors.colors.foreground
  }

  box = frame {
    width: 100px,
    height: 20px,
    fill: colors.colors.foreground,
    corner-radius: t.radius.sm,
    border: {color: colors.colors.background, width: t.metrics.border}
  }
}
`;

test("token-bound text, radius and border values resolve like literals", () => {
  const dir = project({
    "design/elyx.json": { name: "design" },
    "design/tokens/colors.elyx": COLORS,
    "design/tokens/type.elyx": TOKENS,
    "design/assets/icon.svg": '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16"/></svg>\n',
    "design/screens/Tokenized.elyx": TOKENIZED_SCREEN,
    "design/contract.json": baseContract({
      elyx: { project: "design", tokenFiles: ["tokens/colors.elyx", "tokens/type.elyx"], screens: ["screens/Tokenized.elyx"] },
      theme: {
        colorRoles: { background: "colors.background", foreground: "colors.foreground" },
        radius: { sm: "radius.sm" },
        space: {},
        font: { "font-sans": "fonts.ui" },
        type: { body: { size: "fontSize.small", weight: "weight.regular", lineHeight: "lineHeight.tight" } },
        inheritDark: [],
      },
    }),
  });

  const sync = run(["sync"], dir);
  assert.equal(sync.code, 0, sync.out);

  const typography = json(dir, "design/generated/typography.json");
  const caption = typography.usages.find((use) => use.ref === "caption");
  assert.equal(caption.size, 12.5);
  assert.equal(caption.lineHeight, 1.18);
  assert.equal(caption.weight, 400);
  assert.equal(caption.family, "Inter");

  const effects = json(dir, "design/generated/effects.json").screens["screens/Tokenized.elyx"];
  const box = effects.find((layer) => layer.ref === "box");
  assert.equal(box.nsh.borderRadius, 8);
  assert.equal(box.nsh.borderWidth, 1);
  assert.equal(box.source.cornerRadius, 8);

  // `asset.contents` is an absolute path, and it is a real file.
  const assets = json(dir, "design/generated/assets.json");
  assert.deepEqual(assets.assets.map((asset) => asset.path), ["assets/icon.svg"]);

  const check = run(["check"], dir);
  assert.equal(check.code, 0, check.out);
  assert.doesNotMatch(check.out, /references an asset with no file/);
  assert.doesNotMatch(check.out, /NaN/);
});

/* ---------------------------------------------------------------- #9 hidden subtrees */

const HIDDEN_SCREEN = `import "../components/HiddenWidget.elyx" as hw

export fixture = frame {
  width: 400px,
  height: 200px,
  layout: {stack: {direction: .column, item-gap: 8px}},
  fill: rgb(100%, 100%, 100%),
  children: [visibleText, hiddenBox],

  visibleText = text {
    contents: "Visible",
    fill: rgb(0%, 0%, 0%),
    font-size: 14,
    line-height: 1.5,
    font-style: "Regular"
  }

  hiddenBox = frame {
    display: .none,
    width: 333px,
    height: 50px,
    layout: {stack: {direction: .column, item-gap: 13px}},
    children: [hiddenWidget, hiddenText],

    hiddenWidget = frame : hw.widget {
      width: 333px,
      height: 50px
    }

    hiddenText = text {
      contents: "Hidden secret text",
      fill: rgb(0%, 0%, 0%),
      font-size: 11,
      line-height: 1.5,
      letter-spacing: 9%
    }
  }
}
`;

test("display: .none subtrees are skipped by checks and artifacts", () => {
  const dir = project({
    "design/elyx.json": { name: "design" },
    "design/tokens/colors.elyx": COLORS,
    "design/tokens/type.elyx": "export size = tokens { sm: 14 }\nexport weight = tokens { regular: 400 }\nexport lineHeight = tokens { normal: 1.5 }\n",
    "design/components/HiddenWidget.elyx": `export widget = frame {\n  width: 10px,\n  height: 10px\n}\n`,
    "design/screens/Fixture.elyx": HIDDEN_SCREEN,
    "design/contract.json": baseContract({
      elyx: { project: "design", tokenFiles: ["tokens/colors.elyx", "tokens/type.elyx"], screens: ["screens/Fixture.elyx"] },
      theme: {
        colorRoles: {},
        radius: {},
        space: {},
        font: {},
        type: { body: { size: "size.sm", weight: "weight.regular", lineHeight: "lineHeight.normal" } },
        inheritDark: [],
      },
    }),
  });

  const sync = run(["sync"], dir);
  assert.equal(sync.code, 0, sync.out);

  const typography = json(dir, "design/generated/typography.json");
  assert.deepEqual(typography.usages.map((use) => use.content), ["Visible"]);
  const layout = json(dir, "design/generated/layout.json").screens["screens/Fixture.elyx"];
  assert.deepEqual(layout.gaps, [8]);
  assert.deepEqual(layout.root, { ref: "fixture", width: 400, height: 200 });
  const instances = json(dir, "design/generated/instances.json");
  assert.deepEqual(instances.instances, []);

  const check = run(["check"], dir);
  assert.equal(check.code, 0, check.out);
  assert.doesNotMatch(check.out, /Hidden secret text|hiddenText|hiddenBox|hiddenWidget/);
  assert.match(check.out, /0 error/);
});

/* ---------------------------------------------------------------- #20 screen refs */

const MULTI_SCREEN = `import "tokens/colors.elyx" as colors

export today = frame {
  left: 0px,
  top: 0px,
  width: 400px,
  height: 200px,
  layout: {stack: {direction: .column, item-gap: 8px}},
  fill: colors.colors.background,
  children: [caption],

  caption = text {
    contents: "Today",
    fill: colors.colors.foreground,
    font-size: 14,
    line-height: 1.5,
    font-style: "Regular"
  }
}

export todayCollapsed = frame {
  left: 500px,
  top: 0px,
  width: 300px,
  height: 60px,
  fill: colors.colors.foreground
}

// A loose board template: not a screen, and deliberately outside the contract.
export healthRow = frame {
  left: 0px,
  top: 400px,
  width: 300px,
  height: 60px,
  layout: {stack: {direction: .column, item-gap: 13px}},
  fill: colors.colors.background,
  children: [badLabel],

  badLabel = text {
    contents: "Loose template",
    fill: colors.colors.foreground,
    font-size: 11,
    line-height: 1.5,
    letter-spacing: 9%
  }
}
`;

test("screen entries select a --ref and key artifacts per ref", () => {
  const dir = project({
    "design/elyx.json": { name: "design" },
    "design/tokens/colors.elyx": COLORS,
    "design/tokens/type.elyx": "export size = tokens { sm: 14 }\nexport weight = tokens { regular: 400 }\nexport lineHeight = tokens { normal: 1.5 }\n",
    "design/screens/Multi.elyx": MULTI_SCREEN,
    "design/contract.json": baseContract({
      elyx: {
        project: "design",
        tokenFiles: ["tokens/colors.elyx", "tokens/type.elyx"],
        screens: ["design/screens/Multi.elyx#today", { file: "design/screens/Multi.elyx", ref: "todayCollapsed", label: "collapsed" }],
      },
      theme: {
        colorRoles: { background: "colors.background", foreground: "colors.foreground" },
        radius: {},
        space: {},
        font: {},
        type: { body: { size: "size.sm", weight: "weight.regular", lineHeight: "lineHeight.normal" } },
        inheritDark: [],
      },
    }),
  });

  const sync = run(["sync"], dir);
  assert.equal(sync.code, 0, sync.out);

  const layout = json(dir, "design/generated/layout.json").screens;
  assert.deepEqual(Object.keys(layout).sort(), ["collapsed", "today"]);
  assert.deepEqual(layout.today.root, { ref: "today", width: 400, height: 200 });
  assert.deepEqual(layout.collapsed.root, { ref: "todayCollapsed", width: 300, height: 60 });

  const effects = json(dir, "design/generated/effects.json").screens;
  assert.deepEqual(Object.keys(effects).sort(), ["collapsed", "today"]);

  const usages = json(dir, "design/generated/typography.json").usages;
  assert.deepEqual(usages.map((use) => use.screen), ["today"]);
  // The loose `healthRow` template is not analysed: its 13px gap and 9% tracking never appear.
  assert.doesNotMatch(read(dir, "design/generated/layout.json"), /healthRow/);
  assert.doesNotMatch(read(dir, "design/generated/typography.json"), /Loose template/);

  const check = run(["check"], dir);
  assert.equal(check.code, 0, check.out);
  assert.match(check.out, /0 error/);
});

test("render and baseline pass --ref and name the artifact after the key", () => {
  const dir = project({
    "design/elyx.json": { name: "design" },
    "design/tokens/colors.elyx": COLORS,
    "design/screens/Multi.elyx": MULTI_SCREEN,
    "design/contract.json": baseContract({
      elyx: { project: "design", tokenFiles: ["tokens/colors.elyx"], screens: ["screens/Multi.elyx#today"] },
      theme: { colorRoles: { background: "colors.background", foreground: "colors.foreground" }, radius: {}, space: {}, font: {}, type: {}, inheritDark: [] },
    }),
  });

  const render = run(["render", "screens/Multi.elyx#today"], dir);
  assert.equal(render.code, 0, render.out);
  assert.match(render.out, /\.design-cache\/today\.png/);

  const baseline = run(["baseline"], dir);
  assert.equal(baseline.code, 0, baseline.out);
  const index = json(dir, "design/baselines/baselines.json");
  assert.deepEqual(Object.keys(index.baselines), ["today"]);
  assert.equal(index.baselines.today.ref, "today");
  assert.equal(index.baselines.today.source, "screens/Multi.elyx");

  const verify = run(["baseline", "--verify"], dir);
  assert.equal(verify.code, 0, verify.out);
  assert.match(verify.out, /0 changed/);
});

/* ---------------------------------------------------------------- #17 maxBuffer */

test("a tree larger than 1 MiB is read completely", () => {
  const rows = [];
  const children = [];
  for (let index = 0; index < 500; index += 1) {
    children.push(`t${index}`);
    rows.push(`  t${index} = text {contents: "Row ${index} with a little more text so the tree is realistic", fill: rgb(0%, 0%, 0%), font-size: 12.5, line-height: 1.18, font-style: "Regular"}`);
  }
  const source = `export big = frame {\n  width: 400px,\n  height: 200px,\n  layout: {stack: {direction: .column, item-gap: 8px}},\n  fill: rgb(100%, 100%, 100%),\n  children: [${children.join(", ")}],\n${rows.join("\n")}\n}\n`;

  const dir = project({
    "design/elyx.json": { name: "design" },
    "design/tokens/colors.elyx": COLORS,
    "design/screens/Big.elyx": source,
    "design/contract.json": baseContract({
      elyx: { project: "design", tokenFiles: ["tokens/colors.elyx"], screens: ["screens/Big.elyx"] },
    }),
  });

  const tree = spawnSync("elyx", ["tree", "screens/Big.elyx", "--depth", "full"], {
    cwd: path.join(dir, "design"),
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  assert.equal(tree.status, 0, tree.stderr);
  assert.ok(Buffer.byteLength(tree.stdout) > 1024 * 1024, `tree is ${Buffer.byteLength(tree.stdout)} bytes`);

  // Before the fix this failed with ENOBUFS and exit code 3.
  const sync = run(["sync"], dir);
  assert.equal(sync.code, 0, sync.out);
  assert.doesNotMatch(sync.out, /ENOBUFS|maxBuffer/i);
  assert.ok(fs.existsSync(path.join(dir, "design/generated/typography.json")));
});
