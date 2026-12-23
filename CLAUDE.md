# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

PALESTILE (palestile.com): an Arabic-only (RTL) static archive and map of Palestinian cement tiles, being migrated off WordPress.com to Astro on Cloudflare Pages. The authority for scope and decisions is `docs/superpowers/specs/2026-12-16-palestile-migration-design.md`; the task-by-task plan is `docs/superpowers/plans/2026-12-16-palestile-migration.md` (8 tasks; progress is tracked in the git-ignored ledger `.superpowers/sdd/2026-12-16-palestile-migration/progress.md`, including `Ruling:` lines for deviations). `PRODUCT.md` holds users, brand colors/fonts and design constraints.

## Commands

Use Node 22 (`nvm use` reads `.nvmrc`); Astro 5 is installed.

```bash
npm run dev                                   # dev server
npm test                                      # astro build, then vitest run (tests read dist/)
npx vitest run tests/markers.test.ts          # one test file
npx vitest run -t "normalizeTitle"            # one test by name
npx tsx scripts/extract-content.ts            # re-pull pages/posts/media from WordPress (network)
npx tsx scripts/extract-markers.ts            # historical: one-time WP marker pull (src/data/markers.json no longer exists)
```

`tests/scaffold.test.ts` needs a prior `astro build`, so use `npm test` rather than bare `vitest` for the full suite. There is no linter configured.

## Architecture

The site is generated from a one-time snapshot of the live WordPress.com site; the site stays read-only and live until cutover.

- **Content pipeline.** `scripts/extract-content.ts` reads the public WP REST API (`public-api.wordpress.com/wp/v2/sites/palestile.com`, no login) and writes one Markdown file per item to `src/content/{pages,posts}/<wpId>.md`. `src/lib/wp-html.ts` converts HTML to Markdown and rewrites `wp-content/uploads` URLs to `/uploads/...`; media is downloaded to `public/uploads/` in original format. Collections and the shared front-matter schema are in `src/content.config.ts`.
- **`oldPath` is the routing key.** Each item's front matter stores its original WordPress URL path (decoded Arabic, trailing slash). Routes must be generated from it so old URLs keep working; anything that cannot be reproduced goes in `public/_redirects`. Posts in the Archive category (WP category id 1398) get `category: archive`; there are 43 pages and 61 posts.
- **Map data.** `scripts/extract-markers.ts` reads the WP Google Maps plugin REST endpoint (`/wp-json/wpgmza/v1/markers`, `/categories`) (historical, one-time) and `scripts/migrate-to-cms.ts` split the result into `src/content/markers/*.json` (50 markers, categories house/artist/factory/cultural), now the source of truth, with icons in `public/icons`; `src/data/markers.json` no longer exists. `src/lib/markers.ts` links a marker to a page by title via `normalizeTitle`/`matchPage`: markers without a matching page set no `pageSlug` and open a card without a "read more" link. The map UI is MapLibre GL, not Google Maps and never `tile.openstreetmap.org`.
- **Static only.** No server or database. `astro.config.mjs` sets `trailingSlash: 'always'` and `ar` as the default i18n locale without a URL prefix, so adding English later should not change Arabic URLs.

- **CMS.** Decap CMS at `/admin/` (`public/admin/config.yml`) edits markers, archive posts and articles through Cloudflare Pages Functions in `functions/` (`auth.ts`, `api/github/[[path]].ts`, `_lib/`), with GitHub OAuth sign-in limited to the usernames in `CMS_EDITORS` / `CMS_ADMINS`. Editors only write `cms/*` branches; admins merge. Setup and editor guide: `docs/cms.md`.

## Gotchas

- `gh` has two accounts logged in and the active one is not the repo owner. For this repo (`ranaDaoud89/palestile-website`, private) use `GH_TOKEN=$(gh auth token --user ranaDaoud89) gh ...` for a command; do not switch the active account.
- `palestile-website/` inside the project is an empty nested clone and is git-ignored; leave it alone.
- The connected WordPress.com MCP account does not have palestile.com (it only sees an unrelated site), so rely on the public API, not that connector.
- The live site's HTML exposes a Google Maps API key; it should be deleted after cutover. Do not cancel the WordPress.com plan before the new site is verified and domain ownership/renewal is confirmed.
- Never invent testimonials, press or sources: none are on file.
