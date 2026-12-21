import { Text, View } from "nsh";

export interface CardProps {
  title?: string;
  body?: string;
  testID?: string;
}

/** The app's card: card surface, border, large radius, token text. */
export function Card(props: CardProps) {
  return (
    <View testID={props.testID} class="gap-2 rounded-(--radius-lg) border border-border bg-card p-4">
      <Text class="text-base font-semibold text-card-foreground">{props.title ?? "Design tokens"}</Text>
      <Text class="text-sm text-muted-foreground">{props.body ?? "One source for the app's colors, radii and spacing."}</Text>
    </View>
  );
}
