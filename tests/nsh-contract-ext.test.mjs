import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { checkInstances, nshStyle } from "../scripts/analyze.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DESIGN = path.join(ROOT, "scripts", "elyx2nsh.mjs");

function run(args, root) {
  const result = spawnSync(process.execPath, [DESIGN, ...args, "--root", root], { encoding: "utf8" });
  return { code: result.status, out: `${result.stdout}${result.stderr}` };
}

function project(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "e2n-ext-"));
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(dir, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, typeof content === "string" ? content : `${JSON.stringify(content, null, 2)}\n`);
  }
  return dir;
}

const read = (dir, file) => fs.readFileSync(path.join(dir, file), "utf8");
const json = (dir, file) => JSON.parse(read(dir, file));

function contract(overrides = {}) {
  return {
    version: 1,
    elyx: { project: "design", tokenFiles: ["tokens/values.elyx"], screens: [] },
    theme: { colorRoles: {}, radius: {}, space: {}, font: {}, type: {}, inheritDark: [] },
    naming: { rolePattern: "^[a-z][a-z0-9]*(-[a-z0-9]+)*$", reserved: [] },
    scale: { spacing: [4, 8], radius: [8, 12] },
    components: [],
    effects: { allowed: [], styleOnly: [], shaderRequired: [], forbidden: [], fills: ["solid"], filters: [], shaderFilters: [], shadows: {} },
    outputs: {
      ir: "design/generated/theme.json",
      manifest: "design/generated/manifest.json",
      designDoc: "design/generated/DESIGN.generated.md",
      css: "design/generated/tokens.css",
      registry: "design/generated/registry.json",
      baselines: "design/baselines",
      nshTheme: ["app/nsh.json"],
    },
    appDir: "app",
    layout: { requireManagedLayout: true, allowFreeformRefs: [], maxGridColumns: 4, sizes: [400, 200, 100, 20] },
    contexts: { axes: { appearance: ["light", "dark"] }, breakpoints: {}, runtime: {} },
    ...overrides,
  };
}

const VALUES = `export colors = tokens {
  background: #FFFFFF,
  foreground: #161513
}

export radius = tokens {
  sm: 8,
  md: 12
}

export size = tokens {
  sm: 14
}

export weight = tokens {
  regular: 400
}

export lineHeight = tokens {
  normal: 1.5
}
`;

/** A project with an empty but existing NSH app and Rust app. */
function baseFiles(extra = {}) {
  return {
    "design/elyx.json": { name: "design" },
    "design/tokens/values.elyx": VALUES,
    "app/nsh.json": { name: "app", id: "com.example.app", version: "1.0.0", dependencies: {} },
    "app/src/.keep": "",
    "app-rs/src/.keep": "",
    ...extra,
  };
}

/* ---------------------------------------------------------------- #10 nshStyle */

const css = (value) => String(value);

test("nshStyle marks inner shadows and derives gradient geometry", () => {
  const inner = nshStyle(
    {
      isText: false,
      fills: [],
      borders: [],
      filters: [],
      cornerRadius: null,
      opacity: 1,
      blendMode: "normal",
      shadows: [
        { type: "drop", offsetX: 0, offsetY: 7, blur: 18, spread: 0, color: "rgb(0 0 0 / 0.28)" },
        { type: "inner", offsetX: 0, offsetY: 1, blur: 0, spread: 0, color: "rgb(255 255 255 / 0.05)" },
      ],
    },
    css,
  );
  assert.equal(inner.boxShadow, "0px 7px 18px 0px rgb(0 0 0 / 0.28), inset 0px 1px 0px 0px rgb(255 255 255 / 0.05)");

  const layer = (fill) => ({ isText: false, fills: [fill], borders: [], filters: [], cornerRadius: null, opacity: 1, blendMode: "normal", shadows: [] });
  const stops = [
    { position: 0, color: "#000000" },
    { position: 1, color: "#FFFFFF" },
  ];
  assert.equal(
    nshStyle(layer({ type: "gradient", gradient: "linear", from: { x: 0, y: 0.5 }, to: { x: 1, y: 0.5 }, stops }), css).backgroundImage,
    "linear-gradient(90deg, #000000 0%, #FFFFFF 100%)",
  );
  assert.equal(
    nshStyle(layer({ type: "gradient", gradient: "linear", from: { x: 0.5, y: 0 }, to: { x: 0.5, y: 1 }, stops }), css).backgroundImage,
    "linear-gradient(180deg, #000000 0%, #FFFFFF 100%)",
  );
  assert.equal(
    nshStyle(layer({ type: "gradient", gradient: "linear", angle: 45, stops }), css).backgroundImage,
    "linear-gradient(45deg, #000000 0%, #FFFFFF 100%)",
  );
  assert.equal(
    nshStyle(
      layer({ type: "gradient", gradient: "radial", from: { x: 0.78, y: 0 }, to: { x: 0.78, y: 0.72 }, stops }),
      css,
    ).backgroundImage,
    "radial-gradient(ellipse at 78% 0%, #000000 0%, #FFFFFF 100%)",
  );
});

