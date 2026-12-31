import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

interface Props {
  /** Extra class for the look of it. */
  kind: string;
  eyebrow: string;
  picture?: ReactNode;
  children: ReactNode;
  /** Gets a way to close the window. */
  buttons: (close: () => void) => ReactNode;
  onClose: () => void;
  onTouch?: () => void;
}

/** A window over the whole screen for something the player should not miss. */
export function Notice({ kind, eyebrow, picture, children, buttons, onClose, onTouch }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog ref={dialog} className={`window discovery ${kind}`} aria-labelledby="notice" onClose={onClose} onPointerDown={onTouch}>
      {picture}
      <p className="eyebrow">{eyebrow}</p>
      <div id="notice">{children}</div>
      {buttons(() => dialog.current?.close())}
    </dialog>
  );
}
