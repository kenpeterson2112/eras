import { content, leaderOf, techType } from '../rules/content/index.ts';
import { watchLink } from './link.ts';
import type { CivRecord, GameRecord } from './play.ts';

/** How far from its fair share of wins a style or a prize has to be before it is flagged, and how sure that is. */
const TOO_STRONG = 1.5;
const TOO_WEAK = 0.5;
const SURE = 2.5;
/** Share of first picks, or of a realm's units, that one thing can take before it is flagged. */
const RUSHED = 0.6;
/** Share of a city's turns with nothing to build, or a store too full, before it is flagged. */
const WASTED = 0.35;
/** The number of techs that count as an opening. */
const OPENING = 5;

const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);
const mean = (numbers: number[]) => (numbers.length ? sum(numbers) / numbers.length : 0);
const one = (n: number) => n.toFixed(1);
const percent = (share: number) => `${Math.round(share * 100)}%`;
export function median(numbers: number[]): number {
  const sorted = [...numbers].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : sorted.length ? (sorted[middle - 1] + sorted[middle]) / 2 : 0;
}

/** A civ and how many it played against, itself included. */
interface Seat {
  civ: CivRecord;
  of: number;
}

/** Wins against the wins that luck alone would give. */
export function winRate(seats: Seat[]) {
  const wins = seats.filter(({ civ }) => civ.won).length;
  const fair = sum(seats.map(({ of }) => 1 / of));
  const spread = Math.sqrt(sum(seats.map(({ of }) => (1 / of) * (1 - 1 / of))));
  const times = fair ? wins / fair : 0;
  const sure = spread > 0 && Math.abs(wins - fair) / spread >= SURE;
  return { wins, share: seats.length ? wins / seats.length : 0, fair: seats.length ? fair / seats.length : 0, times, strong: sure && times >= TOO_STRONG, weak: sure && times <= TOO_WEAK };
}

const table = (head: string[], rows: (string | number)[][]) =>
  [head, head.map((_, i) => (i ? '---:' : '---')), ...rows].map((row) => `| ${row.join(' | ')} |`).join('\n');

