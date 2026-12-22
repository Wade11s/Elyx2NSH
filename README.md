# Elyx2NSH

A working implementation of the middleware described in
[`docs/elyx2nsh-middleware.html`](docs/elyx2nsh-middleware.html): one deterministic,
dependency-free CLI that turns Elyx tokens into an NSH theme, a typed TS module, Rust
constants, a CSS preview, a design doc and a component registry — plus the checks that keep
them from drifting.

Both sides are real, and they are tested against each other: an NSH TSX app, an NSH Rust app,
and an Elyx project whose tokens feed both.

```
design/tokens/*.elyx ──elyx tokens──> design/generated/theme.json (IR)
                                             ├──> app/nsh.json            (theme.cssVars)
                                             ├──> app-rs/nsh.json         (the same theme)
                                             ├──> app/src/theme.generated.ts
                                             ├──> app-rs/src/theme_generated.rs
                                             ├──> design/generated/tokens.css
                                             ├──> design/generated/DESIGN.generated.md
                                             └──> design/generated/registry.json
```

## The one command you run

```bash
npm run elyx2nsh:sync     # regenerate everything (idempotent, byte-stable)
npm run elyx2nsh:check    # CI: drift + policy + reference integrity
npm run verify          # the full loop, including both NSH apps and the baselines
bash scripts/capture.sh # Elyx renders + NSH screenshots, for the comparison page
node scripts/comparison.mjs  # rebuild docs/elyx-vs-nsh.html from those captures
node scripts/answers.mjs     # rebuild the fonts / effects / coverage page
```

The result, side by side: [`docs/elyx-vs-nsh.html`](docs/elyx-vs-nsh.html).
The three open questions, answered with measurements:
[`docs/answers-fonts-effects-coverage.html`](docs/answers-fonts-effects-coverage.html).

Exit codes: `0` ok · `1` drift · `2` policy violation · `3` environment (missing `elyx`/`nsh`).

## Layout

| Path | What it is |
| --- | --- |
| `design/contract.json` | **The policy**: role names, radius/space sets, component registry, effect whitelist, output paths |
| `design/tokens/colors.elyx` + `colors.dark.elyx` | The color roles, light and `@context(appearance="dark")` |
| `design/tokens/radius.elyx`, `space.elyx` | Radius and Tailwind-step spacing |
| `design/components/*.elyx` | Components with a closed variant set |
| `design/screens/Home.elyx` | The visual reference, used for baselines |
| `design/generated/*` | Generated, committed, never hand-edited: IR, CSS, `typography.json`, `effects.json`, `layout.json`, `instances.json`, `assets.json`, `flows.json`, `registry.json`, `DESIGN.generated.md` |
| `design/baselines/*` | Rendered PNGs + their hashes |
| `scripts/elyx2nsh.mjs` | The middleware. It never parses `.elyx`; it shells out to `elyx` and consumes JSON |
| `app/` | NSH TSX app; `App.test.tsx` asserts the running colors equal the Elyx tokens |
| `app-rs/` | NSH Rust app; `tokens::generated_tokens_match_the_ir` asserts the constants equal the IR |
| `tests/` | The `node --test` suite: idempotency, drift, every policy, every exit code, baselines, tokens |
| `app/assets/fonts/` | Inter (Latin subset, 28 KB per weight) + `OFL.txt`: the design font, shipped so both sides draw the same face |
| `app/tools/capture.test.tsx` | Screenshots the running app for the comparison page (off unless `scripts/capture.sh` flips it) |

## The stages, as built

- **v0 — tokens to IR to one target.** `elyx tokens` per file; colors indexed by name with
  their `context.appearance`, numbers by `scope.name`; normalized to `#RRGGBB`; hashed. One
  emitter set: IR, TS, NSH theme.
- **v1 — `check` and the CI gate.** Regeneration is compared byte-for-byte against the
  committed files; role names are matched against a pattern and a reserved palette list;
  spacing and radius values are matched against allowed sets. `--strict` escalates warnings.
- **v2 — Rust emitter, `explain`, `who-uses`.** The Rust file carries `0xRRGGBBAA` constants
  and `include_str!`s the IR; `explain primary` prints the source token, both appearances,
  the classes it becomes and the files that use it.
- **v3 — registry and references.** Each component's Elyx variants are read from
  `@variants(...)` and `x = frame : base`; the implementation must exist and export the same
  name; every class or `token("…")` in either app must name a real role; forbidden effects
  (`mix-blend-mode`, `clip-path`, …) are rejected in the design source.
