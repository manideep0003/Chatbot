/* ==========================================================================
   MANDY — XSS-Safe Markdown Renderer & Syntax Highlighter
   Zero external dependencies · Works offline & over file://
   ========================================================================== */

(function (global) {
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeUrl(url) {
    const trimmed = String(url || '').trim();
    if (/^(https?:\/\/|mailto:)/i.test(trimmed)) return trimmed;
    return '#';
  }

  /* Lightweight, single-pass regex tokenizer for clean syntax highlighting */
  function highlightCode(rawCode, lang) {
    const code = String(rawCode || '');
    const normalized = (lang || '').toLowerCase();

    if (!normalized || normalized === 'text' || normalized === 'plain' || normalized === 'txt') {
      return escapeHtml(code);
    }

    if (normalized === 'html' || normalized === 'xml' || normalized === 'svg') {
      return escapeHtml(code)
        .replace(/(&lt;!--[\s\S]*?--&gt;)/g, '<span class="tok-com">$1</span>')
        .replace(/(&lt;\/?)([\w-]+)([\s\S]*?)(\/?&gt;)/g, (_, open, tag, attrs, close) => {
          const coloredAttrs = attrs.replace(
            /([\w:-]+)(=)(&quot;[^&]*&quot;|&#39;[^&]*&#39;)/g,
            '<span class="tok-attr">$1</span><span class="tok-op">$2</span><span class="tok-str">$3</span>'
          );
          return `<span class="tok-op">${open}</span><span class="tok-tag">${tag}</span>${coloredAttrs}<span class="tok-op">${close}</span>`;
        });
    }

    if (normalized === 'css' || normalized === 'scss') {
      const tokenRe = /(\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(#[\da-fA-F]{3,8}\b)|(\b\d+(?:\.\d+)?(?:px|rem|em|%|vh|vw|ms|s|deg|fr)?\b)|(@[\w-]+)|([\w-]+(?=\s*:))/g;
      return tokenizeWithRegex(code, tokenRe, (m) => {
        if (m[1]) return `<span class="tok-com">${escapeHtml(m[1])}</span>`;
        if (m[2]) return `<span class="tok-str">${escapeHtml(m[2])}</span>`;
        if (m[3]) return `<span class="tok-num">${escapeHtml(m[3])}</span>`;
        if (m[4]) return `<span class="tok-num">${escapeHtml(m[4])}</span>`;
        if (m[5]) return `<span class="tok-kw">${escapeHtml(m[5])}</span>`;
        if (m[6]) return `<span class="tok-prop">${escapeHtml(m[6])}</span>`;
        return escapeHtml(m[0]);
      });
    }

    if (normalized === 'json') {
      const jsonRe = /("(?:\\.|[^"\\])*")(\s*:)?|(\b(?:true|false|null)\b)|(-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)/g;
      return tokenizeWithRegex(code, jsonRe, (m) => {
        if (m[1] && m[2]) return `<span class="tok-prop">${escapeHtml(m[1])}</span>${escapeHtml(m[2])}`;
        if (m[1]) return `<span class="tok-str">${escapeHtml(m[1])}</span>`;
        if (m[3]) return `<span class="tok-kw">${escapeHtml(m[3])}</span>`;
        if (m[4]) return `<span class="tok-num">${escapeHtml(m[4])}</span>`;
        return escapeHtml(m[0]);
      });
    }

    // General code (JS/TS, Python, Bash, SQL, Go, Rust, C/C++/Java)
    const isPy = normalized === 'py' || normalized === 'python';
    const isShell = normalized === 'sh' || normalized === 'bash' || normalized === 'shell' || normalized === 'zsh' || normalized === 'powershell';
    const isSql = normalized === 'sql';

    const keywords = isSql
      ? 'SELECT|FROM|WHERE|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|TABLE|DROP|ALTER|JOIN|INNER|LEFT|RIGHT|ON|AS|AND|OR|NOT|NULL|ORDER|BY|GROUP|HAVING|LIMIT|DISTINCT|UNION|INDEX|PRIMARY|KEY'
      : isPy
        ? 'def|class|return|if|elif|else|for|while|in|not|and|or|import|from|as|try|except|finally|with|lambda|yield|async|await|True|False|None|pass|break|continue|raise'
        : isShell
          ? 'if|then|else|elif|fi|for|do|done|while|case|esac|function|return|export|local|echo|cd|npm|pnpm|npx|git|curl|node|python|pip'
          : 'const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|class|extends|new|this|super|import|export|default|from|try|catch|finally|throw|async|await|typeof|instanceof|in|of|true|false|null|undefined|void|interface|type|enum|implements|public|private|fn|pub|struct|impl|match|mut|go|defer|package';

    const commentPart = isSql
      ? '(--[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/)'
      : isPy || isShell
        ? '(#[^\\n]*)'
        : '(\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/)';

    const flags = isSql ? 'gi' : 'g';
    const pattern = new RegExp(
      `${commentPart}|(\`(?:\\\\.|[^\`\\\\])*\`|"(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*')|(\\b(?:${keywords})\\b)|(\\b\\d+(?:\\.\\d+)?\\b)|(\\b[A-Za-z_][\\w]*(?=\\s*\\())|(\\b[A-Z][A-Za-z0-9_]*\\b)`,
      flags
    );

    return tokenizeWithRegex(code, pattern, (m) => {
      if (m[1]) return `<span class="tok-com">${escapeHtml(m[1])}</span>`;
      if (m[2]) return `<span class="tok-str">${escapeHtml(m[2])}</span>`;
      if (m[3]) return `<span class="tok-kw">${escapeHtml(m[3])}</span>`;
      if (m[4]) return `<span class="tok-num">${escapeHtml(m[4])}</span>`;
      if (m[5]) return `<span class="tok-fn">${escapeHtml(m[5])}</span>`;
      if (m[6]) return `<span class="tok-type">${escapeHtml(m[6])}</span>`;
      return escapeHtml(m[0]);
    });
  }

  function tokenizeWithRegex(code, regex, formatter) {
    let result = '';
    let lastIndex = 0;
    let match;
    while ((match = regex.exec(code)) !== null) {
      if (match.index > lastIndex) {
        result += escapeHtml(code.slice(lastIndex, match.index));
      }
      result += formatter(match);
      lastIndex = regex.lastIndex;
      if (match[0].length === 0) regex.lastIndex++;
    }
    if (lastIndex < code.length) {
      result += escapeHtml(code.slice(lastIndex));
    }
    return result;
  }

  function renderCodeBlock(rawCode, lang) {
    const cleanLang = (lang || 'code').trim().split(/\s+/)[0] || 'code';
    const highlighted = highlightCode(rawCode, cleanLang);
    const encodedRaw = escapeHtml(rawCode);
    return (
      `<div class="code-block" data-code="${encodedRaw}">` +
        `<div class="code-block__header">` +
          `<span class="code-block__lang">${escapeHtml(cleanLang)}</span>` +
          `<button type="button" class="code-copy-btn" data-action="copy-code" aria-label="Copy code">` +
            `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">` +
              `<rect x="5.2" y="5.2" width="8.3" height="8.3" rx="1.8" />` +
              `<path d="M10.8 5.2V3.8A1.3 1.3 0 009.5 2.5H3.8A1.3 1.3 0 002.5 3.8v5.7a1.3 1.3 0 001.3 1.3h1.4" />` +
            `</svg>` +
            `<span>Copy</span>` +
          `</button>` +
        `</div>` +
        `<pre><code>${highlighted}</code></pre>` +
      `</div>`
    );
  }

  function renderInline(text) {
    const placeholders = [];
    const stash = (html) => {
      const token = `\u0000P${placeholders.length}\u0000`;
      placeholders.push(html);
      return token;
    };

    let out = String(text || '');

    // Inline code first
    out = out.replace(/`([^`\n]+)`/g, (_, code) => stash(`<code class="inline-code">${escapeHtml(code)}</code>`));

    // Links [label](url)
    out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => {
      const safe = sanitizeUrl(url);
      return stash(`<a href="${escapeHtml(safe)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`);
    });

    // Escape remaining HTML
    out = escapeHtml(out);

    // Bold + Italic, Bold, Italic, Strikethrough
    out = out.replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>');
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    out = out.replace(/(?<!\w)\*([^*\n]+)\*(?!\w)/g, '<em>$1</em>');
    out = out.replace(/~~([^~]+)~~/g, '<del>$1</del>');

    // Restore placeholders
    out = out.replace(/\u0000P(\d+)\u0000/g, (_, idx) => placeholders[Number(idx)] || '');
    return out;
  }

  function renderMarkdown(markdown) {
    const src = String(markdown || '').replace(/\r\n/g, '\n');
    const codeBlocks = [];

    // Extract fenced code blocks (supports unclosed blocks cleanly during streaming)
    const processed = src.replace(/```([a-zA-Z0-9_+#-]*)\n([\s\S]*?)(```|$)/g, (_, lang, code) => {
      const token = `\u0000CB${codeBlocks.length}\u0000`;
      codeBlocks.push(renderCodeBlock(code.replace(/\n$/, ''), lang));
      return `\n${token}\n`;
    });

    const lines = processed.split('\n');
    const html = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) {
        i++;
        continue;
      }

      // Code block placeholder
      const cbMatch = trimmed.match(/^\u0000CB(\d+)\u0000$/);
      if (cbMatch) {
        html.push(codeBlocks[Number(cbMatch[1])] || '');
        i++;
        continue;
      }

      // Horizontal rule
      if (/^([-*_])\1{2,}$/.test(trimmed)) {
        html.push('<hr />');
        i++;
        continue;
      }

      // Headings
      const headingMatch = line.match(/^(#{1,4})\s+(.*)$/);
      if (headingMatch) {
        const level = headingMatch[1].length;
        html.push(`<h${level}>${renderInline(headingMatch[2])}</h${level}>`);
        i++;
        continue;
      }

      // Blockquote
      if (trimmed.startsWith('>')) {
        const quoteLines = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) {
          quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
          i++;
        }
        html.push(`<blockquote>${quoteLines.map((q) => `<p>${renderInline(q)}</p>`).join('')}</blockquote>`);
        continue;
      }

      // Table
      if (
        trimmed.includes('|') &&
        i + 1 < lines.length &&
        /^\|?[\s:-]+\|[\s|:-]+\|?$/.test(lines[i + 1].trim())
      ) {
        const parseRow = (row) =>
          row
            .trim()
            .replace(/^\||\|$/g, '')
            .split('|')
            .map((cell) => cell.trim());

        const headers = parseRow(line);
        i += 2; // skip header & divider
        const rows = [];
        while (i < lines.length && lines[i].trim().includes('|') && !lines[i].trim().startsWith('\u0000CB')) {
          rows.push(parseRow(lines[i]));
          i++;
        }

        const thead = `<thead><tr>${headers.map((h) => `<th>${renderInline(h)}</th>`).join('')}</tr></thead>`;
        const tbody = `<tbody>${rows
          .map((r) => `<tr>${headers.map((_, col) => `<td>${renderInline(r[col] || '')}</td>`).join('')}</tr>`)
          .join('')}</tbody>`;
        html.push(`<div class="table-wrap"><table>${thead}${tbody}</table></div>`);
        continue;
      }

      // Unordered list
      if (/^\s*[-*+]\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*[-*+]\s+/, ''));
          i++;
        }
        html.push(`<ul>${items.map((item) => `<li>${renderInline(item)}</li>`).join('')}</ul>`);
        continue;
      }

      // Ordered list
      if (/^\s*\d+[.)]\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*\d+[.)]\s+/, ''));
          i++;
        }
        html.push(`<ol>${items.map((item) => `<li>${renderInline(item)}</li>`).join('')}</ol>`);
        continue;
      }

      // Paragraph (accumulate until blank or block starter)
      const paraLines = [];
      while (
        i < lines.length &&
        lines[i].trim() !== '' &&
        !/^(#{1,4})\s+/.test(lines[i]) &&
        !/^\s*[-*+]\s+/.test(lines[i]) &&
        !/^\s*\d+[.)]\s+/.test(lines[i]) &&
        !lines[i].trim().startsWith('>') &&
        !lines[i].trim().startsWith('\u0000CB') &&
        !/^([-*_])\1{2,}$/.test(lines[i].trim())
      ) {
        paraLines.push(lines[i]);
        i++;
      }
      html.push(`<p>${paraLines.map((pl) => renderInline(pl)).join('<br />')}</p>`);
    }

    return html.join('');
  }

  global.NexaMarkdown = {
    escapeHtml,
    render: renderMarkdown,
    highlightCode
  };
})(window);

