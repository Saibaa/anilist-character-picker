// Minimal client for the public AniList GraphQL API (https://docs.anilist.co).
// Everything runs in the browser; no authentication is needed for public lists.

const ENDPOINT = 'https://graphql.anilist.co';

/** Anime per character request. 50 is AniList's maximum page size. */
const CHARACTER_BATCH_SIZE = 50;
/** Characters per role (AniList caps a connection page at 25). */
const CHARACTERS_PER_ROLE = 25;
const MAX_RETRIES = 3;

export type ListStatus = 'CURRENT' | 'REPEATING' | 'COMPLETED';
export type CharacterRole = 'MAIN' | 'SUPPORTING';

export interface Character {
  id: number;
  name: string;
  image: string | null;
  role: CharacterRole;
}

export interface Anime {
  id: number;
  title: string;
  cover: string | null;
  color: string | null;
  siteUrl: string;
  status: ListStatus;
  updatedAt: number;
  /** `null` until the characters have been loaded. */
  characters: Character[] | null;
  /** True when AniList has more supporting characters than we show. */
  moreSupporting: boolean;
}

export class AniListError extends Error {
  readonly status: number | null;
  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = 'AniListError';
    this.status = status;
  }
}

interface GraphQLResponse<T> {
  data: T | null;
  errors?: { message: string; status?: number }[];
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true },
    );
  });
}

/** Milliseconds until the rate limit resets, read from the (CORS-exposed) X-RateLimit-Reset header. */
function retryDelay(res: Response): number {
  const reset = Number(res.headers.get('X-RateLimit-Reset'));
  if (Number.isFinite(reset) && reset > 0) {
    return Math.max(1000, reset * 1000 - Date.now() + 500);
  }
  return 60_000;
}

async function gql<T>(
  query: string,
  variables: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query, variables }),
        signal,
      });
    } catch (err) {
      if (signal?.aborted) throw err;
      throw new AniListError('AniList ist nicht erreichbar. Bitte Internetverbindung prüfen.');
    }

    if (res.status === 429 && attempt < MAX_RETRIES) {
      await sleep(retryDelay(res), signal);
      continue;
    }

    const json = (await res.json().catch(() => null)) as GraphQLResponse<T> | null;
    const firstError = json?.errors?.[0];
    if (!res.ok || firstError || !json?.data) {
      const status = firstError?.status ?? res.status;
      throw new AniListError(firstError?.message ?? `AniList-Fehler (HTTP ${res.status})`, status);
    }
    return json.data;
  }
}

// ---------------------------------------------------------------------------
// Watchlist
// ---------------------------------------------------------------------------

const WATCHLIST_QUERY = /* GraphQL */ `
  query ($userName: String) {
    MediaListCollection(
      userName: $userName
      type: ANIME
      status_in: [CURRENT, REPEATING, COMPLETED]
    ) {
      user { name }
      lists {
        entries {
          status
          updatedAt
          media {
            id
            siteUrl
            title { romaji english }
            coverImage { large color }
          }
        }
      }
    }
  }
`;

interface WatchlistData {
  MediaListCollection: {
    user: { name: string } | null;
    lists: {
      entries: {
        status: ListStatus;
        updatedAt: number;
        media: {
          id: number;
          siteUrl: string;
          title: { romaji: string | null; english: string | null };
          coverImage: { large: string | null; color: string | null };
        };
      }[];
    }[];
  } | null;
}

const STATUS_ORDER: Record<ListStatus, number> = { CURRENT: 0, REPEATING: 1, COMPLETED: 2 };

export interface Watchlist {
  /** User name with AniList's capitalisation. */
  userName: string;
  anime: Anime[];
}

