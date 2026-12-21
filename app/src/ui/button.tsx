import { Text, View } from "nsh";

export type Intent = "primary" | "secondary" | "ghost" | "danger";

export interface ButtonProps {
  intent?: Intent;
  label: string;
  testID?: string;
}

/**
 * The app's button. One intent per branch so every class string is static:
 * NSH resolves the class scale without a CSS engine, so a computed class name
 * cannot be checked at build time.
 */
export function Button(props: ButtonProps) {
  if (props.intent === "secondary") {
    return (
      <View testID={props.testID} class="h-10 flex-row items-center justify-center gap-2 rounded-(--radius) bg-secondary px-4">
        <Text class="text-sm font-semibold text-secondary-foreground">{props.label}</Text>
      </View>
    );
  }
  if (props.intent === "ghost") {
    return (
      <View testID={props.testID} class="h-10 flex-row items-center justify-center gap-2 rounded-(--radius) px-4">
        <Text class="text-sm font-semibold text-foreground">{props.label}</Text>
      </View>
    );
  }
  if (props.intent === "danger") {
    return (
      <View testID={props.testID} class="h-10 flex-row items-center justify-center gap-2 rounded-(--radius) bg-destructive px-4">
        <Text class="text-sm font-semibold text-destructive-foreground">{props.label}</Text>
      </View>
    );
  }
  return (
    <View testID={props.testID} class="h-10 flex-row items-center justify-center gap-2 rounded-(--radius) bg-primary px-4">
      <Text class="text-sm font-semibold text-primary-foreground">{props.label}</Text>
    </View>
  );
}
