const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Course notes were plain text before the rich editor; wrap old text in paragraphs. */
export function toHtml(notes: string): string {
  if (!notes.trim()) return "";
  if (/^\s*<(p|h[1-6]|ul|ol|blockquote|pre|img|div)[\s>]/i.test(notes)) return notes;
  return notes
    .split(/\n{2,}/)
    .map((para) => `<p>${escape(para).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

/** Plain-text version for previews and search. */
export function htmlToText(html: string): string {
  return html
    .replace(/<img[^>]*>/gi, " [image] ")
    .replace(/<\/(p|h[1-6]|li|blockquote|pre)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const ALLOWED = new Set(["P", "BR", "H2", "H3", "STRONG", "B", "EM", "I", "U", "S", "MARK", "A", "UL", "OL", "LI", "BLOCKQUOTE", "PRE", "CODE", "HR", "IMG", "LABEL", "INPUT", "DIV", "SPAN"]);
const ATTRS: Record<string, string[]> = { A: ["href"], IMG: ["src", "alt"], MARK: ["data-color", "style"], UL: ["data-type"], LI: ["data-type", "data-checked"], INPUT: ["type", "checked"] };

/** Keeps only the formatting the editor produces before rendering stored HTML. Browser-only. */
export function sanitizeHtml(html: string): string {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const walk = (el: Element) => {
    for (const child of [...el.children]) {
      if (!ALLOWED.has(child.tagName)) {
        child.remove();
        continue;
      }
      for (const attr of [...child.attributes]) {
        const ok = ATTRS[child.tagName]?.includes(attr.name);
        const badUrl = (attr.name === "href" || attr.name === "src") && !/^(https?:|\/api\/uploads\/|mailto:)/i.test(attr.value.trim());
        const badStyle = attr.name === "style" && !/^background-color:\s*#[0-9a-f]{3,8};?\s*(color:\s*inherit;?)?$/i.test(attr.value.trim());
        if (!ok || badUrl || badStyle) child.removeAttribute(attr.name);
      }
      if (child.tagName === "A") {
        child.setAttribute("target", "_blank");
        child.setAttribute("rel", "noreferrer");
      }
      if (child.tagName === "INPUT") child.setAttribute("disabled", "");
      walk(child);
    }
  };
  walk(doc.body);
  return doc.body.innerHTML;
}

export function isEmptyHtml(html: string): boolean {
  return !/<img/i.test(html) && htmlToText(html).length === 0;
}
