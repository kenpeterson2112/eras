# Design decisions checklist

The design doc's rules, ticked once the game follows them. "In data" means the numbers are
in `data/` but nothing uses them yet.

## In data

- [x] Six eras, one veteran level per era: `eras.json`
- [x] Tile yields, movement costs and stack limits: `terrain.json`
- [x] Ancient units: `units.json`
- [x] 28 Ancient techs and their seven links, from the tech tree draft: `techs.json`
- [x] Ancient buildings and the Palace: `buildings.json`
- [x] Special resources: `resources.json`
- [x] Ancient leaders: `leaders.json`
- [x] Governments: `governments.json`
- [x] Which face holds each era's main and minor wonders: `wonders.json`
- [x] Puzzle types: `puzzles.json`
- [x] Combat, sight, upgrades, build slots, catch-up and era-exit numbers: `rules.json`

## Assumed where the doc is silent

Change any of these in `data/` if they are wrong.

- City radius is 2 tiles.
- Entering any water tile costs a ship 1 move.
- Caravans and Envoys move 1 tile.
- The Scout has no attack or defense yet.
- The map is made of hexes, which the doc still lists as an open question.
- Rivers run along tile edges, about one for every 40 land tiles. Their numbers are in `map.json`.
- The map maker does not place plains or tundra, because Map forge does not either.
- A unit that has not moved can always step onto a tile beside it, whatever the cost.
- "First settlers", the doc's own opening, is the default. "Head start" (a small capital and a few units,
  with one more settler) is an extra.
- Cities stand at least 3 tiles apart, not on mountains, and not on another realm's land.
- Founding a city needs a move left, and the settlers become the city.
- City names after the capital are a list for each leader in `leaders.json`.
- A move is planned from what the player can see. If something hidden is in the way, the unit stops short.
- Until stage 6, rivals only found cities with the settlers they start with.
- Classical and Medieval cities are drawn once a civ reaches those eras. Later eras use the Medieval look for now.
- A unit's production cost is left out until stage 3, when costs become a mix of resources.

## Decided while playing

- Only scouts can enter mountains (Dec 30). Which units may enter a terrain is `onlyFor` in `terrain.json`.
- Workers cannot enter mountains, so a mountain gives 3 ore at most early on. Engineers can improve them in a later era.
- Idea for stage 7: place some strategic and luxury resources on mountains.
- A start spot needs room around it that can be reached without crossing mountains.

## Rules by stage

- [x] Stage 1: hex map from a seed, sight and fog, movement range, stack limits
- [x] Stage 2: moving, zone of control, founding cities, end turn, saves
- [ ] Stage 3: yields, growth, build slots, workers
- [ ] Stage 4: battles, archers, fortifying, veterans, upgrades, barbarians, huts
- [ ] Stage 5: research, links, level 3 unlocks, leaving an era, catch-up
- [ ] Stage 6: computer rivals and the simulation
- [ ] Stage 7: special resources, trade, routes, upkeep, corruption, happiness
- [ ] Stage 8: diplomacy, culture, borders, capture, governments
- [ ] Stage 9: intervention charges, leader specialties, two puzzles
- [ ] Stage 10: wonders, victories, Final era
- [ ] Stage 11: Classical era
- [ ] Stage 12: Medieval era
