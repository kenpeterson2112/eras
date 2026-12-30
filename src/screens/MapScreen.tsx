import { useMemo, useRef, useState } from 'react';
import { whyNotFound } from '../rules/cities/found.ts';
import type { Command, GameEvent } from '../rules/commands.ts';
import { content, leaderOf, unitType } from '../rules/content/index.ts';
import type { GameMap } from '../rules/map/map.ts';
import { mapPreview, playerView } from '../rules/sight.ts';
import type { PlayerView } from '../rules/sight.ts';
import type { Setup, Unit } from '../rules/state.ts';
import { reachable } from '../rules/units/movement.ts';
import type { World } from '../world/World.ts';
import { TilePanel } from './TilePanel.tsx';
import { PLAYER } from './useGame.ts';
import type { Playing } from './useGame.ts';
import { ViewControls } from './ViewControls.tsx';
import { WorldCanvas } from './WorldCanvas.tsx';

interface Props {
  setup: Setup;
  map: GameMap;
  /** Left out while previewing a world before the game begins. */
  playing?: Playing;
  /** The last save failed. */
  unsaved: boolean;
  send: (command: Command) => void;
  onBack: () => void;
  onAnother: () => void;
  onBegin: () => void;
}

/** What the player has picked. A picked unit carries the pick along as it moves. */
interface Pick {
  map: GameMap;
  playing: boolean;
  tile: number;
  unit?: number;
  /** The unit picked before this one, if it could move here. */
  mover?: number;
}

const CLOSE = 13;
const FAR = 58;
const NONE: number[] = [];

/** The player's capital, or their first unit, or the middle of the map. */
function homeOf(view: PlayerView): { tile: number; distance: number } {
  const { map, civ } = view;
  const mine = view.cities.find((city) => city.civ === civ)?.tile ?? view.units.find((unit) => unit.civ === civ)?.tile;
  if (mine !== undefined) return { tile: mine, distance: CLOSE };
  return { tile: Math.floor(map.rows / 2) * map.columns + Math.floor(map.columns / 2), distance: FAR };
}

function describe(events: GameEvent[], view: PlayerView): string | undefined {
  for (const event of events) {
    if (event.type === 'city-founded' && event.city.civ === view.civ) return `${event.city.name} is founded.`;
    if (event.type === 'moved' && event.stopped) return 'Something was in the way, so the move stopped early.';
  }
}

