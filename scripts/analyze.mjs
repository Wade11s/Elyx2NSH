/**
 * Screen analysis: what a design actually uses, checked against the contract.
 *
 * Everything here reads `elyx tree --depth full` (resolved layout, text styles,
 * instances, fills, shadows, filters) — no `.elyx` parsing, except for
 * `connections`, which the CLI does not expose.
 */
import fs from "node:fs";
import path from "node:path";

const WEIGHTS = { Regular: 400, Medium: 500, SemiBold: 600, Bold: 700, Light: 300, Thin: 100, Black: 900, ExtraBold: 800 };

const round = (n) => Math.round(n * 100) / 100;

/** A color token binding or a bare color string. */
const colorOf = (color) => (typeof color === "string" ? color : color?.value);

/** A resolved length: a bare number, or `{ value, token }`. */
const lengthOf = (value) => (typeof value === "number" ? value : (value?.value ?? null));
const near = (a, b, e = 0.02) => Math.abs(a - b) <= e;

/**
 * One `contract.elyx.screens` entry. Accepted forms:
 *   "screens/Home.elyx"                     — the whole file
 *   "design/screens/today.elyx#today"       — one artboard / state inside the file
 *   { file, ref?, label? }                  — the same, as an object
 * The `key` is what artifacts use as a stable screen identifier.
 */
export function parseScreenEntry(entry) {
  if (entry && typeof entry === "object") {
    const file = String(entry.file ?? "");
    const ref = entry.ref == null || entry.ref === "" ? null : String(entry.ref);
    return { file, ref, key: String(entry.label ?? ref ?? file) };
  }
  const text = String(entry ?? "");
  const hash = text.lastIndexOf("#");
  const file = hash > 0 ? text.slice(0, hash) : text;
  const ref = hash > 0 ? text.slice(hash + 1) || null : null;
  return { file, ref, key: ref ?? file };
}

