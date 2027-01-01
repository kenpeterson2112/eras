# Design decisions checklist

The design doc's rules, ticked once the game follows them. "In data" means the numbers are
in `data/` but nothing uses them yet.

## In data

- [x] Six eras, one veteran level per era: `eras.json`
- [x] Tile yields, movement costs and stack limits: `terrain.json`
- [x] Ancient units: `units.json`
- [x] 20 Ancient techs, their seven links and four prizes: `techs.json`
- [x] Eight styles of play for the computer: `archetypes.json`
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
- Farms go on grassland and plains (1 food, 4 turns), mines on hills and desert (1 ore, 5 turns), roads on any land (3 turns).
- A worker who stays on a finished farm or mine adds 1 more of the same.
- Workers level up after 3, 8 and 16 jobs, and each level works a quarter faster. Workers on one tile add up.
- Unfinished work stays on the tile. Workers cannot build on another realm's land.
- Cities count as having a road.
- A first city starts with the Palace.
- Left for later: clearing forest, selling extra stock, sending food between cities.

### Fighting

Agreed with Ken (Dec 31), in `rules.json`:

- The loser of each round loses 2 hit points. Fortifying adds 50% defense, and a Palisade another 50% in its city.
  Archers fortified in a city defend at 2, and gain nothing from fortifying in the open.
- A shot is three rounds and takes at most half the target's health. Scouts have 0 attack and 1 defense.
- 3 points make a veteran: 1 for a battle won or a camp cleared, half for a shot that hits.
- Camps, raids and huts: how many, how often, and what they give.
- Only barbarians can be fought until war arrives with diplomacy in stage 8.
- Raiders who reach a city with nobody to fight for it take half its wood and ore, cost it a citizen, damage one random building,
  and leave. A city of size 1 keeps its citizen.
- Units never upgrade within an era, only from an obsolete unit to a later one. Nothing is obsolete before the
  Classical era, so upgrades are built then.
- Gold starts now. Until stage 7 it only pays for repairs.

Assumed:

- A repair costs half of what the building did, or 2 gold for each point of that to have it at once.
- A winner moves into the emptied tile, except siege units and any unit that would leave a city to do it.
- Fortifying takes the rest of the turn. Units heal every turn, whatever they did.
- Every start has 2 huts within 9 steps on foot, where its island has room (1 on few, 3 on many).
- Half of all camps come at once on the first day, out of everyone's sight, and at least 5 tiles from each other.
  Each new camp goes in raiding range of the civ that has the fewest, where there is room.
  Raiders only set out for a city within 14 tiles on foot, and leave a unit in the open alone if their odds are below 40%.
- A hut only gives a settlement where the realm could have founded a city itself, and once it has a capital. Otherwise it gives a unit.
- Boarding or leaving a ship takes the rest of a unit's turn. Ships cannot be attacked until rivals can be.
- Saves from stage 3 get barbarians, but no huts, because their land is already explored.

### Research

Agreed with Ken (Dec 31):

- A tech needs every tech in the levels below it on its face, and nothing else.
- Archers, Horsemen and Spearmen arrive at different points of the era, not all together at military level 3.
- One tech at a time, with up to three lined up. About one every 5 or 6 turns early on, and about 10 turns each by the
  Medieval era. There is one pace, with no setting for the length of a game.
- Seven single links in the Ancient era. Four of them, one on each seam between faces, give a prize to the first realm to make them,
  and to nobody else: Ledgers, Horse Archers, Faster farms and Star Charts.
- Leaving the Ancient era takes level 2 on every face, 75% of its beakers, 6 units, 6 buildings, and 4 farms or mines.
- A discovery is told in a window of its own: what was found, what it brings, and what comes next, with OK and Change.
  It closes by itself.
- Techs left behind can still be learned in the next era.
- Units keep their costs for now.

Assumed:

- Archers come with Archery, Spearmen with Bronze Working, Horsemen with Horseback Riding, Chariots with Mapmaking and Galleys with
  Seafaring. Granaries come with Pottery, Scriptoriums with Writing, Shrines with Mysticism and Harbours with Seafaring.
  Caravans and Envoys wait for trade and diplomacy. Everything else can be made from the start. Huts and the head start can still
  give Archers and Horsemen early.
