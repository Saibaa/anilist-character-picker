// "Higher or Lower" tournament: the player repeatedly picks the better of two
// characters in a knock-out bracket. After the first bracket decides place 1,
// every further place is played out in the same tree ("tournament sort"):
// only characters whose every loss was against an already ranked character can
// be next, so each extra place costs just a few duels. Result: an exact top 10.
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

interface TournamentState {
  version: 1;
  participants: Participant[];
  /** Number of places to determine: min(10, participants). */
  target: number;
  /** Ids in final order, best first. */
  ranked: number[];
  /** For every character id: ids of the characters it lost against. */
  beatenBy: Record<number, number[]>;
  /** Players of the current bracket round, in pairing order. */
  round: number[];
  /** Index of the next pair in `round`. */
  pos: number;
  /** Winners (and byes) that advance to the next round. */
  nextRound: number[];
  /** Number of players in the current bracket (it needs size - 1 duels). */
  bracketSize: number;
  bracketDuels: number;
  totalDuels: number;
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
  s.round = shuffle(players);
  s.pos = 0;
  s.nextRound = [];
  s.bracketSize = players.length;
  s.bracketDuels = 0;
}

/** Characters that can be the next best: every character that beat them is already ranked. */
function candidates(s: TournamentState): number[] {
  const ranked = new Set(s.ranked);
  return s.participants
    .map((p) => p.id)
    .filter((id) => !ranked.has(id) && (s.beatenBy[id] ?? []).every((w) => ranked.has(w)));
}

/** Advances through byes and finished brackets until a duel is pending or the tournament is over. */
function settle(s: TournamentState): void {
  while (s.ranked.length < s.target) {
    if (s.pos >= s.round.length) {
      if (s.nextRound.length === 1) {
        // Bracket finished: its winner takes the next place.
        s.ranked.push(s.nextRound[0]);
        if (s.ranked.length >= s.target) break;
        const next = candidates(s);
        if (next.length === 0) break;
        startBracket(s, next);
      } else {
        s.round = s.nextRound;
        s.nextRound = [];
        s.pos = 0;
      }
      continue;
    }
    if (s.pos === s.round.length - 1) {
      // Odd player out gets a bye; put it first so it does not get the next bye too.
      s.nextRound.unshift(s.round[s.pos]);
      s.pos++;
      continue;
    }
    return; // A duel is pending.
  }
  s.round = [];
  s.nextRound = [];
  s.pos = 0;
}

function storageKey(user: string): string {
  return STORAGE_PREFIX + user.toLowerCase();
}

class Tournament {
  // Raw (non-proxied) state that is replaced, never mutated in place: every
  // decision works on a plain copy, which doubles as the undo snapshot.
  state = $state.raw<TournamentState | null>(null);
  canUndo = $state(false);

  private user: string | null = null;
  private history: string[] = [];

  private byId = $derived(new Map((this.state?.participants ?? []).map((p) => [p.id, p])));

  done = $derived(!!this.state && this.state.ranked.length >= this.state.target);

  /** The two characters of the pending duel, or null. */
  duel = $derived.by((): [Participant, Participant] | null => {
    const s = this.state;
    if (!s || this.done || s.pos + 1 >= s.round.length) return null;
    const a = this.byId.get(s.round[s.pos]);
    const b = this.byId.get(s.round[s.pos + 1]);
    return a && b ? [a, b] : null;
  });

  /** Final ranking, best first (complete once `done`). */
  ranking = $derived(
    (this.state?.ranked ?? []).map((id) => this.byId.get(id)).filter((p) => p !== undefined),
  );

  /** Switches to the saved tournament of the given user. */
  useUser(user: string): void {
    this.user = user;
    this.history = [];
    this.canUndo = false;
    this.state = null;
    try {
      const raw = localStorage.getItem(storageKey(user));
      const parsed = raw ? (JSON.parse(raw) as TournamentState) : null;
      if (parsed?.version === 1 && Array.isArray(parsed.participants)) this.state = parsed;
    } catch {
      // Corrupt or inaccessible storage: start fresh.
    }
  }

  start(participants: Participant[]): void {
    if (participants.length < 2) return;
    const s: TournamentState = {
      version: 1,
      participants,
      target: Math.min(TOP_N, participants.length),
      ranked: [],
      beatenBy: {},
      round: [],
      pos: 0,
      nextRound: [],
      bracketSize: 0,
      bracketDuels: 0,
      totalDuels: 0,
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
    if (!this.state || !duel) return;
    const [a, b] = duel;
    if (winnerId !== a.id && winnerId !== b.id) return;
    const loserId = winnerId === a.id ? b.id : a.id;

    const snapshot = JSON.stringify(this.state);
    this.history.push(snapshot);
    if (this.history.length > MAX_UNDO) this.history.shift();
    this.canUndo = true;

    const s = JSON.parse(snapshot) as TournamentState;
    (s.beatenBy[loserId] ??= []).push(winnerId);
    s.nextRound.push(winnerId);
    s.pos += 2;
    s.bracketDuels++;
    s.totalDuels++;
    settle(s);
    this.state = s;
    this.save();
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
