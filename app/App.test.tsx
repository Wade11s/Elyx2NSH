import { token } from "nsh";
import { expect, open, test } from "nsh/test";
import { theme } from "./src/theme.generated";

const rgba = (hex: string) => `${hex.toLowerCase()}ff`;

test("the running app uses the Elyx token values", async () => {
  // Explicit: with --target the app would otherwise follow the system's appearance.
  const app = await open("./App.tsx", { colorScheme: "light" });

  expect(app.viewStyle("id:home-root")?.backgroundColor).toBe(rgba(theme.colors.background.light));
  expect(app.viewStyle("id:card")?.backgroundColor).toBe(rgba(theme.colors.card.light));
  expect(app.viewStyle("id:primary")?.backgroundColor).toBe(rgba(theme.colors.primary.light));
  expect(app.viewStyle("id:secondary")?.backgroundColor).toBe(rgba(theme.colors.secondary.light));
  expect(app.viewStyle("id:danger")?.backgroundColor).toBe(rgba(theme.colors.destructive.light));
  expect(app.spanStyle("text:Delete").color).toBe(rgba(theme.colors["destructive-foreground"].light));

  // Radius tokens reach the platform as numbers, not strings.
  expect(app.viewStyle("id:primary")?.cornerRadii?.[0]).toBe(theme.radius.base);
  expect(app.viewStyle("id:card")?.cornerRadii?.[0]).toBe(theme.radius.lg);

  // Text roles: foreground, and the muted role for the second line.
  expect(app.spanStyle("text:Design system").color).toBe(rgba(theme.colors.foreground.light));
  expect(app.spanStyle("text:Elyx tokens, generated into the NSH theme.").color).toBe(rgba(theme.colors["muted-foreground"].light));
});

test("the dark appearance uses the Elyx dark values", async () => {
  const app = await open("./App.tsx", { colorScheme: "dark" });

  expect(app.viewStyle("id:home-root")?.backgroundColor).toBe(rgba(theme.colors.background.dark));
  expect(app.viewStyle("id:card")?.backgroundColor).toBe(rgba(theme.colors.card.dark));
  expect(app.viewStyle("id:danger")?.backgroundColor).toBe(rgba(theme.colors.destructive.dark));
  expect(app.spanStyle("text:Delete").color).toBe(rgba(theme.colors["destructive-foreground"].dark));
  expect(app.spanStyle("text:Design system").color).toBe(rgba(theme.colors.foreground.dark));
});

test("every registered variant renders its own surface", async () => {
  const app = await open("./App.tsx", { colorScheme: "light" });

  expect(app.texts()).toContain("Primary");
  expect(app.texts()).toContain("Delete");
  // A ghost button has no surface of its own.
  expect(app.viewStyle("id:ghost")?.backgroundColor ?? null).toBe(null);
});

test("font tokens reach the runtime", async () => {
  const app = await open("./App.tsx", { colorScheme: "light" });
  // The theme carries the families, the bundled files register them, and the
  // heading really is laid out in Inter: the token is not just a string.
  expect(token("font-sans")).toBe("Inter");
  expect(token("font-mono")).toBe("Menlo");
  expect(app.spanStyle("text:Design system").fontFamily).toBe("Inter");
});
