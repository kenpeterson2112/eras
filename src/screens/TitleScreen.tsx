import { content } from '../rules/content/index.ts';
import { Sunset } from './Sunset.tsx';

/** The eras that have techs in the data files, so the title keeps up with them. */
const playable = content.eras.filter((era) => content.techs.some((tech) => tech.era === era.id));

export function TitleScreen() {
  return (
    <main className="title-screen">
      <Sunset />
      <div className="title-block">
        <h1>Eras</h1>
        <p>Lead a people from their first settlers through the ages.</p>
      </div>
      <p className="title-foot">
        {playable.map((era) => era.name).join(', ')} era: {content.techs.length} techs, {content.units.length} units,{' '}
        {content.buildings.length} buildings
      </p>
    </main>
  );
}
