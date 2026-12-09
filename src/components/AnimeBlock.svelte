<script lang="ts">
  import type { Anime, ListStatus } from '../lib/anilist';
  import { selection } from '../lib/selection.svelte';
  import CharacterCard from './CharacterCard.svelte';

  let { anime }: { anime: Anime } = $props();

  const STATUS_LABEL: Record<ListStatus, string> = {
    CURRENT: 'Watching',
    REPEATING: 'Rewatching',
    COMPLETED: 'Completed',
  };

  let main = $derived(anime.characters?.filter((c) => c.role === 'MAIN') ?? []);
  let supporting = $derived(anime.characters?.filter((c) => c.role === 'SUPPORTING') ?? []);
  let selectedCount = $derived(anime.characters?.filter((c) => selection.has(c.id)).length ?? 0);
</script>

<section class="block" style:--cover-color={anime.color ?? 'var(--surface-2)'}>
  <header>
    <a class="cover" href={anime.siteUrl} target="_blank" rel="noreferrer" tabindex="-1">
      {#if anime.cover}
        <img src={anime.cover} alt="" loading="lazy" decoding="async" />
      {/if}
    </a>
    <div class="meta">
      <h2>
        <a href={anime.siteUrl} target="_blank" rel="noreferrer">{anime.title}</a>
      </h2>
      <div class="tags">
        <span class="badge" data-status={anime.status}>{STATUS_LABEL[anime.status]}</span>
        {#if selectedCount > 0}
          <span class="picked">{selectedCount} ausgewählt</span>
        {/if}
      </div>
    </div>
  </header>

  {#if anime.characters === null}
    <div class="grid" aria-busy="true">
      {#each { length: 6 } as _}
        <div class="skeleton"></div>
      {/each}
    </div>
  {:else if anime.characters.length === 0}
    <p class="empty">Keine Charaktere auf AniList eingetragen.</p>
  {:else}
    {#if main.length > 0}
      <div class="grid">
        {#each main as character (character.id)}
          <CharacterCard
            name={character.name}
            image={character.image}
            selected={selection.has(character.id)}
            onclick={() => selection.toggle(character, anime)}
          />
        {/each}
      </div>
    {/if}
    {#if supporting.length > 0}
      <h3>Nebenfiguren</h3>
      <div class="grid">
        {#each supporting as character (character.id)}
          <CharacterCard
            name={character.name}
            image={character.image}
            selected={selection.has(character.id)}
            dimmed
            onclick={() => selection.toggle(character, anime)}
          />
        {/each}
      </div>
      {#if anime.moreSupporting}
        <a class="more" href="{anime.siteUrl}/characters" target="_blank" rel="noreferrer">
          Weitere Nebenfiguren auf AniList →
        </a>
      {/if}
    {/if}
  {/if}
</section>

<style>
  .block {
    padding: 1rem 0 1.5rem;
    border-top: 1px solid var(--border);
    content-visibility: auto;
    contain-intrinsic-size: auto 420px;
  }

  header {
    display: flex;
    gap: 0.85rem;
    align-items: center;
    margin-bottom: 1rem;
  }

  .cover {
    flex: none;
    width: 2.75rem;
    aspect-ratio: 2 / 3;
    border-radius: 6px;
    overflow: hidden;
    background: var(--cover-color);
  }

  .cover img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .meta {
    min-width: 0;
  }

  h2 {
    margin: 0 0 0.3rem;
    font-size: 1rem;
    font-weight: 600;
    line-height: 1.3;
  }

  h2 a {
    color: inherit;
    text-decoration: none;
  }

  h2 a:hover {
    text-decoration: underline;
  }

  .tags {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    font-size: 0.72rem;
  }

  .badge {
    padding: 0.1rem 0.45rem;
    border-radius: 999px;
    background: var(--surface-2);
    color: var(--text-muted);
    font-weight: 600;
    letter-spacing: 0.02em;
  }

  .badge[data-status='CURRENT'],
  .badge[data-status='REPEATING'] {
    background: var(--accent-soft);
    color: var(--accent);
  }

  .picked {
    color: var(--accent);
    font-weight: 600;
  }

  h3 {
    margin: 1.1rem 0 0.6rem;
    font-size: 0.72rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--text-muted);
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr));
    gap: 1rem 0.75rem;
  }

  .skeleton {
    aspect-ratio: 3 / 4;
    border-radius: var(--radius);
    background: var(--surface-2);
    animation: pulse 1.2s ease-in-out infinite alternate;
  }

  @keyframes pulse {
    to {
      opacity: 0.45;
    }
  }

  .empty {
    margin: 0;
    font-size: 0.85rem;
    color: var(--text-muted);
  }

  .more {
    display: inline-block;
    margin-top: 0.8rem;
    font-size: 0.8rem;
    color: var(--text-muted);
  }
</style>
