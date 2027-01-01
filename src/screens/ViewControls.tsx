import { useState } from 'react';
import type { RefObject } from 'react';
import type { World } from '../world/World.ts';

interface Props {
  worldRef: RefObject<World | null>;
  hour: number;
  onHour: (hour: number) => void;
  /** Takes the camera back to where it began. */
  onHome: () => void;
}

const clock = (hour: number) =>
  `${String(Math.floor(hour) % 24).padStart(2, '0')}:${String(Math.floor((hour % 1) * 60)).padStart(2, '0')}`;

export function ViewControls({ worldRef, hour, onHour, onHome }: Props) {
  const [open, setOpen] = useState(false);
  const [running, setRunning] = useState(false);
  const [grid, setGrid] = useState(true);
  return (
    <div className="view-controls">
      <button type="button" className="square zoom" aria-label="Zoom in" onClick={() => worldRef.current?.zoom(0.7)}>
        <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg>
      </button>
      <button type="button" className="square zoom" aria-label="Zoom out" onClick={() => worldRef.current?.zoom(1.4)}>
        <svg viewBox="0 0 24 24"><path d="M5 12h14" /></svg>
      </button>
      <button type="button" className="square" aria-label="Back to the start" onClick={onHome}>
        <svg viewBox="0 0 24 24"><path d="M4 11.5 12 5l8 6.5M6.5 10v9h11v-9" /></svg>
      </button>
      <button type="button" className="square" aria-label="Light and grid" aria-expanded={open} onClick={() => setOpen(!open)}>
        <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" /></svg>
      </button>
      {open && (
        <div className="window view-panel">
          <label className="field">
            <span className="field-name">Time of day: {clock(hour)}</span>
            <input
              type="range"
              min={0}
              max={24}
              step={0.25}
              value={hour}
              onChange={(e) => {
                const next = Number(e.target.value);
                worldRef.current?.setHour(next);
                onHour(next);
              }}
            />
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={running}
              onChange={(e) => {
                setRunning(e.target.checked);
                if (worldRef.current) worldRef.current.running = e.target.checked;
              }}
            />
            Let the day pass
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={grid}
              onChange={(e) => {
                setGrid(e.target.checked);
                worldRef.current?.setGrid(e.target.checked);
              }}
            />
            Hex grid
          </label>
        </div>
      )}
    </div>
  );
}
