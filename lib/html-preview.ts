const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  "#39": "'",
  nbsp: " ",
};

/** Control characters, which notes never contain */
const HEADING_END = "\u0001";
const BLOCK_END = "\u0002";

/**
 * The text of some rich text notes, for a short preview. Headings end with a
 * colon and other blocks with a full stop, so they don't run together. Show
 * the result as text, never as HTML.
 */
export function getPreview(html: string | null, maxLength = 280): string {
  const text = (html ?? "")
    .replace(/<\/h[1-6]>/g, HEADING_END)
    .replace(/<\/(p|li|blockquote)>/g, BLOCK_END)
    .replace(/<[^>]*>/g, " ")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, name: string) => ENTITIES[name])
    .replace(/\s+/g, " ")
    .replace(/ ([.,;:!?])/g, "$1")
    .replace(/^[\s\u0001\u0002]+|[\s\u0001\u0002]+$/g, "")
    .replace(
      /([.,;:!?]["')]*)?\s*([\u0001\u0002])[\s\u0001\u0002]*/g,
      (_, ending: string | undefined, mark: string) =>
        `${ending ?? (mark === HEADING_END ? ":" : ".")} `,
    );
  return text.length > maxLength
    ? `${text.slice(0, maxLength).trimEnd()}…`
    : text;
}
