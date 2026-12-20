# cursor-vibecoder-rules

**Focused `.mdc` Cursor rules, compact `< 2 KB` `AGENTS.md`/`CLAUDE.md` snippets, and a zero-dependency Node `>= 20` rule validator.**

Catch the silent production bugs AI coding assistants frequently introduce—stripped leading-zero SKUs, missing diacritic webfont subsets, unguarded Supabase RLS migrations, Next.js SSR hydration mismatches, timestamp-stripped RAG chunks, and unconfirmed paid MCP calls—using lightweight, strictly scoped guardrails.

---

## Included `.mdc` Rules (`rules/`)

Every rule uses valid `PatrickJS/awesome-cursorrules` YAML frontmatter (`description`, `globs`, `alwaysApply: false`), stays strictly under `4 KB` (`< 4096` bytes), shows concrete `Bad` vs `Good` examples, and defaults to `$0` local verification:

| Rule File | Target Globs | Bytes | Bug Classes Prevented | Local `$0` Check |
| :--- | :--- | ---: | :--- | :--- |
| [`rules/csv-leading-zero-safety.mdc`](rules/csv-leading-zero-safety.mdc) | `*.csv`, `*.tsv`, `*.py`, `*.ts`, `*.js` | 2,163 | `"00105" -> 105` SKU loss, 16+ digit IEEE-754 float truncation (`9007199254740993`), CSV formula injection | `uvx csv-sku-guard` |
| [`rules/i18n-webfont-unicode-range.mdc`](rules/i18n-webfont-unicode-range.mdc) | `*.css`, `*.scss`, `layout.tsx`, `app/**/font*` | 2,438 | Silent diacritic fallback (`vi`/`pl`/`tr`/`ro`/`de`), missing `@font-face` `unicode-range` & `next/font` subsets, NFD vs NFC traps | `uvx font-fallback-audit` |
| [`rules/supabase-rls-guardrails.mdc`](rules/supabase-rls-guardrails.mdc) | `supabase/**/*.sql`, `migrations/**/*.sql`, `*schema*.sql` | 2,740 | Missing `ENABLE ROW LEVEL SECURITY`, `USING (true)` on `anon`, unindexed `auth.uid()`, mutable `SECURITY DEFINER` `search_path`, client `service_role` leaks | `npx vibecode-launch-preflight` |
| [`rules/nextjs-hydration-safety.mdc`](rules/nextjs-hydration-safety.mdc) | `*.tsx`, `*.jsx`, `next.config.*` | 2,436 | Render-path `window`/`localStorage`/`Date.now()` hydration crashes, invalid `<p>`/`<button>` nesting, unsized `<img>` CLS, clickable `<div>` | `npx vibecode-launch-preflight` |
| [`rules/podcast-rag-timestamps.mdc`](rules/podcast-rag-timestamps.mdc) | `*.srt`, `*.vtt`, `rag/**`, `ingest/**`, `podcast/**` | 2,540 | `[HH:MM:SS]` timestamp & speaker-turn loss across chunks, HTML landing-page `<enclosure>` traps, SSRF private IP fetches | `uvx podcast-rag-chunker` |
| [`rules/mcp-cost-gate.mdc`](rules/mcp-cost-gate.mdc) | `*mcp*.json`, `.mcp.json`, `mcp_config.json`, `config.toml`, `SKILL.md` | 2,050 | Unconfirmed paid MCP calls, missing `maxTotalChargeUsd` (`0.01` trial cap), `readOnlyHint: true` on billed tools, hardcoded API tokens | `npm run verify` |

---

## Install

### Cursor (`.cursor/rules/`)
Copy individual rules or all six `.mdc` files into your project's `.cursor/rules/` directory:

```bash
mkdir -p .cursor/rules
git clone --depth 1 https://github.com/stqnbapxao-source/cursor-vibecoder-rules.git /tmp/cursor-vibecoder-rules
cp /tmp/cursor-vibecoder-rules/rules/*.mdc .cursor/rules/
rm -rf /tmp/cursor-vibecoder-rules
```

### Codex CLI & Claude Code (`AGENTS.md` / `CLAUDE.md`)
Drop the compact `< 2 KB` snippets directly into your repository's root `AGENTS.md` or `CLAUDE.md`:
- [`snippets/AGENTS.vibecoder.md`](snippets/AGENTS.vibecoder.md) (`1,764` bytes — safe inside Codex's `32 KiB` chain budget)
- [`snippets/CLAUDE.vibecoder.md`](snippets/CLAUDE.vibecoder.md) (`1,620` bytes)

### Agent Skill (`npx skills add`)
```bash
npx skills add stqnbapxao-source/cursor-vibecoder-rules
```

### Windsurf / Antigravity
Copy `.mdc` files into `.windsurf/rules/` or drop [`snippets/AGENTS.vibecoder.md`](snippets/AGENTS.vibecoder.md) into `AGENTS.md` / `GEMINI.md`.

---

## Rule Pack Validator (`scripts/verify-rules.mjs`)

Zero runtime dependencies (Node.js `>= 20` built-ins only). Checks YAML frontmatter (`description <= 300` chars, non-empty `globs`, boolean `alwaysApply`), strict byte budgets (`< 4096` bytes for `.mdc` rules, `< 2048` bytes for `snippets/*.md` and root `AGENTS.md`/`CLAUDE.md`), balanced fenced code blocks, and prompt-injection/invisible-Unicode/secret-harvesting patterns.

```text
$ node scripts/verify-rules.mjs
cursor-vibecoder-rules verify: PASS (6 rules, 4 snippets/docs)
  [OK] rules/csv-leading-zero-safety.mdc (2163/4096 bytes)
  [OK] rules/i18n-webfont-unicode-range.mdc (2438/4096 bytes)
  [OK] rules/mcp-cost-gate.mdc (2050/4096 bytes)
  [OK] rules/nextjs-hydration-safety.mdc (2436/4096 bytes)
  [OK] rules/podcast-rag-timestamps.mdc (2540/4096 bytes)
  [OK] rules/supabase-rls-guardrails.mdc (2740/4096 bytes)
  [OK] snippets/AGENTS.vibecoder.md (1764/2048 bytes)
  [OK] snippets/CLAUDE.vibecoder.md (1620/2048 bytes)
  [OK] AGENTS.md (970/2048 bytes)
  [OK] CLAUDE.md (738/2048 bytes)
```

Exit codes: `0` pass, `1` validation failure, `2` missing path or invalid arguments. Supports `--format text|json|markdown` (and `--json`).

```bash
npm run verify
npm test
```

---

## Optional Cloud Escalation (`docs/CLOUD_APIFY.md`)

All rules, snippets, and validation run 100% locally at `$0.00`. When a workflow explicitly requires live headless Chromium font CDP checks, Lighthouse CWV, crawled sitemap diffs, scanned PDF OCR, or audio transcription without local transcripts, see [`docs/CLOUD_APIFY.md`](docs/CLOUD_APIFY.md) for optional StructMint Actors and Remote MCP setup with user-confirmed `maxTotalChargeUsd` spend caps.

---

## License

[MIT](LICENSE) © 2026 StructMint
