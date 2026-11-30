<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { resolve } from '$app/paths';
  import { m } from '#lib/paraglide/messages.js';
  import { getLocale } from '#lib/paraglide/runtime.js';
  import { db } from '#lib/content/db';
  import { app } from '#lib/state.svelte';
  import { review } from '#lib/review/review.svelte';
  import { dayStart, forecast, nextCard } from '#lib/review/queue';
  import { nextDrill } from '#lib/drills/drills';
  import { GRADES, previewDue, Rating, type Grade } from '#lib/review/scheduler';
  import { reviewsSince } from '#lib/review/store';
  import { formatInterval, formatWhen } from '#lib/review/format';
  import Flashcard from '#lib/components/Flashcard.svelte';

  const unitId = $derived(page.url.searchParams.get('unit') ?? undefined);
  const unitTitle = $derived(review.units.find((u) => u.unit.id === unitId)?.unit.title.de ?? unitId);

  let now = $state(Date.now());
  let mode = $state<'start' | 'session' | 'done'>('start');
  let revealed = $state(false);
  let busy = $state(false);
  let answered = $state(0);
  let today = $state(0);

  const queue = $derived(review.loaded ? review.queue(now, unitId) : null);
  const drills = $derived(review.loaded ? review.drillQueue(now, unitId) : null);
  const drillsHref = $derived(`${resolve('/review/drills')}${unitId ? `?unit=${encodeURIComponent(unitId)}` : ''}`);
  const current = $derived(queue ? nextCard(queue) : undefined);
  const preview = $derived(current ? previewDue(current.card, now, { retention: app.settings.retention }) : null);
  const progress = $derived(review.loaded ? review.progress(unitId) : null);
  const days = $derived(review.loaded ? forecast(review.cards.values(), now, 7) : []);
  const maxDay = $derived(Math.max(1, ...days));

  const gradeLabel: Record<Grade, () => string> = {
    [Rating.Again]: m.grade_again,
    [Rating.Hard]: m.grade_hard,
    [Rating.Good]: m.grade_good,
    [Rating.Easy]: m.grade_easy
  };

  async function refreshToday() {
    today = await reviewsSince(db(), dayStart(Date.now()));
  }

  onMount(() => {
    void review.load().then(refreshToday);
    // keep "due" counts current while the start screen is open
    const timer = setInterval(() => {
      if (mode !== 'session') now = Date.now();
    }, 30_000);
    return () => clearInterval(timer);
  });

  function start() {
    now = Date.now();
    answered = 0;
    revealed = false;
    mode = nextCard(review.queue(now, unitId)) ? 'session' : 'done';
  }

  async function rate(grade: Grade) {
    if (!current || !revealed || busy) return;
    busy = true;
    try {
      await review.answer(current.id, grade, Date.now());
      answered++;
      now = Date.now();
      revealed = false;
      if (!nextCard(review.queue(now, unitId))) mode = 'done';
    } finally {
      busy = false;
    }
    void refreshToday();
  }

  function onkeydown(event: KeyboardEvent) {
    if (mode !== 'session' || event.target instanceof HTMLInputElement) return;
    if (!revealed && (event.key === ' ' || event.key === 'Enter')) {
      event.preventDefault();
      revealed = true;
    } else if (revealed && ['1', '2', '3', '4'].includes(event.key)) {
      event.preventDefault();
      void rate(GRADES[Number(event.key) - 1]);
    }
  }

  function weekday(i: number): string {
    if (i === 0) return m.review_today_label();
    const d = new Date(dayStart(now) + i * 86_400_000 + 12 * 3_600_000);
    return new Intl.DateTimeFormat(getLocale(), { weekday: 'short' }).format(d);
  }
</script>

<svelte:window {onkeydown} />
<svelte:head><title>{m.review_title()} – DEKurs</title></svelte:head>

