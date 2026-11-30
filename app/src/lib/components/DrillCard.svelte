<!--
  One grammar drill. Typed answers are checked German-aware (lib/drills/check.ts);
  the result is reported with `onresult(grade)` when the learner continues.
-->
<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { m } from '$lib/paraglide/messages.js';
  import type { Exercise, Noun, Verb } from '$lib/content/types';
  import { check, combine, gradeFor, type CheckResult, type Verdict } from '$lib/drills/check';
  import {
    clozeParts,
    declensionAsk,
    dictationText,
    orderSentence,
    orderTask,
    perfekt,
    presentPerson,
    type DrillEntry
  } from '$lib/drills/drills';
  import { Rating, type Grade } from '$lib/review/scheduler';
  import { app } from '$lib/state.svelte';
  import Tr from './Tr.svelte';
  import GradeButtons from './GradeButtons.svelte';
  import SpeakPractice from './SpeakPractice.svelte';
  import WordDiff from './WordDiff.svelte';
  import { compareWords, suggestedRating } from '$lib/writing/compare';
  import { speech } from '$lib/reading/speech.svelte';

  let { entry, onresult }: { entry: DrillEntry; onresult: (grade: Grade) => void } = $props();

  const item = $derived(entry.item);
  const noun = $derived(item as Noun);
  const verb = $derived(item as Verb);
  const exercise = $derived(item as Exercise);

  // ---- task data: fixed for this card (the session remounts the component per card) ----
  const task = untrack(() => entry);
  const person = presentPerson(task);
  const decl = task.kind === 'declension' ? declensionAsk(task) : undefined;
  const order = task.kind === 'order' ? orderTask(task) : undefined;
  const parts = task.kind === 'exercise' && (task.item as Exercise).kind === 'cloze' ? clozeParts(task.item as Exercise) : [];
  const gapCount = parts.filter((p) => p.answers).length;
  const dictation = task.kind === 'dictation' ? orderSentence(task.item) : undefined;
  const speakSentence = task.kind === 'speak' ? orderSentence(task.item) : undefined;
  // translation of the example sentence used for the word-order drill
  const orderExample = (() => {
    const i = task.item;
    const sentence = orderSentence(i);
    return i.type === 'noun' || i.type === 'verb' || i.type === 'word' ? i.examples.find((e) => e.de.trim() === sentence) : undefined;
  })();

  // ---- answer state ----
  let typed = $state('');
  let gaps = $state<string[]>(Array(gapCount).fill(''));
  let picked = $state<string | null>(null);
  let placed = $state<number[]>([]); // indices into order.tiles
  let free = $state('');
  let results = $state<CheckResult[] | null>(null);
  let verdict = $state<Verdict | null>(null);
  let revealedFree = $state(false);

  let form = $state<HTMLFormElement>();
  let continueButton = $state<HTMLButtonElement>();

  // Move focus to "Continue" as soon as feedback is shown, so Enter/Space go on
  // (after choosing an option the clicked button is disabled and focus is lost).
  $effect(() => {
    if (verdict && continueButton) continueButton.focus();
  });
  let active: HTMLInputElement | HTMLTextAreaElement | null = null;

  const typedAnswer = $derived(
    entry.kind === 'plural'
      ? [noun.plural ?? '']
      : entry.kind === 'declension'
        ? [decl?.answer ?? '']
        : entry.kind === 'present'
          ? [verb.present?.[person[0]] ?? '']
          : entry.kind === 'perfekt'
            ? [perfekt(verb)]
            : []
  );
  const choiceOptions = $derived(
    entry.kind === 'article' ? ['der', 'die', 'das'] : exercise.kind === 'choice' ? exercise.options : []
  );
  const choiceAnswer = $derived(
    entry.kind === 'article' ? noun.article : exercise.kind === 'choice' ? exercise.options[exercise.answer ?? 0] : ''
  );
  const mode = $derived(
    entry.kind === 'article' || (entry.kind === 'exercise' && exercise.kind === 'choice')
      ? 'choice'
      : entry.kind === 'order'
        ? 'order'
        : entry.kind === 'dictation'
          ? 'dictation'
          : entry.kind === 'speak'
            ? 'speak'
          : entry.kind === 'exercise' && exercise.kind === 'free_text'
            ? 'free'
            : entry.kind === 'exercise'
              ? 'cloze'
              : 'typed'
  );
  const hint = $derived(
    {
      article: m.drill_article,
      plural: m.drill_plural,
      declension: m.drill_declension,
      present: m.drill_present,
      perfekt: m.drill_perfekt,
      order: m.drill_order,
      dictation: m.drill_dictation,
      speak: m.drill_speak,
      exercise: mode === 'cloze' ? m.drill_cloze : mode === 'choice' ? m.drill_choice : m.drill_free
    }[entry.kind]()
  );
  const caseLabel = $derived(
    decl
      ? `${{ nom: m.case_nom, akk: m.case_akk, dat: m.case_dat, gen: m.case_gen }[decl.kase]()} · ${decl.number === 'sg' ? m.number_sg() : m.number_pl()}`
      : ''
  );

  onMount(async () => {
    await tick();
    if (dictation) void speech.say(dictation);
    form?.querySelector<HTMLInputElement | HTMLTextAreaElement>('input, textarea')?.focus();
  });

  function onfocusin(e: FocusEvent) {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) active = e.target;
  }

  function insert(char: string) {
    const el = active ?? form?.querySelector<HTMLInputElement | HTMLTextAreaElement>('input, textarea');
    if (!el || results) return;
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    el.setRangeText(char, start, end, 'end');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.focus();
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (results || revealedFree) return;
    if (mode === 'typed') {
      results = [check(typed, typedAnswer)];
    } else if (mode === 'cloze') {
      let g = 0;
      results = parts.filter((p) => p.answers).map((p) => check(gaps[g++], p.answers!));
    } else if (mode === 'order' && order) {
      const given = placed.map((i) => order.tiles[i]).join(' ');
      results = [check(given, [order.solution.join(' ')])];
      // word order: capitalisation hints are part of the task, so "almost" counts as wrong
      if (results[0].verdict === 'almost') results = [{ ...results[0], verdict: 'wrong' }];
    } else if (mode === 'dictation' && dictation) {
      results = [{ ...check(dictationText(typed), [dictationText(dictation)]), expected: dictation }];
    } else if (mode === 'free') {
      revealedFree = true;
      return;
    }
    verdict = combine(results ?? []);
  }

  function choose(option: string) {
    if (results) return;
    picked = option;
    results = [{ verdict: option === choiceAnswer ? 'correct' : 'wrong', expected: choiceAnswer }];
    verdict = results[0].verdict;
  }

  function place(i: number) {
    if (!results && !placed.includes(i)) placed = [...placed, i];
  }
  function unplace(pos: number) {
    if (!results) placed = placed.filter((_, k) => k !== pos);
  }

  const reasonText = $derived(
    results?.find((r) => r.verdict === 'almost')?.reason === 'case'
      ? m.drill_reason_case()
      : results?.find((r) => r.verdict === 'almost')?.reason === 'umlaut'
        ? m.drill_reason_umlaut()
        : results?.find((r) => r.verdict === 'almost')?.reason === 'eszett'
          ? m.drill_reason_eszett()
          : ''
  );
  const solutionText = $derived(
    mode === 'order' && order
      ? order.solution.join(' ') + order.end
      : mode === 'dictation'
        ? (dictation ?? '')
      : mode === 'cloze'
        ? parts.map((p) => (p.answers ? p.answers[0] : p.text)).join('')
        : mode === 'choice'
          ? choiceAnswer
          : typedAnswer[0]
  );
