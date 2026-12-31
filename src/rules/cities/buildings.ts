import { buildingType, content } from '../content/index.ts';
import type { Building, Cost } from '../content/index.ts';
import type { City } from '../state.ts';

/** The buildings doing their job: all but the damaged ones. */
export const workingBuildings = ({ buildings, damaged }: City): Building[] =>
  buildings.filter((id) => !damaged.includes(id)).map(buildingType);

/** The Palace marks the capital, even while it is damaged. */
export const isCapital = ({ buildings }: City) => buildings.includes('palace');

/** Wood and ore to mend a damaged building. */
export function repairCost(id: string): Cost {
  const { cost } = buildingType(id);
  const share = (amount: number) => Math.ceil(amount * content.rules.repairs.shareOfCost);
  return { wood: share(cost.wood), ore: share(cost.ore) };
}

/** Gold to have it mended at once instead. */
export function repairGold(id: string): number {
  const { wood, ore } = repairCost(id);
  return (wood + ore) * content.rules.repairs.goldPerShield;
}
