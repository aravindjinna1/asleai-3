export function escapeHtml(str: unknown): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const CONTROL_KEYWORDS = new Set([
  "return",
  "if",
  "else",
  "for",
  "while",
  "do",
  "switch",
  "case",
  "break",
  "continue",
  "default",
  "try",
  "catch",
  "finally",
  "throw",
  "import",
  "export",
  "from",
  "as",
  "await",
  "yield",
  "elif",
  "pass",
  "with",
  "raise",
  "match"
]);

const DECL_KEYWORDS = new Set([
  "const",
  "let",
  "var",
  "function",
  "new",
  "class",
  "extends",
  "super",
  "async",
  "typeof",
  "instanceof",
  "in",
  "of",
  "this",
  "delete",
  "void",
  "interface",
  "type",
  "enum",
  "implements",
  "def",
  "lambda",
  "print",
  "struct",
  "impl",
  "pub",
  "fn",
  "SELECT",
  "FROM",
  "WHERE",
  "INSERT",
  "INTO",
  "VALUES",
  "UPDATE",
  "SET",
  "DELETE",
  "JOIN",
  "ON",
  "GROUP",
  "BY",
  "ORDER",
  "LIMIT",
  "CREATE",
  "TABLE",
  "AND",
  "OR",
  "NOT",
  "true",
  "false",
  "null",
  "undefined",
  "None",
  "True",
  "False",
  "NaN"
]);

export function highlightCode(rawCode: string, lang = ""): string {
  const l = String(lang || "").toLowerCase();
  const useHashComment = /^(py|python|bash|sh|zsh|yaml|yml|ruby|toml|r|perl|dockerfile)$/.test(l);
  const useSqlComment = /^(sql|postgres|postgresql|mysql|sqlite)$/.test(l);
  const commentPattern = useHashComment
    ? "(\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/|#[^\\n]*)"
    : useSqlComment
      ? "(--[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/)"
      : "(\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/)";

  const tokenRe = new RegExp(
    [
      commentPattern,
      '("(?:\\\\.|[^"\\\\])*"(?=\\s*:))',
      "(`(?:\\\\.|[^`\\\\])*`|\"(?:\\\\.|[^\"\\\\])*\"|'(?:\\\\.|[^'\\\\])*')",
      "(<\\/?[A-Za-z][\\w.-]*(?=[\\s/>]))",
      "(@[A-Za-z_$][\\w$]*)",
      "(\\b\\d+(?:\\.\\d+)?\\b)",
      "\\b(const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|default|try|catch|finally|throw|new|class|extends|super|import|export|from|as|async|await|yield|typeof|instanceof|in|of|this|delete|void|interface|type|enum|implements|def|elif|pass|with|raise|lambda|print|match|struct|impl|pub|fn|SELECT|FROM|WHERE|INSERT|INTO|VALUES|UPDATE|SET|DELETE|JOIN|ON|GROUP|BY|ORDER|LIMIT|CREATE|TABLE|AND|OR|NOT|true|false|null|undefined|None|True|False|NaN)\\b",
      "\\b([a-zA-Z_$][\\w$]*)(?=\\s*\\()",
      "\\b([A-Z][a-zA-Z0-9_$]*)\\b",
      "\\.([a-zA-Z_$][\\w$]*)",
      "(===|!==|==|!=|<=|>=|=>|&&|\\|\\||\\?\\?|[=<>+\\-*/%!&|]+)"
    ].join("|"),
    "g"
  );

  let out = "";
  let lastIdx = 0;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(rawCode)) !== null) {
    if (m.index > lastIdx) {
      out += escapeHtml(rawCode.slice(lastIdx, m.index));
    }
    const [full, cmt, jsonKey, str, jsxTag, decorator, num, kw, fn, typeName, prop, op] = m;
    if (cmt) {
      out += `<span class="tok-cmt">${escapeHtml(cmt)}</span>`;
    } else if (jsonKey) {
      out += `<span class="tok-prop">${escapeHtml(jsonKey)}</span>`;
    } else if (str) {
      out += `<span class="tok-str">${escapeHtml(str)}</span>`;
    } else if (jsxTag) {
      const isClose = jsxTag.startsWith("</");
      const tagName = jsxTag.slice(isClose ? 2 : 1);
      const tagCls = /^[A-Z]/.test(tagName) ? "tok-type" : "tok-tag";
      out += `${escapeHtml(isClose ? "</" : "<")}<span class="${tagCls}">${escapeHtml(tagName)}</span>`;
    } else if (decorator) {
      out += `<span class="tok-fn">${escapeHtml(decorator)}</span>`;
    } else if (num) {
      out += `<span class="tok-num">${escapeHtml(num)}</span>`;
    } else if (kw) {
      const cls = CONTROL_KEYWORDS.has(kw) ? "tok-kw" : DECL_KEYWORDS.has(kw) ? "tok-decl" : "tok-kw";
      out += `<span class="${cls}">${escapeHtml(kw)}</span>`;
    } else if (fn) {
      out += `<span class="tok-fn">${escapeHtml(fn)}</span>`;
    } else if (typeName) {
      out += `<span class="tok-type">${escapeHtml(typeName)}</span>`;
    } else if (prop) {
      out += `.<span class="tok-prop">${escapeHtml(prop)}</span>`;
    } else if (op) {
      out += `<span class="tok-op">${escapeHtml(op)}</span>`;
    } else {
      out += escapeHtml(full);
    }
    lastIdx = tokenRe.lastIndex;
  }
  if (lastIdx < rawCode.length) {
    out += escapeHtml(rawCode.slice(lastIdx));
  }
  return out;
}