test("nshStyle reads literal and token-bound corner radii", () => {
  const base = { isText: false, fills: [], borders: [], filters: [], opacity: 1, blendMode: "normal", shadows: [] };
  assert.equal(nshStyle({ ...base, cornerRadius: { token: "radius.sm", value: 8 } }, css).borderRadius, 8);
  assert.equal(nshStyle({ ...base, cornerRadius: 12 }, css).borderRadius, 12);
  assert.equal(nshStyle({ ...base, cornerRadius: null }, css).borderRadius, undefined);
});

/* ---------------------------------------------------------------- #11 exported variants */

test("exported derived frames are registered variants", () => {
  const dir = project(
    baseFiles({
      "design/components/Card.elyx": `export card = frame {
  width: 100px,
  height: 50px
}

export cardDanger = frame : card {
  fill: #FF0000
}
`,
      "design/contract.json": contract({
        elyx: { project: "design", tokenFiles: ["tokens/values.elyx"], screens: [] },
        components: [{ elyx: "Card", file: "components/Card.elyx", variants: ["cardDanger"], impl: "src/ui/card.tsx" }],
      }),
      "app/src/ui/card.tsx": "export function Card() { return null; }\n",
    }),
  );

  const sync = run(["sync"], dir);
  assert.equal(sync.code, 0, sync.out);
  const registry = json(dir, "design/generated/registry.json");
  const card = registry.components.find((component) => component.elyx === "Card");
  assert.deepEqual(card.variants, ["cardDanger"]);

  const check = run(["check"], dir);
  assert.equal(check.code, 0, check.out);
  assert.doesNotMatch(check.out, /has no variant "cardDanger"/);
});

/* ---------------------------------------------------------------- #12 appDir */

test("init --app client points impl resolution and reference checks at client/", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "e2n-appdir-"));
  for (const entry of ["design", "app", "app-rs"]) {
    fs.cpSync(path.join(ROOT, entry), path.join(dir, entry), {
      recursive: true,
      filter: (source) => !source.includes("/.nsh/") && !source.includes("/target/"),
    });
  }
  fs.mkdirSync(path.join(dir, "client", "src"), { recursive: true });
  fs.copyFileSync(path.join(dir, "app", "nsh.json"), path.join(dir, "client", "nsh.json"));
  fs.cpSync(path.join(dir, "app", "assets"), path.join(dir, "client", "assets"), { recursive: true });

  const init = run(["init", "--force", "--app", "client"], dir);
  assert.equal(init.code, 0, init.out);
  assert.equal(json(dir, "design/contract.json").appDir, "client");

  const sync = run(["sync"], dir);
  assert.equal(sync.code, 0, sync.out);
  assert.ok(fs.existsSync(path.join(dir, "client/src/theme.generated.ts")));

  // A stale app/ directory is no longer configured, so its bad class is not scanned.
  fs.appendFileSync(path.join(dir, "app/src/ui/card.tsx"), '\nexport const broken = "bg-nope";\n');
  const stale = run(["check"], dir);
  assert.equal(stale.code, 0, stale.out);
  assert.doesNotMatch(stale.out, /app\/src\/ui\/card\.tsx/);

  // The configured app is scanned: a bad class there is caught, by its client/ path.
  fs.appendFileSync(path.join(dir, "client/src/ui/card.tsx"), '\nexport const broken = "bg-nope";\n');
  const caught = run(["check"], dir);
  assert.equal(caught.code, 2, caught.out);
  assert.match(caught.out, /client\/src\/ui\/card\.tsx references "bg-nope"/);
});

