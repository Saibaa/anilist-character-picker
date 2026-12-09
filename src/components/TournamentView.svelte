<script lang="ts">
  import type { Anime } from '../lib/anilist';
  import { selection } from '../lib/selection.svelte';
  import { tournament, type Participant } from '../lib/tournament.svelte';
  import BracketTree from './BracketTree.svelte';

  interface Props {
    anime: Anime[];
    /** True once the characters of every anime have been loaded. */
    charactersReady: boolean;
  }

  let { anime, charactersReady }: Props = $props();

  const SUPPORTING_KEY = 'anilist-picker:tournament-supporting';

  function readIncludeSupporting(): boolean {
    try {
      return localStorage.getItem(SUPPORTING_KEY) === '1';
    } catch {
      return false;
    }
  }

  /** Without a selection: also let supporting characters compete (remembered in localStorage). */
  let includeSupporting = $state(readIncludeSupporting());

  function setIncludeSupporting(value: boolean) {
    includeSupporting = value;
    try {
      localStorage.setItem(SUPPORTING_KEY, value ? '1' : '0');
    } catch {
      // ignore
    }
  }

  /**
   * Marked characters if there are at least two, otherwise every main character
   * (optionally plus every supporting character) of the list.
   */
  let pool = $derived.by((): { source: 'selection' | 'list'; participants: Participant[] } => {
    if (selection.count >= 2) {
      return {
        source: 'selection',
        participants: selection.list.map(({ id, name, image, animeTitle }) => ({
          id,
          name,
          image,
          animeTitle,
        })),
      };
    }
    const seen = new Set<number>();
    const participants: Participant[] = [];
    for (const a of anime) {
      for (const c of a.characters ?? []) {
        if ((c.role !== 'MAIN' && !includeSupporting) || seen.has(c.id)) continue;
        seen.add(c.id);
        participants.push({ id: c.id, name: c.name, image: c.image, animeTitle: a.title });
      }
    }
    return { source: 'list', participants };
  });

  let poolReady = $derived(pool.source === 'selection' || charactersReady);
  let poolSize = $derived(pool.participants.length);
  /** Rough number of duels: n - 1 for the bracket plus about log2(n) per further place. */
  let estimate = $derived(
    poolSize < 2
      ? 0
      : poolSize - 1 + (Math.min(10, poolSize) - 1) * Math.ceil(Math.log2(poolSize)),
  );

  let s = $derived(tournament.state);

  function start() {
    tournament.start(pool.participants);
  }

  function restart() {
    if (!tournament.done && !confirm('Laufendes Turnier abbrechen und neu starten?')) return;
    tournament.reset();
  }

  function onkeydown(event: KeyboardEvent) {
    const duel = tournament.duel;
    if (!duel || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target instanceof HTMLInputElement) return;
    if (event.key === 'ArrowLeft') tournament.choose(duel[0].id);
    else if (event.key === 'ArrowRight') tournament.choose(duel[1].id);
    else if (event.key === 'ArrowDown') tournament.skip();
    else if (event.key === 'Backspace' && tournament.canUndo) tournament.undo();
    else return;
    event.preventDefault();
  }
</script>

<svelte:window {onkeydown} />

