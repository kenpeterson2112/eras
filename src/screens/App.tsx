import { useState } from 'react';
import { makeMap } from '../rules/map/make-map.ts';
import { defaultSetup, newGame } from '../rules/new-game.ts';
import type { GameState, Setup } from '../rules/state.ts';
import { MapScreen } from './MapScreen.tsx';
import { SetupScreen } from './SetupScreen.tsx';
import { TitleScreen } from './TitleScreen.tsx';
import { randomSeed } from './seed.ts';
import type { GameMap } from '../rules/map/map.ts';

type Screen =
  | { name: 'title' }
  | { name: 'setup' }
  | { name: 'preview'; map: GameMap }
  | { name: 'game'; game: GameState };

export function App() {
  const [setup, setSetup] = useState<Setup>(() => defaultSetup(randomSeed()));
  const [screen, setScreen] = useState<Screen>({ name: 'title' });

  const preview = (next: Setup) => {
    setSetup(next);
    setScreen({ name: 'preview', map: makeMap(next) });
  };
  const begin = (map?: GameMap) => setScreen({ name: 'game', game: newGame(setup, map) });

  if (screen.name === 'title') return <TitleScreen onNewGame={() => setScreen({ name: 'setup' })} />;
  if (screen.name === 'setup')
    return (
      <SetupScreen
        setup={setup}
        onChange={setSetup}
        onBack={() => setScreen({ name: 'title' })}
        onPreview={() => preview(setup)}
        onBegin={() => begin()}
      />
    );
  // One screen for both, so beginning a previewed world does not build it again.
  return (
    <MapScreen
      setup={setup}
      map={screen.name === 'preview' ? screen.map : screen.game.map}
      game={screen.name === 'game' ? screen.game : undefined}
      onBack={() => setScreen({ name: 'setup' })}
      onAnother={() => preview({ ...setup, seed: randomSeed() })}
      onBegin={() => screen.name === 'preview' && begin(screen.map)}
    />
  );
}
