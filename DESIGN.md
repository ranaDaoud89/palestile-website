# PALESTILE design system

Source of truth: the rose tile on the original home page. The site is a floor of square tiles; every layout snaps to the tile grid and the grout line.

## Color (tokens in src/styles/tokens.css)
- `--color-bg` #e7e0d1 tile glaze (page ground) · `--color-surface` #f1ebdd (panels)
- `--color-ink` #15110d leaf black (text, borders) · `--color-ink-soft` #4a4136 (secondary text)
- `--color-accent` #b3141c rose red (links, map field; text on it is `--color-accent-ink`)
- `--color-green` #349f61 the original site's green, fills only; text on it is ink, never white
- `--color-grout` ink at 22% for hairlines

## Type
- Display: Kufam Variable (the existing brand face), weights 600-800, used for headings and navigation.
- Body: Readex Pro Variable, 17px / 1.9, measure 66ch.
- Wordmark: PALESTILE in Kufam, 0.18em tracking, Latin.

## Components
- Floor: background of the tile image plus grout lines, `--tile` = clamp(64px, 11vw, 148px).
- Panel: glaze surface with a 1px ink border; the one soft shadow on the page.
- Slab: full-bleed color field (red, green, ink) separated by 1px ink borders; no rounded corners, no cards.
- Links: red, underlined with offset; focus ring 3px ink.

## Rules
No kickers above headings, no gradients, no glass, no rounded cards. Orange is never text. Motion is limited to color transitions and respects reduced motion.
