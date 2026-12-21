# DESIGN.md — the rules an agent must follow in this repo

The generated token tables live in [`design/generated/DESIGN.generated.md`](design/generated/DESIGN.generated.md).
Do not edit that file; edit `design/tokens/*.elyx` and run `npm run elyx2nsh:sync`.

## Truth owners

| What | Who owns it | Nobody else may |
| --- | --- | --- |
| Token **names and roles** | `design/tokens/*.elyx` | invent a role in code |
| Token **values** | the generated `theme` in `app/nsh.json` / `app-rs/nsh.json` | hand-edit a value |
| **Component names and variants** | `design/contract.json` → `components` | add a variant for one screen |
| **Behavior, state, motion, a11y** | `app/` and `app-rs/` | express them in Elyx |
| **Layout intent** | `design/screens/*.elyx` | copy a screen's coordinates into code |

## The type ramp

Five text styles, generated into `design/generated/typography.json` and `theme.type`:

| Style | Size | Weight | Line height | Classes |
| --- | --- | --- | --- | --- |
| display | 28 | 600 | 1.2 | `text-[28px] font-semibold leading-[1.2]` |
| title | 16 | 600 | 1.4 | `text-[16px] font-semibold leading-[1.4]` |
| body | 14 | 400 | 1.5 | `text-[14px] font-normal leading-[1.5]` |
| label | 14 | 600 | 1.5 | `text-[14px] font-semibold leading-[1.5]` |
| caption | 14 | 400 | 1.5 | `text-[14px] font-normal leading-[1.5]` |

Any text layer outside these is a `check` failure. No ad-hoc sizes, no tracking.

## Layout rules

- A frame with two or more children must use a stack or a grid; freeform is for overlays only and
  `check` rejects it (add the ref to `layout.allowFreeformRefs` when it is deliberate).
- Gaps and padding must be spacing steps (`contract.scale.spacing`); 13px is not a step.
- Raw widths/heights must be listed in `layout.sizes` (40, 80, 390, 844); everything else is
  `auto` or a percentage.
- Grids take at most 4 columns.

## Mapping: Elyx → NSH

| Elyx | NSH TSX | NSH Rust |
| --- | --- | --- |
| `layout: {stack: {direction: .row}}` | `class="flex"` (`View` is a column by default) | `.flex()` |
| `item-gap: space.s2` | `gap-2` | `.gap_2()` |
| `padding: space.s6` | `p-6` | `.p_6()` |
| `fill: colors.primary` | `bg-primary` | `.bg(theme().primary)` |
| `fill` on text | `text-primary-foreground` | `.text_color(theme().primary_foreground)` |
| `corner-radius: radius.base` | `rounded-(--radius)` | `.rounded(px(theme::RADIUS_BASE))` |
| `corner-radius: radius.lg` | `rounded-(--radius-lg)` | `.rounded(px(theme::RADIUS_LG))` |
| `border: {color: colors.border}` | `border border-border` | `.border_1().border_color(theme().border)` |
| `@variant primary` | a branch with its own **static** class string | a component per variant |
| `@context(appearance=dark)` | `dark:` classes / the theme's dark values | `theme().x.dark` |

## Hard rules

1. **No raw colors.** `#hex` and `bg-[#123456]` ignore the theme; `check` will not catch it, review will.
2. **Class strings must be static.** NSH resolves the Tailwind scale without a CSS engine; a class
   assembled at run time is logged once and otherwise ignored. Branch on intent and write full literals.
3. **Spacing is a Tailwind step.** Token values must land on the allowed set in `contract.json`
   (`[0,2,4,6,8,12,16,24,32,…]`). If a design needs 13px, the design is wrong, not the scale.
4. **Radius has three names**: `radius`, `radius-sm`, `radius-lg`. Nothing else.
5. **A view is a column by default**; `flex` (or `flex-row`) makes a row. HTML intuition inverts here.
6. **Hand-made overlays are forbidden.** Use `Dialog`/`Popover`/`Sheet` from `nsh/base`; a dropdown
   built from `View` has no keyboard or dismissal behavior and its tests still pass.
7. **Effects come with a snippet.** `design/generated/effects.json` maps every layer's fill,
   shadow and filter to the `style` an NSH view needs (`boxShadow`, `filter`, `backgroundImage`,
   `borderRadius`, …). Copy it rather than re-deriving it.
8. **Effects have three tiers** (`contract.json` → `effects`): most of Elyx's vocabularies map to a
   `style` prop (`filter`, `backdropFilter`, `maskImage` gradients, `clipPath` insets, `mixBlendMode`,
   `glassEffect`); a few need a shader (`.motion-blur`, `.zoom-blur`, progressive blur); and only
   `svg-filter`, URL masks, polygon clips and custom keyframes have no channel at all. `check` rejects
   the markers it cannot serve (`.motion-blur`, `.zoom-blur`, `filter.start`).
9. **Generated files are read-only.** If `npm run elyx2nsh:check` reports drift, run `elyx2nsh:sync`;
   do not edit `nsh.json`'s `theme`, `theme.generated.ts`, `theme_generated.rs`, `tokens.css` or `registry.json`.

## Before you call a screen done

```bash
npm run elyx2nsh:sync
npm run elyx2nsh:check
(cd app && nsh check && nsh test)
node scripts/elyx2nsh.mjs baseline --verify
```

Then look at the running app in light and dark. Every state the design shows must exist in code:
`hover:`, `active:`, `focus-visible:`, `disabled:` — and every text color must be a role.

The generated artifacts are the hand-off: `typography.json` (styles and every usage),
`effects.json` (per-layer NSH `style`), `layout.json` (stacks, grids, gaps), `instances.json`,
`assets.json`, `flows.json`.
