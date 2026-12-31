/** Barbarians fly no civ's colour. */
const WILD = '#c4ab8a';
export const colorOf = (colors: string[], civ: number) => colors[civ] ?? WILD;

/** A small picture for each kind of unit, as an SVG path in a 24 by 24 box. */
const ICONS: Record<string, string> = {
  civilian: 'M3 14V8q9-6 18 0v6zM7 15a3 3 0 1 0 .01 0zM17 15a3 3 0 1 0 .01 0z',
  scout: 'M12 2a10 10 0 1 0 .01 0zM16.5 7.5l-3 6-6 3 3-6z',
  melee: 'M12 2l7 3v7q0 6-7 10-7-4-7-10V5zM11 6v5H8v2h3v5h2v-5h3v-2h-3V6z',
  ranged: 'M5 3q14 2 16 16l-2 .5Q17 7 5 5zM4 20l1-5 2 1.6L16 7l1 1-9.4 9L9 19z',
  mounted: 'M8 21q-1-6 3-9l-4 1-2-3 7-6 1-2 2 2q6 3 5 17z',
  siege: 'M4 20h16v-2h-3L13 9l7-4-1-2L9 9l1 2-4 7H4z',
  ship: 'M11 2v11H4zM13 5v8h6zM2 15h20l-4 6H6z',
};

export const unitIcon = (kind: string) => ICONS[kind] ?? ICONS.melee;
