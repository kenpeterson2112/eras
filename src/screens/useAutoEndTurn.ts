import { useEffect, useRef, useState } from 'react';

const KEY = 'eras-auto-end-turn';
/** Time to see what the last order did, in milliseconds. */
const PAUSE = 900;

function remembered(): boolean {
  try {
    return localStorage.getItem(KEY) === 'on';
  } catch {
    // Some browsers block storage. The choice then lasts until the page closes.
    return false;
  }
}

interface Turn {
  /** Names one turn of one game. */
  key: string;
  /** How many units still want orders. */
  waiting: number;
  /** The player has nothing open and nothing left to choose. */
  clear: boolean;
}

/**
 * Ends the turn once every unit has had its orders, if the player has asked for that. A turn that never had
 * a unit to order is left for the player to end, or the game would run on without them.
 */
export function useAutoEndTurn({ key, waiting, clear }: Turn, end: () => void): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(remembered);
  const active = useRef<string>(undefined);
  if (waiting > 0) active.current = key;
  const due = on && clear && waiting === 0 && active.current === key;
  useEffect(() => {
    if (!due) return;
    const wait = setTimeout(end, PAUSE);
    return () => clearTimeout(wait);
  }, [due, key]);
  const choose = (next: boolean) => {
    setOn(next);
    try {
      localStorage.setItem(KEY, next ? 'on' : 'off');
    } catch {
      // See above.
    }
  };
  return [on, choose];
}
