import { useCallback, useEffect, useState } from 'react';
import { listGames } from '../saves/store.ts';
import type { SavedGame } from '../saves/store.ts';

/** The saved games, or undefined while they are being read. `failed` means this browser has no storage. */
export function useSavedGames() {
  const [games, setGames] = useState<SavedGame[]>();
  const [failed, setFailed] = useState(false);
  const refresh = useCallback(() => {
    listGames().then(setGames, (error: unknown) => {
      console.error(error);
      setGames([]);
      setFailed(true);
    });
  }, []);
  useEffect(refresh, [refresh]);
  return { games, failed, refresh };
}
