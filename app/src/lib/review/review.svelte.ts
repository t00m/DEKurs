/**
 * Reactive learning progress for the UI: cached cards, course vocabulary from
 * the downloaded units, and answering cards.
 */
import { db } from '$lib/content/db';
import type { Item, UnitBundle } from '$lib/content/types';
import { app } from '$lib/state.svelte';
import { buildQueue, introducedToday, progressFor, type Progress, type Queue, type QueueEntry } from './queue';
import type { Grade, StoredCard } from './scheduler';
import { loadCards, rebuildCards, recordReview } from './store';

class ReviewState {
  cards = $state<Map<string, StoredCard>>(new Map());
  /** downloaded units in course order */
  units = $state<UnitBundle[]>([]);
  loaded = $state(false);

  /** Reload cards and downloaded units (call when entering a review screen). */
  async load(): Promise<void> {
    const [cards, stored] = await Promise.all([loadCards(db()), db().units.toArray()]);
    const order = app.manifest?.units.map((u) => u.id) ?? [];
    const rank = (id: string) => {
      const i = order.indexOf(id);
      return i === -1 ? order.length : i;
    };
    this.units = stored.map((s) => s.bundle).sort((a, b) => rank(a.unit.id) - rank(b.unit.id) || a.unit.id.localeCompare(b.unit.id));
    this.cards = cards;
    this.loaded = true;
  }

  /** Vocabulary in course order (lesson order), optionally of one unit. */
  items(unitId?: string): Item[] {
    const out: Item[] = [];
    for (const b of this.units) {
      if (unitId && b.unit.id !== unitId) continue;
      for (const lesson of b.unit.lessons) for (const id of lesson.items) if (b.items[id]) out.push(b.items[id]);
    }
    return out;
  }

  newRemaining(now: number): number {
    return Math.max(0, app.settings.newPerDay - introducedToday(this.cards.values(), now));
  }

  queue(now: number, unitId?: string): Queue {
    return buildQueue({
      items: this.items(unitId),
      cards: this.cards,
      now,
      newRemaining: this.newRemaining(now),
      helper: app.settings.helperLocale
    });
  }

  progress(unitId?: string): Progress {
    return progressFor(this.items(unitId), this.cards, app.settings.helperLocale);
  }

  async answer(entry: QueueEntry, grade: Grade, now: number): Promise<StoredCard> {
    const card = await recordReview(db(), this.cards.get(entry.id), entry.id, grade, now, {
      retention: app.settings.retention
    });
    this.cards = new Map(this.cards).set(card.id, card);
    return card;
  }

  /** Recompute all cards from the log, e.g. after changing the target retention. */
  async rebuild(): Promise<void> {
    await rebuildCards(db(), { retention: app.settings.retention });
    this.cards = await loadCards(db());
  }
}

export const review = new ReviewState();