function renderCodeBlockCard(lang: string, rawCode: string): string {
  const cleanLang = (lang || "code").trim().toLowerCase() || "code";
  const trimmedCode = String(rawCode || "").replace(/^\n+|\n+$/g, "");
  const highlighted = highlightCode(trimmedCode, cleanLang);
  return `<div class="code-block-card"><div class="code-block-header"><span class="code-lang">${escapeHtml(cleanLang)}</span><button type="button" class="copy-code-btn">Copy code</button></div><pre><code>${highlighted}</code></pre></div>`;
}

function formatInlineMarkdown(rawText: string): string {
  const codeSpans: string[] = [];
  const withPlaceholders = String(rawText || "").replace(/`([^`\n]+)`/g, (_, inner) => {
    const idx = codeSpans.length;
    codeSpans.push(`<code>${escapeHtml(inner)}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });

  let html = escapeHtml(withPlaceholders);
  html = html.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
  );
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/__([^_]+)__/g, "<strong>$1</strong>");
  html = html.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, "$1<em>$2</em>");
  html = html.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeSpans[Number(idx)] || "");
  return html;
}

function renderMarkdownSegment(segment: string): string {
  const lines = segment.replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    if (/^(?:---|\*\*\*|___)\s*$/.test(trimmed)) {
      out.push("<hr>");
      i++;
      continue;
    }

    const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      const level = hMatch[1].length;
      out.push(`<h${level}>${formatInlineMarkdown(hMatch[2])}</h${level}>`);
      i++;
      continue;
    }

    if (/^>\s?/.test(trimmed)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        quoteLines.push(formatInlineMarkdown(lines[i].trim().replace(/^>\s?/, "")));
        i++;
      }
      out.push(`<blockquote>${quoteLines.join("<br>")}</blockquote>`);
      continue;
    }

    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      /^\s*\|?\s*[-:]+(?:\s*\|\s*[-:]+)+\s*\|?\s*$/.test(lines[i + 1])
    ) {
      const parseRow = (rowLine: string) =>
        rowLine
          .trim()
          .replace(/^\||\|$/g, "")
          .split("|")
          .map((c) => formatInlineMarkdown(c.trim()));
      const headers = parseRow(trimmed);
      i += 2;
      const rowsHtml: string[] = [];
      while (i < lines.length && lines[i].trim().includes("|")) {
        const cells = parseRow(lines[i]);
        rowsHtml.push(`<tr>${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`);
        i++;
      }
      out.push(
        `<table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rowsHtml.join("")}</tbody></table>`
      );
      continue;
    }

    if (/^\s*[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        items.push(`<li>${formatInlineMarkdown(lines[i].replace(/^\s*[-*•]\s+/, ""))}</li>`);
        i++;
      }
      out.push(`<ul>${items.join("")}</ul>`);
      continue;
    }

    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        items.push(`<li>${formatInlineMarkdown(lines[i].replace(/^\s*\d+[.)]\s+/, ""))}</li>`);
        i++;
      }
      out.push(`<ol>${items.join("")}</ol>`);
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,4}\s+|>\s?|---|\*\*\*|___|\s*[-*•]\s+|\s*\d+[.)]\s+)/.test(lines[i].trim())
    ) {
      paraLines.push(formatInlineMarkdown(lines[i].trim()));
      i++;
    }
    if (paraLines.length) {
      out.push(`<p>${paraLines.join("<br>")}</p>`);
    }
  }

  return out.join("");
}

export function formatMarkdown(text: string): string {
  if (!text) return "";
  const raw = String(text).replace(/\r\n?/g, "\n");
  const out: string[] = [];
  const fenceRegex = /```([a-zA-Z0-9_+#-]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRegex.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      out.push(renderMarkdownSegment(raw.slice(lastIndex, match.index)));
    }
    out.push(renderCodeBlockCard(match[1], match[2]));
    lastIndex = fenceRegex.lastIndex;
  }

  const tail = raw.slice(lastIndex);
  if (tail) {
    const unclosed = tail.match(/^([\s\S]*?)```([a-zA-Z0-9_+#-]*)\n([\s\S]*)$/);
    if (unclosed) {
      if (unclosed[1]) out.push(renderMarkdownSegment(unclosed[1]));
      out.push(renderCodeBlockCard(unclosed[2], unclosed[3]));
    } else {
      out.push(renderMarkdownSegment(tail));
    }
  }

  return out.join("");
}
