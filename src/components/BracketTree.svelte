<script lang="ts">
  import { tournament, type MatchRecord } from '../lib/tournament.svelte';

  /** Brackets with more entries than this start collapsed. */
  const OPEN_LIMIT = 64;

  function nameOf(id: number | null): string {
    return id === null ? '' : (tournament.byId.get(id)?.name ?? `#${id}`);
  }

  // The main bracket starts at round 2: only characters that won at least one duel.
  let views = $derived(
    tournament.brackets.map((view, i) => {
      const hideFirst = i === 0 && view.rounds.length > 1;
      const rounds = hideFirst ? view.rounds.filter((r) => r.round !== 1) : view.rounds;
      const hidden = hideFirst ? (view.rounds.find((r) => r.round === 1)?.matches.length ?? 0) : 0;
      const size = rounds.reduce((n, r) => n + r.matches.length, 0);
      return { ...view, rounds, hidden, size, main: i === 0 };
    }),
  );

  function kind(m: MatchRecord): 'duel' | 'skip' | 'bye' | 'readmitted' {
    if (m.b === null) return m.readmitted ? 'readmitted' : 'bye';
    return m.winner === null ? 'skip' : 'duel';
  }
</script>

<section class="tree">
  <h2>Turnierbaum</h2>
  {#each views as view, i (i)}
    <details open={view.size <= OPEN_LIMIT}>
      <summary>
        {view.main ? 'Hauptturnier · Platz 1' : `Platz ${view.place}`}
        {#if view.restarted}<span class="muted">(neu gestartet, alle übersprungen)</span>{/if}
        {#if view.winner !== null}<span class="muted">– {nameOf(view.winner)}</span>{/if}
      </summary>
      {#if view.hidden > 0}
        <p class="note">
          Runde 1 ({view.hidden} Duelle) ist ausgeblendet. Der Baum zeigt nur Charaktere, die mindestens
          ein Duell gewonnen haben.
        </p>
      {/if}
      <div class="rounds">
        {#each view.rounds as round (round.round)}
          <div class="col">
            <h3>Runde {round.round}</h3>
            {#each round.matches as m, j (j)}
              {@const k = kind(m)}
              <div class="match" data-kind={k}>
                <span class="row" class:win={m.winner === m.a && k === 'duel'}>{nameOf(m.a)}</span>
                {#if k === 'duel' || k === 'skip'}
                  <span class="row" class:win={m.winner === m.b}>{nameOf(m.b)}</span>
                {/if}
                {#if k !== 'duel'}
                  <span class="tag">
                    {k === 'skip' ? 'übersprungen' : k === 'bye' ? 'Freilos' : 'rückt nach'}
                  </span>
                {/if}
              </div>
            {/each}
          </div>
        {/each}
        {#if view.winner !== null}
          <div class="col final">
            <h3>Platz {view.place}</h3>
            <div class="match champion"><span class="row win">{nameOf(view.winner)}</span></div>
          </div>
        {/if}
      </div>
    </details>
  {/each}
</section>

<style>
  .tree {
    margin-top: 2.5rem;
  }

  h2 {
    margin: 0 0 1rem;
    font-size: 1.05rem;
    text-align: center;
  }

  details {
    border-top: 1px solid var(--border);
    padding: 0.6rem 0;
  }

  summary {
    cursor: pointer;
    font-weight: 600;
    font-size: 0.9rem;
  }

  .muted {
    font-weight: 400;
    color: var(--text-muted);
  }

  .note {
    margin: 0.5rem 0 0;
    font-size: 0.75rem;
    color: var(--text-muted);
  }

  .rounds {
    display: flex;
    gap: 1rem;
    overflow-x: auto;
    padding: 0.75rem 0 0.5rem;
  }

  .col {
    display: flex;
    flex-direction: column;
    justify-content: space-around;
    gap: 0.5rem;
    flex: none;
    width: 11rem;
  }

  h3 {
    margin: 0 0 0.25rem;
    font-size: 0.7rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--text-muted);
  }

  .match {
    display: flex;
    flex-direction: column;
    padding: 0.3rem 0.5rem;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--surface);
    font-size: 0.78rem;
    line-height: 1.35;
  }

  .row {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--text-muted);
  }

  .row.win {
    color: var(--accent);
    font-weight: 600;
  }

  .match[data-kind='skip'] .row {
    text-decoration: line-through;
  }

  .match[data-kind='bye'] .row,
  .match[data-kind='readmitted'] .row {
    color: var(--text);
  }

  .tag {
    font-size: 0.68rem;
    color: var(--text-muted);
    font-style: italic;
  }

  .champion {
    border-color: var(--accent);
  }
</style>
