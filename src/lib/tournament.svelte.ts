// "Higher or Lower" tournament: the player repeatedly picks the better of two
// characters in a knock-out bracket. After the first bracket decides place 1,
// every further place is played out in the same tree ("tournament sort"):
// only characters whose every loss was against an already ranked (or removed)
// character can be next, so each extra place costs just a few duels.
// Result: an exact top 10.
//
// A duel can also be skipped: both characters are removed from the tournament.
// Every duel, bye and skip is recorded so the full bracket history can be shown.
//
// The state is plain JSON and persisted per AniList user in localStorage.

const STORAGE_PREFIX = 'anilist-picker:tournament:';
const TOP_N = 10;
const MAX_UNDO = 100;

export interface Participant {
  id: number;
  name: string;
  image: string | null;
  animeTitle: string;
}

/**
 * One entry of the history. `b === null`: bye for `a`, or (with `readmitted`) `a`
 * re-enters because the only characters that had beaten it were skipped.
 * `winner === null`: skipped, both removed.
 */
export interface MatchRecord {
  bracket: number;
  round: number;
  a: number;
  b: number | null;
  winner: number | null;
  readmitted?: true;
}

interface TournamentState {
  version: 2;
  participants: Participant[];
  /** Number of places to determine: min(10, participants). */
  target: number;
  /** True when no further place can be decided. */
  finished: boolean;
  /** Ids in final order, best first. */
  ranked: number[];
  /** Skipped characters, out of the tournament. */
  removed: number[];
  /** For every character id: ids of the characters it lost against. */
  beatenBy: Record<number, number[]>;
  /** For every bracket (by index): the place it decides. */
  brackets: number[];
  matches: MatchRecord[];
  /** Players of the current bracket round, in pairing order. */
  round: number[];
  /** Index of the next pair in `round`. */
  pos: number;
  /** Winners (and byes) that advance to the next round. */
  nextRound: number[];
  roundNo: number;
  bracketDuels: number;
  totalDuels: number;
  totalSkips: number;
}

export interface BracketView {
  place: number;
  /** True when this bracket ended without a winner (everyone skipped) and was restarted. */
  restarted: boolean;
  rounds: { round: number; matches: MatchRecord[] }[];
  winner: number | null;
}

function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function startBracket(s: TournamentState, players: number[]): void {
  s.brackets.push(s.ranked.length + 1);
  s.round = shuffle(players);
  s.pos = 0;
  s.nextRound = [];
  s.roundNo = 1;
  s.bracketDuels = 0;
}

/**
 * Characters that can be the next best: not ranked, not removed, and every
 * character that beat them is ranked or removed.
 */
function candidates(s: TournamentState): number[] {
  const out = new Set([...s.ranked, ...s.removed]);
  return s.participants
    .map((p) => p.id)
    .filter((id) => !out.has(id) && (s.beatenBy[id] ?? []).every((w) => out.has(w)));
}

/** Advances through byes and finished brackets until a duel is pending or the tournament is over. */
function settle(s: TournamentState): void {
  while (s.ranked.length < s.target) {
    if (s.pos >= s.round.length) {
      if (s.nextRound.length === 1) {
        // Bracket finished: its winner takes the next place.
        s.ranked.push(s.nextRound[0]);
        s.nextRound = [];
        if (s.ranked.length >= s.target) break;
      }
      if (s.nextRound.length === 0) {
        // New place to decide (or the previous bracket was skipped empty).
        const next = candidates(s);
        if (next.length === 0) break;
        startBracket(s, next);
      } else {
        s.round = s.nextRound;
        s.nextRound = [];
        s.pos = 0;
        s.roundNo++;
      }
      continue;
    }
    if (s.pos === s.round.length - 1) {
      // Odd player out gets a bye; put it first so it does not get the next bye too.
      const id = s.round[s.pos];
      s.matches.push({ bracket: s.brackets.length - 1, round: s.roundNo, a: id, b: null, winner: id });
      s.nextRound.unshift(id);
      s.pos++;
      continue;
    }
    return; // A duel is pending.
  }
  s.finished = true;
  s.round = [];
  s.nextRound = [];
  s.pos = 0;
}

function storageKey(user: string): string {
  return STORAGE_PREFIX + user.toLowerCase();
}

/** Upgrades a saved version-1 tournament (no skips, no history yet). */
function migrate(raw: unknown): TournamentState | null {
  const s = raw as Partial<TournamentState> & { version?: number };
  if (!s || !Array.isArray(s.participants)) return null;
  if (s.version === 2) return s as TournamentState;
  if (s.version !== 1) return null;
  const ranked = s.ranked ?? [];
  return {
    ...(s as TournamentState),
    version: 2,
    finished: ranked.length >= (s.target ?? 0),
    removed: [],
    brackets: [ranked.length + 1],
    matches: [],
    roundNo: 1,
    totalSkips: 0,
  };
}

class Tournament {
  // Raw (non-proxied) state that is replaced, never mutated in place: every
  // decision works on a plain copy, which doubles as the undo snapshot.
  state = $state.raw<TournamentState | null>(null);
  canUndo = $state(false);

  private user: string | null = null;
  private history: string[] = [];

  byId = $derived(new Map((this.state?.participants ?? []).map((p) => [p.id, p])));

  done = $derived(!!this.state?.finished);

