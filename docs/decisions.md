# Design decisions checklist

The design doc's rules, ticked once the game follows them. "In data" means the numbers are
in `data/` but nothing uses them yet.

## In data

- [x] Six eras, one veteran level per era: `eras.json`
- [x] Tile yields, movement costs and stack limits: `terrain.json`
- [x] Ancient units: `units.json`
- [x] 28 Ancient techs and their seven links, from the tech tree draft: `techs.json`
- [x] Ancient buildings and the Palace: `buildings.json`
- [x] Farms, mines and roads: `improvements.json`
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
- Rivers run along tile edges, about one for every 28 land tiles. Their numbers are in `map.json`.
- The map maker does not place plains or tundra, because Map forge does not either.
- A unit that has not moved can always step onto a tile beside it, whatever the cost.
- "First settlers", the doc's own opening, is the default. "Head start" (a small capital and a few units,
  with one more settler) is an extra.
- Cities stand at least 3 tiles apart, not on mountains, and not on another realm's land.
- Founding a city needs a move left, and the settlers become the city.
- City names after the capital are a list for each leader in `leaders.json`.
- A move is planned from what the player can see. If something hidden is in the way, the unit stops short.
- Until stage 6, rivals only settle, up to four cities, and put up buildings. They do not use workers yet.
- Classical and Medieval cities are drawn once a civ reaches those eras. Later eras use the Medieval look for now.

### Cities and workers

- Costs of units and buildings, in wood and ore: `units.json` and `buildings.json`.
- Settlers take one citizen from the city, which has to be size 2 or more.
- A city's own tile always gives at least 2 food, 2 wood and 2 ore.
- Each citizen eats 2 food. The food box gets steeper after size 8, for when Aqueducts arrive.
- A city stores up to 30 wood and 30 ore, plus 5 of each per size. Anything over that is lost until gold exists.
- One project takes at most 5 wood and 5 ore a turn, plus 1 of each per size.
- Citizens pick their own tiles: enough food first, then what the city is told to favour. The player can place any of them.
- A Granary's pantry fills with food the box has no room for, and is eaten before the box when food runs short.
- A Workshop adds a quarter to wood and ore. A Harbour adds 1 food to each coast tile worked.
- Farms go on grassland and plains (1 food, 4 turns), mines on hills and desert (1 ore, 5 turns), roads on any land (2 turns).
- A worker who stays on a finished farm or mine adds 1 more of the same.
- Workers level up after 3, 8 and 16 jobs, and each level works a quarter faster. Workers on one tile add up.
- Unfinished work stays on the tile. Workers cannot build on another realm's land.
- Cities count as having a road.
- A first city starts with the Palace.
- Everything in the Ancient list can be built from the start, until stage 5 brings research.
- Left for later: clearing forest, selling extra stock, sending food between cities.

## Decided while playing

- Only scouts can enter mountains (Dec 30). Which units may enter a terrain is `onlyFor` in `terrain.json`.
- Units take turns by themselves: any made this turn first, then oldest to newest. When one is done or put away, the next that can move is picked and
  the map centres on it. Units told to stay or busy working are skipped. Stage 4 should skip fortified units too.
- Land is broken into patches: small woods, lines of hills, and more rivers. The coasts are still Map forge's.
- Every start has at least 5 grassland or plains, 3 forest and 3 hills in reach of its first city. A few tiles are changed
  before the game begins where that is not so. The numbers are `starts.needs` in `map.json`.
- Still open: a small yield of wood or ore on every tile. Not built until Ken decides.
- City names and unit badges stay on their own tile and never catch a tap, so the tile behind is always free.
- The city screen is a low panel, a third of a phone's height at most, and the rest of the screen shows the city's land.
  Buildings that do nothing yet are kept off its list until the stage that gives them a use.
- Workers cannot enter mountains, so a mountain gives 3 ore at most early on. Engineers can improve them in a later era.
- Idea for stage 7: place some strategic and luxury resources on mountains.
- A start spot needs room around it that can be reached without crossing mountains.

## Idea for later: zooming into a city

Not started. The wish is to zoom from the whole map right down into a city where each building can be seen,
and back out, with no cut. The city panel already lies over the live map, so this can grow out of it:

- Let the camera come closer than it does now, and lower, when it is over a city. Crossing a set distance opens
  the city panel, and zooming back out past it closes the panel.
- Give each building in `buildings.json` its own model and a fixed plot in the city, so a new Granary appears
  where it was built. The houses fill in around the plots.
- Build the detailed city only when the camera gets near, and fade it in over the simple one, so the far view stays fast.
- Tile numbers fade out as the camera closes in. Projects under way could show as scaffolding.

## Rules by stage

- [x] Stage 1: hex map from a seed, sight and fog, movement range, stack limits
- [x] Stage 2: moving, zone of control, founding cities, end turn, saves
- [x] Stage 3: yields, growth, build slots, workers
- [ ] Stage 4: battles, archers, fortifying, veterans, upgrades, barbarians, huts
- [ ] Stage 5: research, links, level 3 unlocks, leaving an era, catch-up
- [ ] Stage 6: computer rivals and the simulation
- [ ] Stage 7: special resources, trade, routes, upkeep, corruption, happiness
- [ ] Stage 8: diplomacy, culture, borders, capture, governments
- [ ] Stage 9: intervention charges, leader specialties, two puzzles
- [ ] Stage 10: wonders, victories, Final era
- [ ] Stage 11: Classical era
- [ ] Stage 12: Medieval era
