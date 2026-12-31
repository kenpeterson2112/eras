import { content, leaderOf } from '../rules/content/index.ts';
import { standings } from '../rules/ending.ts';
import type { GameState, Outcome } from '../rules/state.ts';
import { Notice } from './Notice.tsx';
import { cityCount, count } from './words.ts';

interface Props {
  game: GameState;
  outcome: Outcome;
  /** The civ of the person playing, or none if they only watched. */
  player?: number;
  onClose: () => void;
  /** Leaves the game. */
  onLeave: () => void;
}

/** How the game ended, with every realm's score. */
export function EndNews({ game, outcome, player, onClose, onLeave }: Props) {
  const { civs, turn, research } = game;
  const { name } = content.eras.find(({ id }) => id === content.rules.ending.finalEra)!;
  const won = outcome.winner === player;
  return (
    <Notice
      kind="end-news"
      eyebrow={won ? 'Victory' : 'The game is over'}
      onClose={onClose}
      buttons={(close) => (
        <div className="pair">
          <button type="button" className="button" onClick={close}>Look around</button>
          <button type="button" className="button go" autoFocus onClick={onLeave}>Main menu</button>
        </div>
      )}
    >
      <h2>{civs[outcome.winner].realm} finished the {name} era first</h2>
      <p>{won ? 'We won' : 'They won'} on turn {turn}.</p>
      <ol className="standings">
        {standings(outcome).map((civ) => (
          <li key={civ} className={civ === player ? 'ours' : undefined}>
            <i style={{ background: leaderOf(civs[civ].leader).color }} />
            <b>{civs[civ].realm}</b>
            <span>{civ === outcome.winner ? 'Winner' : count(outcome.scores[civ], 'point')}</span>
            <small>{count(research[civ].known.length, 'tech')}, {cityCount(game, civ)}</small>
          </li>
        ))}
      </ol>
    </Notice>
  );
}
