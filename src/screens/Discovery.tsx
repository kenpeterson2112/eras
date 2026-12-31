import { useEffect, useRef } from 'react';

interface Props {
  /** What each hut gave. Nearly always one. */
  found: { title: string; text: string }[];
  onClose: () => void;
}

/** A window over the whole screen for what a discovery hut gave. */
export function Discovery({ found, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog ref={dialog} className="window discovery" aria-labelledby="discovery" onClose={onClose}>
      <svg viewBox="0 0 120 84" aria-hidden="true">
        <path className="rays" d="M60 46 12 8l10-6zM60 46 40 0h12zM60 46 68 0h12zM60 46 98 2l10 6zM60 46 0 34v-12zM60 46l60-24v12z" />
        <path className="walls" d="M32 48h56v28H32z" />
        <path className="door" d="M53 76V60a7 7 0 0 1 14 0v16z" />
        <path className="roof" d="M60 14 98 52H22z" />
        <path className="ground" d="M14 76h92v4H14z" />
      </svg>
      <p className="eyebrow">Discovery hut</p>
      <div id="discovery">
        {found.map(({ title, text }, i) => (
          <div key={i}>
            <h2>{title}</h2>
            <p>{text}</p>
          </div>
        ))}
      </div>
      <button type="button" className="button go" autoFocus onClick={() => dialog.current?.close()}>
        Continue
      </button>
    </dialog>
  );
}
