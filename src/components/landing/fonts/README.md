# Room demo font

`rimz-nerd-400.woff2` and `rimz-nerd-700.woff2` are subsets of JetBrains Mono Nerd Font Mono (Regular, Bold) from [Nerd Fonts](https://github.com/ryanoasis/nerd-fonts), cut down to printable ASCII plus the glyphs the landing page's room demo and widgets draw. JetBrains Mono is under the SIL Open Font License 1.1; the Nerd Fonts patches are MIT and OFL.

To regenerate after the demo uses a new glyph, subset the two TTFs with [subset-font](https://www.npmjs.com/package/subset-font) (`targetFormat: 'woff2'`). Pass it the text of the files under `src/components/landing/` (the showcase included) and `src/app/page.tsx`: every non-ASCII character, plus each `\u{...}` escape decoded.
