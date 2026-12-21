/**
 * Captures the running app for the comparison page in ../docs.
 *
 * `CAPTURE` is off in the committed file so a normal `nsh test` writes
 * nothing; `scripts/capture.sh` flips it for one run and restores it. The
 * target matters: a headless run draws nothing, so this needs `--target`.
 */
import { open, test } from "nsh/test";

const CAPTURE = false;

for (const colorScheme of ["light", "dark"] as const) {
  test(`capture ${colorScheme}`, async () => {
    if (!CAPTURE) return;
    const app = await open("../App.tsx", { width: 390, height: 844, colorScheme });
    await app.waitFor("id:primary");
    await app.screenshot(`../.design-cache/nsh-${colorScheme}.png`);
  });
}
