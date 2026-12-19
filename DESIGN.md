# PALESTILE design system

Source of truth: the original palestile.com (logo, slideshow artwork, palette). The rose tile and its grout line remain the layout unit (`--tile`).

## Color (tokens in src/styles/tokens.css)
- `--color-bg` #e7e0d1 tile glaze (page ground) · `--color-surface` #f1ebdd (panels)
- `--color-ink` #15110d leaf black (text, borders) · `--color-ink-soft` #4a4136 (secondary text)
- `--color-accent` #b3141c rose red (links, map field; text on it is `--color-accent-ink`)
- `--color-green` #349f61 the original site's green, fills only; text on it is ink, never white
- `--color-cream` #f1eada header field, the same cream as the logo image · `--color-brown` #754b30 wordmark and nav text
- `--color-grout` ink at 22% for hairlines

## Type
- Display: Kufam Variable (the existing brand face), weights 600-800, used for headings and navigation.
- Body: Readex Pro Variable, 17px / 1.9, measure 66ch.
- Wordmark: the original logo image (`/brand/logo.webp`, PALESTILE with the green tile). Nav: Kufam 600, brown.

## Components
- Header: logo centred on `--color-cream`, nav below it, a 0.4rem brown rule; `--header-h` is its height, which the map and the slideshow subtract from the viewport.
- Slideshow: the five original slides, 5 s autoplay with a pause button; it stops on hover, focus and when off screen, and never autoplays under reduced motion.
- Tile unit: `--tile` = clamp(64px, 11vw, 148px).
- Panel: glaze surface with a 1px ink border; the one soft shadow on the page.
- Slab: full-bleed color field (red, green, ink) separated by 1px ink borders; no rounded corners, no cards.
- Links: red, underlined with offset; focus ring 3px ink.

## Rules
No kickers above headings, no gradients, no glass, no rounded cards. Green is never a text color. Motion is limited to color transitions and respects reduced motion.