/* ---------------------------------------------------------------- #13 theme tokens */

test("non-color theme tokens land in nsh.json, the IR, TS, Rust and the docs", () => {
  const dir = project(
    baseFiles({
      "design/contract.json": contract({
        theme: {
          colorRoles: { background: "colors.background", foreground: "colors.foreground" },
          radius: { sm: "radius.sm", md: "radius.md" },
          space: {},
          font: {},
          type: {},
          inheritDark: [],
          tokens: {
            spacing: "8",
            "control-height": "32px",
            duration: 150,
            "card-shadow": 2,
            "button-radius": { ref: "radius.md" },
            "radius-sm": "3px",
            "ring-opacity": { light: "0.6", dark: "0.4" },
          },
        },
        outputs: {
          ...contract().outputs,
          ts: "app/src/theme.generated.ts",
          rust: "app-rs/src/theme_generated.rs",
        },
      }),
    }),
  );

  const sync = run(["sync"], dir);
  assert.equal(sync.code, 0, sync.out);

  const theme = json(dir, "app/nsh.json").theme.cssVars;
  assert.equal(theme.theme.spacing, "8");
  assert.equal(theme.theme["control-height"], "32px");
  assert.equal(theme.theme.duration, "150");
  assert.equal(theme.theme["card-shadow"], "2");
  assert.equal(theme.theme["button-radius"], "12px");
  assert.equal(theme.theme["radius-sm"], "3px");
  assert.equal(theme.light["ring-opacity"], "0.6");
  assert.equal(theme.dark["ring-opacity"], "0.4");

  const ir = json(dir, "design/generated/theme.json");
  assert.deepEqual(ir.tokens.theme, {
    spacing: "8",
    "control-height": "32px",
    duration: "150",
    "card-shadow": "2",
    "button-radius": "12px",
    "radius-sm": "3px",
  });

  assert.match(read(dir, "app/src/theme.generated.ts"), /export const tokens = \{/);
  assert.match(read(dir, "app-rs/src/theme_generated.rs"), /pub const THEME_TOKENS_JSON: &str = /);
  assert.match(read(dir, "design/generated/DESIGN.generated.md"), /## Theme tokens \(non-color\)/);

  const check = run(["check"], dir);
  assert.equal(check.code, 0, check.out);
});

/* ---------------------------------------------------------------- #14 letterSpacing */

const TRACKED_SCREEN = (tracking) => `import "tokens/values.elyx" as t

export tracked = frame {
  width: 400px,
  height: 200px,
  layout: {stack: {direction: .column, item-gap: 8px}},
  fill: t.colors.background,
  children: [eyebrow, plain],

  eyebrow = text {
    contents: "TUESDAY, 17 JUNE",
    fill: t.colors.foreground,
    font-size: 14,
    line-height: 1.5,
    letter-spacing: ${tracking},
    font-style: "Regular"
  }

  plain = text {
    contents: "Plain label",
    fill: t.colors.foreground,
    font-size: 14,
    line-height: 1.5,
    font-style: "Regular"
  }
}
`;

test("a declared letterSpacing matches 9% and rejects different tracking", () => {
  const dir = project(
    baseFiles({
      "design/screens/Tracked.elyx": TRACKED_SCREEN("9%"),
      "design/contract.json": contract({
        elyx: { project: "design", tokenFiles: ["tokens/values.elyx"], screens: ["screens/Tracked.elyx"] },
        theme: {
          colorRoles: { background: "colors.background", foreground: "colors.foreground" },
          radius: {},
          space: {},
          font: {},
          type: {
            eyebrow: { size: "size.sm", weight: "weight.regular", lineHeight: "lineHeight.normal", letterSpacing: "9%" },
            body: { size: "size.sm", weight: "weight.regular", lineHeight: "lineHeight.normal" },
          },
          inheritDark: [],
        },
        outputs: {
          ...contract().outputs,
          ts: "app/src/theme.generated.ts",
          rust: "app-rs/src/theme_generated.rs",
        },
      }),
    }),
  );

  const sync = run(["sync"], dir);
  assert.equal(sync.code, 0, sync.out);
  const ir = json(dir, "design/generated/theme.json");
  assert.equal(ir.type.eyebrow.letterSpacing, 1.26);
  assert.deepEqual(ir.type.eyebrow.style, { fontSize: 14, fontWeight: 400, lineHeight: 1.5, letterSpacing: 1.26 });
  assert.equal(ir.type.body.letterSpacing, null);
  assert.match(read(dir, "app/src/theme.generated.ts"), /letterSpacing: 1\.26/);
  assert.match(read(dir, "app-rs/src/theme_generated.rs"), /TEXT_EYEBROW_LETTER_SPACING: f32 = 1\.260;/);

  const passing = run(["check"], dir);
  assert.equal(passing.code, 0, passing.out);

  fs.writeFileSync(path.join(dir, "design/screens/Tracked.elyx"), TRACKED_SCREEN("12%"));
  const failing = run(["check"], dir);
  assert.equal(failing.code, 2, failing.out);
  assert.match(failing.out, /TUESDAY, 17 JUNE.*pt tracking, which is not a declared text style/);
});

/* ---------------------------------------------------------------- #15 external components */

test("a package component validates nsh.json dependencies and .nsh/types exports", () => {
  const dir = project(
    baseFiles({
      "design/components/Button.elyx": `@variants(buttonPrimary, buttonSecondary)
export button = frame {
  width: 100px,
  height: 40px
}

buttonPrimary = frame : button {
  fill: #000000
}

buttonSecondary = frame : button {
  fill: #FFFFFF
}
`,
      "design/components/Chip.tsx": "export function ChipView() { return null; }\n",
      "app/nsh.json": { name: "app", id: "com.example.app", version: "1.0.0", dependencies: { "nsh-longbridge": "1.0.0" } },
      "app/.nsh/types/nsh-longbridge/index.d.ts": "export declare function Button(props: unknown): unknown;\nexport declare function Badge(props: unknown): unknown;\n",
      "app/src/ui/chip.tsx": "export function ChipView() { return null; }\n",
      "design/contract.json": contract({
        components: [
          {
            elyx: "Button",
            file: "components/Button.elyx",
            package: "nsh-longbridge",
            export: "Button",
            library: "nsh-longbridge",
            variantProps: { buttonSecondary: { variant: "secondary" } },
            variants: ["buttonPrimary", "buttonSecondary"],
          },
          { elyx: "Chip", file: "components/Chip.tsx", impl: "src/ui/chip.tsx", export: "ChipView", variants: [] },
        ],
      }),
    }),
  );

  const sync = run(["sync"], dir);
  assert.equal(sync.code, 0, sync.out);
  const registry = json(dir, "design/generated/registry.json");
  const button = registry.components.find((component) => component.elyx === "Button");
  assert.equal(button.package, "nsh-longbridge");
  assert.equal(button.export, "Button");
  assert.deepEqual(button.variantProps, { buttonSecondary: { variant: "secondary" } });
  assert.equal(button.impl, null);

  const check = run(["check"], dir);
  assert.equal(check.code, 0, check.out);

  // The package must be a dependency of the target app.
  const withoutDependency = JSON.parse(read(dir, "app/nsh.json"));
  delete withoutDependency.dependencies["nsh-longbridge"];
  fs.writeFileSync(path.join(dir, "app/nsh.json"), `${JSON.stringify(withoutDependency, null, 2)}\n`);
  const missing = run(["check"], dir);
  assert.equal(missing.code, 2, missing.out);
  assert.match(missing.out, /uses package "nsh-longbridge", which app\/nsh\.json does not list in dependencies/);
});

test("checkInstances resolves a code component to its registered .tsx implementation", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "e2n-code-"));
  fs.mkdirSync(path.join(dir, "app", "src", "ui"), { recursive: true });
  fs.writeFileSync(path.join(dir, "app", "src", "ui", "chip.tsx"), "export function ChipView() { return null; }\n");
  const contractValue = contract({
    components: [{ elyx: "Chip", file: "components/Chip.tsx", impl: "src/ui/chip.tsx", export: "ChipView", variants: [] }],
  });
  const screen = { file: "screens/X.elyx", instances: [{ ref: "chip", file: path.join(dir, "app/src/ui/chip.tsx"), symbol: "ChipView", variant: null }] };
  const errors = [];
  const warnings = [];
  checkInstances(screen, contractValue, path.join(dir, "design"), errors, warnings, dir);
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings, []);
});

