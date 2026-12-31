import { content } from '../rules/content/index.ts';
import { techsOf } from '../rules/research/tree.ts';
import { Notice } from './Notice.tsx';

interface Props {
  realm: string;
  era: string;
  onClose: () => void;
}

const GATE = (
  <svg viewBox="0 0 120 84" aria-hidden="true">
    <path className="rays" d="M60 60 4 30l6-10zM60 60 26 2l12-2zM60 60 54 0h12zM60 60 82 0l12 2zM60 60l50-40 6 10z" />
    <path className="walls" d="M28 34h10v42H28zM46 34h8v42h-8zM66 34h8v42h-8zM82 34h10v42H82z" />
    <path className="roof" d="M60 10 98 30H22zM22 30h76v5H22z" />
    <path className="ground" d="M14 76h92v4H14z" />
  </svg>
);

/** Tells the player that their realm has entered a new era. */
export function EraNews({ realm, era, onClose }: Props) {
  const { name } = content.eras.find(({ id }) => id === era)!;
  return (
    <Notice
      kind="era-news"
      eyebrow={`${realm} enters a new era`}
      picture={GATE}
      onClose={onClose}
      buttons={(close) => (
        <button type="button" className="button go" autoFocus onClick={close}>
          Continue
        </button>
      )}
    >
      <h2>The {name} era</h2>
      <p>
        Our cities take on a new look, and techs we left behind can still be learned.
        {!techsOf(era).length && ` The ${name} era's own techs, units and buildings are not in the game yet.`}
      </p>
    </Notice>
  );
}
