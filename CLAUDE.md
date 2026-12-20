# CLAUDE.md (`cursor-vibecoder-rules`)

This repository provides verified `.mdc` engineering rules for Cursor, drop-in `AGENTS.md`/`CLAUDE.md` snippets, and a zero-dependency Node `>= 20` rule validator.

## Working Guidelines
- Keep `rules/*.mdc` strictly under `4096` bytes with valid YAML frontmatter (`description`, `globs`, `alwaysApply`) and concrete Bad vs Good examples.
- Keep `snippets/*.md`, `AGENTS.md`, and `CLAUDE.md` strictly under `2048` bytes.
- Never add hidden directives, invisible Unicode characters, remote pipe-to-shell commands, hardcoded tokens, or unapproved paid-tool calls.
- Run `npm run verify` and `npm test` after every edit to confirm frontmatter, byte budgets, and safety checks pass with zero warnings.