- The Trebuchet has no tech yet. Still open.
- Horse Archers have 2 attack, 1 defense, 2 moves, and shoot from 2 tiles away. They cost 12 wood and 10 ore.
- Irrigation goes over a farm (4 turns) and brings it to 2 food.
- Science each turn is 6 from the capital, 0.2 from every city and 0.05 from every citizen, so a realm with many cities does not run away. A Scriptorium adds a quarter in its city.
- Leftover beakers go to the next tech, or are kept until one is picked. A tech that is put aside keeps its beakers.
- When nothing is lined up the discovery window waits for a pick, and Auto end turn waits too.
- Two, three or four links in one era add 3%, 6% or 10% to science.
- Every discovery takes a tenth off what the tech still costs everyone else, up to 30% of its price.
- A bonus of a few percent is rounded in the realm's favour, so it is worth at least 1.
- Huts give 20 beakers, 15 times in 100. Gold went from 55 to 40 to make room.
- A realm enters the next era by itself at the end of the turn it has done everything.
- Bonuses that need happiness, trade, corruption, special resources, puzzles, wonders or unit upgrades say so, and start when those arrive.
- Saves from stage 4 start with nothing known, and keep the units they have.

### Rivals and simulation

Agreed with Ken (Dec 31):

- 3 realms on a small map, 4 on a standard one and 5 on a large one, the player included.
- For now the game ends when the first realm finishes the Ancient era, and that realm wins. The others are ranked by score:
  1 for each tech, 2 for each city and 5 for each wonder, in `rules.json`. Nobody can build a wonder before stage 10, so those count from then.
- Rivals see only what a player in their seat would see, and send the same commands.

Assumed:

- Each rival is dealt one of the eight styles from the seed, never the same one twice in a game. What each style chases is a proposal: `archetypes.md`.
- Rivals are at peace with each other and with the player until stage 8, so their armies only fight barbarians. They do not sail yet.
- A game nobody has won after 250 turns counts as stalled in the simulation.
- A style is flagged when it wins 1.5 times its fair share or more, or half of it or less, and luck alone is unlikely to explain it.
- Horse Archers can be made for the whole game for now. They should end with the era once the Classical era arrives in stage 11.
- Saves from stage 5 keep the techs that are still in the tree. What was spent on the others comes back as beakers.

## Decided while playing

- Only scouts can enter mountains (Dec 30). Which units may enter a terrain is `onlyFor` in `terrain.json`.
- Units take turns by themselves: any made this turn first, then oldest to newest. When one is done or put away, the next that can move is picked and
  the map centres on it. Units told to stay or busy working are skipped.
- Go to (Ken, Dec 31): hold a tile to send the picked unit there, over as many turns as it takes. It goes on by itself as each turn
  begins, and the unit cycle skips it. Assumed: land nobody has seen counts as open ground until the unit gets there, and a trip
  ends when raiders come within 2 tiles or there is no way on. Any other order ends it too.
- Auto end turn (Ken, Dec 31): a tick box beside End turn. A turn then ends by itself once every unit has its orders. A turn with no
  unit to order always waits for the button. Assumed: it also waits while a city has nothing to build or a panel is open, and the
  browser remembers the choice.
- What a discovery hut gives is shown in a window of its own (Ken, Dec 31).
- When a turn passes, only tech discoveries are told, and the game goes to the screen of each city that finished something other than
  a unit, one after another, before the units (Ken, Dec 31). Assumed: repairs count as finished, a new era still gets its window, and
  a raid on a city is still told. Ken agreed to keep bad news. Answers to the player's own orders stay.
- Farms, mines and roads are drawn to be seen at a glance (Ken, Dec 31): red roofs, sheaves and fences, a tall hoist over each mine
  and ore on the ground, and pale roads with dark edges.
- Two cities that reach the same tile can swap it at any time, for free (Ken, Dec 31). The map names the city that works it, and one
  tap gives it to the other.
