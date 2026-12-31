import { useState } from 'react';
import { defaultSetup, makeWorld, newGame } from '../rules/new-game.ts';
import type { NewWorld } from '../rules/new-game.ts';
import type { Setup } from '../rules/state.ts';
import { MapScreen } from './MapScreen.tsx';
import { SavesScreen } from './SavesScreen.tsx';
import { SetupScreen } from './SetupScreen.tsx';
import { TitleScreen } from './TitleScreen.tsx';
import { randomSeed } from './seed.ts';
import { useGame } from './useGame.ts';

type Menu = { name: 'title' } | { name: 'saves' } | { name: 'setup' } | { name: 'preview'; world: NewWorld };

export function App() {
  const [setup, setSetup] = useState<Setup>(() => defaultSetup(randomSeed()));
  const [menu, setMenu] = useState<Menu>({ name: 'title' });
  const { playing, unsaved, begin, open, send, leave } = useGame();

  const preview = (next: Setup) => {
    setSetup(next);
    setMenu({ name: 'preview', world: makeWorld(next) });
  };
  const toTitle = () => {
    leave();
    setMenu({ name: 'title' });
  };

  // One screen for both, so beginning a previewed world does not build it again.
  const map = playing?.game.map ?? (menu.name === 'preview' ? menu.world.map : undefined);
  if (map)
    return (
      <MapScreen
        setup={playing?.game.setup ?? setup}
        map={map}
        playing={playing}
        unsaved={unsaved}
        send={send}
        onBack={playing ? toTitle : () => setMenu({ name: 'setup' })}
        onAnother={() => preview({ ...setup, seed: randomSeed() })}
        onBegin={() => menu.name === 'preview' && begin(newGame(setup, menu.world))}
      />
    );
  if (menu.name === 'saves') return <SavesScreen onOpen={open} onBack={() => setMenu({ name: 'title' })} />;
  if (menu.name === 'setup')
    return (
      <SetupScreen
        setup={setup}
        onChange={setSetup}
        onBack={() => setMenu({ name: 'title' })}
        onPreview={() => preview(setup)}
        onBegin={() => begin(newGame(setup))}
      />
    );
  return (
    <TitleScreen
      onContinue={open}
      onSaves={() => setMenu({ name: 'saves' })}
      onNewGame={() => {
        setSetup({ ...setup, seed: randomSeed() });
        setMenu({ name: 'setup' });
      }}
    />
  );
}
