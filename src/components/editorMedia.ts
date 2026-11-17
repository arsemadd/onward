import { mergeAttributes, Node } from "@tiptap/react";

/** Uploaded video or audio file, rendered with native player controls. */
export const Media = Node.create({
  name: "media",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return { src: { default: null }, kind: { default: "video" } };
  },
  parseHTML() {
    return [
      { tag: "video[src]", getAttrs: (el) => ({ src: (el as HTMLElement).getAttribute("src"), kind: "video" }) },
      { tag: "audio[src]", getAttrs: (el) => ({ src: (el as HTMLElement).getAttribute("src"), kind: "audio" }) },
    ];
  },
  renderHTML({ HTMLAttributes }) {
    const { kind, ...rest } = HTMLAttributes as { kind: string; src: string };
    return [kind === "audio" ? "audio" : "video", mergeAttributes(rest, { controls: "true", preload: "metadata" })];
  },
});

/** YouTube / Vimeo player. Only privacy-friendly embed hosts are accepted. */
export const Embed = Node.create({
  name: "embed",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return { src: { default: null } };
  },
  parseHTML() {
    return [{ tag: "iframe[src]", getAttrs: (el) => (isEmbedSrc((el as HTMLElement).getAttribute("src") ?? "") ? { src: (el as HTMLElement).getAttribute("src") } : false) }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["iframe", mergeAttributes(HTMLAttributes, { allowfullscreen: "true", frameborder: "0", allow: "encrypted-media; picture-in-picture; fullscreen", loading: "lazy" })];
  },
});

export const EMBED_SRC = /^https:\/\/(www\.youtube-nocookie\.com\/embed\/[\w-]{6,}|player\.vimeo\.com\/video\/\d+)(\?[\w=&.-]*)?$/;
export const isEmbedSrc = (src: string) => EMBED_SRC.test(src);

/** Turns a YouTube / Vimeo page link into an embeddable player URL. */
export function toEmbedSrc(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www\.|m\.)/, "");
  let id: string | null = null;
  if (host === "youtu.be") id = u.pathname.slice(1);
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    id = u.searchParams.get("v") ?? u.pathname.match(/^\/(embed|shorts|live)\/([\w-]+)/)?.[2] ?? null;
  }
  if (id && /^[\w-]{6,}$/.test(id)) {
    const t = u.searchParams.get("t")?.replace(/s$/, "");
    return `https://www.youtube-nocookie.com/embed/${id}${t && /^\d+$/.test(t) ? `?start=${t}` : ""}`;
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const vid = u.pathname.match(/(\d{5,})/)?.[1];
    if (vid) return `https://player.vimeo.com/video/${vid}`;
  }
  return null;
}
