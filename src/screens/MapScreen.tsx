import { useEffect, useMemo, useRef, useState } from 'react';
import { whyNotFound } from '../rules/cities/found.ts';
import { workable, workedTiles, yieldFor } from '../rules/cities/yields.ts';
import { defenderOn, shotLimit, targetsOf, whyNotAttack, winChance } from '../rules/combat/battle.ts';
import type { Command } from '../rules/commands.ts';
import { content, improvementType, leaderOf, unitType } from '../rules/content/index.ts';
import type { GameMap } from '../rules/map/map.ts';
import { mapPreview, playerView } from '../rules/sight.ts';
import type { PlayerView } from '../rules/sight.ts';
import type { City, Setup, Unit } from '../rules/state.ts';
import { routeTo, turnsAlong } from '../rules/units/journey.ts';
import { reachable } from '../rules/units/movement.ts';
import { nextWaiting, waitingUnits } from '../rules/units/waiting.ts';
import { canFight } from '../rules/units/veterans.ts';
import { turnsToImprove, whyNotImprove } from '../rules/units/workers.ts';
import type { TileNote } from '../world/labels.ts';
import { SECONDS_PER_TILE } from '../world/units.ts';
import type { World } from '../world/World.ts';
import { CityPanel } from './CityPanel.tsx';
import { CityStores } from './CityStores.tsx';
import { Discovery } from './Discovery.tsx';
import { toPlay } from './fights.ts';
import { TilePanel } from './TilePanel.tsx';
import { useAutoEndTurn } from './useAutoEndTurn.ts';
import { PLAYER } from './useGame.ts';
import type { Playing } from './useGame.ts';
import { ViewControls } from './ViewControls.tsx';
import { count, describe, discoveries, percent } from './words.ts';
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
  /** The unit picked before this one, which may want to come here or attack. */
  mover?: number;
  /** The unit was just given an order. Once it is done for the turn, the next unit takes over. */
  ordered?: boolean;
  /** Looking inside the city on this tile. */
  inside?: boolean;
}

const CLOSE = 13;
const FAR = 58;
const NONE: number[] = [];
const NO_NOTES: TileNote[] = [];
const NOTHING: ReturnType<typeof toPlay> = { fights: [], walks: [] };
/** Screens narrower than this need the camera further out to fit a city's land across. */
const NARROW = 700;
/** What the column of stores covers at the left of the screen while inside a city, in pixels, with room to spare. */
const STORES = 88;

/** The player's capital, or their first unit, or the middle of the map. */
function homeOf(view: PlayerView): { tile: number; distance: number } {
  const { map, civ } = view;
  const mine = view.cities.find((city) => city.civ === civ)?.tile ?? view.units.find((unit) => unit.civ === civ)?.tile;
  if (mine !== undefined) return { tile: mine, distance: CLOSE };
  return { tile: Math.floor(map.rows / 2) * map.columns + Math.floor(map.columns / 2), distance: FAR };
}