/* ---------------------------------------------------------------- #16 font files */

test("fontFiles are verified and emitted as side-effect imports", () => {
  const dir = project(
    baseFiles({
      "app/assets/fonts/Test.woff2": "font-bytes",
      "design/contract.json": contract({
        fontFiles: [{ path: "assets/fonts/Test.woff2", weight: 400, role: "font-sans" }],
        theme: { colorRoles: {}, radius: {}, space: {}, font: {}, type: {}, inheritDark: [] },
        outputs: { ...contract().outputs, ts: "app/src/theme.generated.ts" },
      }),
    }),
  );

  const sync = run(["sync"], dir);
  assert.equal(sync.code, 0, sync.out);
  const fonts = read(dir, "app/src/fonts.generated.ts");
  assert.match(fonts, /import "\.\.\/assets\/fonts\/Test\.woff2";/);
  assert.match(fonts, /"weight": 400/);
  assert.match(fonts, /"role": "font-sans"/);
  assert.deepEqual(json(dir, "design/generated/theme.json").fontFiles, [{ path: "assets/fonts/Test.woff2", weight: 400, role: "font-sans" }]);

  const check = run(["check"], dir);
  assert.equal(check.code, 0, check.out);

  fs.rmSync(path.join(dir, "app/assets/fonts/Test.woff2"));
  const missing = run(["check"], dir);
  assert.equal(missing.code, 2, missing.out);
  assert.match(missing.out, /font file "assets\/fonts\/Test\.woff2" does not exist/);
});

