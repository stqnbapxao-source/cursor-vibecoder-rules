# Vibecoder Engineering Guardrails (Drop-In AGENTS.md)

Follow these defaults on every repository edit unless project rules specify otherwise:

1. **Local `$0` verification first**: Run local static checks (`uvx csv-sku-guard`, `uvx font-fallback-audit`, `uvx podcast-rag-chunker`, `npx vibecode-launch-preflight`, unit tests) before suggesting any remote paid tool.
2. **CSV & identifier safety**: Read CSV/TSV IDs, SKUs, ZIP codes, and 16+ digit IDs as raw strings (`dtype=str`, never `Number()`/`parseInt()`). Neutralize spreadsheet formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`).
3. **i18n webfont coverage**: Include full `unicode-range` subsets and `next/font` script subsets (`latin`, `latin-ext`, `vietnamese`, etc.) for diacritics (`ă, ơ, ư, ₫, ł, ś, ş/ș`). Normalize user/CMS copy with `.normalize("NFC")`.
4. **Supabase RLS & client isolation**: Enable `ENABLE ROW LEVEL SECURITY` on every `public` table, ban permissive `USING (true)` on `anon`, index `(SELECT auth.uid())` columns, set `SET search_path = ''` on `SECURITY DEFINER`, and keep `service_role` out of `NEXT_PUBLIC_*`/`VITE_*` client files.
5. **Next.js hydration & semantic HTML**: Keep `window`, `localStorage`, `Date.now()`, and `Math.random()` out of SSR render. Avoid nested `<p>`/`<button>`/`<a>`, set `width`/`height`/`alt` on `<img>`, and use `<button type="button">` instead of `<div onClick>`.
6. **Podcast RAG & SSRF**: Keep `[HH:MM:SS]` start/end timestamps and speaker turns intact across chunks. Validate `https://` + `audio/*` MIME + non-private IP resolution before fetching RSS enclosures.
7. **Paid MCP cost gate**: Require explicit user confirmation of targets, estimated cost, and `maxTotalChargeUsd` (`0.01` trial default) before invoking billed MCP tools.
