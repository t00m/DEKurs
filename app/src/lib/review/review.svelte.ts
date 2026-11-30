/**
 * Reactive learning progress for the UI: cached cards, course vocabulary from
 * the downloaded units, and answering cards.
 */
import { db } from '#lib/content/db';
import type { Item, UnitBundle } from '#lib/content/types';
import { app } from '#lib/state.svelte';
import { buildDrillQueue, type DrillQueue } from '#lib/drills/drills';
import { speech } from '#lib/reading/speech.svelte';
import { platform } from '#lib/platform';
import { buildQueue, introducedToday, progressFor, type Progress, type Queue } from './queue';
import { isFlashcard, type Grade, type StoredCard } from './scheduler';
import { loadCards, rebuildCards, recordReview } from './store';

class ReviewState {
  cards = $state<Map<string, StoredCard>>(new Map());
  /** downloaded units in course order */
  units = $state<UnitBundle[]>([]);
  loaded = $state(false);
  /** called after every recorded answer (the sync schedules itself here) */
  onAnswer: (() => void) | undefined;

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

  /** Items of each lesson in course order, optionally of one unit. */
  lessons(unitId?: string): Item[][] {
    const out: Item[][] = [];
    for (const b of this.units) {
      if (unitId && b.unit.id !== unitId) continue;
      for (const lesson of b.unit.lessons) out.push(lesson.items.map((id) => b.items[id]).filter(Boolean));
    }
    return out;
  }

  newDrillsRemaining(now: number): number {
    const drillsToday = introducedToday(this.cards.values(), now, (c) => !isFlashcard(c.direction));
    return Math.max(0, app.settings.newDrillsPerDay - drillsToday);
  }

  drillQueue(now: number, unitId?: string): DrillQueue {
    return buildDrillQueue(this.lessons(unitId), this.cards, now, this.newDrillsRemaining(now), {
      speech: speech.available,
      microphone: platform.supportsRecording
    });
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

  /** Record an answer to a flashcard or drill (card id `<item id>::<kind>`). */
  async answer(id: string, grade: Grade, now: number): Promise<StoredCard> {
    const card = await recordReview(db(), this.cards.get(id), id, grade, now, {
      retention: app.settings.retention
    });
    this.cards = new Map(this.cards).set(card.id, card);
    this.onAnswer?.();
    return card;
  }

  /** Recompute all cards from the log, e.g. after changing the target retention. */
  async rebuild(): Promise<void> {
    await rebuildCards(db(), { retention: app.settings.retention });
    this.cards = await loadCards(db());
  }
}

export const review = new ReviewState();