/* ---------------------------------------------------------------- #21 install docs */

test("the README documents an install path that exists", () => {
  const readme = fs.readFileSync(path.join(ROOT, "README.md"), "utf8");
  // The package is not on npm: the supported paths are Git (pinned) and a packed tarball.
  assert.match(readme, /npm i -D github:Wade11s\/Elyx2NSH#<commit-or-tag>/);
  assert.match(readme, /npm pack/);
  assert.match(readme, /npm i -D \.\/elyx2nsh-0\.1\.0\.tgz/);
  assert.doesNotMatch(readme, /npm i -D elyx2nsh\b/);
  assert.match(readme, /npx elyx2nsh sync/);
});

test("packageTypeFiles reads real NSH flat .d.ts files and flat + directory hybrids", () => {
  const dir = project(
    baseFiles({
      "app/nsh.json": {
        name: "app",
        id: "com.example.app",
        version: "1.0.0",
        dependencies: { "nsh-longbridge": "1.0.0", "nsh-icon-lucide": "1.0.0" },
      },
      // Real NSH output: single-file nshm lands at types/<pkg>.d.ts with no directory.
      "app/.nsh/types/nsh-longbridge.d.ts":
        "export declare function Button(props: unknown): unknown;\nexport declare function Badge(props: unknown): unknown;\n",
      // Real NSH hybrid: flat barrel holds exports; directory only holds native declarations.
      "app/.nsh/types/nsh-icon-lucide.d.ts": "export declare const Search: string;\n",
      "app/.nsh/types/nsh-icon-lucide/native.d.ts": "export declare function registerIcon(): void;\n",
      "design/contract.json": contract({
        components: [
          {
            elyx: "button",
            package: "nsh-longbridge",
            export: "Button",
            library: "nsh-longbridge",
            variants: [],
          },
          {
            elyx: "badge",
            package: "nsh-longbridge",
            export: "Badge",
            library: "nsh-longbridge",
            variants: [],
          },
          {
            elyx: "searchIcon",
            package: "nsh-icon-lucide",
            export: "Search",
            library: "nsh-icon-lucide",
            variants: [],
          },
        ],
      }),
    }),
  );

  const sync = run(["sync"], dir);
  assert.equal(sync.code, 0, sync.out);
  const ok = run(["check"], dir);
  assert.equal(ok.code, 0, ok.out);
  assert.ok(!ok.out.includes("no .nsh/types declarations"), ok.out);

  // Export verification actually runs against the flat declarations: a missing symbol is an error, not a skipped check.
  const c = json(dir, "design/contract.json");
  c.components.push({
    elyx: "notThere",
    package: "nsh-longbridge",
    export: "NotExportedAnywhere",
    library: "nsh-longbridge",
    variants: [],
  });
  fs.writeFileSync(path.join(dir, "design/contract.json"), `${JSON.stringify(c, null, 2)}\n`);
  const bad = run(["check"], dir);
  assert.equal(bad.code, 2, bad.out);
  assert.match(bad.out, /whose declarations do not export NotExportedAnywhere/);
});

test("multiple component symbols in one .elyx file resolve per symbol without false warnings", () => {
  const dir = project(
    baseFiles({
      "design/components/Widgets.elyx": `export rowA = frame {
  width: 100px,
  height: 40px
}

export rowB = frame {
  width: 120px,
  height: 40px
}

rowAActive = frame : rowA {
  fill: #000000
}

rowBActive = frame : rowB {
  fill: #FFFFFF
}
`,
      "app/src/ui/row-a.tsx": "export function RowAView() { return null; }\n",
      "app/src/ui/row-b.tsx": "export function RowBView() { return null; }\n",
      "design/contract.json": contract({
        components: [
          { elyx: "rowA", file: "components/Widgets.elyx", impl: "src/ui/row-a.tsx", export: "RowAView", variants: ["rowAActive"] },
          { elyx: "rowB", file: "components/Widgets.elyx", impl: "src/ui/row-b.tsx", export: "RowBView", variants: ["rowBActive"] },
        ],
      }),
    }),
  );

  const sync = run(["sync"], dir);
  assert.equal(sync.code, 0, sync.out);
  const check = run(["check"], dir);
  assert.equal(check.code, 0, check.out);
  assert.ok(!check.out.includes("variants not in the registry"), check.out);

  const c = json(dir, "design/contract.json");
  const screen = {
    file: "screens/Test.elyx",
    instances: [
      { ref: "a1", file: path.join(dir, "design/components/Widgets.elyx"), symbol: "rowA", variant: "rowAActive" },
      { ref: "b1", file: path.join(dir, "design/components/Widgets.elyx"), symbol: "rowB", variant: "rowBActive" },
      { ref: "b2", file: path.join(dir, "design/components/Widgets.elyx"), symbol: "rowB", variant: null },
    ],
  };
  const errors = [], warnings = [];
  checkInstances(screen, c, path.join(dir, "design"), errors, warnings, dir);
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings, []);

  const badScreen = {
    file: "screens/Test.elyx",
    instances: [
      { ref: "u1", file: path.join(dir, "design/components/Widgets.elyx"), symbol: "unlistedLocal", variant: null },
      { ref: "b3", file: path.join(dir, "design/components/Widgets.elyx"), symbol: "rowB", variant: "rowATypoVariant" },
    ],
  };
  const errors2 = [], warnings2 = [];
  checkInstances(badScreen, c, path.join(dir, "design"), errors2, warnings2, dir);
  assert.equal(warnings2.length, 1, warnings2.join("\n"));
  assert.match(warnings2[0], /instantiates unlistedLocal/);
  assert.equal(errors2.length, 1, errors2.join("\n"));
  assert.match(errors2[0], /uses variant "rowATypoVariant"/);
});
