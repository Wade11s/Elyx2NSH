---
name: elyx2nsh
description: Keep an Elyx design and an NSH app in sync. Use when a repository has design/contract.json and design/tokens/*.elyx, when asked to change a colour, radius, spacing, font, text style, shadow or effect, when implementing an Elyx screen in NSH, or when a design and the running app disagree.
---

# Elyx2NSH — Elyx ↔ NSH design contract

Elyx2NSH keeps the design source in `design/` and generates the NSH theme from it.
`design/contract.json` is the policy: token roles, type ramp, layout rules, effect tiers,
component registry. Read `design/generated/DESIGN.generated.md` before changing anything.

## The loop

```bash
npx elyx2nsh sync    # after any change under design/
npx elyx2nsh check   # before you say a task is done; exits 1 drift, 2 policy, 3 environment
```

Never edit a generated file: `design/generated/*`, `app/src/theme.generated.ts`,
`app-rs/src/theme_generated.rs`, `design/generated/tokens.css`, and the `theme` key of
`nsh.json`. `check` compares them byte for byte; `sync` rewrites them.

## When you change something

| You want to | Do this | Then |
| --- | --- | --- |
| A new colour, radius, spacing step, font or text style | edit `design/tokens/*.elyx` **and** map it in `contract.json` | `sync`, then `check` |
| A new component or variant | add `design/components/X.elyx`, register it in `contract.components` with its implementation | `sync`, then export `X` from that implementation |
| To implement a screen | read `design/screens/<Screen>.elyx`, `typography.json`, `effects.json`, `layout.json` | write NSH code with the generated classes and `style` snippets |
| To restyle existing code | `npx elyx2nsh explain <role>` and `who-uses <role>` first | change the design source, not a hex value |

## Rules the checks enforce

- Text must match one of the declared styles (size, weight, line height); no ad-hoc sizes, no tracking.
- A frame with two or more children must be a stack or a grid; gaps and padding must be spacing steps;
  raw widths/heights must be listed in `layout.sizes`.
- Shadows must match a preset; filters must be declared; `.motion-blur` / `.zoom-blur` need a shader.
- Instances must be registered components with declared variants; referenced assets must exist;
  connections must point at layers that exist.
- Spacing/radius values are checked against the allowed sets, and `elyx diagnostics` must be clean.

## Reading the generated artifacts

`design/generated/` holds the hand-off: `theme.json` (IR), `typography.json` (styles + every usage),
`effects.json` (per-layer NSH `style`), `layout.json` (stacks, grids, gaps), `instances.json`,
`assets.json`, `flows.json`, `contexts.json`, `registry.json`.

## Finishing

```bash
npx elyx2nsh check
(cd app && nsh check && nsh test)
npx elyx2nsh baseline --verify
```

Then look at the running app in light and dark: every state the design shows must exist in code.
