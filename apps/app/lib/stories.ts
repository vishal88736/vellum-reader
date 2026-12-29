import type { DocumentSummary } from "@akshara/schema";
import { colors } from "@akshara/tokens";
import stories from "../../api/services/stories.json";

export { stories };
export const storyDocuments = stories.map(({ id, title, paragraphs }): DocumentSummary => ({
  id,
  title,
  author: "Akshara Stories",
  source_type: "epub",
  detected_language: "en",
  total_pages: 1,
  status: "ready",
  stage: "ready",
  cover_color: colors.forest,
  created_at: "2026-12-29T00:00:00Z",
  progress: 0,
  current_chapter: 0,
  current_page: 1,
  total_chapters: 1,
  total_blocks: paragraphs.length,
}));
export const storyBlocks = Object.fromEntries(
  stories.map(({ id, paragraphs }) => [
    id,
    paragraphs.map((text, index) => ({
      block_id: `ch01_p${String(index + 1).padStart(3, "0")}`,
      chapter_index: 0,
      page_number: 1,
      type: "paragraph",
      text,
      bbox: null,
      figure_url: null,
      citation_refs: [],
    })),
  ]),
);