- Fights are acted out on the map with the camera a little closer (Ken, Dec 31). Each blow shown is a round the rules rolled. The result
  is told once the fight has been seen. Assumed: only the player's own fights are shown, a tap skips them, and a device set to reduce
  motion shows none.
- After each of the player's fights a small card shows both sides' health and who won (Ken, Dec 31). A tap closes it. Assumed: it closes
  by itself after 12 seconds, two show at once, and nothing waits for them.
- Auto explore for scouts (Ken, Dec 31): a scout goes to the nearest place that shows something unseen, turn after turn. Assumed: it opens
  huts on its way, stops for orders when raiders are within 2 tiles, and stops when it has seen all it can walk to.
- Sentry (Ken, Dec 31): a unit sleeps until raiders are seen within 2 tiles of it, then asks for orders. Any unit can do it. A fortified
  unit sleeps on, and defends better. Dug-in camp guards wake nobody.
- Inside a city, food, wood and ore stand in a thin column at the left of the screen: what comes in each turn, what is stored, and a
  fill that rises to the limit (Ken, Dec 31). A rate is a plus or "Flat", never a minus. Food fills towards the next citizen, and a
  city that is running out of food says so beside its name.
- A city's second build slot opens at size 5, not 3, so early building is slower and there are fewer units to handle (Ken, Dec 31).
- Units keep their costs until upkeep arrives in stage 7 (Ken, Dec 31).
- A galley can enter any coastal tile that has been seen, whether or not the land beside it has (Ken, Dec 31).
- Land is broken into patches: small woods, lines of hills, and more rivers. The coasts are still Map forge's.
- Every start has at least 5 grassland or plains, 3 forest and 3 hills in reach of its first city. A few tiles are changed
  before the game begins where that is not so. The numbers are `starts.needs` in `map.json`.
- Still open: a small yield of wood or ore on every tile. Not built until Ken decides.
- City names and unit badges stay on their own tile and never catch a tap, so the tile behind is always free.
- The city screen is a low panel, a third of a phone's height at most, and the rest of the screen shows the city's land.
  Buildings that do nothing yet are kept off its list until the stage that gives them a use.
- Workers cannot enter mountains, so a mountain gives 3 ore at most early on. Engineers can improve them in a later era.
- Agreed for stage 7 (Dec 31): a "finish now" button in the city pays gold to complete what is being built, at 2 gold for each
  wood or ore still missing, the same rate as an instant repair. Once per city per turn, and never for wonders.
  This comes on top of gold raising a city's per-turn limits, as the design doc has it.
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

## Look of the interface

- The screen is mostly a window to the world: small type, thin panels, and see-through charcoal with no borders.
- The world supplies the colour. The one accent is the colour of the player's realm, on the main button and on progress.
  Gold is for prizes and things to notice, and the three branches of research keep their own colours.
- One plain typeface, Figtree, served with the game.
- The corner button on the map opens the realm, leader, era and the way to the main menu.
- Touch screens have no zoom buttons, as pinching does that. Small buttons take taps from a little way around them.

## Rules by stage

- [x] Stage 1: hex map from a seed, sight and fog, movement range, stack limits
- [x] Stage 2: moving, zone of control, founding cities, end turn, saves
- [x] Stage 3: yields, growth, build slots, workers
- [x] Stage 4: battles, archers, fortifying, veterans, barbarians, huts, galleys carrying units, gold and repairs
- [x] Stage 5: research, links, unit unlocks, leaving an era, catch-up
- [x] Stage 6: computer rivals and the simulation
- [ ] Stage 7: special resources, trade, routes, upkeep, corruption, happiness, finishing projects with gold
- [ ] Stage 8: diplomacy, culture, borders, capture, governments
- [ ] Stage 9: intervention charges, leader specialties, two puzzles
- [ ] Stage 10: wonders, victories, Final era
- [ ] Stage 11: Classical era, and unit upgrades, which need an obsolete unit to start from
- [ ] Stage 12: Medieval era
