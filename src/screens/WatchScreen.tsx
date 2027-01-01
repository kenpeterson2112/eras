import { useEffect, useMemo, useRef, useState } from 'react';
import { styleOf } from '../players/style.ts';
import { takeTurn } from '../players/rivals.ts';
import { leaderOf } from '../rules/content/index.ts';
import { newGame } from '../rules/new-game.ts';
import { wholeView } from '../rules/sight.ts';
import type { GameState, Setup } from '../rules/state.ts';
import type { World } from '../world/World.ts';
import { EndNews } from './EndNews.tsx';
import { GameMenu } from './GameMenu.tsx';
import { ViewControls } from './ViewControls.tsx';
import { WorldCanvas } from './WorldCanvas.tsx';
import { cityCount, count } from './words.ts';

/** Time between turns at each speed, in milliseconds. */
const SPEEDS = { Slow: 1600, Normal: 700, Fast: 120 };
type Speed = keyof typeof SPEEDS;
const NEXT: Record<Speed, Speed> = { Slow: 'Normal', Normal: 'Fast', Fast: 'Slow' };
const NONE: number[] = [];
const [NO_NOTES, NO_FIGHTS, NO_WALKS] = [[], [], []];
const nothing = () => {};

/** Plays every civ once. */
function playRound(state: GameState): GameState {
  const { turn } = state;
  while (state.turn === turn && !state.outcome) ({ state } = takeTurn(state));
  return state;
}

/** Plays a simulated game again on the map, with nothing hidden and the computer in every seat. Nothing is saved. */
export function WatchScreen({ setup, onLeave }: { setup: Setup; onLeave: () => void }) {
  const world = useRef<World>(null);
  const [game, setGame] = useState(() => newGame(setup));
  const [speed, setSpeed] = useState<Speed>('Normal');
  const [playing, setPlaying] = useState(true);
  const [read, setRead] = useState(false);
  const [hour, setHour] = useState(16.5);
  const { outcome } = game;
  useEffect(() => {
    if (!playing || outcome) return;
    const wait = setTimeout(() => setGame(playRound(game)), SPEEDS[speed]);
    return () => clearTimeout(wait);
  }, [game, playing, speed]);

  const view = useMemo(() => wholeView(game), [game]);
  const looks = useMemo(() => game.civs.map((civ) => ({ color: leaderOf(civ.leader).color, era: civ.era })), [game]);
  const homeOf = (civ: number) => (game.cities.find((city) => city.civ === civ) ?? game.units.find((unit) => unit.civ === civ))?.tile;
  const [start] = useState(() => ({ tile: homeOf(0) ?? 0, distance: 30 }));
  return (
    <main className="map-screen">
      <WorldCanvas
        view={view} civs={looks} seed={setup.seed} selected={-1} reach={NONE} targets={NONE} notes={NO_NOTES} fights={NO_FIGHTS} walks={NO_WALKS}
        start={start} worldRef={world} onPick={nothing} onHold={nothing} onFought={nothing} onHour={setHour}
      />
      <header className="window top-bar">
        <GameMenu title={`Watching ${setup.seed}`} about="The computer plays every realm. Nothing is saved." onLeave={onLeave} />
        <div>
          <b>Turn {game.turn}</b>
          <span>Watching {setup.seed}</span>
        </div>
      </header>
      <ViewControls worldRef={world} hour={hour} onHour={setHour} onHome={() => world.current?.lookAt(start.tile, start.distance)} />
      {outcome && !read && <EndNews game={game} outcome={outcome} onClose={() => setRead(true)} onLeave={onLeave} />}
      <footer className="dock">
        <ul className="window realms">
          {game.civs.map((civ) => (
            <li key={civ.id}>
              <button type="button" onClick={() => world.current?.lookAt(homeOf(civ.id) ?? start.tile, 20)}>
                <i style={{ background: leaderOf(civ.leader).color }} />
                <b>{civ.realm}</b>
                <small>{styleOf(setup, civ.id).name}</small>
                <span>{count(game.research[civ.id].known.length, 'tech')}, {cityCount(game, civ.id)}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="dock-buttons">
          {outcome ? (
            <button type="button" className="button" onClick={() => setRead(false)}>Final scores</button>
          ) : (
            <>
              <button type="button" className="button" onClick={() => setSpeed(NEXT[speed])}>
                Speed<small>{speed}</small>
              </button>
              <button type="button" className="button go" onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play'}</button>
            </>
          )}
        </div>
      </footer>
    </main>
  );
}
