import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { checkTypography } from "../scripts/analyze.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DESIGN = path.join(ROOT, "scripts", "elyx2nsh.mjs");

function run(args, root) {
  const result = spawnSync(process.execPath, [DESIGN, ...args, "--root", root], { encoding: "utf8" });
  return { code: result.status, out: `${result.stdout}${result.stderr}` };
}

/** A throwaway project with exactly the files a test needs. */
function project(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "e2n-contract-"));
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(dir, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, typeof content === "string" ? content : `${JSON.stringify(content, null, 2)}\n`);
  }
  return dir;
}

const read = (dir, file) => fs.readFileSync(path.join(dir, file), "utf8");

function contract(overrides = {}) {
  return {
    version: 1,
    elyx: { project: "design", tokenFiles: ["tokens/colors.elyx"], screens: [] },
    theme: {
      colorRoles: {
        background: "colors.background",
        foreground: "colors.foreground",
        accent: "colors.accent",
        "status-ok": "colors.status-ok",
        "accent-soft": "colors.accent-soft",
        "status-soft": "colors.status-soft",
      },
      radius: {},
      space: {},
      font: {},
      type: {},
      inheritDark: [],
    },
    naming: { rolePattern: "^[a-z][a-z0-9]*(-[a-z0-9]+)*$", reserved: [] },
    scale: { spacing: [], radius: [] },
    components: [],
    effects: {
      allowed: [],
      styleOnly: [],
      shaderRequired: [],
      forbidden: [],
      fills: [],
      filters: [],
      shaderFilters: [],
      shadows: {},
    },
    outputs: {
      ir: "design/generated/theme.json",
      manifest: "design/generated/manifest.json",
      designDoc: "design/generated/DESIGN.generated.md",
      css: "design/generated/tokens.css",
      registry: "design/generated/registry.json",
      baselines: "design/baselines",
      nshTheme: [],
    },
    layout: { requireManagedLayout: true, allowFreeformRefs: [], maxGridColumns: 4, sizes: [] },
    contexts: { axes: { appearance: ["light", "dark"] }, breakpoints: {}, runtime: {} },
    ...overrides,
  };
}

const DARK_FIRST_COLORS = `import "./colors-light.elyx" as light

@variants(light.colorsLight)
export colors = tokens {
  background: #101216,
  foreground: #F2F4F8,
  accent: #5364EE,
  status-ok: accent,
  accent-soft: opacity(accent, 14%),
  status-soft: accent-soft
}
`;

const DARK_FIRST_LIGHT = `import "./colors.elyx" as base

@context(appearance="light")
file {}

export colorsLight = tokens : base.colors {
  background: #F4F6FA,
  foreground: #161923,
  accent-soft: opacity(accent, 30%)
}
`;

function darkFirst(extra = {}) {
  return project({
    "design/elyx.json": { name: "design", baseAppearance: "dark" },
    "design/tokens/colors.elyx": DARK_FIRST_COLORS,
    "design/tokens/colors-light.elyx": DARK_FIRST_LIGHT,
    "design/contract.json": contract({ ...extra, outputs: { ...contract().outputs, ...(extra.outputs ?? {}), nshTheme: ["app/nsh.json"] } }),
    "app/nsh.json": { name: "app", id: "com.example.app", version: "1.0.0" },
  });
}

/** Copy the real repository, so a test can break one declaration. */
function fixture(mutate) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "e2n-repo-"));
  for (const entry of ["design", "app", "app-rs"]) {
    fs.cpSync(path.join(ROOT, entry), path.join(dir, entry), {
      recursive: true,
      filter: (source) => !source.includes("/.nsh/") && !source.includes("/target/"),
    });
  }
  if (mutate) mutate(dir);
  return dir;
}

const editJson = (dir, file, edit) => {
  const value = JSON.parse(read(dir, file));
  edit(value);
  fs.writeFileSync(path.join(dir, file), `${JSON.stringify(value, null, 2)}\n`);
};

/* ---------------------------------------------------------------- #6 init */

