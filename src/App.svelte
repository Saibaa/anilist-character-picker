<script lang="ts">
  import { onMount } from 'svelte';
  import { fetchCharacters, fetchWatchlist, type Anime } from './lib/anilist';
  import { lastUser, selection } from './lib/selection.svelte';
  import AnimeBlock from './components/AnimeBlock.svelte';
  import SelectionView from './components/SelectionView.svelte';
  import TournamentView from './components/TournamentView.svelte';
  import { tournament } from './lib/tournament.svelte';

  type Phase = 'idle' | 'list' | 'characters' | 'done' | 'error';
  type Tab = 'list' | 'selection' | 'tournament';

  let userInput = $state(lastUser());
  let anime = $state.raw<Anime[]>([]);
  let phase = $state<Phase>('idle');
  let error = $state<string | null>(null);
  let loaded = $state(0);
  let tab = $state<Tab>('list');

  let controller: AbortController | null = null;

  async function load(name: string) {
    const userName = name.trim();
    if (!userName) return;

    controller?.abort();
    const current = (controller = new AbortController());
    const { signal } = current;

    phase = 'list';
    error = null;
    anime = [];
    loaded = 0;
    tab = 'list';

    try {
      const watchlist = await fetchWatchlist(userName, signal);
      userInput = watchlist.userName;
      selection.useUser(watchlist.userName);
      tournament.useUser(watchlist.userName);
      anime = watchlist.anime;
      phase = 'characters';

      await fetchCharacters(
        anime.map((a) => a.id),
        (results) => {
          anime = anime.map((a) => {
            const r = results.get(a.id);
            return r ? { ...a, characters: r.characters, moreSupporting: r.moreSupporting } : a;
          });
          loaded += results.size;
        },
        signal,
      );
      phase = 'done';
    } catch (err) {
      if (signal.aborted) return;
      error = err instanceof Error ? err.message : String(err);
      phase = 'error';
    } finally {
      if (controller === current) controller = null;
    }
  }

  function onsubmit(event: SubmitEvent) {
    event.preventDefault();
    load(userInput);
  }

  onMount(() => {
    if (userInput) load(userInput);
    return () => controller?.abort();
  });
</script>

<main>
  <header class="top">
    <h1>AniList Charakter-Picker</h1>
    <form {onsubmit}>
      <input
        type="text"
        bind:value={userInput}
        placeholder="AniList-Benutzername"
        aria-label="AniList-Benutzername"
        autocomplete="username"
        spellcheck="false"
        required
      />
      <button type="submit" disabled={phase === 'list'}>Laden</button>
    </form>
  </header>

  {#if selection.user && phase !== 'error'}
    <nav class="tabs" aria-label="Ansicht">
      <button type="button" class:active={tab === 'list'} onclick={() => (tab = 'list')}>
        Liste <span class="count">{anime.length}</span>
      </button>
      <button type="button" class:active={tab === 'selection'} onclick={() => (tab = 'selection')}>
        Auswahl <span class="count">{selection.count}</span>
      </button>
      <button type="button" class:active={tab === 'tournament'} onclick={() => (tab = 'tournament')}>
        Turnier
      </button>
      {#if phase === 'characters'}
        <span class="progress">Lade Charaktere … {loaded}/{anime.length}</span>
      {/if}
    </nav>
  {/if}

  {#if error}
    <p class="error" role="alert">{error}</p>
  {/if}

  {#if tab === 'selection' && selection.user && phase !== 'error'}
    <SelectionView />
  {:else if tab === 'tournament' && selection.user && phase !== 'error'}
    <TournamentView {anime} charactersReady={phase === 'done'} />
  {:else if phase === 'list'}
    <p class="status">Lade Watchlist …</p>
  {:else if phase === 'idle' && !error}
    <p class="status">
      Gib deinen AniList-Namen ein, um alle Anime anzuzeigen, die du gerade schaust oder abgeschlossen
      hast. Klicke Charaktere an, um sie in der Auswahl zu sammeln.
    </p>
  {:else if anime.length === 0 && phase !== 'error'}
    <p class="status">Keine Anime mit Status „Watching“ oder „Completed“ gefunden.</p>
  {:else}
    {#each anime as item (item.id)}
      <AnimeBlock anime={item} />
    {/each}
  {/if}

  <footer>
    Daten von <a href="https://anilist.co" target="_blank" rel="noreferrer">AniList</a>. Die Auswahl wird
    nur lokal in deinem Browser gespeichert.
  </footer>
</main>

<style>
  main {
    max-width: 64rem;
    margin: 0 auto;
    padding: 2rem 1.25rem 3rem;
  }

  .top {
    display: flex;
    flex-wrap: wrap;
    gap: 1rem 2rem;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 1.5rem;
  }

  h1 {
    margin: 0;
    font-size: 1.25rem;
    font-weight: 700;
    letter-spacing: -0.01em;
  }

  form {
    display: flex;
    gap: 0.5rem;
    flex: 1 1 18rem;
    max-width: 26rem;
  }

  input {
    flex: 1;
    min-width: 0;
    padding: 0.55rem 0.8rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
    color: inherit;
    font: inherit;
  }

  input:focus {
    outline: 2px solid var(--accent);
    outline-offset: -1px;
    border-color: transparent;
  }

  form button {
    padding: 0.55rem 1rem;
    border: 0;
    border-radius: var(--radius);
    background: var(--accent);
    color: #fff;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  form button:disabled {
    opacity: 0.6;
    cursor: progress;
  }

  .tabs {
    position: sticky;
    top: 0;
    z-index: 1;
    display: flex;
    gap: 0.25rem;
    align-items: center;
    padding: 0.5rem 0;
    background: var(--bg);
  }

  .tabs button {
    padding: 0.4rem 0.8rem;
    border: 0;
    border-radius: 999px;
    background: none;
    color: var(--text-muted);
    font: inherit;
    font-size: 0.9rem;
    font-weight: 600;
    cursor: pointer;
  }

  .tabs button:hover {
    color: var(--text);
  }

  .tabs button.active {
    background: var(--surface-2);
    color: var(--text);
  }

  .count {
    margin-left: 0.2rem;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    color: var(--text-muted);
  }

  .progress {
    margin-left: auto;
    font-size: 0.8rem;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  .status {
    margin: 3rem 0;
    text-align: center;
    color: var(--text-muted);
    line-height: 1.6;
  }

  .error {
    margin: 1rem 0;
    padding: 0.75rem 1rem;
    border-radius: var(--radius);
    background: var(--danger-soft);
    color: var(--danger);
  }

  footer {
    margin-top: 3rem;
    font-size: 0.75rem;
    color: var(--text-muted);
    text-align: center;
  }

  footer a {
    color: inherit;
  }
</style>