- **v5 — typography, effects, layout, instances, assets, flows.** Every screen is resolved once
  with `elyx tree --depth full`: text layers must match a declared text style; frames with several
  children must be stacks or grids, with gaps and sizes on the scale; filters and shadows must be
  declared (and each shadow matches a preset); instances must be registered components with a
  declared variant; referenced assets must exist; connections must point at real layers. The
  emitters turn that into the six JSON artifacts above, including the NSH `style` for each layer.
- **v4 — visual baselines.** `baseline` renders every screen with `elyx render` and records
  its sha256; `baseline --verify` re-renders and fails on any change.

## The checks that matter most

```bash
node scripts/elyx2nsh.mjs explain card
node scripts/elyx2nsh.mjs who-uses muted-foreground
```

`explain` answers "where does this value come from and what does it become"; `who-uses`
answers "what breaks if I rename it". Those two questions are what make a generated contract
maintainable rather than magic.

## Adding things

1. **A token**: add it to `design/tokens/*.elyx`, map it in `contract.json` → `elyx2nsh:sync`.
2. **A role**: only if no shadcn role already means it; never name it after a palette color
   (`blue`, `zinc`). `check` rejects those.
3. **A component**: add `design/components/X.elyx`, register it with its variants and its
   implementation path, and export `X` from that implementation.
4. **An effect**: if `contract.json` lists it as forbidden, do not draw it in Elyx; the
   runtime cannot express it (see [`docs/nsh-without-react.html`](docs/nsh-without-react.html)).

Optional contract keys beyond the starter template:

- `appDir` — the NSH app `impl` paths and reference checks resolve against (`init --app` sets it;
  otherwise it is the parent of the first `outputs.nshTheme` entry). A `./`-prefixed `impl`
  resolves against the repository root instead.
- `theme.tokens` — non-color NSH tokens: literal strings/numbers (`"spacing": "8"`, `"duration": 150`),
  `{ "ref": "radius.md" }` / `{ "ref": "space.2" }`, or `{ "light": ..., "dark": ... }`. They land in
  `nsh.json` `theme.cssVars` (after the defaults, so they can override `radius-sm` and friends).
- `theme.type.<name>.letterSpacing` — `"9%"`, `"-2.5%"` or a number of points; resolved per preset and
  compared against the design's tracking with a 0.05pt tolerance.
- `components[].package` / `export` / `variantProps` — describe a library component (`nsh-longbridge`)
  or a `.tsx` code component instead of a local wrapper; the package must be in the app's
  `nsh.json` dependencies, and `.nsh/types` declarations are checked when present.
- `fontFiles` — `[{ "path": "assets/fonts/Inter-Regular.woff2", "weight": 400, "role": "font-sans" }]`
  (path relative to `appDir`). `sync` verifies them and writes `fonts.generated.ts` with the
  side-effect imports to load at the app entry.

## What is deliberately not here

- No runtime bridge: NSH never reads `.elyx`, and no `.elyx` parser is reimplemented.
- No generated UI: layout stays the agent's job, guided by `DESIGN.md` and the mapping table.
- No MCP server: the agent already has a shell.
- No screenshot diffing between Elyx and NSH: the renderers are different. Parity is checked
  on **values** (`app.viewStyle`, `theme()`), which is stronger and stable.

## Install it into another project

The same repository is the package: `elyx2nsh` (a CLI) plus a skill. It is **not published on
npm**, so install it from Git (pin a commit or tag) or from a packed tarball.

```bash
# From Git: pin a commit or tag so the install is reproducible
npm i -D github:Wade11s/Elyx2NSH#<commit-or-tag>
# or, from a checkout of this repository:
npm pack                                       # writes elyx2nsh-0.1.0.tgz
npm i -D ./elyx2nsh-0.1.0.tgz

npx elyx2nsh init --app app --skills .claude/skills --scripts
npx elyx2nsh sync                      # generate the theme and the artifacts
npx elyx2nsh check                     # 0 ok, 1 drift, 2 policy, 3 environment
```

`npm run elyx2nsh:*` scripts are wrappers around the same CLI, so either form works.

`init` writes `design/` (tokens, components, screens, `contract.json`), rewrites the contract's
outputs to the app you have, copies the starter components the screens instance, installs the
skill, and adds the `design:*` scripts. Without `--app` it installs the design half only.

Then the agent side: the skill is `skills/elyx2nsh/SKILL.md`. Install it wherever your agent reads
skills (`init --skills <dir>`), or publish the package and let agents install it as usual.

## Requirements

`elyx` 1.x, `nsh` 0.10+, Node 20+, a Rust toolchain for `app-rs`.
