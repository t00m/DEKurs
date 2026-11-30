<!-- Model sentence vs. the learner's words: matched, missing and extra words. -->
<script lang="ts">
  import { m } from '$lib/paraglide/messages.js';
  import type { Comparison } from '$lib/writing/compare';

  let { comparison, label }: { comparison: Comparison; label: string } = $props();
</script>

<div class="diff">
  <p>
    <span class="muted">{m.exercise_model_answer()}:</span>
    <span lang="de">
      {#each comparison.model as t, i (i)}<span class="w {t.mark}" title={t.mark === 'missing' ? m.diff_missing() : undefined}>{t.text}</span>{' '}{/each}
    </span>
  </p>
  <p>
    <span class="muted">{label}:</span>
    <span lang="de">
      {#each comparison.answer as t, i (i)}<span class="w {t.mark}" title={t.mark === 'extra' ? m.diff_extra() : undefined}>{t.text}</span>{' '}{/each}
      {#if !comparison.answer.length}<span class="muted">–</span>{/if}
    </span>
  </p>
  <p class="legend muted">
    <span class="w match">{m.diff_legend_match()}</span>
    <span class="w missing">{m.diff_missing()}</span>
    <span class="w extra">{m.diff_extra()}</span>
  </p>
</div>

<style>
  .diff p {
    margin: 0 0 var(--space-2);
    line-height: 1.8;
  }
  .w {
    padding: 1px 3px;
    border-radius: 4px;
  }
  .w.match {
    background: color-mix(in srgb, var(--ok) 18%, transparent);
  }
  .w.missing {
    text-decoration: underline wavy var(--warn);
    text-underline-offset: 0.25em;
    font-weight: 600;
  }
  .w.extra {
    text-decoration: line-through var(--danger);
    color: var(--text-muted);
  }
  .legend {
    font-size: 0.8rem;
    display: flex;
    gap: var(--space-3);
    flex-wrap: wrap;
  }
</style>
