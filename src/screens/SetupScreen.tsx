import type { CSSProperties } from 'react';
import { content } from '../rules/content/index.ts';
import type { MapShape, MapSize } from '../rules/content/index.ts';
import { rivalsOn } from '../rules/new-game.ts';
import type { Setup } from '../rules/state.ts';
import { Choice } from './Choice.tsx';
import { Sunset } from './Sunset.tsx';
import { randomSeed } from './seed.ts';
import { count } from './words.ts';

interface Props {
  setup: Setup;
  onChange: (setup: Setup) => void;
  onBack: () => void;
  onPreview: () => void;
  onBegin: () => void;
}

const named = <K extends string>(rows: Record<K, { name: string }>) =>
  (Object.keys(rows) as K[]).map((id) => ({ id, name: rows[id].name }));
const { map, leaders, setup: options } = content;

const titled = <K extends string>(ids: Record<K, unknown>) =>
  (Object.keys(ids) as K[]).map((id) => ({ id, name: id[0].toUpperCase() + id.slice(1) }));
const HUTS_NAMES = titled(content.rules.huts.landPerHut);
const BARBARIAN_NAMES = titled(content.rules.barbarians.levels);

export function SetupScreen({ setup, onChange, onBack, onPreview, onBegin }: Props) {
  const set = (change: Partial<Setup>) => onChange({ ...setup, ...change });
  const opening = options.openings.find((o) => o.id === setup.opening);
  const ready = setup.seed.trim() !== '';
  return (
    <div className="setup-screen" style={{ '--accent': leaders.find(({ id }) => id === setup.leader)?.color } as CSSProperties}>
      <Sunset />
      <main className="setup-scroll">
        <h1>New game</h1>
        <section className="window">
          <h2>Leader</h2>
          <div className="leaders">
            {leaders.map((leader) => (
              <button
                key={leader.id}
                type="button"
                className="leader"
                aria-pressed={leader.id === setup.leader}
                onClick={() => set({ leader: leader.id })}
              >
                <i style={{ background: leader.color }} />
                <b>{leader.name}</b>
                <span>{leader.realm}</span>
                <span>
                  Best at {leader.specialty.join(' and ')}, weak at {leader.weakSpot}
                </span>
              </button>
            ))}
          </div>
          <label className="field">
            <span className="field-name">Name of your realm</span>
            <input
              type="text"
              maxLength={24}
              autoComplete="off"
              placeholder={leaders.find((leader) => leader.id === setup.leader)?.realm}
              value={setup.realm}
              onChange={(e) => set({ realm: e.target.value })}
            />
          </label>
        </section>
        <section className="window">
          <h2>World</h2>
          <Choice<MapSize> label="Map size" options={named(map.sizes)} value={setup.size} onChange={(size) => set({ size, rivals: rivalsOn(size) })} />
          <p className="hint">{setup.rivals + 1} realms in all: yours and {count(setup.rivals, 'rival')}.</p>
          <Choice<MapShape> label="Land shape" options={named(map.shapes)} value={setup.shape} onChange={(shape) => set({ shape })} />
          <label className="field">
            <span className="field-name">Land: {setup.landPercent}%</span>
            <input
              type="range"
              {...map.landPercent}
              value={setup.landPercent}
              onChange={(e) => set({ landPercent: Number(e.target.value) })}
            />
          </label>
          <label className="field">
            <span className="field-name">
              Rain: {setup.moisture === 0 ? 'normal' : setup.moisture > 0 ? 'more marsh and forest' : 'more desert'}
            </span>
            <input
              type="range"
              {...map.moisture}
              step={5}
              value={setup.moisture}
              onChange={(e) => set({ moisture: Number(e.target.value) })}
            />
          </label>
          <div className="field">
            <label className="field-name" htmlFor="seed">
              Seed
            </label>
            <div className="seed">
              <input
                id="seed"
                type="text"
                maxLength={40}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                value={setup.seed}
                onChange={(e) => set({ seed: e.target.value })}
              />
              <button type="button" className="button" onClick={() => set({ seed: randomSeed() })}>
                Roll
              </button>
            </div>
            <p className="hint">The same seed and settings always make the same world.</p>
          </div>
        </section>
        <section className="window">
          <h2>Start</h2>
          <Choice label="Opening" options={options.openings} value={setup.opening} onChange={(id) => set({ opening: id })} />
          <p className="hint">{opening?.about}</p>
          <Choice label="Discovery huts" options={HUTS_NAMES} value={setup.huts} onChange={(huts) => set({ huts })} />
          <Choice label="Barbarians" options={BARBARIAN_NAMES} value={setup.barbarians} onChange={(barbarians) => set({ barbarians })} />
        </section>
      </main>
      <nav className="setup-buttons">
        <button type="button" className="button" onClick={onBack}>
          Back
        </button>
        <button type="button" className="button" disabled={!ready} onClick={onPreview}>
          Preview world
        </button>
        <button type="button" className="button go" disabled={!ready} onClick={onBegin}>
          Begin
        </button>
      </nav>
    </div>
  );
}
