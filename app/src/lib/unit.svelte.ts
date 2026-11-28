import { db } from '$lib/content/db';
import { storedUnit } from '$lib/content/sync';
import type { Item, ItemType, UnitBundle } from '$lib/content/types';
import { app } from '$lib/state.svelte';

/** Reactive access to a downloaded unit; reloads when the unit is downloaded/updated/removed. */
export function useUnit(getId: () => string) {
  let bundle = $state<UnitBundle | undefined>(undefined);
  let loaded = $state(false);

  $effect(() => {
    const id = getId();
    // re-run when the stored state of this unit changes
    void app.statuses[id];
    let cancelled = false;
    storedUnit(db(), id).then((b) => {
      if (cancelled) return;
      bundle = b;
      loaded = true;
    });
    return () => {
      cancelled = true;
    };
  });

  return {
    get bundle() {
      return bundle;
    },
    get loaded() {
      return loaded;
    }
  };
}

export type Section = 'vocabulary' | 'grammar' | 'texts' | 'media' | 'exercises';

const SECTION_OF: Record<ItemType, Section> = {
  noun: 'vocabulary',
  verb: 'vocabulary',
  word: 'vocabulary',
  grammar: 'grammar',
  text: 'texts',
  media: 'media',
  exercise: 'exercises'
};

export const SECTION_ORDER: Section[] = ['vocabulary', 'grammar', 'texts', 'media', 'exercises'];

/** Group a lesson's items by section, keeping the author's order inside each. */
export function groupItems(ids: string[], items: Record<string, Item>): [Section, Item[]][] {
  const groups = new Map<Section, Item[]>();
  for (const id of ids) {
    const item = items[id];
    if (!item) continue;
    const section = SECTION_OF[item.type];
    groups.set(section, [...(groups.get(section) ?? []), item]);
  }
  return SECTION_ORDER.filter((s) => groups.has(s)).map((s) => [s, groups.get(s)!]);
}
