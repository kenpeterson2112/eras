import { techType } from '../content/index.ts';
import type { Perk, UnitType, Who } from '../content/index.ts';
import type { GameState } from '../state.ts';
import { lockedLinks } from './tree.ts';

/** What perks are worked out from: what each realm knows, and the prizes it has won. */
export type Learned = Pick<GameState, 'research' | 'contested'>;

/** Every perk of one kind that a realm has from its techs and links. Barbarians have none. */
export function perksOf<D extends Perk['does']>({ research, contested }: Learned, civ: number, does: D): Extract<Perk, { does: D }>[] {
  const known = research[civ]?.known;
  if (!known?.length) return [];
  const links = lockedLinks(known).filter(({ prize }) => !prize || contested[prize.id] === civ);
  return [...known.map(techType), ...links].flatMap(({ perk }) => (perk?.does === does ? [perk as Extract<Perk, { does: D }>] : []));
}

export const isFor = (who: Who | undefined, { id, kind }: UnitType) =>
  !who || !!who.units?.includes(id) || !!who.kinds?.includes(kind);

export const total = <T>(rows: T[], amount: (row: T) => number) => rows.reduce((sum, row) => sum + amount(row), 0);