test("init refuses to overwrite an existing token file without --force", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "e2n-init-"));
  fs.mkdirSync(path.join(dir, "design", "tokens"), { recursive: true });
  const sentinel = "// SENTINEL\nexport fontSize = tokens { base: 13 }\n";
  fs.writeFileSync(path.join(dir, "design", "tokens", "type.elyx"), sentinel);
  fs.writeFileSync(path.join(dir, "elyx.json"), '{"name":"existing"}\n');

  const { code, out } = run(["init"], dir);
  assert.equal(code, 2, out);
  assert.match(out, /already contains \d+ file\(s\) that init would overwrite; pass --force/);
  assert.match(out, /design\/tokens(\\|\/)type\.elyx/);
  // Nothing was written: the sentinel survives and no contract appeared.
  assert.equal(read(dir, "design/tokens/type.elyx"), sentinel);
  assert.ok(!fs.existsSync(path.join(dir, "design", "contract.json")));

  const forced = run(["init", "--force"], dir);
  assert.equal(forced.code, 0, forced.out);
  assert.ok(fs.existsSync(path.join(dir, "design", "contract.json")));
  assert.notEqual(read(dir, "design/tokens/type.elyx"), sentinel);
});

test("init keeps an existing root elyx.json instead of nesting a second project", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "e2n-init-"));
  fs.writeFileSync(path.join(dir, "elyx.json"), '{"name":"existing"}\n');

  const first = run(["init"], dir);
  assert.equal(first.code, 0, first.out);
  assert.match(first.out, /kept the existing elyx\.json; not writing design\/elyx\.json/);
  assert.ok(!fs.existsSync(path.join(dir, "design", "elyx.json")));
  assert.ok(fs.existsSync(path.join(dir, "design", "contract.json")));

  // An explicit request does nest it.
  const nested = run(["init", "--force", "--nested-project"], dir);
  assert.equal(nested.code, 0, nested.out);
  assert.ok(fs.existsSync(path.join(dir, "design", "elyx.json")));
});

/* ---------------------------------------------------------------- generated bytes vs tool version */

/** The first real `elyx` on PATH, so a wrapper can delegate everything but `--version`. */
function realElyx() {
  for (const dir of (process.env.PATH ?? "").split(path.delimiter)) {
    if (!dir) continue;
    const candidate = path.join(dir, "elyx");
    try {
      fs.accessSync(candidate, fs.constants.X_OK);
      return candidate;
    } catch {
      // keep looking
    }
  }
  return null;
}

