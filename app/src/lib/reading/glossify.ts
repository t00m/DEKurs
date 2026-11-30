/**
 * Make the known words in rendered German text tappable: every text node
 * inside an element with `data-gloss` is split into plain text and
 * `<button class="gloss" data-item="…">` elements (see gloss.ts for matching).
 */
import { segment, type FormIndex } from './gloss';

export function glossify(root: HTMLElement, index: FormIndex): number {
  let count = 0;
  for (const scope of root.querySelectorAll<HTMLElement>('[data-gloss]')) {
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) =>
        node.parentElement?.closest('button, a, code, .gloss, .speaker') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    });
    const nodes: Text[] = [];
    while (walker.nextNode()) nodes.push(walker.currentNode as Text);
    for (const node of nodes) {
      const parts = segment(node.data, index);
      if (!parts.some((p) => p.itemId)) continue;
      const frag = document.createDocumentFragment();
      for (const p of parts) {
        if (!p.itemId) {
          frag.append(p.text);
          continue;
        }
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'gloss';
        b.dataset.item = p.itemId;
        b.textContent = p.text;
        frag.append(b);
        count++;
      }
      node.replaceWith(frag);
    }
  }
  return count;
}
