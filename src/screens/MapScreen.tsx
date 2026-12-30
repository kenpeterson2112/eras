import { useCallback, useMemo, useRef, useState } from 'react';
import { content, leaderOf } from '../rules/content/index.ts';
import type { GameMap } from '../rules/map/map.ts';
import { mapPreview, playerView } from '../rules/sight.ts';
import type { GameState, Setup, Unit } from '../rules/state.ts';
import { reachable } from '../rules/units/movement.ts';
import type { World } from '../world/World.ts';
import { TilePanel } from './TilePanel.tsx';
import { ViewControls } from './ViewControls.tsx';
import { WorldCanvas } from './WorldCanvas.tsx';

interface Props {
  setup: Setup;
  map: GameMap;
  /** Left out while previewing a world before the game begins. */
  game?: GameState;
  onBack: () => void;
  onAnother: () => void;
  onBegin: () => void;
}

/** The person playing. */
const PLAYER = 0;
const CLOSE = 13;
const FAR = 58;
const NONE: number[] = [];

export function MapScreen({ setup, map, game, onBack, onAnother, onBegin }: Props) {
  const world = useRef<World>(null);
  const [picked, setPicked] = useState<{ view: unknown; tile: number; unit?: Unit }>();
  const [hour, setHour] = useState(16.5);

  const view = useMemo(() => (game ? playerView(game, PLAYER) : mapPreview(map)), [game, map]);
  const civs = useMemo(
    () => (game?.civs ?? []).map((civ) => ({ color: leaderOf(civ.leader).color, era: civ.era })),
    [game],
  );
  const start = useMemo(() => {
    const middle = Math.floor(map.rows / 2) * map.columns + Math.floor(map.columns / 2);
    const mine =
      view.cities.find((city) => city.civ === PLAYER)?.tile ?? view.units.find((unit) => unit.civ === PLAYER)?.tile;
    return mine === undefined ? { tile: middle, distance: FAR } : { tile: mine, distance: CLOSE };
  }, [view, map]);

  // A pick belongs to the view it was made on, so a new world starts with none.
  const { tile, unit } = picked?.view === view ? picked : { tile: -1, unit: undefined };
  const reach = useMemo(() => (unit ? [...reachable(view, unit).keys()] : NONE), [view, unit]);
  const pick = useCallback(
    (at: number) => {
      const own = view.units.find((u) => u.tile === at && u.civ === view.civ);
      setPicked({ view, tile: at, unit: own });
    },
    [view],
  );

  const leader = leaderOf(game ? game.civs[PLAYER].leader : setup.leader);
  const era = game && content.eras.find((e) => e.id === game.civs[PLAYER].era);
  return (
    <main className="map-screen">
      <WorldCanvas
        view={view}
        civs={civs}
        seed={setup.seed}
        selected={tile}
        reach={reach}
        start={start}
        worldRef={world}
        onPick={pick}
        onHour={setHour}
      />
      <header className="window top-bar">
        <button type="button" className="button" onClick={onBack}>
          {game ? 'Leave' : 'Back'}
        </button>
        <div>
          <b>{game ? `${leader.name} of ${leader.realm}` : 'World preview'}</b>
          <span>{game ? `Turn ${game.turn}, ${era?.name} era` : `Seed ${setup.seed}`}</span>
        </div>
      </header>
      <ViewControls
        worldRef={world}
        hour={hour}
        onHour={setHour}
        onHome={() => world.current?.lookAt(start.tile, start.distance)}
      />
      <footer className="dock">
        {tile >= 0 && (
          <TilePanel
            view={view}
            civs={game?.civs ?? []}
            tile={tile}
            unit={unit}
            reachCount={reach.length}
            onUnit={(next) => setPicked({ view, tile, unit: next })}
            onClose={() => setPicked(undefined)}
          />
        )}
        {!game && (
          <div className="preview-buttons">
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