/** A screen path relative to the Elyx project, whether written root- or project-relative. */
export function projectRelativeFile(file, project) {
  const prefix = String(project ?? "").replace(/\\/g, "/").replace(/\/+$/, "");
  const normalized = String(file ?? "").replace(/\\/g, "/").replace(/^\.\//, "");
  if (prefix && normalized.startsWith(`${prefix}/`)) return normalized.slice(prefix.length + 1);
  return normalized;
}

/**
 * Walk the layers that are actually drawn. A `display: .none` subtree is not part
 * of the screen: analysing it would check gaps, sizes and instances nobody sees.
 */
function walk(node, fn, parents = [], isRoot = true) {
  if (!isRoot && node.hidden === true) return;
  fn(node, parents);
  for (const child of node.children ?? []) walk(child, fn, [...parents, node], false);
}

const refOf = (node) => node.symbol ?? node.name ?? "(unnamed)";

/** The file an `asset` layer draws: `elyx tree` calls it `contents`. */
function assetPath(asset) {
  if (!asset) return null;
  if (typeof asset === "string") return asset;
  return asset.file ?? asset.path ?? asset.contents ?? null;
}

/** Pull every fact the contract cares about out of one resolved screen. */
export function readScreen(tree, file) {
  const screen = { file, ref: null, contexts: tree.contexts ?? {}, text: [], layout: [], effects: [], instances: [], assets: [], sizes: [] };

  walk(tree.tree, (node, parents) => {
    if (!node.name) return; // the board itself
    if (screen.ref === null) screen.ref = refOf(node);
    const ref = refOf(node);

    const style = node.style ?? {};
    const fills = (style.fills ?? []).filter((f) => f.visible !== false);
    for (const fill of fills) {
      if (fill.type === "image" || fill.image) {
        screen.assets.push({ ref, kind: "fill", file: fill.image?.ref?.file ?? fill.image?.file ?? null });
      }
    }
    if (node.type === "asset" || node.asset) {
      screen.assets.push({ ref, kind: "asset", file: assetPath(node.asset) });
    }

    if (node.text) {
      const font = node.text.font ?? {};
      // Token-bound values arrive as `{ token, value }`; literals arrive bare.
      const size = lengthOf(font.size);
      const lineHeight = lengthOf(font.lineHeight);
      screen.text.push({
        ref,
        content: String(node.text.content ?? "").slice(0, 48),
        size: size == null ? 0 : round(size),
        weight: WEIGHTS[font.style] ?? 400,
        lineHeight: font.lineHeight == null || lineHeight == null ? null : round(lineHeight),
        letterSpacing: font.letterSpacing ?? "0%",
        family: typeof font.family === "string" ? font.family : (font.family?.value ?? null),
      });
    }

    const layout = node.layout ?? { type: "free" };
    const children = (node.children ?? []).filter((child) => child && child.hidden !== true);
    if (node.type === "frame" || children.length > 0) {
      screen.layout.push({
        ref,
        type: layout.type ?? "free",
        direction: layout.direction ?? null,
        gap: lengthOf(layout.gap),
        rowGap: lengthOf(layout.rowGap),
        columnGap: lengthOf(layout.columnGap),
        padding: layout.padding ?? null,
        columns: layout.columns ?? null,
        rows: layout.rows ?? null,
        align: layout.alignItems ?? null,
        justify: layout.justifyContent ?? null,
        children: children.length,
        size: node.size ?? null,
        constraints: node.constraints ?? null,
        parents: parents.length,
      });
    }

    const shadows = (style.shadows ?? []).filter((s) => s.visible !== false);
    const filters = (style.filters ?? []).filter((f) => f.visible !== false);
    const borders = (style.borders ?? []).filter((b) => b.visible !== false);
    if (fills.length || shadows.length || filters.length || borders.length || style.blendMode !== "normal" || style.cornerRadius) {
      screen.effects.push({
        ref,
        isText: Boolean(node.text),
        fills,
        shadows,
        filters,
        borders,
        blendMode: style.blendMode ?? "normal",
        cornerRadius: style.cornerRadius ?? null,
        opacity: style.opacity ?? 1,
      });
    }

    if (node.instanceOf) {
      screen.instances.push({
        ref,
        file: node.instanceOf.file,
        symbol: node.instanceOf.symbol,
        variant: node.instanceOf.variant?.symbol ?? null,
      });
    }

    if (node.size) screen.sizes.push({ ref, width: node.size.width, height: node.size.height });
  });

  return screen;
}

/** `connections` are not in `elyx tree`; read them from the source with a narrow scan. */
export function readFlows(projectDir, contract) {
  const flows = [];
  const seen = new Set();
  for (const entry of contract.elyx.screens ?? []) {
    const parsed = parseScreenEntry(entry);
    const file = projectRelativeFile(parsed.file, contract.elyx.project);
    // Two refs of one file share its connections; read the source once.
    if (seen.has(file)) continue;
    seen.add(file);
    const full = path.join(projectDir, file);
    if (!fs.existsSync(full)) continue;
    const source = fs.readFileSync(full, "utf8");
    const aliases = new Map();
    for (const match of source.matchAll(/^\s*import\s+"([^"]+)"\s+as\s+([A-Za-z_][\w]*)/gm)) {
      aliases.set(match[2], match[1]);
    }
    const blocks = [...source.matchAll(/connections:\s*(\[[^\]]*\]|\{[^}]*\})/g)].map((m) => m[1]);
    for (const block of blocks) {
      for (const target of block.matchAll(/target:\s*([A-Za-z_][\w.]*)/g)) {
        const name = target[1];
        const [head, ...rest] = name.split(".");
        const resolved = rest.length ? { file: aliases.get(head) ?? null, symbol: rest.join(".") } : { file, symbol: head };
        flows.push({ from: file, alias: name, ...resolved });
      }
    }
  }
  return flows;
}

/** Reference table the checks and emitters share. */
export function buildContractTables(contract) {
  return {
    styles: contract.theme.type ?? {},
    shadowPresets: contract.effects?.shadows ?? {},
    fillTypes: new Set(contract.effects?.fills ?? []),
    filterTypes: new Set(contract.effects?.filters ?? []),
    shaderFilters: new Set(contract.effects?.shaderFilters ?? []),
    colors: contract.theme.colorRoles ?? {},
  };
}

/* ------------------------------------------------------------------ checks */

/**
 * Tracking in NSH points. Elyx writes `9%` (of the font size), `1.2px` or a number;
 * the contract's own presets resolve to points so the two can be compared.
 */
export function trackingPoints(value, size) {
  if (value == null) return null;
  if (typeof value === "number") return value;
  const text = String(value).trim();
  if (!text) return null;
  const amount = parseFloat(text);
  if (!Number.isFinite(amount)) return null;
  if (text.endsWith("%")) return (amount * size) / 100;
  if (text.endsWith("em")) return amount * size;
  return amount;
}