test("generated bytes do not depend on the elyx CLI version", { skip: process.platform === "win32" }, () => {
  const elyx = realElyx();
  assert.ok(elyx, "elyx is on PATH");

  // Copy under the real path of the temp dir: `elyx tree` returns realpaths, and a
  // /var vs /private/var mismatch would make unrelated paths drift.
  const base = fs.realpathSync(os.tmpdir());
  const dir = fs.mkdtempSync(path.join(base, "e2n-version-fixture-"));
  for (const entry of ["design", "app", "app-rs"]) {
    fs.cpSync(path.join(ROOT, entry), path.join(dir, entry), {
      recursive: true,
      filter: (source) => !source.includes("/.nsh/") && !source.includes("/target/"),
    });
  }
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), "e2n-fake-version-"));
  const wrapper = path.join(bin, "elyx");
  fs.writeFileSync(
    wrapper,
    `#!/bin/sh
if [ "$1" = "--version" ]; then
  echo "elyx 9.9.9"
  exit 0
fi
exec ${JSON.stringify(elyx)} "$@"
`,
  );
  fs.chmodSync(wrapper, 0o755);
  const env = { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` };
  const withFake = (args) => {
    const result = spawnSync(process.execPath, [DESIGN, ...args, "--root", dir], { encoding: "utf8", env });
    return { code: result.status, out: `${result.stdout}${result.stderr}` };
  };

  // The wrapper is really the CLI the generator sees.
  const doctor = withFake(["doctor"]);
  assert.equal(doctor.code, 0, doctor.out);
  assert.match(doctor.out, /elyx\s+9\.9\.9/);

  // A different reported version must not change a single generated byte.
  const sync = withFake(["sync"]);
  assert.equal(sync.code, 0, sync.out);
  assert.match(sync.out, /already in sync/);
  const check = withFake(["check"]);
  assert.equal(check.code, 0, check.out);
  assert.match(check.out, /0 drift, 0 error/);

  // A real token-value change still drifts.
  const colors = read(dir, "design/tokens/colors.elyx");
  fs.writeFileSync(path.join(dir, "design/tokens/colors.elyx"), colors.replace("31.37%, 27.45%, 78.43%", "40%, 30%, 70%"));
  const drifted = withFake(["check"]);
  assert.equal(drifted.code, 1, drifted.out);
  assert.match(drifted.out, /drift: design\/generated\/theme\.json/);
});

/* ---------------------------------------------------------------- #7 baseAppearance */

test("a dark-first project maps context-free colors to dark and light overrides to light", () => {
  const dir = darkFirst();
  const sync = run(["sync"], dir);
  assert.equal(sync.code, 0, sync.out);

  const ir = JSON.parse(read(dir, "design/generated/theme.json"));
  assert.equal(ir.colors.background.light, "#F4F6FA");
  assert.equal(ir.colors.background.dark, "#101216");
  assert.equal(ir.colors.foreground.light, "#161923");
  assert.equal(ir.colors.foreground.dark, "#F2F4F8");
  // `accent` only has a base value, so light inherits it.
  assert.equal(ir.colors.accent.light, "#5364EE");
  assert.equal(ir.colors.accent.dark, "#5364EE");

  const theme = JSON.parse(read(dir, "app/nsh.json"));
  assert.equal(theme.theme.cssVars.light.background, "#F4F6FA");
  assert.equal(theme.theme.cssVars.dark.background, "#101216");

  const check = run(["check"], dir);
  assert.equal(check.code, 0, check.out);
  assert.match(check.out, /0 error/);
});

/* ---------------------------------------------------------------- #8 aliases */

test("plain, chained and opacity aliases resolve per appearance", () => {
  const dir = darkFirst();
  const sync = run(["sync"], dir);
  assert.equal(sync.code, 0, sync.out);
  const ir = JSON.parse(read(dir, "design/generated/theme.json"));

  // Plain alias.
  assert.equal(ir.colors["status-ok"].dark, "#5364EE");
  // Opacity alias, base value.
  assert.equal(ir.colors["accent-soft"].dark, "rgb(83 100 238 / 14%)");
  // The same token overridden in the light group (a derived `colorsLight` scope) resolves separately.
  assert.equal(ir.colors["accent-soft"].light, "rgb(83 100 238 / 30%)");
  // Chained alias follows the chain.
  assert.equal(ir.colors["status-soft"].dark, "rgb(83 100 238 / 14%)");

  const check = run(["check"], dir);
  assert.equal(check.code, 0, check.out);
  assert.doesNotMatch(check.out, /has no value in any appearance/);
});

test("an unmapped alias token is not a policy error", () => {
  const dir = darkFirst();
  editJson(dir, "design/contract.json", (value) => {
    delete value.theme.colorRoles["status-soft"];
    delete value.theme.colorRoles["accent-soft"];
  });
  const sync = run(["sync"], dir);
  assert.equal(sync.code, 0, sync.out);
  const check = run(["check"], dir);
  assert.equal(check.code, 0, check.out);
  assert.doesNotMatch(check.out, /has no value in any appearance/);
  assert.match(check.out, /is not mapped to a role/);
});

test("an alias cycle is a policy error, not a hang", () => {
  const dir = project({
    "design/elyx.json": { name: "design" },
    "design/tokens/colors.elyx": "export colors = tokens { background: #FFFFFF }\n",
    "design/contract.json": contract({ theme: { colorRoles: { background: "colors.background" }, radius: {}, space: {}, font: {}, type: {}, inheritDark: [] } }),
  });
  // Real Elyx refuses to emit cyclic tokens, so drive the resolver with canned CLI
  // output: the generator must report the cycle instead of recursing forever.
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), "e2n-fake-elyx-"));
  const tokens = {
    tokens: [
      { context: {}, name: "background", rootScope: ["colors"], scope: ["colors"], type: "color", value: "rgb(255 255 255 / 1)", visibility: "export" },
      { alias: { name: "loopB", rootScope: ["colors"] }, context: {}, name: "loopA", rootScope: ["colors"], scope: ["colors"], type: "color", visibility: "export" },
      { alias: { name: "loopA", rootScope: ["colors"] }, context: {}, name: "loopB", rootScope: ["colors"], scope: ["colors"], type: "color", visibility: "export" },
    ],
  };
  fs.writeFileSync(
    path.join(bin, "elyx"),
    `#!/usr/bin/env node
const args = process.argv.slice(2);
const out = (value) => { process.stdout.write(JSON.stringify(value)); process.exit(0); };
if (args[0] === "--version") { console.log("elyx 9.9.9"); process.exit(0); }
if (args[0] === "project-config") out({ effectiveConfig: { baseAppearance: "light" } });
if (args[0] === "tokens") out(${JSON.stringify(tokens)});
if (args[0] === "diagnostics") out({ summary: { errors: 0, warnings: 0 } });
console.error("unexpected fake elyx call: " + args.join(" "));
process.exit(1);
`,
  );
  fs.chmodSync(path.join(bin, "elyx"), 0o755);

  const result = spawnSync(process.execPath, [DESIGN, "check", "--root", dir], {
    encoding: "utf8",
    timeout: 30_000,
    env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` },
  });
  const out = `${result.stdout}${result.stderr}`;
  assert.equal(result.status, 2, out);
  assert.match(out, /has a circular alias chain/);
});

