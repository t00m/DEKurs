<script lang="ts">
  import { m } from '$lib/paraglide/messages.js';
  import type { Noun } from '$lib/content/types';
  import { useMediaUrl } from '$lib/media.svelte';
  import AudioPlayer from './AudioPlayer.svelte';
  import Examples from './Examples.svelte';
  import Notes from './Notes.svelte';

  let { item }: { item: Noun } = $props();

  const gender = $derived({ m: m.gender_m, f: m.gender_f, n: m.gender_n }[item.gender]());
  const cases = $derived([
    ['nom', m.case_nom()],
    ['akk', m.case_akk()],
    ['dat', m.case_dat()],
    ['gen', m.case_gen()]
  ] as const);
  const image = useMediaUrl(() => item.image);
</script>

<dl class="card facts">
  <div>
    <dt class="visually-hidden">{gender}</dt>
    <dd><span class="badge art-{item.article}">{item.article} · {gender}</span></dd>
  </div>
  <div>
    <dt>{m.noun_plural()}</dt>
    <dd>
      {#if item.plural}
        <span lang="de"><span class="art-die">die</span> {item.plural}</span>
      {:else}
        <span class="muted">{m.noun_no_plural()}</span>
      {/if}
    </dd>
  </div>
</dl>

{#if image.url}
  <img src={image.url} alt="" />
{/if}
<AudioPlayer path={item.audio} />

{#if item.declension}
  <h2>{m.noun_declension()}</h2>
  <div class="table-wrap card">
    <table>
      <thead>
        <tr><th></th><th>{m.number_sg()}</th><th>{m.number_pl()}</th></tr>
      </thead>
      <tbody lang="de">
        {#each cases as [key, label] (key)}
          <tr>
            <th scope="row" lang="">{label}</th>
            <td>{item.declension[key].sg}</td>
            <td>{item.declension[key].pl ?? '–'}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/if}

<Examples examples={item.examples} />
<Notes notes={item.notes} />

<style>
  .facts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3) var(--space-6);
    margin: var(--space-4) 0;
  }
  dt {
    font-size: 0.85rem;
    color: var(--text-muted);
  }
  dd {
    margin: 0;
  }
  img {
    max-width: 100%;
    border-radius: var(--radius);
  }
</style>
