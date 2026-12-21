# Adapter test report — Elyx ↔ NSH

What was actually run, against which versions, and what it proves. Everything below was
executed in this repository; `bash scripts/verify.sh` reproduces all of it.

Toolchain: `elyx 1.0.2`, `nsh 0.10.1`, Node 26.15, cargo 1.102.

## 1. Elyx side — is the design source readable and stable?

| Check | Command | Result |
| --- | --- | --- |
| Project config resolves | `elyx project-config .` | `status: ok`, no notices; `files.include ["."]`, token dirs `**/tokens` |
| No parse, eval, import or lint findings | `elyx diagnostics` | **0 errors, 0 warnings, 0 total** |
| Tokens export with contexts | `elyx tokens tokens/colors.elyx` | 33 tokens: 17 light (`context {}`), 16 dark (`appearance: dark`) |
| Resolved layer tree | `elyx tree screens/Home.elyx --depth 1` | resolves instances (`instanceOf`), token bindings, constraints |
| Styles as data | `elyx css screens/Home.elyx --ref home --format json` | 15 rules with `target` + declarations; stacks become flexbox |
| Render to PNG | `elyx render screens/Home.elyx -o Home.png` | 390×844 PNG, 30,047 bytes |
| Rendering is reproducible | `design baseline` then `baseline --verify` | sha256 identical → `0 changed` |

**Proves:** imports, component instances, variants and `@context(appearance=dark)` all resolve
through the CLI alone — the middleware never has to parse `.elyx` itself.

## 2. NSH TSX — do the Elyx values reach a running app?

`app/` is an NSH app whose entire theme comes from `design/generated/theme.json`.

| Check | Command | Result |
| --- | --- | --- |
| Types accept the generated theme | `nsh check` | `No type errors` |
| The app bundles | `nsh build` | 5.4 KB js, 11.0 KB bytecode |
| Headless runtime parity | `nsh test` | 3 tests passed (11 ms) |
| Real-platform parity | `nsh test --target macos` | 3 tests passed (1.7 s) |

The parity assertions read the **rendered style**, not the theme object:

| Assertion | Light | Dark |
| --- | --- | --- |
| `viewStyle("id:home-root").backgroundColor` = `background` | `#ffffff` | `#0b0b0c` |
| `viewStyle("id:card").backgroundColor` = `card` | `#fbf9f5` | `#17171a` |
| `viewStyle("id:primary").backgroundColor` = `primary` | `#5046c8` | `#5046c8` (inherited) |
| `viewStyle("id:secondary")` = `secondary` | `#f0ece5` | `#232327` |
| `viewStyle("id:danger")` = `destructive` | `#dc3a2d` | `#f26c64` |
| `viewStyle("id:primary").cornerRadii[0]` = `radius` | 14 | 14 |
| `viewStyle("id:card").cornerRadii[0]` = `radius-lg` | 20 | 20 |
| `spanStyle("text:Design system").color` = `foreground` | `#161513` | `#edeae4` |
| `spanStyle("...").color` = `muted-foreground` | `#7c776d` | `#9a968d` |
| ghost button has no surface | `null` | `null` |

**Proves:** the token pipeline is lossless end to end — Elyx value → IR → `nsh.json` `cssVars`
→ Tailwind class → rendered pixel color on both appearances, plus numeric radius pass-through.

## 3. NSH Rust — do the generated constants match the IR?

`app-rs/` is an NSH Rust app that includes the generated constants (`rgba(0x…)`) and uses
`theme_generated::RADIUS_BASE` for its button.

| Check | Command | Result |
| --- | --- | --- |
| Crates compile with the generated module | `nsh check` (runs `cargo check`) | ✓ checked + built |
| Constants match the IR | `cargo test` | `tokens::generated_tokens_match_the_ir` passed |

The test parses `design/generated/theme.json` with `serde_json` and compares it to the
constants, so the Rust side cannot drift from the IR without failing:

`light::BACKGROUND`, `dark::BACKGROUND`, `light::PRIMARY`, `light::CARD`,
`dark::DESTRUCTIVE`, `dark::MUTED_FOREGROUND`, `RADIUS_BASE`, `RADIUS_LG`, `SPACE_2`, `SPACE_6`.

**Proves:** one IR can emit a second language without a second source of truth.

## 4. Middleware — 21 tests, including the failures

`node --test tests/` — 21 pass, 0 fail. Beyond the happy path, every refusal is tested:

| Behaviour | Test |
| --- | --- |
| Sync is byte-stable | run twice → `already in sync`, identical bytes |
| A hand-edited generated file | `check` → exit **1**, names the file |
| A palette word as a role (`blue`) | `check` → exit **2**, "Tailwind palette word" |
| A spacing value off the scale (13px) | `check` → exit **2**, "outside the allowed set" |
| A role with no Elyx token | `check` → exit **2**, "do not export" |
| A registered component with no implementation | `check` → exit **2** |
| A class that is not a role (`bg-nope`) | `check` → exit **2** |
| A variant the design does not have (`link`) | `check` → exit **2** |
| A forbidden effect in `.elyx` (`mix-blend-mode`) | `check` → exit **2** |
| A changed baseline | `baseline --verify` → exit **1** |
| Unknown role in `explain` | exit **2** |

**Proves:** the contract is enforced, not documented — every rule has a failing exit code.

## 5. What is *not* tested (and should not be)

- **Pixel diff between the Elyx render and the NSH screenshot.** Different renderers, fonts and
  rasterizers; the diff would be noise. Parity is asserted on values instead, which is stable.
- **Layout translation.** Whether `Home.elyx`'s stack became the right NSH tree is a judgement
  call made by an agent and a human looking at screenshots. No static check can decide it.
- **Motion, i18n, accessibility labels.** None of them exist in the Elyx file; they live in
  `DESIGN.md` and in review.
- **Effects NSH cannot express.** They are rejected at the contract level (`forbidden`) rather
  than tested for behaviour, because the runtime has no equivalent (see `docs/nsh-without-react.html`).

## 6. Reproduce

```bash
npm run elyx2nsh:doctor   # elyx, nsh, node, counts
npm run elyx2nsh:check    # drift + policy + references + elyx diagnostics
npm test                # 21 middleware tests
bash scripts/verify.sh  # all of the above + nsh check/build/test (headless and macOS) + cargo test + baselines
```
