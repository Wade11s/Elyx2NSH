import { mount, Text, View } from "nsh";

/**
 * The Styles screen: the same design as design/screens/Styles.elyx.
 * Grid, typography ramp, the shadow preset, a gradient and a blur — every value
 * from the generated theme, every class a declared text style.
 */
export function Styles() {
  return (
    <View
      testID="styles-root"
      class="flex-1 bg-background p-6"
      style={{ display: "grid", gridTemplateColumns: "1fr 1fr", columnGap: 16, rowGap: 16 }}
    >
      <View testID="type-card" class="gap-2 rounded-(--radius-lg) border border-border bg-card p-4">
        <Text testID="type-title" class="text-[16px] font-semibold leading-[1.4] text-card-foreground">
          Typography
        </Text>
        <Text testID="type-body" class="text-[14px] font-normal leading-[1.5] text-muted-foreground">
          Five declared styles, no ad-hoc sizes.
        </Text>
        <Text testID="type-label" class="text-[14px] font-semibold leading-[1.5] text-primary">
          Label
        </Text>
      </View>

      <View
        testID="shadow-card"
        class="h-[80px] gap-2 rounded-(--radius) bg-card p-4"
        style={{ boxShadow: "0px 6px 18px 0px rgb(0 0 0 / 12%)" }}
      >
        <Text class="text-[14px] font-semibold leading-[1.5] text-card-foreground">Card shadow</Text>
      </View>

      <View
        testID="gradient-card"
        class="h-[80px] rounded-(--radius)"
        style={{ backgroundImage: "linear-gradient(180deg, #5046C8 0%, #F0ECE5 100%)" }}
      />

      <View testID="blur-card" class="h-[80px] rounded-(--radius) bg-muted" style={{ filter: "blur(6px)" }} />
    </View>
  );
}

// The test opens this file as an entry.
mount(Styles);
