import { mount, Text, View } from "nsh";
import interRegular from "./assets/fonts/Inter-Regular.woff2";
import interSemiBold from "./assets/fonts/Inter-SemiBold.woff2";
import { Button } from "./src/ui/button";
import { Card } from "./src/ui/card";

// Importing a font registers it before the first frame; the values are family names.
// Both weights share the family, so `font-sans` and `font-semibold` resolve together.
export const fonts = [interRegular, interSemiBold];

/** The Home screen, built from the generated tokens only. */
function Home() {
  return (
    <View testID="home-root" class="flex-1 gap-4 bg-background p-6 font-sans">
      <Text testID="heading" class="text-[28px] font-semibold text-foreground">Design system</Text>
      <Text testID="subheading" class="text-sm text-muted-foreground">
        Elyx tokens, generated into the NSH theme.
      </Text>
      <Card testID="card" />
      <Button testID="primary" intent="primary" label="Primary" />
      <Button testID="secondary" intent="secondary" label="Secondary" />
      <Button testID="ghost" intent="ghost" label="Ghost" />
      <Button testID="danger" intent="danger" label="Delete" />
    </View>
  );
}

mount(Home);
