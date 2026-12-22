# CMS UI/UX (approved: option B)

Goal: the admin loads, speaks the editor's language, and looks like PALESTILE.

Approaches considered: A words and lists only; **B (chosen)** A plus theme and visitor-true previews; C a custom admin replacing Decap (weeks, rebuilds login and publishing).

- Fix: `media_library` without `name` fails Decap validation (move the limit onto fields); set `CMS_MANUAL_INIT` so Decap starts once.
- Page picker instead of typing `pageSlug`, fed by a built `/admin/pages.json`.
- List filters by category and sorting; clearer hints.
- Theme from `src/styles/tokens.css`, Kufam headings, Readex Pro text, site logo.
- Previews: map card, archive card, press card.
- Out of scope: replacing the OpenStreetMap tiles of Decap's location widget (admin only).