export function MapScreen({ setup, map, playing, unsaved, send, onBack, onAnother, onBegin }: Props) {
  const world = useRef<World>(null);
  const [picked, setPicked] = useState<Pick>();
  const [hour, setHour] = useState(16.5);
  const game = playing?.game;

  const view = useMemo(() => (game ? playerView(game, PLAYER) : mapPreview(map)), [game, map]);
  const civs = useMemo(
    () => (game?.civs ?? []).map((civ) => ({ color: leaderOf(civ.leader).color, era: civ.era })),
    [game],
  );
  const mine = view.units.filter((unit) => unit.civ === view.civ);
  const waiting = mine.filter((unit) => unit.movesLeft > 0);

  // A pick belongs to one game. A game opens with its first waiting unit picked.
  const pick: Pick =
    picked?.map === map && picked.playing === !!game
      ? picked
      : { map, playing: !!game, tile: waiting[0]?.tile ?? -1, unit: waiting[0]?.id };
  const unit = mine.find((u) => u.id === pick.unit);
  const tile = unit?.tile ?? pick.tile;
  const reach = useMemo(() => (unit ? [...reachable(view, unit).keys()] : NONE), [view, unit]);
  const mover = mine.find((u) => u.id === pick.mover);

  const choose = (to: Omit<Pick, 'map' | 'playing'>) => setPicked({ map, playing: !!game, ...to });
  const chooseUnit = (next: Unit) => choose({ tile: next.tile, unit: next.id });
  const move = (id: number, to: number) => {
    choose({ tile: to, unit: id });
    send({ type: 'move', unit: id, to });
  };
  const onPick = (at: number) => {
    const own = mine.filter((u) => u.tile === at);
    const inReach = unit !== undefined && reach.includes(at);
    // A tap on open ground moves there. A tap on your own units means them, and the panel offers the move.
    if (inReach && !own.length) move(unit.id, at);
    else choose({ tile: at, unit: (own.find((u) => u.movesLeft > 0) ?? own[0])?.id, mover: inReach ? unit.id : undefined });
  };

  // The camera goes home when a game opens or a preview changes, not on every move.
  const opened = useRef<{ key: unknown; at: ReturnType<typeof homeOf> }>(undefined);
  const key = playing?.id ?? map;
  if (opened.current?.key !== key) opened.current = { key, at: homeOf(view) };

  const era = game && content.eras.find((e) => e.id === game.civs[PLAYER].era);
  const nextUnit = waiting[(waiting.findIndex((u) => u.id === unit?.id) + 1) % waiting.length];
  const founder = unit && unitType(unit.type).foundsCities ? unit : undefined;
  const cannotFound = founder && whyNotFound(view, founder);
  const message = playing?.refused ?? (playing && describe(playing.events, view));
  const walk = playing?.events.find((event) => event.type === 'moved');

  return (
    <main className="map-screen">
      <WorldCanvas
        view={view}
        civs={civs}
        seed={setup.seed}
        selected={tile}
        reach={reach}
        walk={walk}
        start={opened.current.at}
        worldRef={world}
        onPick={onPick}
        onHour={setHour}
      />
      <header className="window top-bar">
        <button type="button" className="button" onClick={onBack}>
          {game ? 'Menu' : 'Back'}
        </button>
        <div>
          <b>{game ? game.civs[PLAYER].realm : 'World preview'}</b>
          <span>{game ? `Turn ${game.turn}, ${era?.name} era` : `Seed ${setup.seed}`}</span>
        </div>
      </header>
      <ViewControls
        worldRef={world}
        hour={hour}
        onHour={setHour}
        onHome={() => {
          const home = homeOf(view);
          world.current?.lookAt(home.tile, home.distance);
        }}
      />
      <div className="messages" role="status">
        {message && (
          <p key={`${game?.history.length} ${message}`} className="toast">
            {message}
          </p>
        )}
        {unsaved && <p className="toast stays">This browser would not save the game. It will be lost when you close the page.</p>}
      </div>
      <footer className="dock">
        {tile >= 0 && (
          <TilePanel
            view={view}
            civs={game?.civs ?? []}
            tile={tile}
            unit={unit}
            onUnit={chooseUnit}
            onClose={() => choose({ tile: -1 })}
          >
            {founder && !cannotFound && (
              <button
                type="button"
                className="button go"
                onClick={() => {
                  choose({ tile: founder.tile });
                  send({ type: 'found-city', unit: founder.id });
                }}
              >
                Found a city
              </button>
            )}
            {mover && (
              <button type="button" className="button" onClick={() => move(mover.id, tile)}>
                Move {unitType(mover.type).name} here
              </button>
            )}
            {cannotFound && <p className="hint">{cannotFound}</p>}
          </TilePanel>
        )}
        {game ? (
          <div className="dock-buttons">
            {nextUnit && (
              <button
                type="button"
                className="button"
                onClick={() => {
                  chooseUnit(nextUnit);
                  world.current?.lookAt(nextUnit.tile);
                }}
              >
                Next unit
                <small>{waiting.length} can move</small>
              </button>
            )}
            <button
              type="button"
              className="button go"
              onClick={() => {
                // With no unit picked, the new turn opens on the first one that can move.
                if (!unit) setPicked(undefined);
                send({ type: 'end-turn' });
              }}
            >
              End turn
            </button>
          </div>
        ) : (
          <div className="dock-buttons">
            <button type="button" className="button" onClick={onAnother}>
              Another world
            </button>
            <button type="button" className="button go" onClick={onBegin}>
              Begin here
            </button>
          </div>
        )}
      </footer>
    </main>
  );
}
