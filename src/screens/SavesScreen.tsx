import { useState } from 'react';
import { content } from '../rules/content/index.ts';
import { deleteGame } from '../saves/store.ts';
import type { SavedGame } from '../saves/store.ts';
import { Sunset } from './Sunset.tsx';
import { useSavedGames } from './useSavedGames.ts';

interface Props {
  /** Opens a saved game, and gives the reason if it cannot. */
  onOpen: (id: string, turn?: number) => Promise<string | undefined>;
  onBack: () => void;
}

const when = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function SavesScreen({ onOpen, onBack }: Props) {
  const { games, refresh } = useSavedGames();
  const [problem, setProblem] = useState<{ id: string; text: string }>();
  const [deleting, setDeleting] = useState<string>();

  const open = async (id: string, turn?: number) => {
    const text = await onOpen(id, turn);
    if (text) setProblem({ id, text });
  };
  const remove = async (id: string) => {
    try {
      await deleteGame(id);
      refresh();
    } catch (error) {
      console.error(error);
      setProblem({ id, text: 'This save could not be deleted.' });
    }
    setDeleting(undefined);
  };
  const leaderName = (game: SavedGame) => content.leaders.find((leader) => leader.id === game.leader)?.name ?? '';

  return (
    <div className="setup-screen">
      <Sunset />
      <main className="setup-scroll">
        <h1>Saved games</h1>
        {games?.length === 0 && <p className="window">No saved games yet.</p>}
        {games?.map((game) => {
          const earlier = game.turns.filter((turn) => turn < game.turn).reverse();
          return (
            <section key={game.id} className="window save">
              <header>
                <div>
                  <h2>{game.realm}</h2>
                  <p className="hint">
                    {leaderName(game)}, turn {game.turn}, {when.format(game.savedAt)}
                  </p>
                </div>
                <button type="button" className="button go" onClick={() => void open(game.id)}>
                  Play
                </button>
              </header>
              <div className="save-turns">
                <span className="field-name">Go back to</span>
                <button type="button" className="button" onClick={() => void open(game.id, game.turn)}>
                  Start of turn {game.turn}
                </button>
                {earlier.map((turn) => (
                  <button key={turn} type="button" className="button" onClick={() => void open(game.id, turn)}>
                    Turn {turn}
                  </button>
                ))}
              </div>
              <p className="hint">Playing on from an earlier turn replaces the turns after it.</p>
              {problem?.id === game.id && <p role="alert">{problem.text}</p>}
              {deleting === game.id ? (
                <div className="save-delete">
                  <span>Delete this game for good?</span>
                  <button type="button" className="button" onClick={() => setDeleting(undefined)}>
                    Keep
                  </button>
                  <button type="button" className="button danger" onClick={() => void remove(game.id)}>
                    Delete
                  </button>
                </div>
              ) : (
                <div className="save-delete">
                  <button type="button" className="button" onClick={() => setDeleting(game.id)}>
                    Delete
                  </button>
                </div>
              )}
            </section>
          );
        })}
      </main>
      <nav className="setup-buttons">
        <button type="button" className="button" onClick={onBack}>
          Back
        </button>
      </nav>
    </div>
  );
}
