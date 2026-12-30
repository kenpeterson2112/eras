import type { GameState } from '../rules/state.ts';
import { openRecord, SAVE_VERSION } from './format.ts';
import type { Opened } from './format.ts';

/** How many past turns each game keeps, to go back to. */
export const KEPT_TURNS = 5;

/** A game in the list of saves. The records themselves are only read when opened. */
export interface SavedGame {
  id: string;
  realm: string;
  leader: string;
  turn: number;
  /** When it was last saved, in milliseconds. */
  savedAt: number;
  /** Turns that can be gone back to, oldest first. */
  turns: number[];
}

interface Row {
  version: number;
  state: GameState;
}

/** The slot for a game as it stands now. Slots above it hold the start of that turn. */
const NOW = 0;

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const finished = (transaction: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = transaction.onabort = () => reject(transaction.error);
  });

let opening: Promise<IDBDatabase> | undefined;

function database(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('eras', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('games', { keyPath: 'id' });
      request.result.createObjectStore('records');
    };
    request.onsuccess = () => {
      const db = request.result;
      // Phones can close the database behind a page's back. Open it afresh next time.
      db.onclose = () => (opening = undefined);
      db.onversionchange = () => {
        db.close();
        opening = undefined;
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  }).catch((error: unknown) => {
    opening = undefined;
    throw error;
  });
  return opening;
}

async function change(work: (games: IDBObjectStore, records: IDBObjectStore) => Promise<void>) {
  const transaction = (await database()).transaction(['games', 'records'], 'readwrite');
  const end = finished(transaction);
  await Promise.all([work(transaction.objectStore('games'), transaction.objectStore('records')), end]);
}

/**
 * Saves a game as it stands. At the start of a turn it also keeps a copy to go
 * back to, along with the turns just before it.
 */
export async function saveGame(id: string, state: GameState, startOfTurn: boolean) {
  await change(async (games, records) => {
    const row: Row = { version: SAVE_VERSION, state };
    const old = (await done(games.get(id))) as SavedGame | undefined;
    let turns = old?.turns ?? [];
    if (startOfTurn) {
      // After going back, the turns that came later are no longer this game's past.
      const kept = [...turns.filter((turn) => turn < state.turn), state.turn].slice(-KEPT_TURNS);
      for (const turn of turns) if (!kept.includes(turn)) records.delete([id, turn]);
      records.put(row, [id, state.turn]);
      turns = kept;
    }
    records.put(row, [id, NOW]);
    const { realm, leader } = state.civs[0];
    games.put({ id, realm, leader, turn: state.turn, savedAt: Date.now(), turns } satisfies SavedGame);
  });
}

/** Every saved game, the last played first. */
export async function listGames(): Promise<SavedGame[]> {
  const games = (await database()).transaction('games').objectStore('games');
  const all = (await done(games.getAll())) as SavedGame[];
  return all.sort((a, b) => b.savedAt - a.savedAt);
}

/** Opens a game where it was left, or at the start of one of its kept turns. */
export async function loadGame(id: string, turn = NOW): Promise<Opened> {
  const records = (await database()).transaction('records').objectStore('records');
  const row = (await done(records.get([id, turn]))) as Row | undefined;
  return row ? openRecord(row.version, row.state) : { ok: false, reason: 'This save is missing.' };
}

export async function deleteGame(id: string) {
  await change(async (games, records) => {
    const game = (await done(games.get(id))) as SavedGame | undefined;
    for (const slot of [NOW, ...(game?.turns ?? [])]) records.delete([id, slot]);
    games.delete(id);
  });
}
