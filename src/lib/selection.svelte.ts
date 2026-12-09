// Selected characters, persisted per AniList user in localStorage.
// A small snapshot (name, image, anime) is stored so the selection tab
// works without asking the API again.

import type { Anime, Character } from './anilist';

const STORAGE_PREFIX = 'anilist-picker:selection:';
const LAST_USER_KEY = 'anilist-picker:last-user';

export interface SelectedCharacter {
  id: number;
  name: string;
  image: string | null;
  animeId: number;
  animeTitle: string;
  addedAt: number;
}

function storageKey(user: string): string {
  return STORAGE_PREFIX + user.toLowerCase();
}

function readStorage(user: string): Record<number, SelectedCharacter> {
  try {
    const raw = localStorage.getItem(storageKey(user));
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === 'object') return parsed as Record<number, SelectedCharacter>;
  } catch {
    // Corrupt or inaccessible storage: start with an empty selection.
  }
  return {};
}

class Selection {
  user = $state<string | null>(null);
  items = $state<Record<number, SelectedCharacter>>({});

  /** Selected characters, most recently added first. */
  list = $derived(Object.values(this.items).sort((a, b) => b.addedAt - a.addedAt));
  count = $derived(this.list.length);

  /** Switches to the selection of the given user. */
  useUser(user: string): void {
    this.user = user;
    this.items = readStorage(user);
    try {
      localStorage.setItem(LAST_USER_KEY, user);
    } catch {
      // ignore
    }
  }

  has(characterId: number): boolean {
    return characterId in this.items;
  }

  toggle(character: Character, anime: Anime): void {
    if (this.has(character.id)) {
      this.remove(character.id);
      return;
    }
    this.items[character.id] = {
      id: character.id,
      name: character.name,
      image: character.image,
      animeId: anime.id,
      animeTitle: anime.title,
      addedAt: Date.now(),
    };
    this.save();
  }

  remove(characterId: number): void {
    delete this.items[characterId];
    this.save();
  }

  clear(): void {
    this.items = {};
    this.save();
  }

  private save(): void {
    if (!this.user) return;
    try {
      localStorage.setItem(storageKey(this.user), JSON.stringify(this.items));
    } catch {
      // Storage full or disabled: the selection still works for this session.
    }
  }
}

export const selection = new Selection();

export function lastUser(): string {
  try {
    return localStorage.getItem(LAST_USER_KEY) ?? '';
  } catch {
    return '';
  }
}