/** Loads all watching/rewatching/completed anime of a user, watching first, most recently updated first. */
export async function fetchWatchlist(userName: string, signal?: AbortSignal): Promise<Watchlist> {
  let data: WatchlistData;
  try {
    data = await gql<WatchlistData>(WATCHLIST_QUERY, { userName }, signal);
  } catch (err) {
    if (err instanceof AniListError && err.status === 404) {
      throw new AniListError(`Benutzer „${userName}“ wurde nicht gefunden.`, 404);
    }
    throw err;
  }

  // Custom lists repeat entries from the status lists, so de-duplicate by media id.
  const byId = new Map<number, Anime>();
  for (const list of data.MediaListCollection?.lists ?? []) {
    for (const entry of list.entries) {
      const m = entry.media;
      if (byId.has(m.id)) continue;
      byId.set(m.id, {
        id: m.id,
        title: m.title.english || m.title.romaji || `Anime #${m.id}`,
        cover: m.coverImage.large,
        color: m.coverImage.color,
        siteUrl: m.siteUrl,
        status: entry.status,
        updatedAt: entry.updatedAt,
        characters: null,
        moreSupporting: false,
      });
    }
  }

  const anime = [...byId.values()].sort(
    (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || b.updatedAt - a.updatedAt,
  );
  return { userName: data.MediaListCollection?.user?.name ?? userName, anime };
}

// ---------------------------------------------------------------------------
// Characters
// ---------------------------------------------------------------------------

const CHARACTERS_QUERY = /* GraphQL */ `
  query ($ids: [Int], $perPage: Int, $perRole: Int) {
    Page(perPage: $perPage) {
      media(id_in: $ids, type: ANIME) {
        id
        main: characters(role: MAIN, sort: [RELEVANCE, ID], perPage: $perRole) {
          edges { node { ...character } }
        }
        supporting: characters(role: SUPPORTING, sort: [RELEVANCE, ID], perPage: $perRole) {
          pageInfo { hasNextPage }
          edges { node { ...character } }
        }
      }
    }
  }
  fragment character on Character {
    id
    name { full }
    image { large }
  }
`;

interface CharacterNode {
  id: number;
  name: { full: string | null };
  image: { large: string | null } | null;
}

interface CharactersData {
  Page: {
    media: {
      id: number;
      main: { edges: { node: CharacterNode }[] };
      supporting: { pageInfo: { hasNextPage: boolean }; edges: { node: CharacterNode }[] };
    }[];
  };
}

export interface CharacterResult {
  characters: Character[];
  moreSupporting: boolean;
}

function toCharacter(node: CharacterNode, role: CharacterRole): Character {
  return {
    id: node.id,
    name: node.name.full || `Charakter #${node.id}`,
    image: node.image?.large ?? null,
    role,
  };
}

/**
 * Loads main and supporting characters for the given anime ids, in sequential batches
 * (to stay inside AniList's rate limit). `onBatch` is called after every batch.
 */
export async function fetchCharacters(
  animeIds: number[],
  onBatch: (results: Map<number, CharacterResult>) => void,
  signal?: AbortSignal,
): Promise<void> {
  for (let i = 0; i < animeIds.length; i += CHARACTER_BATCH_SIZE) {
    const ids = animeIds.slice(i, i + CHARACTER_BATCH_SIZE);
    const data = await gql<CharactersData>(
      CHARACTERS_QUERY,
      { ids, perPage: CHARACTER_BATCH_SIZE, perRole: CHARACTERS_PER_ROLE },
      signal,
    );

    const results = new Map<number, CharacterResult>();
    for (const media of data.Page.media) {
      const seen = new Set<number>();
      const characters: Character[] = [];
      for (const [edges, role] of [
        [media.main.edges, 'MAIN'],
        [media.supporting.edges, 'SUPPORTING'],
      ] as const) {
        for (const { node } of edges) {
          if (seen.has(node.id)) continue;
          seen.add(node.id);
          characters.push(toCharacter(node, role));
        }
      }
      results.set(media.id, { characters, moreSupporting: media.supporting.pageInfo.hasNextPage });
    }
    // Anime that AniList did not return (e.g. removed entries) get an empty list.
    for (const id of ids) {
      if (!results.has(id)) results.set(id, { characters: [], moreSupporting: false });
    }
    onBatch(results);
  }
}
