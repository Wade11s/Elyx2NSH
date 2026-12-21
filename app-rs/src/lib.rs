//! The app's Rust UI: its root component, which `nsh run`, `nsh package`
//! and `cargo run` mount.

use nsh_core::element::desktop::window as app_window;
use nsh_core::prelude::*;
use nsh_base::theme;

mod theme_generated;

/// The app's UI set (`nsh.json` `"rust"`): what a TSX entry may import from
/// `app-rs/native` (`README.md`, "Adding a TSX entry").
#[native_module("app-rs/native")]
fn native(registry: &mut Registry) {
    registry.register::<App>();
}

/// The application's root component: the first window's content on the
/// desktops, the app's screen off them.
#[component]
pub fn App() -> impl IntoElement {
    let count = signal(0_u32);
    let content = move || {
        view()
            .flex_1()
            .bg(move || theme().background)
            .text_color(move || theme().foreground)
            .child(
                view()
                    .flex_1()
                    .p_safe_area()
                    .child(
                        view()
                            .flex_1()
                            .items_center()
                            .justify_center()
                            .gap_4()
                            .child(
                                text(move || format!("Count: {}", count.get())).text_size(px(28.0)),
                            )
                            .child(
                                view()
                                    .px_5()
                                    .py_3()
                                    .rounded(px(theme_generated::RADIUS_BASE))
                                    .bg(move || theme().primary)
                                    .active(|s| s.opacity(0.6))
                                    .on_press(move || count.update(|value| *value += 1))
                                    .child(
                                        text("Tap").text_size(px(17.0)).text_color(move || {
                                            theme().primary_foreground
                                        }),
                                    ),
                            ),
                    ),
            )
    };
    // One declaration everywhere: off the desktops `window()` shows its
    // content in the app's one surface.
    app_window().id("main").content(content)
}

#[cfg(test)]
mod tokens {
    //! Parity between the generated Rust constants and the IR the generator
    //! wrote. The runtime side (`theme()`) is covered by the TSX test in
    //! `app/App.test.tsx`: reading it needs the engine's reactive runtime,
    //! which a plain `cargo test` does not have.

    use super::*;

    const IR: &str = include_str!("../../design/generated/theme.json");

    fn hex(value: &str) -> u32 {
        let digits = value.trim_start_matches('#');
        u32::from_str_radix(digits, 16).expect("hex color") << 8 | 0xff
    }

    fn role(value: &serde_json::Value, role: &str, appearance: &str) -> u32 {
        hex(value["colors"][role][appearance].as_str().expect("a color role"))
    }

    fn number(value: &serde_json::Value, group: &str, key: &str) -> f32 {
        value[group][key].as_f64().expect("a number") as f32
    }

    #[test]
    fn generated_tokens_match_the_ir() {
        let ir: serde_json::Value = serde_json::from_str(IR).expect("the IR parses");

        assert_eq!(theme_generated::light::BACKGROUND, role(&ir, "background", "light"));
        assert_eq!(theme_generated::dark::BACKGROUND, role(&ir, "background", "dark"));
        assert_eq!(theme_generated::light::PRIMARY, role(&ir, "primary", "light"));
        assert_eq!(theme_generated::light::CARD, role(&ir, "card", "light"));
        assert_eq!(theme_generated::dark::DESTRUCTIVE, role(&ir, "destructive", "dark"));
        assert_eq!(theme_generated::dark::MUTED_FOREGROUND, role(&ir, "muted-foreground", "dark"));

        assert_eq!(theme_generated::RADIUS_BASE, number(&ir, "radius", "base"));
        assert_eq!(theme_generated::RADIUS_LG, number(&ir, "radius", "lg"));
        assert_eq!(theme_generated::SPACE_2, number(&ir, "space", "2"));
        assert_eq!(theme_generated::SPACE_6, number(&ir, "space", "6"));

        assert_eq!(theme_generated::FONT_SANS, ir["fonts"]["font-sans"].as_str().unwrap());
        assert_eq!(theme_generated::FONT_MONO, ir["fonts"]["font-mono"].as_str().unwrap());
    }
}
