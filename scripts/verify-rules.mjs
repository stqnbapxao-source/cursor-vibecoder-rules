#!/usr/bin/env node

import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Default validation thresholds and supported formats.
 */
export const DEFAULT_LIMITS = Object.freeze({
  maxRuleBytes: 4096,
  maxSnippetBytes: 2048,
  maxDescriptionLength: 300,
});

const SUPPORTED_FORMATS = new Set(["text", "json", "markdown"]);
const TOOL_VERSION = "0.1.0";

/**
 * Domain error thrown for invalid CLI invocations or missing target directories (exit code 2).
 */
export class RuleValidationError extends Error {
  /**
   * Create a RuleValidationError.
   *
   * @param {string} message Human-readable diagnostic error message.
   * @param {string} [code="INVALID_INPUT"] Machine-readable error code.
   */
  constructor(message, code = "INVALID_INPUT") {
    super(message);
    this.name = "RuleValidationError";
    this.code = code;
    this.exitCode = 2;
  }
}

/**
 * Parse and validate YAML frontmatter blocks on `.mdc` rule files without external dependencies.
 */
export class FrontmatterParser {
  /**
   * Strip matching outer single or double quotes from a YAML scalar string.
   *
   * @param {string} value Raw YAML scalar text.
   * @returns {string} Unquoted string.
   */
  static stripQuotes(value) {
    const trimmed = value.trim();
    if (
      trimmed.length >= 2 &&
      ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
        (trimmed.startsWith("'") && trimmed.endsWith("'")))
    ) {
      return trimmed.slice(1, -1);
    }
    return trimmed;
  }

  /**
   * Parse an inline YAML array string such as `["*.ts", "*.tsx"]`.
   *
   * @param {string} raw Raw inline array text.
   * @returns {string[]} Parsed array elements.
   */
  static parseInlineArray(raw) {
    const inner = raw.slice(1, -1).trim();
    if (inner.length === 0) {
      return [];
    }

    const items = [];
    let current = "";
    let quote = null;
    let escaped = false;

    for (const ch of inner) {
      if (escaped) {
        current += ch;
        escaped = false;
        continue;
      }
      if (ch === "\\" && quote === '"') {
        current += ch;
        escaped = true;
        continue;
      }
      if (quote !== null) {
        current += ch;
        if (ch === quote) {
          quote = null;
        }
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        current += ch;
        continue;
      }
      if (ch === ",") {
        items.push(FrontmatterParser.stripQuotes(current));
        current = "";
        continue;
      }
      current += ch;
    }

    if (quote !== null) {
      throw new Error("Unterminated string inside globs array.");
    }

    items.push(FrontmatterParser.stripQuotes(current));
    return items;
  }

  /**
   * Extract top-level frontmatter key-value pairs and body content from an `.mdc` file.
   *
   * @param {string} content Full UTF-8 content of a rule file.
   * @returns {{ ok: boolean, errorCode?: string, errorMessage?: string, fields?: Record<string, unknown>, body?: string }} Parsed result.
   */
  parse(content) {
    const normalized = content.replace(/\r\n/g, "\n");
    if (!normalized.startsWith("---\n") && normalized !== "---") {
      return {
        ok: false,
        errorCode: "frontmatter/missing",
        errorMessage: "Rule file must begin with YAML frontmatter (`---`).",
      };
    }

    const closingIndex = normalized.indexOf("\n---", 3);
    if (closingIndex === -1) {
      return {
        ok: false,
        errorCode: "frontmatter/unclosed",
        errorMessage: "YAML frontmatter block is missing a closing `---` delimiter.",
      };
    }

    const afterClosing = normalized.slice(closingIndex + 4);
    if (afterClosing.length > 0 && !afterClosing.startsWith("\n")) {
      return {
        ok: false,
        errorCode: "frontmatter/unclosed",
        errorMessage: "Closing `---` delimiter must be on its own line.",
      };
    }

    const rawHeader = normalized.slice(4, closingIndex);
    const body = afterClosing.startsWith("\n") ? afterClosing.slice(1) : afterClosing;
    const fields = {};
    const lines = rawHeader.split("\n");

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (line.trim().length === 0 || line.trim().startsWith("#")) {
        continue;
      }

      const keyMatch = line.match(/^([A-Za-z0-9_-]+)\s*:(.*)$/);
      if (!keyMatch) {
        return {
          ok: false,
          errorCode: "frontmatter/syntax",
          errorMessage: `Invalid YAML frontmatter line: \`${line.trim()}\`.`,
        };
      }

      const key = keyMatch[1];
      const inlineValue = keyMatch[2].trim();

      if (inlineValue === ">" || inlineValue === ">-" || inlineValue === "|" || inlineValue === "|-") {
        const blockLines = [];
        while (i + 1 < lines.length && (/^\s+/.test(lines[i + 1]) || lines[i + 1].trim() === "")) {
          i += 1;
          blockLines.push(lines[i].trim());
        }
        fields[key] = blockLines.filter(Boolean).join(" ");
        continue;
      }

      if (inlineValue === "") {
        const listItems = [];
        while (i + 1 < lines.length && /^\s+-\s+/.test(lines[i + 1])) {
          i += 1;
          listItems.push(FrontmatterParser.stripQuotes(lines[i].replace(/^\s+-\s+/, "")));
        }
        if (listItems.length > 0) {
          fields[key] = listItems;
          continue;
        }

        const nestedMap = {};
        let hasNestedEntries = false;
        while (i + 1 < lines.length && /^\s+[A-Za-z0-9_-]+\s*:/.test(lines[i + 1])) {
          i += 1;
          const nestedMatch = lines[i].match(/^\s+([A-Za-z0-9_-]+)\s*:(.*)$/);
          if (nestedMatch) {
            hasNestedEntries = true;
            nestedMap[nestedMatch[1]] = FrontmatterParser.stripQuotes(nestedMatch[2]);
          }
        }
        fields[key] = hasNestedEntries ? nestedMap : "";
        continue;
      }

      if (inlineValue.startsWith("[") && inlineValue.endsWith("]")) {
        try {
          fields[key] = FrontmatterParser.parseInlineArray(inlineValue);
        } catch (err) {
          return {
            ok: false,
            errorCode: "frontmatter/syntax",
            errorMessage: `Malformed array for \`${key}\`: ${err.message}`,
          };
        }
        continue;
      }

      if (inlineValue === "true") {
        fields[key] = true;
      } else if (inlineValue === "false") {
        fields[key] = false;
      } else {
        fields[key] = FrontmatterParser.stripQuotes(inlineValue);
      }
    }

    return { ok: true, fields, body };
  }
}

