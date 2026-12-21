import { expect, open, test } from "nsh/test";
import { theme } from "./theme.generated";

const rgba = (hex: string) => `${hex.toLowerCase()}ff`;

test("every text style in the design is a declared style", async () => {
  const app = await open("./Styles.tsx", { colorScheme: "light" });

  const title = app.spanStyle("text:Typography");
  expect(title.fontSize).toBe(theme.type.title.size);
  expect(title.fontWeight).toBe(theme.type.title.weight);
  expect(Math.round((title.lineHeight ?? 0) * 100) / 100).toBe(22.4); // 16 x 1.4, as declared

  const body = app.spanStyle("text:Five declared styles, no ad-hoc sizes.");
  expect(body.fontSize).toBe(theme.type.body.size);
  expect(body.fontWeight).toBe(theme.type.body.weight);

  const label = app.spanStyle("text:Label");
  expect(label.fontSize).toBe(theme.type.label.size);
  expect(label.fontWeight).toBe(theme.type.label.weight);
  expect(label.color).toBe(rgba(theme.colors.primary.light));
});

test("the grid and the radius tokens reach the platform", async () => {
  const app = await open("./Styles.tsx", { colorScheme: "light" });

  const root = app.layout("id:styles-root");
  const first = app.layout("id:type-card");
  const second = app.layout("id:shadow-card");
  expect(root?.width).toBe(390);
  // Two equal columns with the 24pt page padding: (390 - 48 - 16) / 2 = 163
  expect(first?.width).toBe(second?.width);
  expect(Math.round(first?.width ?? 0)).toBe(163);
  expect(app.viewStyle("id:type-card")?.cornerRadii?.[0]).toBe(theme.radius.lg);
});

test("the shadow preset is drawn", async () => {
  const app = await open("./Styles.tsx", { colorScheme: "light" });
  const shadow = app.viewStyle("id:shadow-card")?.boxShadow ?? [];
  expect(shadow.length).toBe(1);
  expect(shadow[0]?.blur).toBe(18);
  expect(shadow[0]?.y).toBe(6);
});
