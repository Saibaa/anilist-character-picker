<script lang="ts">
  import { selection } from '../lib/selection.svelte';
  import CharacterCard from './CharacterCard.svelte';

  function clearAll() {
    if (confirm(`Alle ${selection.count} ausgewählten Charaktere entfernen?`)) selection.clear();
  }
</script>

{#if selection.count === 0}
  <p class="empty">
    Noch keine Charaktere ausgewählt. Klicke in der Liste auf einen Charakter, um ihn hier zu sammeln.
  </p>
{:else}
  <div class="toolbar">
    <span>{selection.count} Charakter{selection.count === 1 ? '' : 'e'}</span>
    <button type="button" class="link" onclick={clearAll}>Alle entfernen</button>
  </div>
  <div class="grid">
    {#each selection.list as character (character.id)}
      <CharacterCard
        name={character.name}
        image={character.image}
        subtitle={character.animeTitle}
        selected
        label="{character.name} – zum Entfernen klicken"
        onclick={() => selection.remove(character.id)}
      />
    {/each}
  </div>
  <p class="hint">Zum Entfernen auf einen Charakter klicken.</p>
{/if}

<style>
  .empty {
    margin: 3rem 0;
    text-align: center;
    color: var(--text-muted);
  }

  .toolbar {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    margin: 0.5rem 0 1rem;
    font-size: 0.85rem;
    color: var(--text-muted);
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

  .link:hover {
    color: var(--danger);
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(7.5rem, 1fr));
    gap: 1.1rem 0.85rem;
  }

  .hint {
    margin-top: 1.5rem;
    font-size: 0.78rem;
    color: var(--text-muted);
  }
</style>
