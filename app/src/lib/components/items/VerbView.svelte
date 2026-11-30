<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import type { Person, Verb } from '#lib/content/types';
  import AudioPlayer from './AudioPlayer.svelte';
  import Examples from './Examples.svelte';
  import Notes from './Notes.svelte';

  let { item }: { item: Verb } = $props();

  // Pronoun labels are German and are not translated.
  const persons: [Person, string][] = [
    ['ich', 'ich'],
    ['du', 'du'],
    ['er', 'er / sie / es'],
    ['wir', 'wir'],
    ['ihr', 'ihr'],
    ['sie', 'sie / Sie']
  ];
  const perfekt = $derived(`${item.auxiliary === 'sein' ? 'ist' : 'hat'} ${item.partizip2}`);
  const caseNames: Record<string, () => string> = {
    akk: m.case_akk,
    dat: m.case_dat,
    gen: m.case_gen
  };
  const governs = $derived(item.governs ? (caseNames[item.governs]?.() ?? item.governs) : undefined);
</script>

<p class="tags">
  {#if item.separable_prefix}<span class="badge">{m.verb_separable()}: <span lang="de">{item.separable_prefix}-</span></span>{/if}
  {#if item.irregular}<span class="badge">{m.verb_irregular()}</span>{/if}
  {#if item.reflexive}<span class="badge">{m.verb_reflexive()}</span>{/if}
  {#if governs}<span class="badge">{m.verb_governs({ case: governs })}</span>{/if}
</p>

<AudioPlayer path={item.audio} />

<h2>{m.verb_present()}</h2>
<div class="card table-wrap">
  <table lang="de">
    <tbody>
      {#each persons as [key, label] (key)}
        <tr>
          <th scope="row">{label}</th>
          <td>{item.present[key]}</td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<h2>{m.verb_forms()}</h2>
<dl class="card forms">
  <div><dt>{m.verb_praeteritum()}</dt><dd lang="de">er/sie/es {item.praeteritum}</dd></div>
  <div><dt>{m.verb_partizip2()}</dt><dd lang="de">{item.partizip2}</dd></div>
  <div><dt>{m.verb_perfekt()}</dt><dd lang="de">er/sie/es {perfekt}</dd></div>
</dl>

<Examples examples={item.examples} />
<Notes notes={item.notes} />

<style>
  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
  th {
    width: 40%;
    font-weight: 400;
  }
  .forms {
    display: grid;
    gap: var(--space-3);
    margin: 0;
  }
  dt {
    font-size: 0.85rem;
    color: var(--text-muted);
  }
  dd {
    margin: 0;
  }
</style>