</script>

<article class="card drill" data-card={entry.id}>
  <p class="hint muted">
    {hint}
    {#if !entry.card}<span class="badge new">{m.card_new()}</span>{/if}
  </p>

  <form bind:this={form} onsubmit={submit} {onfocusin} autocomplete="off">
    <!-- ---------------- prompt ---------------- -->
    {#if entry.kind === 'article'}
      <p class="big" lang="de">{noun.lemma}</p>
      <Tr texts={noun.translations} block />
    {:else if entry.kind === 'plural'}
      <p class="big"><span lang="de"><span class="art-{noun.article}">{noun.article}</span> {noun.lemma}</span></p>
      <Tr texts={noun.translations} block />
      <p class="line" lang="de"><span class="art-die">die</span> <input bind:value={typed} disabled={!!results} {...inputAttrs} aria-label={m.drill_your_answer()} /></p>
    {:else if entry.kind === 'declension' && decl}
      <p class="big"><span lang="de"><span class="art-{noun.article}">{noun.article}</span> {noun.lemma}</span></p>
      <p><span class="badge">{caseLabel}</span></p>
      <p class="line" lang="de"><input bind:value={typed} disabled={!!results} {...inputAttrs} aria-label={m.drill_your_answer()} /></p>
    {:else if entry.kind === 'present' || entry.kind === 'perfekt'}
      <p class="big" lang="de">{verb.infinitive}</p>
      <Tr texts={verb.translations} block />
      <p class="line" lang="de">
        {entry.kind === 'present' ? person[1] : 'er/sie/es'}
        <input bind:value={typed} disabled={!!results} {...inputAttrs} aria-label={m.drill_your_answer()} />
      </p>
    {:else if entry.kind === 'order' && order}
      <Tr texts={orderExample} block />
      <p class="built" lang="de" aria-live="polite">
        {#each placed as tileIndex, pos (pos)}
          <button type="button" class="tile placed" onclick={() => unplace(pos)} disabled={!!results}>{order.tiles[tileIndex]}</button>
        {/each}
        {#if placed.length === order.tiles.length}<span>{order.end}</span>{/if}
      </p>
      <p class="tiles" lang="de">
        {#each order.tiles as tile, i (i)}
          <button type="button" class="tile" onclick={() => place(i)} disabled={placed.includes(i) || !!results}>{tile}</button>
        {/each}
      </p>
      {#if placed.length && !results}
        <button type="button" class="small" onclick={() => (placed = [])}>{m.drill_reset()}</button>
      {/if}
    {:else if mode === 'dictation' && dictation}
      <p class="play">
        <button type="button" class="primary" onclick={() => speech.say(dictation)}>▶ {m.drill_play()}</button>
        <button type="button" onclick={() => speech.say(dictation, 0.6)}>🐢 {m.drill_play_slow()}</button>
      </p>
      <textarea
        bind:value={typed}
        rows="2"
        lang="de"
        {...inputAttrs}
        aria-label={m.drill_your_answer()}
        disabled={!!results}
        onkeydown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            form?.requestSubmit();
          }
        }}
      ></textarea>
      {#if results}<Tr texts={orderExample} block />{/if}
    {:else if mode === 'speak' && speakSentence}
      <SpeakPractice sentence={speakSentence} example={orderExample} card={entry.card} {onresult} />
    {:else if mode === 'cloze'}
      <p class="sentence" lang="de">
        {#each parts as part, i (i)}
          {#if part.answers}
            {@const g = parts.slice(0, i).filter((p) => p.answers).length}
            <input class="gap" bind:value={gaps[g]} disabled={!!results} {...inputAttrs} aria-label={`${m.drill_your_answer()} ${g + 1}`} size={Math.max(4, part.answers[0].length + 1)} />
          {:else}{part.text}{/if}
        {/each}
      </p>
      <Tr texts={exercise.translations} block />
    {:else if mode === 'choice' || mode === 'free'}
      <p class="prompt" lang="de">{exercise.prompt?.de}</p>
      <Tr texts={exercise.prompt} block />
      {#if mode === 'free'}
        <textarea bind:value={free} rows="3" lang="de" {...inputAttrs} aria-label={m.drill_your_answer()} disabled={revealedFree}></textarea>
      {/if}
    {/if}

    {#if mode === 'choice'}
      <div class="options" class:three={entry.kind === 'article'}>
        {#each choiceOptions as option (option)}
          <button
            type="button"
            lang="de"
            class="option {entry.kind === 'article' ? `art-${option}` : ''}"
            class:right={results && option === choiceAnswer}
            class:chosen-wrong={results && option === picked && option !== choiceAnswer}
            disabled={!!results}
            onclick={() => choose(option)}>{option}</button>
        {/each}
      </div>
    {/if}

    <!-- ---------------- umlaut keys + check ---------------- -->
    {#if (mode === 'typed' || mode === 'cloze' || mode === 'free' || mode === 'dictation') && !results && !revealedFree}
      <div class="keys" role="group" aria-label="ä ö ü ß">
        {#each ['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'] as char (char)}
          <button type="button" class="key" onmousedown={(e) => e.preventDefault()} onclick={() => insert(char)} aria-label={m.drill_insert({ char })}>{char}</button>
        {/each}
      </div>
    {/if}
    {#if mode !== 'choice' && mode !== 'speak' && !results && !revealedFree}
      <button class="primary wide" type="submit" disabled={mode === 'order' && placed.length < (order?.tiles.length ?? 0)}>{m.drill_check()}</button>
    {/if}
  </form>

  <!-- ---------------- feedback ---------------- -->
  {#if verdict}
    <div class="feedback {verdict}" role="status">
      <p class="verdict">
        {verdict === 'correct' ? `✓ ${m.drill_correct()}` : verdict === 'almost' ? `≈ ${m.drill_almost()}` : `✗ ${m.drill_wrong()}`}
      </p>
      {#if reasonText}<p>{reasonText}</p>{/if}
      {#if verdict !== 'correct'}<p>{m.drill_answer()} <strong lang="de">{solutionText}</strong></p>{/if}
      <p class="row">
        <button class="primary" bind:this={continueButton} onclick={() => onresult(gradeFor(verdict!))}>{m.drill_continue()}</button>
        {#if verdict !== 'correct' && mode !== 'choice'}
          <button onclick={() => onresult(Rating.Good)}>{m.drill_override()}</button>
        {/if}
      </p>
    </div>
  {:else if revealedFree && exercise.model_answer}
    {@const comparison = compareWords(free, exercise.model_answer)}
    <div class="feedback free" role="status">
      <WordDiff {comparison} label={m.drill_your_answer()} />
      <GradeButtons
        card={entry.card}
        {onresult}
        suggested={suggestedRating(comparison)}
      />
    </div>
  {/if}
</article>

<script module lang="ts">
  const inputAttrs = {
    autocapitalize: 'off',
    autocomplete: 'off',
    spellcheck: false,
    enterkeyhint: 'done'
  } as const;
</script>

<style>
  .drill {
    padding: var(--space-5) var(--space-4);
    text-align: center;
  }
  .hint {
    margin: 0 0 var(--space-3);
    font-size: 0.9rem;
    display: flex;
    justify-content: center;
    gap: var(--space-2);
    align-items: center;
  }
  .badge.new {
    color: var(--accent);
  }
  .big {
    font-size: 1.7rem;
    margin: var(--space-2) 0;
  }
  .prompt,
  .sentence {
    font-size: 1.2rem;
    margin: var(--space-2) 0;
  }
  .prompt {
    line-height: 1.4;
  }
  .sentence {
    line-height: 2.2; /* room for the gap inputs */
  }
  .line {
    font-size: 1.3rem;
    display: flex;
    gap: var(--space-2);
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    margin: var(--space-4) 0;
  }
  .line input {
    width: auto;
    flex: 0 1 14rem;
    font-size: 1.2rem;
  }
  input.gap {
    width: auto;
    display: inline-block;
    min-height: 2.2rem;
    padding: 0.1rem 0.4rem;
    font-size: 1.1rem;
    text-align: center;
  }
  textarea {
    font: inherit;
    width: 100%;
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius);
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    margin: var(--space-3) 0;
  }
  .play {
    display: flex;
    justify-content: center;
    gap: var(--space-2);
    flex-wrap: wrap;
  }
  .keys {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--space-1);
    margin: var(--space-3) 0;
  }
  .key {
    min-width: 2.4rem;
    min-height: 2.4rem;
    padding: 0;
    justify-content: center;
    font-size: 1.05rem;
  }
  .wide {
    width: 100%;
    justify-content: center;
    min-height: 3rem;
    margin-top: var(--space-2);
  }
  .small {
    min-height: 2rem;
    padding: var(--space-1) var(--space-3);
    font-size: 0.9rem;
  }
  .options {
    display: grid;
    gap: var(--space-2);
    margin-top: var(--space-4);
  }
  .options.three {
    grid-template-columns: repeat(3, 1fr);
  }
  .option {
    justify-content: center;
    min-height: 3rem;
    font-size: 1.1rem;
  }
  .option.right {
    border: 2px solid var(--ok);
    color: var(--ok);
  }
  .option.chosen-wrong {
    border: 2px solid var(--danger);
    text-decoration: line-through;
  }
  .option:disabled {
    opacity: 1;
  }
  .built {
    min-height: 3.2rem;
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1);
    justify-content: center;
    align-items: center;
    padding: var(--space-2);
    border-bottom: 2px solid var(--border);
    margin: var(--space-3) 0;
  }
  .tiles {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--space-2);
  }
  .tile {
    min-height: 2.4rem;
    padding: var(--space-1) var(--space-3);
  }
  .tile.placed {
    background: var(--surface-2);
  }
  .tiles .tile:disabled {
    visibility: hidden;
  }
  .feedback {
    margin-top: var(--space-4);
    padding: var(--space-3);
    border-radius: var(--radius);
    background: var(--surface-2);
    text-align: left;
  }
  .feedback p {
    margin: 0 0 var(--space-2);
  }
  .verdict {
    font-weight: 700;
  }
  .correct .verdict {
    color: var(--ok);
  }
  .almost .verdict {
    color: var(--warn);
  }
  .wrong .verdict {
    color: var(--danger);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin: var(--space-3) 0 0 !important;
  }
</style>