  /** The two characters of the pending duel, or null. */
  duel = $derived.by((): [Participant, Participant] | null => {
    const s = this.state;
    if (!s || s.finished || s.pos + 1 >= s.round.length) return null;
    const a = this.byId.get(s.round[s.pos]);
    const b = this.byId.get(s.round[s.pos + 1]);
    return a && b ? [a, b] : null;
  });

  /** Number of the pending duel within the current bracket and the duels that bracket needs. */
  progress = $derived.by(() => {
    const s = this.state;
    if (!s || s.finished) return null;
    const alive = s.round.length - s.pos + s.nextRound.length;
    return {
      place: s.ranked.length + 1,
      duel: s.bracketDuels + 1,
      of: s.bracketDuels + Math.max(1, alive - 1),
    };
  });

  /** Final ranking, best first. */
  ranking = $derived(
    (this.state?.ranked ?? []).map((id) => this.byId.get(id)).filter((p) => p !== undefined),
  );

  /** Bracket history grouped by bracket and round. */
  brackets = $derived.by((): BracketView[] => {
    const s = this.state;
    if (!s) return [];
    const views: BracketView[] = s.brackets.map((place, i) => {
      const isLastForPlace = s.brackets[i + 1] !== place;
      return {
        place,
        restarted: i > 0 && s.brackets[i - 1] === place,
        rounds: [],
        winner: isLastForPlace && s.ranked.length >= place ? s.ranked[place - 1] : null,
      };
    });
    for (const m of s.matches) {
      const view = views[m.bracket];
      if (!view) continue;
      let round = view.rounds.find((r) => r.round === m.round);
      if (!round) view.rounds.push((round = { round: m.round, matches: [] }));
      round.matches.push(m);
    }
    return views;
  });

  /** Switches to the saved tournament of the given user. */
  useUser(user: string): void {
    this.user = user;
    this.history = [];
    this.canUndo = false;
    this.state = null;
    try {
      const raw = localStorage.getItem(storageKey(user));
      this.state = raw ? migrate(JSON.parse(raw)) : null;
    } catch {
      // Corrupt or inaccessible storage: start fresh.
    }
  }

  start(participants: Participant[]): void {
    if (participants.length < 2) return;
    const s: TournamentState = {
      version: 2,
      participants,
      target: Math.min(TOP_N, participants.length),
      finished: false,
      ranked: [],
      removed: [],
      beatenBy: {},
      brackets: [],
      matches: [],
      round: [],
      pos: 0,
      nextRound: [],
      roundNo: 1,
      bracketDuels: 0,
      totalDuels: 0,
      totalSkips: 0,
    };
    startBracket(s, participants.map((p) => p.id));
    settle(s);
    this.history = [];
    this.canUndo = false;
    this.state = s;
    this.save();
  }

  /** Records that `winnerId` beats the other character of the pending duel. */
  choose(winnerId: number): void {
    const duel = this.duel;
    if (!duel) return;
    const [a, b] = duel;
    if (winnerId !== a.id && winnerId !== b.id) return;
    const loserId = winnerId === a.id ? b.id : a.id;

    this.update((s) => {
      s.matches.push({ bracket: s.brackets.length - 1, round: s.roundNo, a: a.id, b: b.id, winner: winnerId });
      (s.beatenBy[loserId] ??= []).push(winnerId);
      s.nextRound.push(winnerId);
      s.bracketDuels++;
      s.totalDuels++;
    });
  }

  /** Skips the pending duel: both characters are removed from the tournament. */
  skip(): void {
    const duel = this.duel;
    if (!duel) return;
    const [a, b] = duel;

    this.update((s) => {
      const bracket = s.brackets.length - 1;
      s.matches.push({ bracket, round: s.roundNo, a: a.id, b: b.id, winner: null });
      s.removed.push(a.id, b.id);
      s.totalSkips++;

      // Characters whose only losses were against the skipped ones are back in
      // contention: they re-enter the current bracket in the next round, so the
      // bracket winner is still the best of all remaining candidates.
      const alive = new Set([...s.round.slice(s.pos + 2), ...s.nextRound]);
      for (const id of candidates(s)) {
        if (alive.has(id)) continue;
        s.nextRound.push(id);
        s.matches.push({ bracket, round: s.roundNo + 1, a: id, b: null, winner: id, readmitted: true });
      }
    });
  }

  undo(): void {
    const previous = this.history.pop();
    if (!previous) return;
    this.state = JSON.parse(previous) as TournamentState;
    this.canUndo = this.history.length > 0;
    this.save();
  }

  reset(): void {
    this.state = null;
    this.history = [];
    this.canUndo = false;
    if (!this.user) return;
    try {
      localStorage.removeItem(storageKey(this.user));
    } catch {
      // ignore
    }
  }

  /** Applies a decision on the pending duel to a copy of the state (which is also the undo snapshot). */
  private update(apply: (s: TournamentState) => void): void {
    if (!this.state) return;
    const snapshot = JSON.stringify(this.state);
    this.history.push(snapshot);
    if (this.history.length > MAX_UNDO) this.history.shift();
    this.canUndo = true;

    const s = JSON.parse(snapshot) as TournamentState;
    apply(s);
    s.pos += 2;
    settle(s);
    this.state = s;
    this.save();
  }

  private save(): void {
    if (!this.user || !this.state) return;
    try {
      localStorage.setItem(storageKey(this.user), JSON.stringify(this.state));
    } catch {
      // Storage full or disabled: the tournament still works for this session.
    }
  }
}

export const tournament = new Tournament();
