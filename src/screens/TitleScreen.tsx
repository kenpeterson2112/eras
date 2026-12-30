import { useState } from 'react';
import { content } from '../rules/content/index.ts';
import { Sunset } from './Sunset.tsx';
import { useSavedGames } from './useSavedGames.ts';

/** The eras that have techs in the data files, so the title keeps up with them. */
const playable = content.eras.filter((era) => content.techs.some((tech) => tech.era === era.id));

interface Props {
  /** Opens a saved game, and gives the reason if it cannot. */
  onContinue: (id: string) => Promise<string | undefined>;
  onSaves: () => void;
  onNewGame: () => void;
}

export function TitleScreen({ onContinue, onSaves, onNewGame }: Props) {
  const { games, failed } = useSavedGames();
  const [problem, setProblem] = useState<string>();
  const last = games?.[0];
  return (
    <main className="title-screen">
      <Sunset />
      <div className="title-block">
        <h1>Eras</h1>
        <p>Lead a people from their first settlers through the ages.</p>
        <div className="title-buttons" style={{ visibility: games ? 'visible' : 'hidden' }}>
          {last && (
            <button type="button" className="button go" onClick={() => void onContinue(last.id).then(setProblem)}>
              Continue
              <small>
                {last.realm}, turn {last.turn}
              </small>
            </button>
          )}
          <button type="button" className={last ? 'button' : 'button go'} onClick={onNewGame}>
            New game
          </button>
          {last && (
            <button type="button" className="button" onClick={onSaves}>
              Saved games
            </button>
          )}
        </div>
        {problem && <p role="alert">{problem}</p>}
        {failed && <p role="alert">This browser is not letting the game save, so a game will be lost when you close the page.</p>}
      </div>
      <p className="title-foot">
        {playable.map((era) => era.name).join(', ')} era: {content.techs.length} techs, {content.units.length} units,{' '}
        {content.buildings.length} buildings
      </p>
    </main>
  );
}
