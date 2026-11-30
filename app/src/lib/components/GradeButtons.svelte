<!-- Self-grading: Again / Hard / Good / Easy with the next interval; optional suggestion. -->
<script lang="ts">
  import { m } from '$lib/paraglide/messages.js';
  import { getLocale } from '$lib/paraglide/runtime.js';
  import { GRADES, previewDue, Rating, type Grade, type StoredCard } from '$lib/review/scheduler';
  import { formatInterval } from '$lib/review/format';
  import { app } from '$lib/state.svelte';

  let { card, onresult, suggested }: { card: StoredCard | undefined; onresult: (g: Grade) => void; suggested?: Grade } =
    $props();

  const now = Date.now();
  const preview = $derived(previewDue(card, now, { retention: app.settings.retention }));
  const label: Record<Grade, () => string> = {
    [Rating.Again]: m.grade_again,
    [Rating.Hard]: m.grade_hard,
    [Rating.Good]: m.grade_good,
    [Rating.Easy]: m.grade_easy
  };
</script>

<p class="muted small">{m.grade_question()}</p>
<div class="grades">
  {#each GRADES as grade (grade)}
    <button class="grade g{grade}" class:suggested={grade === suggested} onclick={() => onresult(grade)}>
      <span>{label[grade]()}</span>
      <small>{formatInterval(preview[grade] - now, getLocale())}</small>
      {#if grade === suggested}<small class="sugg">{m.grade_suggested()}</small>{/if}
    </button>
  {/each}
</div>

<style>
  .small {
    font-size: 0.9rem;
    margin: 0 0 var(--space-2);
  }
  .grades {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: var(--space-2);
  }
  .grade {
    flex-direction: column;
    gap: 0;
    padding: var(--space-2) var(--space-1);
    justify-content: center;
    border-top-width: 4px;
  }
  .grade small {
    color: var(--text-muted);
    font-size: 0.8rem;
  }
  .grade.suggested {
    outline: 2px solid var(--focus);
    outline-offset: 1px;
  }
  .grade small.sugg {
    color: var(--focus);
    font-size: 0.7rem;
  }
  .g1 { border-top-color: var(--danger); }
  .g2 { border-top-color: var(--warn); }
  .g3 { border-top-color: var(--ok); }
  .g4 { border-top-color: var(--focus); }
</style>