/** Everything a batch of games had to say, as a page of Markdown with the warnings first. */
export function report(games: GameRecord[], mostTurns: number): string {
  const seats = games.flatMap(({ civs, ending }) => (ending === 'finished' ? civs.map((civ): Seat => ({ civ, of: civs.length })) : []));
  const civs = seats.map(({ civ }) => civ);
  const finished = games.filter(({ ending }) => ending === 'finished');
  const stalled = games.filter(({ ending }) => ending === 'stalled');
  const broken = games.filter(({ ending }) => ending === 'broken');
  const flags: string[] = [];
  const named = (game: GameRecord) => `[${game.setup.seed}](${watchLink(game.setup)})`;

  for (const game of broken) flags.push(`**Broken game** ${named(game)}: ${game.error}`);
  if (stalled.length) flags.push(`**${stalled.length} stalled**: nobody finished the era by turn ${mostTurns}. ${stalled.slice(0, 5).map(named).join(', ')}`);

  const styles = content.archetypes.map(({ id, name }) => {
    const mine = seats.filter(({ civ }) => civ.style === id);
    const rate = winRate(mine);
    if (rate.strong) flags.push(`**${name}** wins ${one(rate.times)} times its fair share.`);
    if (rate.weak) flags.push(`**${name}** wins only ${one(rate.times)} times its fair share.`);
    return { name, rate, civs: mine.map(({ civ }) => civ) };
  });

  const prizes = content.techLinks.flatMap(({ prize, techs }) => {
    if (!prize) return [];
    const holders = seats.filter(({ civ }) => civ.prizes.some(([id]) => id === prize.id));
    const rate = winRate(holders);
    if (rate.strong) flags.push(`Whoever holds **${prize.name}** wins ${one(rate.times)} times their fair share.`);
    if (finished.length && !holders.length) flags.push(`Nobody ever won **${prize.name}**.`);
    const turns = holders.flatMap(({ civ }) => civ.prizes.filter(([id]) => id === prize.id).map(([, turn]) => turn));
    return [{ name: prize.name, techs, won: holders.length, turn: median(turns), rate }];
  });

  const openings = content.techs.map(({ id, name, face, level }) => {
    const first = civs.filter(({ techs }) => techs[0]?.[0] === id).length;
    const early = civs.filter(({ techs }) => techs.slice(0, OPENING).some(([tech]) => tech === id)).length;
    const learned = civs.flatMap(({ techs }) => techs.filter(([tech]) => tech === id).map(([, turn]) => turn));
    if (civs.length && first / civs.length > RUSHED) flags.push(`**${name}** is the first tech in ${percent(first / civs.length)} of openings.`);
    if (civs.length && !learned.length) flags.push(`Nobody ever learned **${name}**.`);
    return { name, face, level, first, early, learned };
  });

  const all = Math.max(1, civs.length);
  const makes = (id: string) => sum(civs.map(({ made }) => made[id] ?? 0));
  const fighters = content.units.filter(({ attack, waitsFor }) => attack > 0 && !waitsFor);
  const army = sum(fighters.map(({ id }) => makes(id)));
  for (const { id, name, domain } of fighters) {
    if (army && makes(id) / army > RUSHED) flags.push(`**${name}** are ${percent(makes(id) / army)} of all fighters built.`);
    if (army && !makes(id)) flags.push(`Nobody ever built **${name}**${domain === 'sea' ? ', as the computer does not sail yet' : ''}.`);
  }
  const idle = mean(civs.map((civ) => civ.idle));
  const full = mean(civs.map((civ) => civ.full));
  if (idle > WASTED) flags.push(`Cities have nothing to build in ${percent(idle)} of their turns.`);
  if (full > WASTED) flags.push(`A store of wood or ore is full in ${percent(full)} of city turns, so what comes in is wasted.`);

  const lengths = finished.map(({ turns }) => turns);
  const spans = (label: string, key: 'size' | 'shape', names: Record<string, { name: string }>) =>
    Object.entries(names).flatMap(([id, { name }]) => {
      const turns = finished.filter(({ setup }) => setup[key] === id).map((game) => game.turns);
      return turns.length ? [[`${label} ${name.toLowerCase()}`, turns.length, median(turns), Math.min(...turns), Math.max(...turns)]] : [];
    });
  const paced = [1, 2, 3, 5, 8, 10, 12, 15, 18].flatMap((nth) => {
    const turns = civs.flatMap(({ techs }) => (techs[nth - 1] ? [techs[nth - 1][1]] : []));
    return turns.length ? [[`Tech ${nth}`, median(turns), percent(turns.length / all)]] : [];
  });
  const byLength = [...finished].sort((a, b) => a.turns - b.turns);
  const samples = [...new Set([...byLength.slice(0, 3), ...byLength.slice(-3)])];

  return [
    `# Simulation report`,
    `${games.length} games: ${finished.length} finished, ${stalled.length} stalled, ${broken.length} broken. Every seat is played by the computer. ` +
      `A game ends when the first realm finishes the ${content.eras.find(({ id }) => id === content.rules.ending.finalEra)!.name} era.`,
    lengths.length ? `Half the games end by **turn ${median(lengths)}**. The shortest took ${Math.min(...lengths)} turns, the longest ${Math.max(...lengths)}.` : '',
    '## Red flags',
    flags.length ? flags.map((flag) => `- ${flag}`).join('\n') : 'None.',
    '## Styles',
    'A fair share is what luck alone would give: 1 win in 3 with three realms, 1 in 5 with five.',
    table(
      ['Style', 'Games', 'Wins', 'Fair share', 'Times fair', 'Score', 'Techs', 'Cities', 'Fighters'],
      styles.map(({ name, rate, civs: mine }) => [
        name, mine.length, percent(rate.share), percent(rate.fair), one(rate.times), one(mean(mine.map(({ score }) => score))),
        one(mean(mine.map(({ techs }) => techs.length))), one(mean(mine.map(({ cities }) => cities.length))),
        one(mean(mine.map(({ made }) => sum(fighters.map(({ id }) => made[id] ?? 0))))),
      ]),
    ),
    '## Leaders',
    'Leaders have no bonuses yet, so any difference here is luck.',
    table(['Leader', 'Games', 'Wins', 'Times fair'], content.leaders.map(({ id }) => {
      const mine = seats.filter(({ civ }) => civ.leader === id);
      const rate = winRate(mine);
      return [leaderOf(id).name, mine.length, percent(rate.share), one(rate.times)];
    })),
    '## Length',
    table(['Map', 'Games', 'Middle', 'Shortest', 'Longest'], [...spans('Size:', 'size', content.map.sizes), ...spans('Shape:', 'shape', content.map.shapes)]),
    '## Research',
    table(['Pace', 'Middle turn', 'Realms that got there'], paced),
    table(['Tech', 'Face and level', 'Taken first', `In the first ${OPENING}`, 'Learned by', 'Middle turn'], openings.map(({ name, face, level, first, early, learned }) => [
      name, `${face} ${level}`, percent(first / all), percent(early / all), percent(learned.length / all), learned.length ? median(learned) : '',
    ])),
    '## Prizes',
    table(['Prize', 'Link', 'Won in', 'Middle turn', 'Holder wins, times fair'], prizes.map(({ name, techs, won, turn, rate }) => [
      name, techs.map((id) => techType(id).name).join(' and '), percent(won / Math.max(1, finished.length)), turn, one(rate.times),
    ])),
    '## Cities, units and buildings',
    `Each realm ends with ${one(mean(civs.map(({ cities }) => cities.length)))} cities and ${one(mean(civs.map(({ gold }) => gold)))} gold unspent. ` +
      `Cities have nothing to build in ${percent(idle)} of their turns, and a full store in ${percent(full)}.`,
    `Each realm is robbed ${one(mean(civs.map(({ robbed }) => robbed)))} times, clears ${one(mean(civs.map(({ cleared }) => cleared)))} camps, and wins ` +
      `${one(mean(civs.map(({ wins }) => wins)))} battles for every ${one(mean(civs.map(({ losses }) => losses)))} it loses. Disorder waits for happiness to join the game.`,
    table(['Made', 'For each realm', 'Realms that made one'], [...content.units, ...content.buildings].filter(({ waitsFor }) => !waitsFor).map(({ id, name }) => [
      name, one(makes(id) / all), percent(civs.filter(({ made }) => made[id]).length / all),
    ])),
    '## Games to watch',
    'Each link plays the same game again on the map, as long as the rules have not changed since.',
    table(['Game', 'Map', 'Turns', 'Winner'], samples.map((game) => {
      const winner = game.civs.find(({ won }) => won)!;
      return [named(game), `${content.map.sizes[game.setup.size].name}, ${content.map.shapes[game.setup.shape].name.toLowerCase()}`, game.turns,
        `${leaderOf(winner.leader).name}, ${content.archetypes.find(({ id }) => id === winner.style)!.name.toLowerCase()}`];
    })),
  ].filter(Boolean).join('\n\n') + '\n';
}