export function checkTypography(screen, tables, ir, errors) {
  const entries = Object.entries(ir.type ?? {});
  for (const use of screen.text) {
    const tracking = trackingPoints(use.letterSpacing, use.size) ?? 0;
    const match = entries.find(([, style]) => {
      return (
        near(style.size, use.size, 0.01) &&
        style.weight === use.weight &&
        (use.lineHeight == null ? style.lineHeight == null : near(style.lineHeight, use.lineHeight, 0.02)) &&
        near(style.letterSpacing ?? 0, tracking, 0.05)
      );
    });
    if (!match) {
      const trackingNote = tracking ? ` / ${round(tracking)}pt tracking` : "";
      errors.push(
        `${screen.file}: "${use.content}" (${use.ref}) uses ${use.size}px / ${use.weight} / ${use.lineHeight ?? "natural"}${trackingNote}, which is not a declared text style`,
      );
    }
  }
}

export function checkLayout(screen, contract, scale, errors) {
  const rules = contract.layout ?? {};
  const spacing = new Set(scale.spacing);
  for (const frame of screen.layout) {
    const multi = frame.children >= 2;
    if (multi && frame.type === "free" && rules.requireManagedLayout !== false) {
      if (!(rules.allowFreeformRefs ?? []).includes(frame.ref)) {
        errors.push(`${screen.file}: "${frame.ref}" places ${frame.children} children freeform; use a stack or a grid`);
      }
    }
    for (const [where, value] of [["item-gap", frame.gap], ["row-gap", frame.rowGap], ["column-gap", frame.columnGap]]) {
      if (value != null && !spacing.has(value)) {
        errors.push(`${screen.file}: "${frame.ref}" ${where} is ${value}px, which is not a spacing step`);
      }
    }
    for (const [side, value] of Object.entries(frame.padding ?? {})) {
      const px = typeof value === "object" ? value?.value : value;
      if (px != null && px !== 0 && !spacing.has(px)) {
        errors.push(`${screen.file}: "${frame.ref}" padding-${side} is ${px}px, which is not a spacing step`);
      }
    }
    if (frame.columns && rules.maxGridColumns && frame.columns.length > rules.maxGridColumns) {
      errors.push(`${screen.file}: "${frame.ref}" has ${frame.columns.length} grid columns; the contract allows ${rules.maxGridColumns}`);
    }
    const width = frame.size?.width;
    const height = frame.size?.height;
    for (const [axis, value] of [["width", width], ["height", height]]) {
      if (typeof value === "number" && !(rules.sizes ?? []).includes(value)) {
        errors.push(`${screen.file}: "${frame.ref}" ${axis} ${value} is a raw size; add it to layout.sizes or use a token/percentage`);
      }
    }
  }
}

export function checkEffects(screen, tables, ir, colorCss, errors, warnings) {
  const shadowRoles = new Map(Object.entries(ir.colors).map(([role, v]) => [v.light, role]));
  for (const layer of screen.effects) {
    for (const fill of layer.fills) {
      if (!tables.fillTypes.has(fill.type)) {
        errors.push(`${screen.file}: "${layer.ref}" has a ${fill.type} fill, which the contract does not list`);
      }
    }
    for (const filter of layer.filters) {
      if (tables.shaderFilters.has(filter.type)) {
        errors.push(`${screen.file}: "${layer.ref}" uses filter ${filter.type}; that needs a shader, not a style`);
      } else if (!tables.filterTypes.has(filter.type)) {
        errors.push(`${screen.file}: "${layer.ref}" uses filter ${filter.type}, which the contract does not list`);
      }
    }
    for (const shadow of layer.shadows) {
      const preset = Object.entries(tables.shadowPresets).find(
        ([, p]) =>
          near(p.blur, shadow.blur, 0.01) && near(p.offsetY ?? 0, shadow.offsetY ?? 0, 0.01) && near(p.spread ?? 0, shadow.spread ?? 0, 0.01),
      );
      if (!preset) {
        errors.push(`${screen.file}: "${layer.ref}" has a shadow (y ${shadow.offsetY}, blur ${shadow.blur}), which is not a declared shadow preset`);
      }
    }
  }
}

const escapeRegExp = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Is `name` exported by a TS/JS module (named, default-named, or re-exported)? */
export function exportsSymbol(source, name) {
  const escaped = escapeRegExp(name);
  const declaration = new RegExp(`export\\s+(?:default\\s+)?(?:declare\\s+)?(?:async\\s+)?(?:function|const|let|var|class)\\s+${escaped}\\b`);
  const reExport = new RegExp(`export\\s*\\{[^}]*\\b${escaped}\\b`);
  return declaration.test(source) || reExport.test(source);
}

/** The NSH app directory a component resolves against when the contract does not name one. */
export function defaultAppDir(contract) {
  if (contract.appDir) return contract.appDir;
  const targets = [].concat(contract.outputs?.nshTheme ?? []);
  if (targets.length) {
    const parent = path.posix.dirname(String(targets[0]).replace(/\\/g, "/"));
    if (parent && parent !== ".") return parent;
  }
  return "app";
}

