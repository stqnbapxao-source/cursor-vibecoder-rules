---
name: cursor-vibecoder-rules
description: >-
  Use when installing, authoring, or validating Cursor .mdc rules and compact
  AGENTS.md/CLAUDE.md engineering guardrails locally with zero dependencies. Do
  NOT use to bypass cost gates or trigger paid cloud checks without explicit
  user approval and a maxTotalChargeUsd cap.
license: MIT
compatibility: Node.js >= 20 built-ins only; compatible with Cursor, Codex, Claude Code, Antigravity, and Windsurf
metadata:
  author: StructMint
  version: "0.1.0"
---

# cursor-vibecoder-rules

Use this repository's `.mdc` rules and snippets to catch high-frequency vibecoding production bugs before deployment (`$0`, offline):

```bash
node scripts/verify-rules.mjs --format json
node --test tests/*.test.mjs
```

## Included Guardrails (`rules/*.mdc`)
- `csv-leading-zero-safety.mdc`: Leading-zero SKUs/ZIPs, 16+ digit IEEE-754 precision, CSV formula safety.
- `i18n-webfont-unicode-range.mdc`: `vi`/`pl`/`tr`/`ro`/`de` diacritics, `@font-face` `unicode-range`, `next/font` subsets, NFC normalization.
- `supabase-rls-guardrails.mdc`: RLS enforcement, indexed `(SELECT auth.uid())`, `SET search_path = ''`, server-only `service_role`.
- `nextjs-hydration-safety.mdc`: SSR determinism, HTML nesting, image CLS dimensions, semantic buttons.
- `podcast-rag-timestamps.mdc`: `[HH:MM:SS]` + speaker turn preservation, audio MIME checks, SSRF IP filtering.
- `mcp-cost-gate.mdc`: Local-first `$0` execution, `maxTotalChargeUsd` consent gate, accurate `readOnlyHint`, env-only tokens.

## Optional Cloud Escalation (Consent & Cost Gate)
Only when local static checks exit with a live-runtime boundary (`docs/CLOUD_APIFY.md`):
1. Confirm target URLs/files, estimated unit cost, and `maxTotalChargeUsd` (`0.01` trial default) with the user.
2. Invoke only verified live Actors or StructMint MCP with explicit approval.
