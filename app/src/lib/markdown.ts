import { Marked } from 'marked';
import DOMPurify from 'dompurify';

const marked = new Marked({ gfm: true, breaks: true, async: false });

/**
 * Markdown → sanitised HTML. Content comes from our own repository, but it is
 * fetched over the network, so it is sanitised before it reaches the page.
 */
export function renderMarkdown(source: string): string {
  return DOMPurify.sanitize(marked.parse(source) as string);
}

/** Inline Markdown (no surrounding <p>), for short notes. */
export function renderInline(source: string): string {
  return DOMPurify.sanitize(marked.parseInline(source) as string);
}