export function componentAppDir(contract, component) {
  return component?.appDir ?? defaultAppDir(contract);
}

/** `impl` is app-dir relative by default; `./...` and absolute paths are root/absolute. */
export function componentImplPath(root, contract, component) {
  if (!component?.impl) return null;
  if (path.isAbsolute(component.impl)) return component.impl;
  if (component.impl.startsWith("./")) return path.resolve(root, component.impl);
  return path.resolve(root, componentAppDir(contract, component), component.impl);
}

/** Every file under `dir` whose path passes `filter`; a missing dir yields nothing. */
function walkFiles(dir, filter, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, filter, out);
    else if (filter(full)) out.push(full);
  }
  return out;
}

/** `.nsh/types` declarations for an installed package, if the app has generated them. */
export function packageTypeFiles(appDir, packageName) {
  // NSH writes either a single flat declaration file (`types/<pkg>.d.ts`, e.g. nsh-longbridge)
  // or both a flat barrel and a directory (`types/nsh-icon-lucide.d.ts` + `types/nsh-icon-lucide/native.d.ts`).
  // Scan both so package export verification reads every declaration NSH emits.
  const base = path.join(appDir, ".nsh", "types", ...String(packageName).split("/"));
  const files = [];
  const flat = `${base}.d.ts`;
  if (fs.existsSync(flat) && fs.statSync(flat).isFile()) files.push(flat);
  if (fs.existsSync(base) && fs.statSync(base).isDirectory()) {
    files.push(...walkFiles(base, (file) => file.endsWith(".d.ts")));
  }
  return files.length ? files : null;
}

export function checkInstances(screen, contract, projectDir, errors, warnings, root = path.dirname(projectDir)) {
  const real = (p) => {
    try {
      return fs.realpathSync(p);
    } catch {
      return path.normalize(p);
    }
  };
  // A registered component answers to its Elyx file and to its TSX implementation,
  // so an Elyx code component instance resolves like a `.elyx` one.
  const byFile = new Map();
  const byImpl = new Map();
  for (const component of contract.components ?? []) {
    if (component.file) {
      const key = real(path.join(projectDir, component.file));
      if (!byFile.has(key)) byFile.set(key, []);
      byFile.get(key).push(component);
    }
    const impl = componentImplPath(root, contract, component);
    if (impl) byImpl.set(real(impl), component);
  }
  for (const instance of screen.instances) {
    const file = real(instance.file ?? "");
    // A single `.elyx` file can define several local base components; registry entries
    // with distinct `elyx` symbols may share `file` and resolve by symbol.
    const candidates = byImpl.has(file) ? [byImpl.get(file)] : (byFile.get(file) ?? []);
    if (!candidates.length) {
      errors.push(`${screen.file}: "${instance.ref}" instantiates ${path.relative(projectDir, file)}, which is not in the component registry`);
      continue;
    }
    const matched = candidates.find((entry) => {
      const sym = entry.export ?? entry.elyx;
      return Boolean(instance.symbol) && (instance.symbol === entry.elyx || instance.symbol === sym);
    });
    const component = matched ?? candidates[0];
    const symbol = component.export ?? component.elyx;
    if (!matched && instance.symbol && instance.symbol !== symbol && instance.symbol !== component.elyx && instance.symbol !== "base") {
      warnings.push(`${screen.file}: "${instance.ref}" instantiates ${instance.symbol} from ${component.elyx}, which maps to ${symbol}`);
    }
    if (instance.variant && !component.variants.includes(instance.variant) && instance.variant !== "base") {
      errors.push(`${screen.file}: "${instance.ref}" uses variant "${instance.variant}" of ${component.elyx}, which the registry does not declare`);
    }
  }
}

export function checkAssets(screen, projectDir, errors) {
  const seen = new Set();
  for (const asset of screen.assets) {
    if (!asset.file) {
      errors.push(`${screen.file}: "${asset.ref}" references an asset with no file`);
      continue;
    }
    const full = path.isAbsolute(asset.file) ? asset.file : path.join(projectDir, asset.file);
    if (!fs.existsSync(full)) {
      errors.push(`${screen.file}: "${asset.ref}" references ${asset.file}, which does not exist`);
      continue;
    }
    if (!seen.has(full)) seen.add(full);
  }
  return [...seen];
}

