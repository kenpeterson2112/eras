import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { PlayerView } from '../rules/sight.ts';
import type { TileNote } from '../world/labels.ts';
import type { Fight } from '../world/battles.ts';
import { World } from '../world/World.ts';
import type { CivLook, Walk, WorldEvents } from '../world/World.ts';

interface Props extends WorldEvents {
  view: PlayerView;
  civs: CivLook[];
  seed: string;
  selected: number;
  reach: number[];
  /** Tiles the picked unit can attack. */
  targets: number[];
  /** What tiles give, written on the map. */
  notes: TileNote[];
  /** The fights that led to this view, acted out before anyone walks. */
  fights: Fight[];
  /** The moves that led to this view, to show the units walking. */
  walks: Walk[];
  /** Where the camera starts, and how far out. */
  start: { tile: number; distance: number };
  /** The live world, for buttons that steer the camera. */
  worldRef: RefObject<World | null>;
}

/** Puts the 3D world on the page and keeps it in step with the game. */
export function WorldCanvas({ view, civs, seed, selected, reach, targets, notes, fights, walks, start, worldRef, onPick, onHold, onFought, onHour }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'building' | 'ready' | 'unsupported'>('building');

  useEffect(() => {
    let world: World;
    try {
      world = new World(host.current!, { onPick: () => {}, onHold: () => {}, onFought: () => {}, onHour: () => {} });
    } catch (error) {
      console.error(error);
      setState('unsupported');
      return;
    }
    worldRef.current = world;
    return () => {
      worldRef.current = null;
      world.dispose();
    };
  }, [worldRef]);

  useEffect(() => {
    if (worldRef.current) worldRef.current.events = { onPick, onHold, onFought, onHour };
  }, [worldRef, onPick, onHold, onFought, onHour]);

  // Building takes a moment, so let the message reach the screen first.
  const built = useRef<PlayerView['map']>(null);
  useEffect(() => {
    const world = worldRef.current;
    if (!world) {
      if (fights.length) onFought();
      return;
    }
    if (built.current === view.map) {
      world.show(view, civs, seed);
      world.play(fights, walks);
      return;
    }
    setState('building');
    const wait = setTimeout(() => {
      world.show(view, civs, seed);
      built.current = view.map;
      setState('ready');
    }, 60);
    return () => clearTimeout(wait);
  }, [worldRef, view, civs, seed, fights, walks]);

  useEffect(() => {
    if (state === 'ready') worldRef.current?.lookAt(start.tile, start.distance, false);
  }, [worldRef, state, start]);

  useEffect(() => worldRef.current?.select(selected, reach, targets), [worldRef, selected, reach, targets]);

  useEffect(() => worldRef.current?.note(notes), [worldRef, notes]);

  return (
    <div ref={host} className="world">
      {state !== 'ready' && (
        <p className="world-message" role="status">
          {state === 'building'
            ? 'Raising mountains and carving rivers'
            : 'This browser cannot draw the 3D world. It needs WebGL 2, which is off or missing here.'}
        </p>
      )}
    </div>
  );
}
