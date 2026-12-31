import { useCallback, useRef, useState } from 'react';
import { playRivals } from '../players/rivals.ts';
import { applyCommand } from '../rules/commands.ts';
import type { Command, GameEvent } from '../rules/commands.ts';
import type { GameState } from '../rules/state.ts';
import { loadGame, saveGame } from '../saves/store.ts';

/** The person playing. */
export const PLAYER = 0;

/** A game being played, and what its last command did. */
export interface Playing {
  id: string;
  game: GameState;
  events: GameEvent[];
  /** Why the last command was refused. */
  refused?: string;
}

/** Holds the game on screen, passes commands to the rules, and saves after each one. */
export function useGame() {
  const [playing, setPlaying] = useState<Playing>();
  const [unsaved, setUnsaved] = useState(false);
  // The latest game, so two quick taps never act on the same moment twice.
  const latest = useRef<Playing>(undefined);

  const put = useCallback((next: Playing | undefined) => {
    latest.current = next;
    setPlaying(next);
  }, []);

  const save = useCallback(({ id, game }: Playing, startOfTurn: boolean) => {
    saveGame(id, game, startOfTurn).then(
      () => setUnsaved(false),
      (error: unknown) => {
        console.error(error);
        setUnsaved(true);
      },
    );
  }, []);

  const begin = useCallback(
    (game: GameState) => {
      const next = { id: crypto.randomUUID(), game, events: [] };
      put(next);
      save(next, true);
      // Asks the browser not to clear saves when it runs short of space. It may say no.
      void navigator.storage?.persist?.().catch(() => false);
    },
    [put, save],
  );

  /** Opens a saved game. Gives the reason if it cannot. */
  const open = useCallback(
    async (id: string, turn?: number): Promise<string | undefined> => {
      try {
        const opened = await loadGame(id, turn);
        if (!opened.ok) return opened.reason;
        put({ id, game: opened.state, events: [] });
      } catch (error) {
        console.error(error);
        return 'This browser could not read the save.';
      }
    },
    [put],
  );

  /** Carries out a command. Gives the game as it is after that, or nothing if it was refused. */
  const send = useCallback(
    (command: Command): Playing | undefined => {
      const now = latest.current;
      if (!now) return;
      const result = applyCommand(now.game, PLAYER, command);
      if (!result.ok) {
        put({ ...now, events: [], refused: result.reason });
        return undefined;
      }
      const rivals = playRivals(result.state, PLAYER);
      const next = { id: now.id, game: rivals.state, events: [...result.events, ...rivals.events] };
      put(next);
      save(next, command.type === 'end-turn');
      return next;
    },
    [put, save],
  );

  const leave = useCallback(() => put(undefined), [put]);
  return { playing, unsaved, begin, open, send, leave };
}