export function checkFlows(flows, projectDir, errors) {
  const checked = [];
  for (const flow of flows) {
    if (!flow.file) {
      errors.push(`${flow.from}: a connection targets "${flow.alias}", whose import alias is not declared`);
      continue;
    }
    const full = path.join(projectDir, flow.file);
    if (!fs.existsSync(full)) {
      errors.push(`${flow.from}: a connection targets ${flow.file}, which does not exist`);
      continue;
    }
    const source = fs.readFileSync(full, "utf8");
    const declared = new RegExp(`(^|\\n)\\s*(export\\s+)?${flow.symbol.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\\\$&")}\\s*=`, "m");
    if (!declared.test(source)) {
      errors.push(`${flow.from}: a connection targets ${flow.file}#${flow.symbol}, which is not declared there`);
      continue;
    }
    checked.push(flow);
  }
  return checked;
}

/* ------------------------------------------------------------------ NSH snippets */

/**
 * A linear gradient's CSS angle from its endpoint vector, clockwise from top.
 * `(0,.5) -> (1,.5)` is 90deg; `(0,0) -> (0,1)` is 180deg.
 */
function gradientAngle(gradient) {
  const { from, to } = gradient;
  if (from && to) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    if (dx !== 0 || dy !== 0) return round((((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360));
  }
  return round(gradient.angle ?? 180);
}

/** A valid CSS gradient header: linear from the angle, radial from the centre point. */
function gradientHeader(gradient) {
  const kind = gradient.gradient ?? "linear";
  if (kind === "radial") {
    const from = gradient.from ?? { x: 0.5, y: 0.5 };
    return `radial-gradient(ellipse at ${round((from.x ?? 0.5) * 100)}% ${round((from.y ?? 0.5) * 100)}%`;
  }
  if (kind === "conic") {
    const from = gradient.from ?? { x: 0.5, y: 0.5 };
    return `conic-gradient(from ${gradientAngle(gradient)}deg at ${round((from.x ?? 0.5) * 100)}% ${round((from.y ?? 0.5) * 100)}%`;
  }
  return `linear-gradient(${gradientAngle(gradient)}deg`;
}

/** The `style` an NSH view needs to draw what the layer draws. */
export function nshStyle(layer, colorCss) {
  const style = {};
  const solid = layer.fills.find((f) => f.type === "solid");
  if (colorOf(solid?.color)) style[layer.isText ? "color" : "backgroundColor"] = colorCss(colorOf(solid.color));
  const gradient = layer.fills.find((f) => f.type === "gradient");
  if (gradient) {
    const stops = (gradient.stops ?? [])
      .filter((stop) => colorOf(stop.color))
      .map((stop) => `${colorCss(colorOf(stop.color))} ${round((stop.position ?? 0) * 100)}%`)
      .join(", ");
    style.backgroundImage = `${gradientHeader(gradient)}, ${stops})`;
  }
  if (layer.cornerRadius) {
    const radius = lengthOf(layer.cornerRadius);
    if (radius != null) style.borderRadius = radius;
  }
  const border = layer.borders[0];
  if (border) {
    const width = lengthOf(border.width);
    if (width != null) style.borderWidth = width;
    style.borderColor = colorCss(colorOf(border.color) ?? "#000000");
  }
  if (layer.shadows.length) {
    style.boxShadow = layer.shadows
      .map((s) => {
        // NSH follows CSS: only `inset` draws the inner shadow Elyx calls `type: "inner"`.
        const inset = s.type === "inner" || s.inset === true ? "inset " : "";
        return `${inset}${s.offsetX ?? 0}px ${s.offsetY ?? 0}px ${s.blur ?? 0}px ${s.spread ?? 0}px ${colorCss(colorOf(s.color) ?? "#00000080")}`;
      })
      .join(", ");
  }
  const filters = [];
  const surfaces = {};
  for (const filter of layer.filters) {
    if (filter.type === "gaussian-blur") filters.push(`blur(${filter.radius}px)`);
    if (filter.type === "color-controls") {
      if (filter.brightness != null) filters.push(`brightness(${round(1 + filter.brightness)})`);
      if (filter.contrast != null) filters.push(`contrast(${round(1 + filter.contrast)})`);
      if (filter.saturation != null) filters.push(`saturate(${round(1 + filter.saturation)})`);
    }
    if (filter.type === "background-blur") {
      surfaces.backdropFilter = `blur(${filter.radius}px)${filter.saturation != null ? ` saturate(${filter.saturation})` : ""}`;
    }
    if (filter.type === "glass") surfaces.glassEffect = "regular";
  }
  if (filters.length) style.filter = filters.join(" ");
  Object.assign(style, surfaces);
  if (layer.blendMode && layer.blendMode !== "normal") style.mixBlendMode = layer.blendMode;
  if (layer.opacity != null && layer.opacity !== 1) style.opacity = layer.opacity;
  return style;
}

