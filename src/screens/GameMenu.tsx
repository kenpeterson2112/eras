import { useState } from 'react';

interface Props {
  title: string;
  about: string;
  /** Back to the main menu. */
  onLeave: () => void;
}

/** The button at the corner of the map. It opens what need not be in sight all the time, and the way out. */
export function GameMenu({ title, about, onLeave }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="square" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
      </button>
      {open && (
        <div className="window game-menu">
          <h2>{title}</h2>
          <p className="hint">{about}</p>
          <button type="button" className="button" onClick={onLeave}>Main menu</button>
        </div>
      )}
    </>
  );
}
