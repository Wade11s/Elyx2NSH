# Elyx project notes

This is the design source for `../app` and `../app-rs`. Read `../DESIGN.md` before
changing anything here; it lists the roles, the mapping to NSH and the hard rules.

## Structure

- `tokens/` — the only place a value is written. `colors.elyx` holds the light roles;
  `colors.dark.elyx` holds only what differs under `@context(appearance="dark")`.
  `radius.elyx` and `space.elyx` hold the numbers the scale allows.
- `components/` — components with a closed variant set (`@variants(...)`), the same set
  `contract.json` registers.
- `screens/` — reference screens. `screens/Home.elyx` is what `elyx2nsh.mjs baseline` renders.
- `generated/`, `baselines/` — written by `scripts/elyx2nsh.mjs`; never edit by hand.

## Rules

1. Never add a raw color, a shadow preset or an effect the contract forbids; `npm run
   elyx2nsh:check` rejects forbidden effects in these files.
2. Name a token by its role, not by its value. `primary`, not `indigo`.
3. A new token needs a line in `../design/contract.json`, or `check` warns that it is unmapped.
4. Keep spacing on the Tailwind steps in `contract.json`; 13px is not a spacing token.
5. Variants are a closed enumeration. No "slightly darker" as a variant.