{#if mode === 'session' && current && queue}
  <div class="session">
    <p class="top">
      <span class="muted small">{m.review_remaining({ due: queue.due.length, fresh: queue.fresh.length })}</span>
      <button class="small" onclick={() => (mode = 'done')}>{m.review_end()}</button>
    </p>

    {#key current.id}
      <Flashcard entry={current} {revealed} />
    {/key}

    {#if !revealed}
      <button class="primary wide" onclick={() => (revealed = true)}>{m.card_show()}</button>
    {:else if preview}
      <p class="muted small center">{m.grade_question()}</p>
      <div class="grades">
        {#each GRADES as grade, i (grade)}
          <button class="grade g{grade}" disabled={busy} onclick={() => rate(grade)}>
            <span>{gradeLabel[grade]()}</span>
            <small>{formatInterval(preview[grade] - now, getLocale())}</small>
            <kbd class="key">{i + 1}</kbd>
          </button>
        {/each}
      </div>
    {/if}
    <p class="muted small center keys">{m.review_keys()}</p>
  </div>
{:else}
  <h1>{m.review_title()}</h1>
  <p class="muted">
    {#if unitId}
      {m.review_scope_unit({ unit: unitTitle ?? '' })} · <a href={resolve('/review')}>{m.review_show_all()}</a>
    {:else}
      {m.review_scope_all()}
    {/if}
  </p>

  {#if mode === 'done'}
    <section class="card done" role="status">
      <h2>{m.review_done_title()}</h2>
      <p>{m.review_done({ count: answered })}</p>
    </section>
  {/if}

  {#if !review.loaded}
    <p class="muted">{m.loading()}</p>
  {:else if review.units.length === 0}
    <div class="notice">
      <p>{m.review_no_units()}</p>
      <a class="button" href={resolve('/')}>{m.nav_course()}</a>
    </div>
  {:else if queue}
    <section class="card start">
      <h2>{m.flashcards_title()}</h2>
      <p class="counts">
        <strong>{m.review_due({ count: queue.due.length })}</strong>
        <span>{m.review_new({ count: queue.fresh.length })}</span>
      </p>
      {#if current}
        <button class="primary wide" onclick={start}>{mode === 'done' ? m.review_continue() : m.review_start()}</button>
      {:else}
        <p>{m.review_nothing()}</p>
        {#if review.newRemaining(now) === 0}<p class="muted small">{m.review_new_limit()}</p>{/if}
        {#if queue.nextDue}<p class="muted small">{m.review_next_due({ when: formatWhen(queue.nextDue, now, getLocale()) })}</p>{/if}
      {/if}
    </section>

    {#if drills}
      <section class="card start">
        <h2>{m.drills_title()}</h2>
        <p class="counts">
          <strong>{m.drills_due({ count: drills.due.length })}</strong>
          <span>{m.drills_new({ count: drills.fresh.length })}</span>
        </p>
        {#if nextDrill(drills)}
          <a class="button primary wide" href={drillsHref}>{m.review_start()}</a>
        {:else}
          <p>{m.drills_nothing()}</p>
          {#if review.newDrillsRemaining(now) === 0}<p class="muted small">{m.drills_new_limit()}</p>{/if}
          {#if drills.nextDue}<p class="muted small">{m.review_next_due({ when: formatWhen(drills.nextDue, now, getLocale()) })}</p>{/if}
        {/if}
      </section>
    {/if}

    <section class="card stats">
      {#if progress}<p>{m.review_learned({ learned: progress.learned, total: progress.total, started: progress.started })}</p>{/if}
      <p class="muted small">{m.review_today({ count: today })}</p>
      <h2>{m.review_forecast()}</h2>
      <ol class="forecast">
        {#each days as count, i (i)}
          <li>
            <span class="day">{weekday(i)}</span>
            <span class="bar" style="--w: {(count / maxDay) * 100}%"></span>
            <span class="n">{count}</span>
          </li>
        {/each}
      </ol>
    </section>
  {/if}
{/if}

<style>
  .session {
    display: grid;
    gap: var(--space-3);
    margin-top: var(--space-3);
  }
  .top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin: 0;
  }
  .small {
    font-size: 0.9rem;
  }
  button.small {
    min-height: 2rem;
    padding: var(--space-1) var(--space-3);
  }
  .center {
    text-align: center;
    margin: 0;
  }
  .wide {
    width: 100%;
    justify-content: center;
    min-height: 3rem;
  }
  .grades {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: var(--space-2);
  }
  .grade {
    position: relative;
    flex-direction: column;
    gap: 0;
    padding: var(--space-2) var(--space-1);
    min-height: 3.6rem;
    justify-content: center;
    border-top-width: 4px;
  }
  .grade small {
    color: var(--text-muted);
    font-size: 0.8rem;
  }
  .g1 { border-top-color: var(--danger); }
  .g2 { border-top-color: var(--warn); }
  .g3 { border-top-color: var(--ok); }
  .g4 { border-top-color: var(--focus); }
  .key {
    position: absolute;
    top: 2px;
    right: 4px;
    font-size: 0.65rem;
    color: var(--text-muted);
  }
  .keys {
    font-size: 0.8rem;
  }
  @media (hover: none) {
    .key,
    .keys {
      display: none;
    }
  }
  .start,
  .stats,
  .done {
    margin: var(--space-4) 0;
  }
  .done h2,
  .start h2 {
    margin-top: 0;
    font-size: 1.05rem;
  }
  .counts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2) var(--space-4);
    font-size: 1.1rem;
    margin-top: 0;
  }
  .stats h2 {
    font-size: 1rem;
  }
  .forecast {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: var(--space-1);
  }
  .forecast li {
    display: grid;
    grid-template-columns: 4rem 1fr 2.5rem;
    align-items: center;
    gap: var(--space-2);
    font-size: 0.9rem;
  }
  .bar {
    height: 0.7rem;
    border-radius: 999px;
    background: linear-gradient(to right, var(--accent) var(--w), var(--surface-2) var(--w));
  }
  .n {
    text-align: right;
    color: var(--text-muted);
  }
</style>