export function MapScreen({ setup, map, playing, unsaved, send, onBack, onAnother, onBegin }: Props) {
  const world = useRef<World>(null);
  const [picked, setPicked] = useState<Pick>();
  const [hour, setHour] = useState(16.5);
  /** The game whose discoveries the player has already read about. */
  const [read, setRead] = useState<Playing>();
  /** The game whose fights the player has already watched. */
  const [watched, setWatched] = useState<Playing>();
  const game = playing?.game;

  const view = useMemo(() => (game ? playerView(game, PLAYER) : mapPreview(map)), [game, map]);
  const civs = useMemo(
    () => (game?.civs ?? []).map((civ) => ({ color: leaderOf(civ.leader).color, era: civ.era })),
    [game],
  );
  const mine = view.units.filter((unit) => unit.civ === view.civ);
  const waiting = waitingUnits(view);
  const myCities = view.cities.filter((city) => city.civ === view.civ);
  const idle = myCities.filter((city) => !city.projects.length);

  // A pick belongs to one game. A game opens with its first waiting unit picked.
  const pick: Pick =
    picked?.map === map && picked.playing === !!game
      ? picked
      : { map, playing: !!game, tile: waiting[0]?.tile ?? -1, unit: waiting[0]?.id };
  const unit = mine.find((u) => u.id === pick.unit);
  const tile = unit?.tile ?? pick.tile;
  const city = pick.inside ? myCities.find((c) => c.tile === tile) : undefined;
  /** The tiles each of the player's cities works, by city id. */
  const shares = useMemo(() => workedTiles(view, view.civ, view.owners), [view]);
  const worked = (city && shares.get(city.id)) ?? NONE;
  const workerOf = (at: number) => myCities.find((c) => shares.get(c.id)?.includes(at));
  const notes = useMemo(
    () =>
      city
        ? workable(view, city, view.owners).map((at) => ({
            tile: at, ...yieldFor(view, city, at), worked: worked.includes(at), pinned: city.pins.includes(at),
            by: worked.includes(at) ? undefined : workerOf(at)?.name,
          }))
        : NO_NOTES,
    [view, city, worked],
  );
  const reach = useMemo(() => (unit ? [...reachable(view, unit).keys()] : worked), [view, unit, worked]);
  // A unit on its way shows its route instead.
  const shown = useMemo(() => (unit?.goal !== undefined ? (routeTo(view, unit, unit.goal) ?? NONE) : reach), [view, unit, reach]);
  const targets = useMemo(() => (unit ? targetsOf(view, unit) : NONE), [view, unit]);
  const mover = mine.find((u) => u.id === pick.mover && u.tile !== tile);
  /** Turns until the unit picked before could be here, or null if it cannot get here. */
  const away = useMemo(() => {
    const route = mover && routeTo(view, mover, tile);
    if (!route) return null;
    return reachable(view, mover).has(tile) ? 0 : turnsAlong(view, mover, route) || null;
  }, [view, mover, tile]);

  const choose = (to: Omit<Pick, 'map' | 'playing'>) => setPicked({ map, playing: !!game, ...to });
  const enter = (next: City) => choose({ tile: next.tile, inside: true });
  const chooseUnit = (next: Unit) => choose({ tile: next.tile, unit: next.id });
  /** Hands over to the next unit that can move and brings it to the middle, or puts the panel away. */
  const goNext = (after?: number) => {
    const next = nextWaiting(view, after);
    if (!next) return choose({ tile: -1 });
    chooseUnit(next);
    world.current?.lookAt(next.tile, city ? CLOSE : undefined);
  };
  const order = (command: Command & { unit: number }, at: number) => {
    choose({ tile: at, unit: command.unit, ordered: true });
    send(command);
  };
  const move = (id: number, to: number) => {
    order({ type: 'move', unit: id, to }, to);
  };
  const onPick = (at: number) => {
    if (city && notes.some((note) => note.tile === at)) return send({ type: 'pin', city: city.id, tile: at });
    const own = mine.filter((u) => u.tile === at);
    const home = myCities.find((c) => c.tile === at);
    if (unit && targets.includes(at)) return choose({ tile: at, mover: unit.id });
    const inReach = unit !== undefined && reach.includes(at);
    // A tap on open ground moves there. A tap on your own units means them, and the panel offers the move.
    if (inReach && !own.length) move(unit.id, at);
    // A city with nobody in it opens at once. Otherwise the panel offers both.
    else if (home && !own.length) enter(home);
    else choose({ tile: at, unit: (own.find((u) => u.movesLeft > 0) ?? own[0])?.id, mover: unit?.id });
  };
  /** Holding a tile sends the picked unit there, however far it is. */
  const onHold = (at: number) => {
    if (at < 0 || !unit || at === unit.tile) return onPick(at);
    order({ type: 'go-to', unit: unit.id, to: at }, at);
  };

  const { fights, walks } = useMemo(() => (playing?.events.length ? toPlay(playing.events, view) : NOTHING), [playing, view]);
  /** Fights are being acted out. How they end is kept quiet until then. */
  const fighting = fights.length > 0 && watched !== playing;
  const found = playing && !fighting && read !== playing ? discoveries(playing.events, view) : [];
  // A unit lost in a fight hands over too. Everything waits while the player reads about a discovery.
  const spent = !fighting && !found.length && pick.ordered && !waiting.some((u) => u.id === pick.unit) ? pick.unit : undefined;
  useEffect(() => {
    if (spent === undefined) return;
    // Let the player see the unit arrive first.
    const steps = (walks.find((walk) => walk.unit === spent)?.path.length ?? 1) - 1;
    const wait = setTimeout(() => goNext(spent), (fights.length ? 1000 : 300) + steps * SECONDS_PER_TILE * 1000);
    return () => clearTimeout(wait);
  }, [spent, picked, game]);

  const endTurn = () => {
    // Nothing picked means the first unit that can move.
    setPicked(undefined);
    send({ type: 'end-turn' });
  };
  const [autoEnd, setAutoEnd] = useAutoEndTurn(
    { key: `${playing?.id} ${game?.turn}`, waiting: waiting.length, clear: !!game && tile < 0 && !idle.length && !found.length && !fighting },
    endTurn,
  );

  // Each turn opens on the oldest unit that can move.
  const begun = useRef<number>(undefined);
  useEffect(() => {
    if (fighting || begun.current === game?.turn) return;
    begun.current = game?.turn;
    if (waiting[0]) world.current?.lookAt(waiting[0].tile);
  }, [game?.turn, fighting]);

  // Where the camera starts when a game opens or a preview changes: on the first unit to move, or at home.
  const opened = useRef<{ key: unknown; at: ReturnType<typeof homeOf> }>(undefined);
  const key = playing?.id ?? map;
  if (opened.current?.key !== key) opened.current = { key, at: waiting[0] ? { tile: waiting[0].tile, distance: CLOSE } : homeOf(view) };

  // A unit or city takes the middle of the part of the screen that the panel leaves clear.
  const dock = useRef<HTMLElement>(null);
  const cityTile = city?.tile;
  const unitId = unit?.id;
  useEffect(() => {
    if (cityTile === undefined && unitId === undefined && !fighting) return;
    const fit = () => {
      world.current?.cover(dock.current?.offsetHeight ?? 0, cityTile === undefined ? 0 : STORES);
      if (cityTile !== undefined) world.current?.lookAt(cityTile, window.innerWidth < NARROW ? 19 : 15);
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [cityTile, unitId, fighting]);

  const era = game && content.eras.find((e) => e.id === game.civs[PLAYER].era);
  const workedBy = game && tile >= 0 ? workerOf(tile) : undefined;
  /** Cities that could work this tile in place of the one that does, where more than one can reach it. */
  const inRange = tile >= 0 && myCities.length > 1 ? myCities.filter((c) => workable(view, c, view.owners).includes(tile)) : [];
  const takers = inRange.length > 1 ? inRange.filter((c) => c !== workedBy) : [];
  const founder = unit && unitType(unit.type).foundsCities ? unit : undefined;
  const cannotFound = founder && whyNotFound(view, founder);
  const jobs =
    unit && unitType(unit.type).improvesLand && !unit.job
      ? content.improvements.filter(({ id }) => whyNotImprove(view, unit, id) === null)
      : [];
  const fighter = unit && canFight(unit) && unitType(unit.type).domain === 'land' ? unit : undefined;
  const foe = mover && whyNotAttack(view, mover, tile) === null ? defenderOn(view, tile, mover) : undefined;
  const farmhand = unit && unitType(unit.type).improvesLand && view.works[unit.tile]?.improvement;
  const messages = playing?.refused ? [playing.refused] : playing && !fighting ? describe(playing.events, view) : [];

  return (
    <main className="map-screen">
      <WorldCanvas
        view={view}
        civs={civs}
        seed={setup.seed}
        selected={fighting ? -1 : tile}
        reach={fighting ? NONE : shown}
        targets={fighting ? NONE : targets}
        notes={notes}
        fights={fights}
        walks={walks}
        start={opened.current.at}
        worldRef={world}
        onPick={onPick}
        onHold={onHold}
        onFought={() => setWatched(playing)}
        onHour={setHour}
      />
      <header className="window top-bar">
        <button type="button" className="button" onClick={onBack}>
          {game ? 'Menu' : 'Back'}
        </button>
        <div>
          <b>{game ? game.civs[PLAYER].realm : 'World preview'}</b>
          <span>{game ? `Turn ${game.turn}, ${era?.name} era, ${view.gold} gold` : `Seed ${setup.seed}`}</span>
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
      <div className={city ? 'messages beside' : 'messages'} role="status">
        {messages.map((message, i) => (
          <p key={`${game?.history.length} ${i} ${message}`} className="toast">
            {message}
          </p>
        ))}
        {unsaved && <p className="toast stays">This browser would not save the game. It will be lost when you close the page.</p>}
      </div>
      {found.length > 0 && <Discovery key={game?.history.length} found={found} onClose={() => setRead(playing)} />}
      {city && <CityStores view={view} city={city} worked={worked} send={send} />}
      <footer className="dock" ref={dock}>
        {city && (notes.some((note) => note.by) || !myCities.some((c) => c.pins.length)) && (
          <p className="city-hint">
            {notes.some((note) => note.by) ? `Tap a tile with another city's name to work it from ${city.name}` : 'Tap a tile to put a citizen to work there'}
          </p>
        )}
        {city && (
          <CityPanel
            key={city.id}
            view={view}
            city={city}
            worked={worked}
            send={send}
            onClose={() => goNext()}
            onNext={myCities.length > 1 ? () => enter(myCities[(myCities.indexOf(city) + 1) % myCities.length]) : undefined}
          />
        )}
        {!city && tile >= 0 && !fighting && (
          <TilePanel
            view={view}
            civs={game?.civs ?? []}
            tile={tile}
            unit={unit}
            workedBy={workedBy?.name}
            onUnit={chooseUnit}
            onClose={() => (unit ? goNext(unit.id) : choose({ tile: -1 }))}
          >
            {founder && !cannotFound && (
              <button
                type="button"
                className="button go"
                onClick={() => {
                  choose({ tile: founder.tile, inside: true });
                  send({ type: 'found-city', unit: founder.id });
                }}
              >
                Found a city
              </button>
            )}
            {unit &&
              jobs.map(({ id, name }) => (
                <button key={id} type="button" className="button" onClick={() => order({ type: 'improve', unit: unit.id, improvement: id }, tile)}>
                  {name}
                  <small>{count(turnsToImprove(view.works, unit, id), 'turn')}</small>
                </button>
              ))}
            {fighter && !fighter.job && fighter.movesLeft > 0 && (
              <button type="button" className="button" onClick={() => order({ type: 'fortify', unit: fighter.id }, tile)}>
                Fortify
              </button>
            )}
            {unit && unitType(unit.type).kind === 'scout' && !unit.job && unit.goal === undefined && unit.movesLeft > 0 && (
              <button type="button" className="button" onClick={() => order({ type: 'explore', unit: unit.id }, tile)}>
                Explore
              </button>
            )}
            {unit && !unit.job && !founder && !fighter && (
              <button type="button" className="button" onClick={() => order({ type: 'stay', unit: unit.id }, tile)}>
                {farmhand ? `Work the ${improvementType(farmhand).name.toLowerCase()}` : 'Stay here'}
              </button>
            )}
            {unit && !unit.job && unit.goal === undefined && unit.movesLeft > 0 && (
              <button type="button" className="button" onClick={() => order({ type: 'sentry', unit: unit.id }, tile)}>
                Sentry
              </button>
            )}
            {myCities.some((c) => c.tile === tile) && (
              <button type="button" className="button" onClick={() => choose({ tile, inside: true })}>
                Look inside
              </button>
            )}
            {mover && foe && (
              <button type="button" className="button go" onClick={() => order({ type: 'attack', unit: mover.id, tile }, tile)}>
                {unitType(mover.type).range ? 'Shoot' : 'Attack'} with {unitType(mover.type).name}
                <small>{unitType(mover.type).range ? `Up to ${shotLimit(foe)} damage` : `${percent(winChance(view, mover, foe))} to win`}</small>
              </button>
            )}
            {mover && !foe && away !== null && (
              <button type="button" className="button" onClick={() => order({ type: 'go-to', unit: mover.id, to: tile }, tile)}>
                {away ? 'Send' : 'Move'} {unitType(mover.type).name} here
                {away > 0 && <small>{count(away, 'turn')}</small>}
              </button>
            )}
            {unit?.job === 'explore' && (
              <button type="button" className="button" onClick={() => send({ type: 'halt', unit: unit.id })}>
                Stop exploring
              </button>
            )}
            {unit?.goal !== undefined && (
              <button type="button" className="button" onClick={() => send({ type: 'halt', unit: unit.id })}>
                End trip
              </button>
            )}
            {takers.map((c) => (
              <button key={c.id} type="button" className="button" onClick={() => send({ type: 'pin', city: c.id, tile })}>
                {workedBy ? 'Give to' : 'Work from'} {c.name}
              </button>
            ))}
            {cannotFound && <p className="hint">{cannotFound}</p>}
          </TilePanel>
        )}
        {city ? null : game ? (
          <div className="dock-buttons">
            {waiting.length > 0 && (
              <button
                type="button"
                className="button"
                onClick={() => goNext(waiting.length > 1 ? unit?.id : undefined)}
              >
                Next unit
                <small>{waiting.length} can move</small>
              </button>
            )}
            {!waiting.length && idle.length > 0 && (
              <button type="button" className="button" onClick={() => enter(idle[0])}>
                Choose a build
                <small>{idle.length === 1 ? `${idle[0].name} is idle` : `${idle.length} cities are idle`}</small>
              </button>
            )}
            <button
              type="button"
              className="button go"
              onClick={endTurn}
            >
              End turn
            </button>
            <label className="auto-end">
              <input type="checkbox" checked={autoEnd} onChange={(e) => setAutoEnd(e.target.checked)} />
              Auto
              <span className="unseen"> end turn once every unit has its orders</span>
            </label>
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
