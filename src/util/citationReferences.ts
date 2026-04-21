/**
 * Extracts citation number -> { url, title } from a search_medical_facts tool result JSON.
 * The tool returns { response: {...}, reference: { "1": { source_article: { url, title } }, ... } }.
 */
export function extractCitationReferencesFromToolResult(
  content: string
): Record<number, { url: string; title?: string }> | undefined {
  if (!content || typeof content !== "string") return undefined;
  try {
    const parsed = JSON.parse(content);
    const ref = parsed?.reference;
    if (!ref || typeof ref !== "object") return undefined;

    const citationRefs = Object.fromEntries(
      Object.entries(ref)
        .filter(
          ([k, v]) =>
            !Number.isNaN(Number(k)) &&
            v != null &&
            typeof v === "object" &&
            (v as { source_article?: { url?: string } })?.source_article?.url
        )
        .map(([k, v]) => {
          const sa = (v as { source_article: { url: string; title?: string } })
            .source_article;
          return [Number(k), { url: sa.url, title: sa.title }] as const;
        })
    );

    return Object.keys(citationRefs).length > 0 ? citationRefs : undefined;
  } catch {
    return undefined;
  }
}
