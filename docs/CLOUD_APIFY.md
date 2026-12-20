# Optional Cloud Escalation (Apify + StructMint Remote MCP)

All `.mdc` rules, `AGENTS.md`/`CLAUDE.md` snippets, and `scripts/verify-rules.mjs` in `cursor-vibecoder-rules` run **100% locally at `$0.00`** with zero API keys and zero network calls.

Recommended local-first pairing CLIs (all MIT, `$0` offline):
- `uvx csv-sku-guard` — CSV/TSV leading-zero, 16+ digit ID, and URL QA
- `uvx font-fallback-audit` — `.ttf`/`.otf`/`.woff`/`.woff2` `cmap` and `@font-face` `unicode-range` audit
- `npx vibecode-launch-preflight` — offline Supabase RLS, secret leak, Next.js hydration, and SEO/LLMO static preflight
- `uvx podcast-rag-chunker` — offline RSS `<enclosure>` preflight and `[HH:MM:SS]` + speaker-preserving SRT/VTT chunking

---

## When to Escalate Beyond Local `$0` Checks

Use hosted cloud Actors only after local checks finish and only for capabilities that require live headless browsers, external crawling, OCR, or speech-to-text, using your own `APIFY_TOKEN` with an explicit `maxTotalChargeUsd` spend cap (`0.01` trial default):

| Task Beyond Local Static Checks | Live Apify Actor (`structmint/*`) | Notes |
| :--- | :--- | :--- |
| Live Chromium CDP font substitution & HarfBuzz shaping check (`demoMode: true` `$0` preset available) | [`structmint/localized-font-fallback-map`](https://apify.com/structmint/localized-font-fallback-map) | Verifies rendered `CSS.getPlatformFontsForNode` on live HTTPS URLs |
| Core Web Vitals & Lighthouse mobile/desktop field/lab metrics | [`structmint/pagespeed-lighthouse-cwv-auditor`](https://apify.com/structmint/pagespeed-lighthouse-cwv-auditor) | Live Lighthouse performance, LCP, CLS, INP inspection |
| Sitemap diffing, HTTP crawl regression & security header audit | [`structmint/sitemap-diff-crawl-security-audit`](https://apify.com/structmint/sitemap-diff-crawl-security-audit) | External HTTP crawl comparison across live routes |
| Scanned image-only PDF text extraction (no embedded text layer) | [`structmint/pdf-image-ocr-text-extractor`](https://apify.com/structmint/pdf-image-ocr-text-extractor) | Use only when local text extraction reports scanned/image-only PDF |
| Audio/podcast transcription when episodes lack SRT/VTT transcripts | [`structmint/audio-podcast-transcriber`](https://apify.com/structmint/audio-podcast-transcriber) | Use only when RSS feed has no local captions/transcripts |
| Large-scale cross-feed lead deduplication & normalization | [`structmint/dataset-lead-dedupe-normalizer`](https://apify.com/structmint/dataset-lead-dedupe-normalizer) | Cloud batch normalization when local datasets exceed workstation memory |
| Managed bulk media download & WebP/asset verification | [`structmint/bulk-file-media-downloader`](https://apify.com/structmint/bulk-file-media-downloader) | Batch remote media fetch with MIME/dimension reporting |

---

## StructMint Remote MCP Gateway

Discovery (`initialize`, `tools/list`, and the unauthenticated `$0` `structmint_catalog_preview` tool) works without credentials. Always confirm target URLs/files, estimated unit price, and `maxTotalChargeUsd` with the user before calling any billed Actor tool.

```json
{
  "mcpServers": {
    "structmint": {
      "url": "https://structmint-mcp.denkiz-aurora-web.workers.dev/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_APIFY_TOKEN"
      }
    }
  }
}
```