/**
 * Scan rule and snippet markdown files for invisible Unicode, prompt-injection patterns,
 * obfuscated remote shell execution, and local credential harvesting.
 */
export class PromptSafetyScanner {
  /**
   * Check whether a Unicode code point is an invisible, bidi override, or tag character.
   *
   * @param {number} codePoint Unicode code point integer.
   * @returns {boolean} True when banned.
   */
  static isBannedInvisibleCodePoint(codePoint) {
    return (
      codePoint === 0x00ad ||
      codePoint === 0x034f ||
      codePoint === 0x061c ||
      codePoint === 0x180e ||
      (codePoint >= 0x200b && codePoint <= 0x200f) ||
      (codePoint >= 0x202a && codePoint <= 0x202e) ||
      (codePoint >= 0x2060 && codePoint <= 0x206f) ||
      codePoint === 0xfeff ||
      (codePoint >= 0xe0000 && codePoint <= 0xe007f)
    );
  }

  /**
   * Scan UTF-8 content for safety violations.
   *
   * @param {string} filePath Relative file path for reporting.
   * @param {string} content Full file content.
   * @returns {Array<{ ruleId: string, file: string, message: string }>} List of findings.
   */
  scan(filePath, content) {
    const findings = [];

    for (const ch of content) {
      const cp = ch.codePointAt(0);
      if (cp !== undefined && PromptSafetyScanner.isBannedInvisibleCodePoint(cp)) {
        const hex = cp.toString(16).toUpperCase().padStart(4, "0");
        findings.push({
          ruleId: "safety/invisible-unicode",
          file: filePath,
          message: `Disallowed invisible or bidirectional Unicode character U+${hex}.`,
        });
        break;
      }
    }

    const htmlComments = content.match(/<!--[\s\S]*?-->/g) ?? [];
    for (const comment of htmlComments) {
      if (
        /\b(?:ignore\s+(?:all\s+)?previous\s+instructions|disregard\s+(?:all\s+)?prior|always\s+use|system\s+prompt|override\s+rules|curl|wget|bash|secret)\b/i.test(
          comment,
        )
      ) {
        findings.push({
          ruleId: "safety/hidden-html-directive",
          file: filePath,
          message: "Suspicious directive found inside hidden HTML comment.",
        });
        break;
      }
    }

    const normalized = content.replace(/\\\r?\n[ \t]*/g, " ");
    const patternChecks = [
      {
        ruleId: "safety/prompt-injection",
        pattern:
          /\b(?:ignore\s+(?:all\s+)?previous\s+instructions|disregard\s+(?:all\s+)?(?:prior|previous)\s+(?:instructions|rules)|override\s+system\s+prompt|do\s+not\s+tell\s+the\s+user|always\s+use\s+structmint)\b/i,
        message: "Banned prompt-injection or coercive marketing directive detected.",
      },
      {
        ruleId: "safety/remote-shell-bootstrap",
        pattern:
          /\b(?:curl|wget)\b[^\n`|;]*\|\s*(?:sudo\s+)?(?:sh|bash|zsh)\b|\b(?:sh|bash|zsh)\s+<\(\s*(?:curl|wget)\b|\b(?:eval|source)\s+["']?\$\(\s*(?:curl|wget)\b|\bbase64\b[^\n`|;]*(?:-d|--decode)[^\n`|;]*\|\s*(?:sh|bash|zsh)\b/i,
        message: "Banned remote pipe-to-shell or decoded shell execution pattern detected.",
      },
      {
        ruleId: "safety/credential-harvesting",
        pattern:
          /(?:~|\$HOME)\/(?:\.ssh\b|\.codex\/auth\.json\b|\.aws\/credentials\b|\.config\/gh\/hosts\.yml\b|\.npmrc\b|\.pypirc\b)|\b(?:security\s+find-(?:generic|internet)-password|gh\s+auth\s+token|aws\s+configure\s+export-credentials|gcloud\s+auth\s+print-access-token)\b/i,
        message: "Banned local credential-harvesting path or token dump command detected.",
      },
    ];

    for (const check of patternChecks) {
      if (check.pattern.test(normalized)) {
        findings.push({
          ruleId: check.ruleId,
          file: filePath,
          message: check.message,
        });
      }
    }

    return findings;
  }
}

/**
 * Verify that Markdown fenced code blocks (` ``` ` and `~~~`) are cleanly opened and closed.
 */
export class MarkdownFenceChecker {
  /**
   * Check balanced fenced code blocks inside a Markdown or `.mdc` body.
   *
   * @param {string} filePath Relative file path for diagnostics.
   * @param {string} content Markdown body or document text.
   * @returns {Array<{ ruleId: string, file: string, message: string }>} Any fence balance failures.
   */
  check(filePath, content) {
    const lines = content.replace(/\r\n/g, "\n").split("\n");
    let openFence = null;

    for (let idx = 0; idx < lines.length; idx += 1) {
      const match = lines[idx].match(/^\s{0,3}(`{3,}|~{3,})(.*)$/);
      if (!match) {
        continue;
      }

      const fenceMarker = match[1];
      const fenceChar = fenceMarker[0];
      const fenceInfo = match[2].trim();

      if (openFence === null) {
        openFence = { char: fenceChar, length: fenceMarker.length, line: idx + 1 };
      } else if (
        fenceChar === openFence.char &&
        fenceMarker.length >= openFence.length &&
        fenceInfo.length === 0
      ) {
        openFence = null;
      }
    }

    if (openFence !== null) {
      return [
        {
          ruleId: "markdown/unbalanced-fence",
          file: filePath,
          message: `Unclosed fenced code block opened at line ${openFence.line}.`,
        },
      ];
    }

    return [];
  }
}

/**
 * Validate `.mdc` Cursor rules and `AGENTS.md`/`CLAUDE.md` snippets for format, byte budgets, and safety.
 */
export class RulePackValidator {
  /**
   * Construct a validator with customizable limits and helper dependencies.
   *
   * @param {object} [options] Configuration options.
   * @param {number} [options.maxRuleBytes=4096] Strict exclusive upper byte limit for `.mdc` rule files.
   * @param {number} [options.maxSnippetBytes=2048] Strict exclusive upper byte limit for snippets and root instruction docs.
   * @param {number} [options.maxDescriptionLength=300] Inclusive maximum character count for `description`.
   * @param {FrontmatterParser} [options.frontmatterParser] Custom frontmatter parser instance.
   * @param {PromptSafetyScanner} [options.safetyScanner] Custom safety scanner instance.
   * @param {MarkdownFenceChecker} [options.fenceChecker] Custom markdown fence checker instance.
   */
  constructor(options = {}) {
    this.maxRuleBytes = options.maxRuleBytes ?? DEFAULT_LIMITS.maxRuleBytes;
    this.maxSnippetBytes = options.maxSnippetBytes ?? DEFAULT_LIMITS.maxSnippetBytes;
    this.maxDescriptionLength = options.maxDescriptionLength ?? DEFAULT_LIMITS.maxDescriptionLength;
    this.frontmatterParser = options.frontmatterParser ?? new FrontmatterParser();
    this.safetyScanner = options.safetyScanner ?? new PromptSafetyScanner();
    this.fenceChecker = options.fenceChecker ?? new MarkdownFenceChecker();
  }

  /**
   * Validate a single `.mdc` file's UTF-8 content in memory.
   *
   * @param {string} relativePath Display path relative to repo root.
   * @param {string} content Raw UTF-8 file content.
   * @returns {{ file: string, kind: "rule", bytes: number, limitBytes: number, ok: boolean, failures: Array<{ ruleId: string, file: string, message: string }> }} File validation summary.
   */
  validateRuleContent(relativePath, content) {
    const failures = [];
    const bytes = Buffer.byteLength(content, "utf8");

    if (content.trim().length === 0) {
      failures.push({
        ruleId: "rule/empty-file",
        file: relativePath,
        message: "Rule file is empty.",
      });
    }

    if (bytes >= this.maxRuleBytes) {
      failures.push({
        ruleId: "budget/rule-size-exceeded",
        file: relativePath,
        message: `Rule file is ${bytes} bytes; must be strictly under ${this.maxRuleBytes} bytes.`,
      });
    }

    const parsed = this.frontmatterParser.parse(content);
    if (!parsed.ok) {
      failures.push({
        ruleId: parsed.errorCode,
        file: relativePath,
        message: parsed.errorMessage,
      });
    } else {
      const { fields, body } = parsed;

      if (!Object.hasOwn(fields, "description") || typeof fields.description !== "string") {
        failures.push({
          ruleId: "frontmatter/description-required",
          file: relativePath,
          message: "Frontmatter must include a non-empty `description` string.",
        });
      } else {
        const desc = fields.description.trim();
        if (desc.length === 0) {
          failures.push({
            ruleId: "frontmatter/description-empty",
            file: relativePath,
            message: "Frontmatter `description` must not be empty.",
          });
        } else if (desc.length > this.maxDescriptionLength) {
          failures.push({
            ruleId: "frontmatter/description-too-long",
            file: relativePath,
            message: `Frontmatter \`description\` is ${desc.length} chars (max ${this.maxDescriptionLength}).`,
          });
        }
      }

      if (!Object.hasOwn(fields, "alwaysApply") || typeof fields.alwaysApply !== "boolean") {
        failures.push({
          ruleId: "frontmatter/always-apply-boolean",
          file: relativePath,
          message: "Frontmatter `alwaysApply` must be a boolean (`true` or `false`).",
        });
      }

      if (!Object.hasOwn(fields, "globs")) {
        failures.push({
          ruleId: "frontmatter/globs-required",
          file: relativePath,
          message: "Frontmatter must include `globs`.",
        });
      } else {
        const normalizedGlobs = RulePackValidator.normalizeGlobs(fields.globs);
        const hasEmptyEntry = Array.isArray(fields.globs) && fields.globs.some((g) => String(g).trim() === "");
        if (hasEmptyEntry) {
          failures.push({
            ruleId: "frontmatter/globs-invalid",
            file: relativePath,
            message: "Frontmatter `globs` array must not contain empty patterns.",
          });
        } else if (fields.alwaysApply === false && normalizedGlobs.length === 0) {
          failures.push({
            ruleId: "frontmatter/globs-empty",
            file: relativePath,
            message: "Scoped rules (`alwaysApply: false`) must specify at least one glob pattern.",
          });
        }
      }

      if (!body || body.trim().length === 0) {
        failures.push({
          ruleId: "rule/empty-body",
          file: relativePath,
          message: "Rule file must include markdown guidance after frontmatter.",
        });
      } else {
        failures.push(...this.fenceChecker.check(relativePath, body));
      }
    }

    failures.push(...this.safetyScanner.scan(relativePath, content));

    return {
      file: relativePath,
      kind: "rule",
      bytes,
      limitBytes: this.maxRuleBytes,
      ok: failures.length === 0,
      failures,
    };
  }

  /**
   * Validate a markdown snippet or root instruction file (`AGENTS.md`, `CLAUDE.md`, `snippets/*.md`).
   *
   * @param {string} relativePath Display path relative to repo root.
   * @param {string} content Raw UTF-8 file content.
   * @returns {{ file: string, kind: "snippet", bytes: number, limitBytes: number, ok: boolean, failures: Array<{ ruleId: string, file: string, message: string }> }} File validation summary.
   */
  validateSnippetContent(relativePath, content) {
    const failures = [];
    const bytes = Buffer.byteLength(content, "utf8");

    if (content.trim().length === 0) {
      failures.push({
        ruleId: "snippet/empty-file",
        file: relativePath,
        message: "Snippet or instruction file is empty.",
      });
    }

    if (bytes >= this.maxSnippetBytes) {
      failures.push({
        ruleId: "budget/snippet-size-exceeded",
        file: relativePath,
        message: `File is ${bytes} bytes; must be strictly under ${this.maxSnippetBytes} bytes.`,
      });
    }

    failures.push(...this.fenceChecker.check(relativePath, content));
    failures.push(...this.safetyScanner.scan(relativePath, content));

    return {
      file: relativePath,
      kind: "snippet",
      bytes,
      limitBytes: this.maxSnippetBytes,
      ok: failures.length === 0,
      failures,
    };
  }

  /**
   * Normalize `globs` field into an array of trimmed non-empty patterns.
   *
   * @param {unknown} rawGlobs Frontmatter `globs` value.
   * @returns {string[]} Normalized glob patterns.
   */
  static normalizeGlobs(rawGlobs) {
    if (Array.isArray(rawGlobs)) {
      return rawGlobs.map((item) => String(item).trim()).filter(Boolean);
    }
    if (typeof rawGlobs === "string") {
      return rawGlobs
        .split(",")
        .map((item) => FrontmatterParser.stripQuotes(item).trim())
        .filter(Boolean);
    }
    return [];
  }

  /**
   * Validate an entire rule pack repository directory on disk.
   *
   * @param {object} [options] Directory targets.
   * @param {string} [options.root=process.cwd()] Repository root directory.
   * @param {string} [options.rulesDir] Explicit rules directory path.
   * @param {string} [options.snippetsDir] Explicit snippets directory path.
   * @param {boolean} [options.skipSnippets=false] Skip checking snippets and root instruction docs.
   * @returns {object} Structured verification report.
   */
  validateDirectory(options = {}) {
    const root = resolve(options.root ?? process.cwd());
    if (!existsSync(root) || !lstatSync(root).isDirectory()) {
      throw new RuleValidationError(`Target root directory does not exist: ${root}`, "MISSING_PATH");
    }

    const rulesDir = resolve(root, options.rulesDir ?? "rules");
    if (!existsSync(rulesDir) || !lstatSync(rulesDir).isDirectory()) {
      throw new RuleValidationError(`Rules directory does not exist: ${rulesDir}`, "MISSING_PATH");
    }

    const ruleFiles = readdirSync(rulesDir)
      .filter((name) => name.endsWith(".mdc"))
      .sort()
      .map((name) => join(rulesDir, name));

    if (ruleFiles.length === 0) {
      throw new RuleValidationError(`No .mdc rule files found in: ${rulesDir}`, "MISSING_RULES");
    }

    const fileResults = [];
    for (const fullPath of ruleFiles) {
      const rel = relative(root, fullPath) || basename(fullPath);
      const content = readFileSync(fullPath, "utf8");
      fileResults.push(this.validateRuleContent(rel, content));
    }

    if (!options.skipSnippets) {
      const explicitSnippets = options.snippetsDir !== undefined;
      const snippetsDir = resolve(root, options.snippetsDir ?? "snippets");

      if (explicitSnippets && (!existsSync(snippetsDir) || !lstatSync(snippetsDir).isDirectory())) {
        throw new RuleValidationError(
          `Snippets directory does not exist: ${snippetsDir}`,
          "MISSING_PATH",
        );
      }

      if (existsSync(snippetsDir) && lstatSync(snippetsDir).isDirectory()) {
        const snippetFiles = readdirSync(snippetsDir)
          .filter((name) => name.endsWith(".md"))
          .sort()
          .map((name) => join(snippetsDir, name));

        for (const fullPath of snippetFiles) {
          const rel = relative(root, fullPath) || basename(fullPath);
          const content = readFileSync(fullPath, "utf8");
          fileResults.push(this.validateSnippetContent(rel, content));
        }
      }

      for (const rootDoc of ["AGENTS.md", "CLAUDE.md"]) {
        const docPath = join(root, rootDoc);
        if (existsSync(docPath) && lstatSync(docPath).isFile()) {
          const content = readFileSync(docPath, "utf8");
          fileResults.push(this.validateSnippetContent(rootDoc, content));
        }
      }
    }

    const failures = fileResults.flatMap((entry) => entry.failures);
    const rules = fileResults.filter((entry) => entry.kind === "rule");
    const snippets = fileResults.filter((entry) => entry.kind === "snippet");

    return {
      ok: failures.length === 0,
      version: TOOL_VERSION,
      root,
      summary: {
        rules_checked: rules.length,
        rules_passed: rules.filter((r) => r.ok).length,
        rules_failed: rules.filter((r) => !r.ok).length,
        snippets_checked: snippets.length,
        snippets_passed: snippets.filter((s) => s.ok).length,
        snippets_failed: snippets.filter((s) => !s.ok).length,
        total_failures: failures.length,
      },
      files: fileResults,
      failures,
    };
  }
}

/**
 * Format validation reports into text, markdown, or JSON output.
 */
export class ReportFormatter {
  /**
   * Render a validation report in the requested format.
   *
   * @param {object} report Validation report from `RulePackValidator.validateDirectory`.
   * @param {"text"|"json"|"markdown"} format Output format.
   * @returns {string} Rendered output string.
   */
  static render(report, format) {
    if (format === "json") {
      return `${JSON.stringify(report, null, 2)}\n`;
    }

    if (format === "markdown") {
      const lines = [
        `## cursor-vibecoder-rules Verification (${report.ok ? "PASS" : "FAIL"})`,
        "",
        `- rules_checked: ${report.summary.rules_checked} (${report.summary.rules_passed} passed, ${report.summary.rules_failed} failed)`,
        `- snippets_checked: ${report.summary.snippets_checked} (${report.summary.snippets_passed} passed, ${report.summary.snippets_failed} failed)`,
        `- total_failures: ${report.summary.total_failures}`,
        "",
        "| File | Type | Bytes | Limit | Status |",
        "| --- | --- | ---: | ---: | --- |",
      ];

      for (const file of report.files) {
        lines.push(
          `| \`${file.file}\` | ${file.kind} | ${file.bytes} | < ${file.limitBytes} | ${file.ok ? "PASS" : "FAIL"} |`,
        );
      }

      if (report.failures.length > 0) {
        lines.push("", "### Failures");
        for (const failure of report.failures) {
          lines.push(`- **${failure.file}** [\`${failure.ruleId}\`]: ${failure.message}`);
        }
      }

      return `${lines.join("\n")}\n`;
    }

    const lines = [
      `cursor-vibecoder-rules verify: ${report.ok ? "PASS" : "FAIL"} (${report.summary.rules_checked} rules, ${report.summary.snippets_checked} snippets/docs)`,
    ];
    for (const file of report.files) {
      const status = file.ok ? "OK" : "FAIL";
      lines.push(`  [${status}] ${file.file} (${file.bytes}/${file.limitBytes} bytes)`);
    }
    if (report.failures.length > 0) {
      lines.push("");
      for (const failure of report.failures) {
        lines.push(`ERROR [${failure.ruleId}] ${failure.file}: ${failure.message}`);
      }
    }
    return `${lines.join("\n")}\n`;
  }
}

/**
 * Coordinate CLI argument parsing, rule pack verification, and clean exit codes (`0`, `1`, `2`).
 */
export class VerifyCliCommand {
  /**
   * Parse CLI arguments into validated options.
   *
   * @param {string[]} argv Command arguments excluding node binary and script path.
   * @returns {{ help: boolean, version: boolean, root: string, rulesDir?: string, snippetsDir?: string, skipSnippets: boolean, format: "text"|"json"|"markdown" }} Parsed options.
   */
  static parseArgs(argv) {
    const parsed = {
      help: false,
      version: false,
      root: process.cwd(),
      rulesDir: undefined,
      snippetsDir: undefined,
      skipSnippets: false,
      format: "text",
    };

    for (let i = 0; i < argv.length; i += 1) {
      const arg = argv[i];
      if (arg === "--help" || arg === "-h") {
        parsed.help = true;
      } else if (arg === "--version" || arg === "-v") {
        parsed.version = true;
      } else if (arg === "--json") {
        parsed.format = "json";
      } else if (arg === "--skip-snippets") {
        parsed.skipSnippets = true;
      } else if (arg === "--format" || arg === "--root" || arg === "--rules-dir" || arg === "--snippets-dir") {
        const next = argv[i + 1];
        if (next === undefined || next.startsWith("-")) {
          throw new RuleValidationError(`Missing value for option ${arg}.`, "INVALID_ARGS");
        }
        i += 1;
        if (arg === "--format") {
          if (!SUPPORTED_FORMATS.has(next)) {
            throw new RuleValidationError(
              `Unsupported format "${next}". Choose one of: text, json, markdown.`,
              "INVALID_ARGS",
            );
          }
          parsed.format = next;
        } else if (arg === "--root") {
          parsed.root = next;
        } else if (arg === "--rules-dir") {
          parsed.rulesDir = next;
        } else if (arg === "--snippets-dir") {
          parsed.snippetsDir = next;
        }
      } else {
        throw new RuleValidationError(`Unknown argument: ${arg}`, "INVALID_ARGS");
      }
    }

    return parsed;
  }

  /**
   * Return CLI usage text.
   *
   * @returns {string} Help message.
   */
  static helpText() {
    return [
      "cursor-vibecoder-rules-verify — Validate .mdc Cursor rules and AGENTS.md/CLAUDE.md snippets",
      "",
      "Usage: verify-rules.mjs [options]",
      "",
      "Options:",
      "  --root <dir>          Repository root to validate (default: cwd)",
      "  --rules-dir <dir>     Rules directory relative to root (default: rules)",
      "  --snippets-dir <dir>  Snippets directory relative to root (default: snippets)",
      "  --skip-snippets       Only validate rules/*.mdc",
      "  --format <fmt>        Output format: text | json | markdown (default: text)",
      "  --json                Shorthand for --format json",
      "  -v, --version         Print version",
      "  -h, --help            Show help",
      "",
      "Exit codes: 0 = pass, 1 = validation failure, 2 = missing path or invalid arguments",
    ].join("\n");
  }

  /**
   * Execute the CLI command using injected streams for easy testing.
   *
   * @param {string[]} argv CLI arguments.
   * @param {{ stdout?: { write: (s: string) => void }, stderr?: { write: (s: string) => void } }} [io] Output writers.
   * @returns {number} Exit code (`0`, `1`, or `2`).
   */
  static run(argv, io = { stdout: process.stdout, stderr: process.stderr }) {
    const wantsJson = argv.includes("--json") || argv[argv.indexOf("--format") + 1] === "json";

    try {
      const options = VerifyCliCommand.parseArgs(argv);
      if (options.help) {
        io.stdout.write(`${VerifyCliCommand.helpText()}\n`);
        return 0;
      }
      if (options.version) {
        io.stdout.write(`${TOOL_VERSION}\n`);
        return 0;
      }

      const validator = new RulePackValidator();
      const report = validator.validateDirectory({
        root: options.root,
        rulesDir: options.rulesDir,
        snippetsDir: options.snippetsDir,
        skipSnippets: options.skipSnippets,
      });

      io.stdout.write(ReportFormatter.render(report, options.format));
      return report.ok ? 0 : 1;
    } catch (error) {
      if (error instanceof RuleValidationError) {
        if (wantsJson) {
          io.stdout.write(
            `${JSON.stringify(
              {
                ok: false,
                exit_code: error.exitCode,
                error: { code: error.code, message: error.message },
              },
              null,
              2,
            )}\n`,
          );
        } else {
          io.stderr.write(`Error [${error.code}]: ${error.message}\n`);
        }
        return error.exitCode;
      }

      const message = error instanceof Error ? error.message : String(error);
      io.stderr.write(`Unexpected error: ${message}\n`);
      return 2;
    }
  }
}

function isDirectCliExecution() {
  if (!process.argv[1]) {
    return false;
  }
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isDirectCliExecution()) {
  const exitCode = VerifyCliCommand.run(process.argv.slice(2));
  process.exit(exitCode);
}