/* ---------------------------------------------------------------- #19 natural line height */

test("a type preset may declare a natural line height", () => {
  const dir = fixture((d) => {
    editJson(d, "design/contract.json", (value) => {
      value.theme.type.natural = { size: "size.sm", weight: "weight.regular" };
      value.theme.type.caption.lineHeight = "lineHeight.normal";
    });
  });
  const sync = run(["sync"], dir);
  assert.equal(sync.code, 0, sync.out);

  const ir = JSON.parse(read(dir, "design/generated/theme.json"));
  assert.equal(ir.type.natural.lineHeight, null);
  assert.equal(ir.type.natural.className, "text-[14px] font-normal");
  assert.equal(ir.type.caption.lineHeight, 1.5);

  const ts = read(dir, "app/src/theme.generated.ts");
  assert.match(ts, /"natural": \{ size: 14, weight: 400, lineHeight: null, letterSpacing: null, style: \{"fontSize":14,"fontWeight":400\}, className: "text-\[14px\] font-normal" \},/);
  const rust = read(dir, "app-rs/src/theme_generated.rs");
  assert.match(rust, /pub const TEXT_NATURAL_PX: f32 = 14\.0;/);
  assert.doesNotMatch(rust, /TEXT_NATURAL_LINE_HEIGHT/);
  assert.match(read(dir, "design/generated/tokens.css"), /--text-natural-line-height: normal;/);
  assert.match(read(dir, "design/generated/DESIGN.generated.md"), /\*\*natural\*\* — 14px \/ 400 \/ natural/);

  const check = run(["check"], dir);
  assert.equal(check.code, 0, check.out);
});

test("checkTypography matches a natural line height and rejects a mismatched one", () => {
  const ir = { type: { body: { size: 14, weight: 400, lineHeight: null, className: "" } } };
  const tables = { styles: { body: {} } };
  const natural = {
    file: "screens/Test.elyx",
    text: [{ ref: "label", content: "Natural", size: 14, weight: 400, lineHeight: null, letterSpacing: "0%" }],
  };
  const naturalErrors = [];
  checkTypography(natural, tables, ir, naturalErrors);
  assert.deepEqual(naturalErrors, []);

  const explicit = {
    file: "screens/Test.elyx",
    text: [{ ref: "label", content: "Explicit", size: 14, weight: 400, lineHeight: 1.5, letterSpacing: "0%" }],
  };
  const explicitErrors = [];
  checkTypography(explicit, tables, ir, explicitErrors);
  assert.equal(explicitErrors.length, 1);
  assert.match(explicitErrors[0], /is not a declared text style/);
});
