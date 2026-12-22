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

export function checkTypography(screen, tables, ir, errors) {
  const entries = Object.entries(ir.type ?? {});
  for (const use of screen.text) {
    if (use.letterSpacing && use.letterSpacing !== "0%" && use.letterSpacing !== "0") {
      errors.push(`${screen.file}: "${use.content}" has letter spacing ${use.letterSpacing}; tracking is not in the contract`);
    }
    const match = entries.find(([, style]) => {
      return (
        near(style.size, use.size, 0.01) &&
        style.weight === use.weight &&
        (use.lineHeight == null ? style.lineHeight == null : near(style.lineHeight, use.lineHeight, 0.02))
      );
    });
    if (!match) {
      errors.push(
        `${screen.file}: "${use.content}" (${use.ref}) uses ${use.size}px / ${use.weight} / ${use.lineHeight ?? "natural"}, which is not a declared text style`,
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

export function checkInstances(screen, contract, projectDir, errors, warnings) {
  const real = (p) => {
    try {
      return fs.realpathSync(p);
    } catch {
      return path.normalize(p);
    }
  };
  const registry = new Map((contract.components ?? []).map((c) => [real(path.join(projectDir, c.file)), c]));
  for (const instance of screen.instances) {
    const file = real(instance.file ?? "");
    const component = registry.get(file);
    if (!component) {
      errors.push(`${screen.file}: "${instance.ref}" instantiates ${path.relative(projectDir, file)}, which is not in the component registry`);
      continue;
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
    style.backgroundImage = `${gradient.gradient ?? "linear"}-gradient(${round(gradient.angle ?? 180)}deg, ${stops})`;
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
      .map((s) => `${s.offsetX ?? 0}px ${s.offsetY ?? 0}px ${s.blur ?? 0}px ${s.spread ?? 0}px ${colorCss(colorOf(s.color) ?? "#00000080")}`)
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