{#if !s}
  <section class="intro">
    <h2>Higher or Lower</h2>
    <p>
      Zwei Charaktere, eine Entscheidung: Wähle in jedem Duell, wen du besser findest. Gespielt wird im
      K.-o.-System, danach werden die weiteren Plätze im selben Turnierbaum ausgespielt. Am Ende steht
      deine Top 10.
    </p>

    {#if pool.source === 'selection'}
      <p class="source">Es treten deine <strong>{poolSize} markierten Charaktere</strong> an.</p>
    {:else}
      <div class="toggle" role="radiogroup" aria-label="Teilnehmer">
        <button
          type="button"
          role="radio"
          aria-checked={!includeSupporting}
          class:active={!includeSupporting}
          onclick={() => setIncludeSupporting(false)}
        >
          Nur Hauptfiguren
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={includeSupporting}
          class:active={includeSupporting}
          onclick={() => setIncludeSupporting(true)}
        >
          Haupt- + Nebenfiguren
        </button>
      </div>
      {#if !poolReady}
        <p class="source">Charaktere werden noch geladen …</p>
      {:else if poolSize >= 2}
        <p class="source">
          Du hast weniger als zwei Charaktere markiert, daher treten alle
          <strong>{poolSize} {includeSupporting ? 'Haupt- und Nebenfiguren' : 'Hauptfiguren'}</strong>
          deiner Liste an.
        </p>
      {:else}
        <p class="source">Für ein Turnier werden mindestens zwei Charaktere gebraucht.</p>
      {/if}
    {/if}

    {#if poolReady && poolSize >= 2}
      <p class="estimate">ca. {estimate} Duelle</p>
    {/if}

    <button type="button" class="primary" disabled={!poolReady || poolSize < 2} onclick={start}>
      Turnier starten
    </button>
  </section>
{:else}
  <div class="bar">
    <span class="status">
      {#if tournament.progress}
        Platz {tournament.progress.place} wird ausgespielt · Duell {tournament.progress.duel} von
        {tournament.progress.of}
      {:else}
        Fertig nach {s.totalDuels} Duellen{s.totalSkips > 0 ? ` · ${s.totalSkips}× übersprungen` : ''}
      {/if}
    </span>
    <span class="actions">
      <button type="button" class="link" disabled={!tournament.canUndo} onclick={() => tournament.undo()}>
        Rückgängig
      </button>
      <button type="button" class="link" onclick={restart}>Neu starten</button>
    </span>
  </div>

  {#if tournament.duel}
    {@const [left, right] = tournament.duel}
    <p class="question">Wen findest du besser?</p>
    <div class="duel">
      {#each [left, right] as character, i (character.id)}
        {#if i === 1}
          <span class="vs" aria-hidden="true">VS</span>
        {/if}
        <button type="button" class="fighter" onclick={() => tournament.choose(character.id)}>
          <span class="image">
            {#if character.image}
              <img src={character.image} alt="" />
            {/if}
          </span>
          <span class="name">{character.name}</span>
          <span class="anime">{character.animeTitle}</span>
        </button>
      {/each}
    </div>
    <div class="skip">
      <button type="button" class="secondary" onclick={() => tournament.skip()}>
        Beide überspringen
      </button>
      <span>Beide fliegen komplett aus dem Turnier.</span>
    </div>
    <p class="hint">Tipp: ← / → wählen, ↓ überspringt, Rücktaste macht die letzte Wahl rückgängig.</p>

    {#if tournament.ranking.length > 0}
      <ol class="so-far" aria-label="Bisherige Plätze">
        {#each tournament.ranking as character, i (character.id)}
          <li><span class="rank">{i + 1}.</span> {character.name}</li>
        {/each}
      </ol>
    {/if}
  {:else if tournament.done && tournament.ranking.length === 0}
    <p class="empty">Keine Platzierung: Alle Charaktere wurden übersprungen.</p>
    <button type="button" class="primary centered" onclick={restart}>Neues Turnier</button>
  {:else if tournament.done}
    <h2 class="result-title">Deine Top {tournament.ranking.length}</h2>
    <ol class="ranking">
      {#each tournament.ranking as character, i (character.id)}
        <li class:podium={i < 3}>
          <span class="rank">{i + 1}</span>
          <span class="thumb">
            {#if character.image}
              <img src={character.image} alt="" loading="lazy" />
            {/if}
          </span>
          <span class="who">
            <span class="name">{character.name}</span>
            <span class="anime">{character.animeTitle}</span>
          </span>
        </li>
      {/each}
    </ol>
    <button type="button" class="primary centered" onclick={restart}>Neues Turnier</button>
    <BracketTree />
  {/if}
{/if}

<style>
  h2 {
    margin: 0 0 0.75rem;
    font-size: 1.15rem;
  }

  .intro {
    max-width: 34rem;
    margin: 2.5rem auto;
    text-align: center;
    line-height: 1.6;
  }

  .intro p {
    margin: 0 0 0.75rem;
    color: var(--text-muted);
  }

  .intro .source {
    color: var(--text);
  }

  .estimate {
    font-size: 0.85rem;
  }

  .toggle {
    display: inline-flex;
    gap: 0.2rem;
    margin: 0.25rem 0 0.9rem;
    padding: 0.2rem;
    border-radius: 999px;
    background: var(--surface-2);
  }

  .toggle button {
    padding: 0.35rem 0.9rem;
    border: 0;
    border-radius: 999px;
    background: none;
    color: var(--text-muted);
    font: inherit;
    font-size: 0.85rem;
    font-weight: 600;
    cursor: pointer;
  }

  .toggle button:hover {
    color: var(--text);
  }

  .toggle button.active {
    background: var(--surface);
    color: var(--text);
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.15);
  }

  .primary {
    margin-top: 0.75rem;
    padding: 0.6rem 1.3rem;
    border: 0;
    border-radius: var(--radius);
    background: var(--accent);
    color: #fff;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .primary:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1rem;
    justify-content: space-between;
    align-items: baseline;
    margin: 0.5rem 0 1.5rem;
    font-size: 0.85rem;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  .actions {
    display: flex;
    gap: 1rem;
  }

  .link {
    border: 0;
    background: none;
    padding: 0;
    font: inherit;
    color: var(--text-muted);
    text-decoration: underline;
    cursor: pointer;
  }

  .link:hover:not(:disabled) {
    color: var(--text);
  }

  .link:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .question {
    margin: 0 0 1rem;
    text-align: center;
    font-weight: 600;
  }

  .duel {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    gap: 1rem;
    align-items: center;
    max-width: 36rem;
    margin: 0 auto;
  }

  .vs {
    font-size: 0.85rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: var(--text-muted);
  }

  .fighter {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: center;
    cursor: pointer;
    min-width: 0;
  }

  .fighter .image {
    display: block;
    aspect-ratio: 3 / 4;
    border-radius: calc(var(--radius) * 1.5);
    overflow: hidden;
    background: var(--surface-2);
    outline: 3px solid transparent;
    outline-offset: 3px;
    transition: outline-color 0.12s, transform 0.12s;
  }

  .fighter img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .fighter:hover .image,
  .fighter:focus-visible .image {
    outline-color: var(--accent);
    transform: translateY(-3px);
  }

  .fighter:focus-visible {
    outline: none;
  }

  .fighter .name {
    font-weight: 600;
    line-height: 1.3;
  }

  .anime {
    font-size: 0.78rem;
    color: var(--text-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .hint {
    margin: 1.25rem 0 0;
    text-align: center;
    font-size: 0.75rem;
    color: var(--text-muted);
  }

  .so-far {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.4rem;
    margin: 1.5rem 0 0;
    padding: 0;
    list-style: none;
    font-size: 0.78rem;
  }

  .so-far li {
    padding: 0.15rem 0.6rem;
    border-radius: 999px;
    background: var(--surface-2);
  }

  .so-far .rank {
    color: var(--text-muted);
  }

  .result-title {
    text-align: center;
    margin: 0.5rem 0 1.25rem;
  }

  .ranking {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    max-width: 30rem;
    margin: 0 auto 1.5rem;
    padding: 0;
    list-style: none;
  }

  .ranking li {
    display: flex;
    align-items: center;
    gap: 0.85rem;
    padding: 0.5rem 0.75rem 0.5rem 0.5rem;
    border-radius: var(--radius);
    background: var(--surface);
    border: 1px solid var(--border);
  }

  .ranking .rank {
    width: 1.75rem;
    text-align: center;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    color: var(--text-muted);
  }

  .ranking .podium .rank {
    color: var(--accent);
    font-size: 1.1rem;
  }

  .thumb {
    flex: none;
    width: 2.75rem;
    aspect-ratio: 3 / 4;
    border-radius: 6px;
    overflow: hidden;
    background: var(--surface-2);
  }

  .thumb img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .who {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .who .name {
    font-weight: 600;
  }

  .centered {
    display: block;
    margin: 0 auto;
  }

  .empty {
    margin: 2.5rem 0 1rem;
    text-align: center;
    color: var(--text-muted);
  }

  .skip {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.3rem;
    margin-top: 1.25rem;
    font-size: 0.75rem;
    color: var(--text-muted);
  }

  .secondary {
    padding: 0.4rem 1rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-size: 0.85rem;
    font-weight: 600;
    cursor: pointer;
  }

  .secondary:hover {
    border-color: var(--danger);
    color: var(--danger);
  }
</style>
