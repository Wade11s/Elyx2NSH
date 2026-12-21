# Inter (subset)

`Inter-Regular.woff2` and `Inter-SemiBold.woff2` are Latin subsets of Inter, prepared from
the copy bundled with Elyx (`/Applications/Elyx.app/.../Inter/Inter.ttc`, faces Regular and
SemiBold) so both sides of the design contract draw the same face:

```bash
# per weight: rename to one family, subset, convert
pyftsubset Inter.ttc --face-index=0 --flavor=woff2 --text="…" --output-file=Inter-Regular.woff2
```

28 KB per weight instead of the 13 MB collection. Inter is licensed under the SIL Open Font
License 1.1; the license text is in `OFL.txt`, the upstream is https://github.com/rsms/inter.

Importing a `.woff2` registers it before the first frame and yields its family name, which is
what `nsh.json`'s `font-sans` names.
