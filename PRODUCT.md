# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Astro (static, RTL), hosted on Cloudflare Pages, MapLibre GL for the map. Chosen in the migration design (docs/superpowers/specs/2026-12-16-palestile-migration-design.md).

## Users

Researchers, architects and designers looking for documentation of Palestinian cement-tile heritage; Palestinians and diaspora looking for memory and places from home; visitors and tourists using the map to find places in person; artists and craftspeople whose work relates to the tiles and who want to be represented. Confirmed by the owner.

## Product Purpose

PALESTILE is a living archive and map of Palestinian colored cement tiles: houses, factories, artists and cultural activities, plus articles. Success: every place and person is findable on the map and has its own page; the archive keeps growing.

## Positioning

A Palestinian-run, Arabic-first archive that documents the tiles through places and people on a custom map.

## Capabilities and Constraints

- Arabic only for now (RTL); English may come later.
- 50 unique map markers (WordPress stored 94 records, each place twice) in four categories: house (بيت), artist (فنان), factory (مصنع), cultural activity (نشاط ثقافي).
- 43 pages, 61 archive articles, images already migrated to /uploads.
- Static site; content edited through Claude Code or, for markers, archive posts and articles, through the Decap CMS at /admin/ (see docs/cms.md).

## Brand Commitments

Name PALESTILE. Current site colors: indigo #463497, cream #fdf6dd / #f1eada, ochre #a87d3c, green #349f61, brown #754b30; Kufam and Basteleur type; logo F-01-01.png. The owner wants a modern look that does not read as generic AI-generated design.

## Evidence on Hand

Real photos of tiles, houses, factories and artists in public/uploads; category map icons in public/icons; marker data in src/content/markers/*.json. No testimonials or press are on file; none may be invented.

## Product Principles

1. The places and people are the content; controls and decoration stay clear of photos and text.
2. Arabic is the primary language, not a translation of a Latin layout.
3. The map is a way of reading the archive. A marker links to its page or an outside site where one exists; otherwise its card shows the details we have, and the goal is to add the missing page.
4. Nothing is invented: no fake counts, quotes or claims.

## Accessibility & Inclusion

Readable Arabic at all sizes, keyboard-usable map with a list fallback, sufficient contrast, reduced-motion respected.
