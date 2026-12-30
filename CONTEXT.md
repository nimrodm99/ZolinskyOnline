# CONTEXT.md — ZolinskyOnline (זולינסקי)

## Overview
- **Product:** זולינסקי / Zolinsky — Public Hebrew RTL web app & installable PWA for Israeli supermarket basket comparison.
- **Repository:** `https://github.com/nimrodm99/ZolinskyOnline` (`main`).
- **Origin:** Copied read-only core logic (`transparency_scanner.py`, `generate_comparison_pdf.py`, `store_ratings.json`, `sample_comparison.json`, `shopping_list_24.json`) from `TitinskyOnline` (`ShuperMarketOnline`). Zero modifications were made to `TitinskyOnline`.

## Architecture
- **Frontend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, `lucide-react`, Heebo RTL font.
- **PWA:** `public/manifest.webmanifest`, `public/sw.js` (network-first navigation, stale-while-revalidate static assets, API pass-through), `PwaRegistrar`, `InstallButton` (Android native prompt + iOS Safari step-by-step instructions).
- **On-device Privacy Storage (`src/lib/local-lists.ts`):** IndexedDB (`zolinsky_db`) with transparent `localStorage` fallback. Zero user accounts, zero database writes for user lists.
- **Portable Backup (`src/lib/list-codec.ts`):** JSON file export/import + `fflate`-compressed base64url `#list=...` fragment share link.
- **Comparison Engine (`src/lib/matcher.ts`, `src/lib/recommendation.ts`):**
  - `super_fast`: exact TS parity with `transparency_scanner.py` (`match_item`, Hebrew tokenization, `EXCLUDE_IF_UNREQUESTED`, `ק"ג` boost).
  - `fast`: deterministic Hebrew synonym/normalization/number-boost matcher returning up to 3 swappable alternatives per cell (zero AI cost).
  - `recommendation.ts`: exact parity with `generate_comparison_pdf.py` (`50%` price, `25%` goods quality, `25%` service quality, `-0.35` missing-item penalty, `>=75%` eligibility).
- **Public Price Source (`src/lib/price-source.ts`):** Reads public `store_prices` from Supabase when env vars are set, automatically falling back to bundled gzipped Food Transparency snapshot `data/catalogs/*.json.gz` (~46,751 products).
- **PDF & Agent Prompt (`src/lib/pdf-generator.ts`, `src/lib/agent-prompt.ts`):** Client/Node pure-code PDF generator using `pdf-lib` + `@pdf-lib/fontkit` + `bidi-js` + embedded `Heebo-Regular.ttf` / `Heebo-Bold.ttf` + `/ActualText` UTF-16BE spans for accurate Hebrew copy-paste from PDF, plus dedicated AI Agent Prompt section instructing the user's agent to stop before payment.
- **Stateless API Routes:**
  - `POST /api/compare`
  - `GET /api/catalog-meta`
  - `GET /api/suggest?q=...`
- **Python Core & Sync:** `transparency_scanner.py`, `generate_comparison_pdf.py`, `scripts/sync_prices.py`, `.github/workflows/refresh-prices.yml`.

## Environment Variables (`.env.example`)
- `NEXT_PUBLIC_SUPABASE_URL` (optional, public price reads only)
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` (optional, public price reads only)
- `SUPABASE_SERVICE_ROLE_KEY` (optional, CLI/GitHub Actions price sync only)
- `NEXT_PUBLIC_SITE_URL` (optional, OG metadata)
