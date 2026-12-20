# Vibecoder Engineering Guardrails (Drop-In CLAUDE.md)

Apply these practical engineering rules when editing web, data, or AI pipelines:

- **Zero-cost local checks first**: Prefer `$0` offline checks (`uvx csv-sku-guard`, `uvx font-fallback-audit`, `uvx podcast-rag-chunker`, `npx vibecode-launch-preflight`, test suites) before any external paid service.
- **CSV / IDs**: Never parse SKUs, ZIP codes, or 16+ digit IDs with `Number()`, `parseInt()`, or untyped `pd.read_csv()`. Keep raw strings and escape spreadsheet formula prefixes (`=`, `+`, `-`, `@`).
- **i18n Webfonts**: Declare complete `@font-face` `unicode-range` blocks and `next/font` `subsets` (`vietnamese`, `latin-ext`) for diacritics; call `.normalize("NFC")` before rendering CMS strings.
- **Supabase RLS**: Every `public` table requires `ENABLE ROW LEVEL SECURITY`. Disallow `USING (true)` on `anon`, wrap `(SELECT auth.uid())` with indexes, set `SET search_path = ''` on `SECURITY DEFINER`, and keep `service_role` server-only.
- **Next.js Hydration & A11y**: Move `window`/`localStorage`/`Date.now()`/`Math.random()` into `useEffect` or `useSyncExternalStore`. Never nest `<p>` in `<p>` or `<button>` in `<button>`; give `<img>` explicit dimensions + `alt`; use `<button>` instead of `<div onClick>`.
- **Podcast RAG**: Preserve `[HH:MM:SS]` timestamps and speaker labels across chunk boundaries; validate `https://`, `audio/*` MIME, and public DNS/IPs before enclosure fetches.
- **Remote MCP Cost Gate**: Never mark billed tools `readOnlyHint: true`. Always confirm target URLs/files and `maxTotalChargeUsd` (`0.01` default) with the user first.
