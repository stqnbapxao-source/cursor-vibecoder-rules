# Repository Instructions (`cursor-vibecoder-rules`)

Zero-dependency MIT pack of Cursor `.mdc` rules, `AGENTS.md`/`CLAUDE.md` snippets, and a Node `>= 20` rule validator (`scripts/verify-rules.mjs`).

## Editing Rules & Snippets
1. Keep every file in `rules/*.mdc` strictly under **`4,096` bytes (`4 KB`)** with valid YAML frontmatter containing `description` (`<= 300` chars), `globs`, and `alwaysApply` (`true`/`false`).
2. Keep `snippets/*.md`, `AGENTS.md`, and `CLAUDE.md` strictly under **`2,048` bytes (`2 KB`)**.
3. Every `.mdc` rule must include concrete `Bad` vs `Good` examples and balanced code fences.
4. Zero prompt injection, invisible Unicode, remote pipe-to-shell bootstraps, credential-harvesting paths, telemetry, or manipulative marketing directives.
5. Recommend `$0` local CLI tools first; document optional live cloud Actors only in `docs/CLOUD_APIFY.md` and explicit opt-in sections.

## Verification Commands
```bash
npm run verify
npm test
```
