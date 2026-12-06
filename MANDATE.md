# Mandate: Game Design Doc + Build Plan

Everything for building Mandate lives in this one file: how to work, where things stand, the to-do list, the project rules, the full game design, and the history of changes.

1. Status
2. To-do list
3. Project rules
4. Game design
5. Changelog
6. Decisions and questions

---

## 0. How to use this file (Claude Code: read this first, every session)

**Kickoff prompt to paste into Claude Code:**

> Read MANDATE.md top to bottom. It's the design doc, the build plan and the to-do list in one. Build the First Run layer by layer, in order. After each layer: run the tests, start the dev server, make sure it's playable, then move on. Keep MANDATE.md updated the whole time as described in Part 0. Don't stop between layers to ask me unless the file contradicts itself. At the end of the session, update Part 1 and give me a short summary of what's in, what's rough, and what's next.

### Keep this file alive (this is not optional)

This file is the single source of truth for the game. It is a living document, updated while you work, not at the end.

- **Starting a task:** mark it `[~]` in Part 2.
- **Finishing a task:** mark it `[x]`. Only tick it when it works and its tests pass.
- **Found new work** (a bug, a missing piece, something a task needs first, an idea): add it to Part 2 as `[ ]` under the right layer, or under Backlog if it's not needed now. One short line each.
- **Cutting or delaying something:** never delete it. Mark it `[-]` with a reason, or move it to Backlog.
- **Changed how a system works:** update that system's section in Part 4 in the same change, so the design always matches the game. Then add a line to Part 5.
- **Made a call yourself** (picked a library, a number, a rule the design didn't cover): log it in Part 6 under Decision log with a one line reason.
- **Need Robby's opinion:** add it to Part 6 under Questions for Robby, pick a sensible default, log the default, and keep going. Don't block on it.
- **End of every session and after every layer:** update Part 1 (current layer, what's playable, short summary).
- Commit MANDATE.md together with the code it describes.
- No em dashes anywhere in this file, the code, or the game's text.

### Order of work

- The UI and map pass is specified in [docs/HANDOFF.md](docs/HANDOFF.md). This file stays the source of truth; the handoff adds to it. When the handoff's prototype and its text disagree, the prototype wins on look and the text wins on rules.

- Do the First Run layers in order. Each layer has a "done when" box. The game must start and be playable at the end of every layer.
- Run `npm test` and the dev server before ticking a layer's "done when" box.
- Multiplayer is V2. Don't build it, but never break determinism.

---

## 1. Status

- **Current layer:** First Run complete, plus the UI and map pass from docs/HANDOFF.md. Next: playtesting, balance, the V1.1 list, the open items under each layer, then Backlog
- **Last updated:** 2026-12-02
- **Playable right now:** the new screen from the handoff. A province map of 1,494 US provinces (the 3,142 real counties of us-atlas, small ones merged) over the 1938 world, on painted terrain with a detailed sea, with paper grain, county, state and glowing national borders, curved country names (hand-placed lines for big countries), state names that take over from the US name as you zoom, city names up close, world wrap east to west, pole limits, and 12 map modes (overlays) on their keys, each supplied by the module that owns the data. Click a state, city or country and a paper field card pins to it with real numbers and real actions (presidential visit, send the guard, curfew, perimeter, campaign stops, trade deals, embassies, envoys, sanctions, spy networks, city police, taking over city hall). The flag opens the nation view; Cabinet, Congress and Court sit in the top bar; 11 overviews live on the right rail (people, laws, budget, works, research, world, military, intelligence, police and control, elections, event log), all built from gauges, bars, portraits, seat charts, pips and chips. Events slide up in a folder with a halftone scene, a quoted official, the why chain and numbered choice cards with effect chips (keys 1 to 9). The news wire scrolls under the top bar and the news view looks like a 1930s broadsheet, a 1950s TV bulletin, a 2000s website or a live feed, by era. Cities and buildings stand on their provinces as isometric art; the Development overlay is the county builder, the Military overlay is where you order the army. Everything from the First Run is still there (see the changelog); the old left text menu and list panels are gone
- **Last session summary:** rebuilt the map and the whole UI to match the handoff prototype, with real module data everywhere: a Canvas 2D province renderer with a color-pick buffer, a shared component kit, a plug-in contract so modules supply panels, field-card actions, file tabs, map modes and top-bar numbers, and a city editor tied to the cities module. Fixed United States v. Butler to 6 to 3 (real splits for the other historical rulings too). 83 tests pass, including a UI contract test. What's rough: the map draws in about 25ms a frame in a headless software renderer (fine on a GPU, worth a pass); counties take their state's numbers with a small wobble, since the sim works on states; roads and districts in the city editor are plans, not simulated; the event "voice" picks the official by the event's kicker. What's next: playtest the new screen, then the V1.1 list.

---

## 2. To-do list

Legend: `[ ]` to do, `[~]` in progress, `[x]` done, `[-]` cut (with reason)

### First Run

Goal: a fully playable 1936 campaign as the US. A small version of every system, all wired together, fun from minute one. Later runs go deeper, they shouldn't have to rebuild anything.

#### the player experience we're aiming for

you start Jan 1, 1936 as FDR. unemployment is high, the New Deal is under fire from the Supreme Court, Europe is rearming and an election is coming in November. in the first hour you should be able to: pass (or fail to pass) a bill through congress, fight with the court, grow a city, build a dam, send Hull abroad, sign a trade deal, catch a spy, react to the Rhineland and the Spanish Civil War, play a strike scene, and sweat through election night.


#### layer 1: skeleton

- [x] vite + ts + react + pixi project, folder layout from Part 3
- [x] `src/core/`: the `GameModule` type, module registry (sorted by `dependsOn`), `step()`, order router (by prefix), event bus, seeded rng (e.g. mulberry32) with a stream per module, save format
- [x] eslint rule that blocks deep imports into other modules (only `src/modules/<name>/index.ts` is importable)
- [x] a tiny `clock` module built with the full module pattern, as the template every other module copies
- [~] every system in the layers below is its own module in `src/modules/`
- [x] day clock with pause and speeds 1 to 5 (space = pause, 1 to 5 keys = speed)
- [x] world map in pixi: pan, zoom, hover, click a country or state
  - world borders for ~1936: use aourednik/historical-basemaps (`world_1938.geojson`) from github as a starting point. **check its license before release**, it may need to be replaced
  - us states: natural earth admin-1 (public domain). 48 states + alaska and hawaii as territories
  - simplify geometry so it runs smooth
- [~] top bar: date, speed, money, approval, stability, unemployment (date and speed done, the rest plug in as their modules land)
- [x] save / load / export / import
- [x] **test:** same seed + same orders for 365 days = identical state (deep equal)
- [x] **test:** a module can be removed from the registry and the game still runs

- [x] **done when:** you can start a game, watch days tick, pan the map, save and load.

#### layer 2: the inner us

- [x] per state: population, industries, unemployment, infrastructure (roads, rail, power), crime, mood
- [x] 8 population groups per state: industrial workers, farmers, business owners, middle class, students & youth, veterans & military, retirees, unemployed. each has needs, approval, radicalism
- [x] budget: income (income tax, corporate tax, tariffs, excise) and spending (each department, military, debt). deficit and debt are tracked
- [x] 12 goods: food, coal, oil, steel, chemicals, machinery, consumer goods, electronics, arms, rubber, rare minerals, timber. production per state, simple supply flow between neighbouring states along rail and roads
- [x] about 15 laws to start: income tax rate, social security, minimum wage, union rights (wagner act), farm subsidies, tariffs, neutrality act, conscription level, press freedom, policing level, public works program, banking regulation, immigration level, rural electrification, alcohol taxes
- [x] every modifier carries its source (for the why button later)

- [x] **done when:** changing a tax or law visibly moves state numbers and group approval over the next weeks.
- [ ] population group leaders you can bribe, jail, negotiate with or bring into government (design: Population groups)

#### layer 3: government

- [x] you are the president. vp + 10 cabinet departments of 1936: state, treasury, war, navy, justice, post office, interior, agriculture, commerce, labor. each has a secretary (character with skill, loyalty, ambition), budget, efficiency, morale, corruption and 2 to 3 priorities you pick
- [x] congress: 96 senators, 435 house seats. real party split (see data below). key leaders are real, everyone else is generated (name, state, party, ideology, loyalty, ambition)
- [x] bill flow: draft (policy + riders + home-state spending) -> committee -> house vote -> senate vote (cloture needs 2/3 before 1975) -> sign or veto -> override (2/3) -> possible court challenge
- [x] whip count screen showing yes / no / undecided per member, with trades you can offer
- [x] supreme court: the 9 real justices with philosophy, age, health. new deal laws can get challenged and struck down. court packing is a bill you can try (huge backlash)
- [x] executive orders, appointments with senate confirmation, pardons
- [x] elections: nov 1936 presidential + congress, then every 2 / 4 years. simple state-by-state results driven by group approval. no term limit before the 22nd amendment
- [x] political capital earned monthly, spent on laws and decrees

- [x] **done when:** you can push a bill through and watch it pass or die on a vote, and the court can strike it down.

#### layer 4: events, scenes and the why button

- [x] event engine: each event = conditions + weight + options with effects, all data. events fill in names and places from state (the real state, city, union, senator)
- [x] event chains (one event can queue follow-ups)
- [x] **why did this happen?** button on every event: shows the cause chain (e.g. steel price drop -> pittsburgh layoffs -> union radicalism up -> strike)
- [x] event scenes: 2d illustrated panel with characters (silhouette portraits for now), dialogue, 2 to 4 choices per beat, 3 to 5 beats. option to auto-resolve (slightly worse average outcome)
- [x] ~30 events total, 5 of them scenes:
  - scenes: a sit-down strike at a car plant, election night 1936, a cabinet member threatening to resign, a summit abroad, a dust bowl farm crisis
  - historical (fire on schedule in historical mode, conditionally in dynamic): rhineland remilitarized (mar 1936), italy takes ethiopia (may 1936), spanish civil war (jul 1936), the 1936 election, court challenges to new deal laws, war secretary dern dies in office (aug 1936)
  - generated: strikes, bank runs, floods, hurricanes, dust storms, scandals, mob violence, a senator flipping, a spy caught, a factory closing, a city riot
- [x] news ticker + daily newspaper front page reacting to what happened

- [x] **done when:** events fire from real causes, the why button works on all of them, and at least one scene plays start to finish.
- [ ] more scene types from the design: disaster response, protest, battle or siege (siege comes with layer 9)
- [ ] scene art: real illustrations instead of silhouettes

#### layer 5: the world and diplomacy

- [x] every country in the world exists with: government type, leader, capital, regions (at least country level, majors get regions), economy size, army size, ideology, opinion of the us
- [x] major ai (real goals and personalities): germany, japan, italy, uk, france, ussr. everyone else runs simple behavior (survive, trade, join the side they like)
- [x] per country pair: opinion (-100 to 100), trust, leverage, memory (list of remembered events that fade)
- [x] influence points earned monthly, limited diplomats
- [x] actions: open/close embassy, improve relations, insult, recall ambassador, trade agreement, non-aggression pact, defensive alliance, military access, guarantee, arms deal, loans, aid, sanctions, embargo, demand, ultimatum
- [x] world tension meter (rises with aggression). crises with a tension bar that ends in war, backdown or mediation
- [x] the league of nations exists in 1936 (the un replaces it after the war)
- [x] secretary of state trips: pick a country + goal, trip takes days, outcome from skill + relations. risk of protests, incidents or an assassination attempt based on host stability and your security
- [x] ai countries can go to war with each other (abstract fights between ai is fine at this stage)

- [x] **done when:** you can make a deal with the uk, sanction japan, and watch germany push europe toward war on its own.
- [ ] majors get real regions on the map (right now a country is one diplomatic unit; its colonies are drawn but not separate)
- [~] blocs as full objects: alliances are in (see "Diplomacy overhaul: alliances"); members voting on sanctions and world assembly votes and resolutions are still to do
- [ ] subjects (puppets, protectorates, satellites) beyond the simple "puppet" war goal
- [ ] summits as scenes for any big deal, not just buenos aires
- [ ] casus belli and infamy for wars the player starts

#### layer 6: military and bases

- [x] 7 unit types: infantry, armor, artillery, fighters, bombers, destroyers, battleships (carriers unlock by tech)
- [x] production queue fed by factories and the arms good
- [x] bases on the map: army, air, naval (training center unlockable). each with commander, capacity, readiness, upkeep. closing a base angers that state's senators and groups
- [x] armies: group units, assign a general (2 to 3 traits, experience), drag onto a border to make a front, pick a stance (defend, hold, push, all-out)
- [x] province by province combat from terrain, supply, air cover, numbers, experience
- [x] simple supply from bases along rail and ports
- [x] war score + peace deal screen (annex, reparations, puppet, white peace)
- [x] war weariness feeds back into group approval, conscription pulls workers out of the economy

- [x] **done when:** you can fight a small war (e.g. a crisis with mexico or a pacific war with japan) from mobilizing to peace deal.
- [ ] drag an army onto a border on the map (today you pick the front from the army card)
- [ ] provinces drawn on the map for enemy countries (fronts are abstract province counts)
- [ ] bases abroad with basing rights, base events (accidents, break-ins, protests)
- [ ] generals as political actors (popular generals, coup risk) once regime lands
- [ ] carriers gated by tech once the tech module lands

#### layer 7: intelligence

- [x] fbi from day one. oss unlockable (usually during the war), which can later become the cia
- [x] each agency: director, budget, capability, reach per country, oversight level
- [x] spy networks per country (slow to build), giving intel on army, economy, leaders
- [x] covert actions: fund opposition, propaganda, sabotage, steal tech
- [x] moles: enemy spies inside your agencies, counterintel finds them
- [x] domestic surveillance toggle (catches threats faster, scandal risk if leaked)
- [x] one generated military plot chain (unhappy officers -> leak -> investigation or coup scare)
- [x] getting caught = diplomatic incident

- [x] **done when:** you can build a network in germany, catch a mole at home, and get burned by a leak.
- [ ] the cia (1947) as a successor to the oss, nsa and dia by era
- [ ] turning assets and defectors, witness protection, black projects, rogue operations and cover-ups (design: Intelligence)

#### layer 8: cities, projects and tech

- [x] the 20 biggest us cities on the map, footprint grows with population
- [x] zoom into a city: 2d / 2.5d district grid (residential, industrial, commercial, port, government, university, military). zone districts, add services (hospitals, schools, police, transit), watch growth from jobs, housing, services, crime, pollution
- [x] found new cities (planned towns, military towns)
- [x] big projects: a tva-style dam, the first highways, airfields, a rural electrification program. multi-year, need congress funding, create jobs, can run over budget
- [x] interwar tech tree, ~30 techs across industry, military, society, information
- [x] optional chief of staff advisor with tips (can be turned off)
- [x] main menu with the 1936 start (other starts greyed out "coming soon"), basic custom game (leader name + difficulty)

- [x] **done when:** you can grow a city district by district and finish a dam that changes a region's power and jobs.
- [ ] landmarks in cities (stadiums, airports, labs, monuments) and events at real places in a city
- [ ] smooth zoom from the world map into a city (today the city view opens as its own screen)
- [ ] city footprints on the world map that spread with population (today a dot that grows)
- [ ] research pacts and culture score (design: Tech, eras, culture and victory)

#### layer 9: police, policy and control

modules: `police`, `policy`, `territory`, `regime`, `justice`, `localgov`, `unrest`

- [x] **police:** federal, state and city levels. budget, size, training, equipment, corruption, style (community, standard, tough, paramilitary). police chiefs are characters. events: corruption, a shooting that sparks protests, police strikes
- [x] **policy builder:** make any law from parts: target (everyone, state, city, group, industry) + action (ban, require, tax, subsidize, limit) + subject + enforcement level. effects are worked out from what it touches (affected groups, industries, police load, black market, press reaction). ship presets including: no pets, 10 pm curfew, ban cars downtown, four-day work week, mandatory service, tax-free fridays. in a democracy custom policies still go through congress and the courts
- [x] **territory:** merge two states, split one, rename, move counties between states, move a capital, create special zones (military district, economic zone). recalculates senate seats, house seats, state budgets. needs congress + the states in a democracy, a decree in a dictatorship
- [x] **regime:** the path from democracy to dictatorship as steps: emergency powers, ignore or pack courts, delay or rig elections, suspend or dissolve congress, control press and ban parties, secret police, self-coup. each step raises domestic and foreign backlash. going back is possible but hard
- [x] **justice:** death penalty law (on/off, which crimes, which states), prisons (capacity, conditions), political prisoners and executions only under a dictatorship. all abstract: a decision + consequences (martyrs, radicalization, world opinion, sanctions)
- [x] **localgov:** governors and mayors as characters with their own budget, laws and police. work with them, fight them, back their rivals, or appoint/remove them as a dictator. tools: curfew, martial law, national guard, federalize state police, take over a city
- [x] **unrest:** when a city or state revolts, set up a perimeter (checkpoints block people, goods, money). squeeze in steps (food, power, fuel, communications). ends in surrender, a negotiated deal, storming it, or the perimeter breaking. costs: humanitarian crisis, world opinion, sympathy uprisings, defections, leaked stories. every siege runs as a day-by-day event scene

- [x] **done when:** you can pass a no pets law and watch the fallout, merge two states, take emergency powers, and put a perimeter around a revolting city until it ends one way or another.
- [ ] draw new state borders on the map after a split (today a split-off state shares its parent's shape; merged states recolor correctly)
- [ ] the policy builder's "city" target (today: everyone, one group or one state)
- [ ] mayors as active characters (they exist, but don't act yet) and city-level police chiefs
- [ ] states and generals refusing orders as full chains (today a defiance event plus cooperation and uprising hooks)


#### dev tools

- [x] developer menu on the backtick key: give money / capital / influence, set approval, fire any event, push the ai around (declare wars, change opinion), skip days. every action is an order so determinism holds

#### 1936 starting data (mark everything `// verify` until checked)

- president: franklin d. roosevelt, vp: john nance garner
- cabinet: state cordell hull, treasury henry morgenthau jr., war george dern, attorney general homer cummings, postmaster general james farley, navy claude swanson, interior harold ickes, agriculture henry a. wallace, commerce daniel roper, labor frances perkins
- supreme court: chief justice charles evans hughes, willis van devanter, james mcreynolds, louis brandeis, george sutherland, pierce butler, harlan f. stone, owen roberts, benjamin cardozo
- 74th congress (approx): senate 69 d, 25 r, 2 others. house 322 d, 103 r, 10 others. speaker joseph byrns (dies jun 1936, then william bankhead). senate majority leader joseph t. robinson
- us population about 128 million, unemployment around 17% (approx, check sources)
- election day: nov 3, 1936

#### out of scope for the first run

- the 1950, 2001 and 2026 starts (just stub their folders in src/scenarios)
- full custom game mode
- deep occupation and integration
- other playable countries
- sound and music
- multiplayer (V2)

### UI and map pass (docs/HANDOFF.md)

- [x] bake the province map: us-atlas counties, grouped into states, with neighbors, centers and terrain (tools/map/bake.mjs)
- [x] province renderer: cached Path2D per county and country, hidden color-pick buffer, paper grain, graticule, vignette, mode fade
- [x] borders: faint counties after one zoom step, thin states (rebuilt when states merge or split), thick glowing nation line
- [x] world wraps east to west, stops at the Arctic and Antarctica; wheel, pinch, double click, - and = zoom
- [x] country names: Archivo 800, distance-field placement on a gentle curve, labelPins for the big countries
- [x] state names at each state's deepest point, fading in as the US name fades out; city names up close
- [x] 13 map modes, each in its module's ui/ folder: color per state or county, icons, legend, hover line
- [x] top bar: flag and leader, Cabinet, Congress and Court buttons with badges, stat chips with trend arrows, date and speed
- [x] news wire under the top bar; click it for the news view
- [x] left slot (nation view, cabinet, congress, court) and the 11-icon rail with tooltips and badges; one panel at a time, esc closes
- [x] dispatch slips: events waiting (urgent ones in red), orders you just gave, the chief of staff, the big stories, the welcome note
- [x] map lenses bottom right: one line with the mode name, key, the group picker for Support and icon tools (US, zoom, ID map); the color scale only for modes that have one; all 13 mode icons in one row (name and key on hover). no country color key or notes
- [x] field cards pinned to the place you clicked, with module-supplied headers, meters and up to 6 actions
- [x] the file folder at the bottom: state files (9 tabs), city files, foreign files (2 tabs), events
- [x] events: halftone scene banner, story, quoted official with a portrait, why chain boxes, numbered choices with effect chips, keys 1 to 9, map flies to the place
- [x] news view by era (broadsheet up to the 1980s, website, live feed), made-up outlet names; the tv bulletin was cut (Robby asked)
- [x] city editor: zoom into any of the 20 cities, blocks on the real coastline, city hall card, info views, 7 tools with era locks; zoning, services and expansion send real orders
- [x] shared kit: paper card, half-circle gauge, bar row, gauge with marker, pips, chips, stamps, portraits, seat chart, 24px icon set
- [x] every panel from handoff 4.3 rebuilt on the kit with real data; old left text menu, list panels, pixi map and pixi city view removed
- [x] new order executive/visit for the state card's presidential visit (capital, approval, 90 day cooldown)
- [x] fix United States v. Butler to 6 to 3 (and Jones and Laughlin 5 to 4, Helvering v. Davis 7 to 2)
- [x] Roberts and Hughes show as swing votes, the Four Horsemen as conservative
- [x] tests: ui contract (slots, 13 modes and keys, every mode, card and stat on a real game, no em dashes), presidential visit, Butler split
- [x] screenshots at 1440x900 against the prototype: start, nation, cabinet, congress, court, every rail panel, state card, state file, event, news in four eras, Support, Votes and Diplomacy modes, Chicago
- [ ] map performance pass: about 25ms a frame in headless software rendering; cache the static layers to an offscreen canvas while panning

### Ground war on the map (theater)

- [x] bake the world's provinces from natural earth admin-1 (public domain), joined to the counties: owner from the 1938 regions, neighbors across datasets, coasts, terrain, capitals and big cities as objectives (tools/map/bake-world.mjs)
- [x] theater module: divisions on provinces, marching with terrain and distance, battles with organization and strength, retreat or encirclement, capture, war score by share of the country's value
- [x] naval invasions: coastal to coastal, needs 40% of the sea against that enemy, days at sea by distance, weak first fight off the boats
- [x] enemy ai: man the thinnest part of the front, hit weak spots, retake its own land, island powers land on our coast when they hold the sea
- [x] our divisions are the war department's land units; losses and casualties go back to it; the abstract enemy pressure stops where we fight on the map
- [x] map: occupation stripes, a two-color front line on the real border, march and attack arrows, landing arcs with ships, battle markers, nato counters with strength and organization
- [x] controls: click to select (shift adds), right click to march, attack or land, hover for odds and paths, H to hold, Esc to clear; a forces panel with front-line orders per enemy
- [x] tests: the graph joins the us to its neighbors, a war with mexico takes ground and moves the score, a landing needs the sea, peace cleans the map, a war replays the same
- [ ] supply: distance from friendly ports and rail, attrition when cut off
- [ ] battle plans that keep pushing (hoi style): draw an offensive line and the divisions keep advancing along it
- [ ] fleets as units on sea zones, convoys, and air zones
- [ ] wars between ai countries on the map (now they stay abstract)
- [ ] civ side: cities that grow under occupation, resistance, buildings to capture
- [ ] 1936 borders for the provinces abroad (they're modern; owners come from the 1938 map)

### Map terrain and the county builder (docs/HANDOFF-map-city.md)

- [x] painted terrain under north america (height with ridged mountains, wet east and dry west, wheat belt, desert, central valley, swamp coast, boreal and tundra, forests, rock and snow, hill shading, a half mile field grid up close), in cached 192px tiles cut to the counties, mexico and canada (src/render/terrain.ts)
- [x] political and states modes show the colors see-through over it: 0.78 zoomed out, fading to 0.16 by zoom 9; data modes stay solid
- [x] tiles module: every county is a tile with an optional city and slots (first 3 plus 2 per city level, now one per hex, see below); levels from people (town, small city 250K, city 600K, metropolis 1.5M, megacity 5M); 15 buildings with cost, weeks and a year they unlock; harbors need water, city buildings need a city; found a town ($4M, 12 weeks); tear down (a quarter of the cost, 2 weeks)
- [x] building is real: the treasury pays, weeks count down on the clock, finished buildings add homes and jobs to the city there (so suburbs and jobs grow it, and its level and slots with it), factory capacity to the state, health, fun and policing to its people, and universities to research; tiles are in the save
- [x] start state: the 20 big cities in their counties with districts in town, farms, factories, quarries, parks and bases in the counties around them
- [x] water check baked per county (16 directions out of the middle, just past the edge, is it land?): 324 counties touch the sea or a big lake (tools/map/bake-coast.mjs)
- [x] isometric art for every city level, building, sprawl piece and construction site, drawn once into sprites (src/modules/tiles/ui/art.ts, from the prototype)
- [x] on the map from zoom 9: downtown by level, town blocks and houses sprawling on land, districts on a hex grid inside the county's real shape, harbors on the waterfront, roads between big cities and out to districts, all sorted back to front, weeks left on sites
- [x] build mode: Build button or B, gold outlines on built counties, hover tooltip, the tray with what's built (click to tear down) and what can go up (greyed out with the reason), Esc twice to leave; the city card's "Build here"
- [x] the old zoom-in city editor is gone (the county builder replaces it); districts and services stay in the city file
- [x] invisible hexes: every province is filled with as many whole hexes as fit inside its real shape (none crossing the border or in a big lake, the grid shifted per province to fit the most), 48,134 in all, a median province 14 (tools/map/bake-hexes.mjs, src/scenarios/1936/hexes.json); one building per hex, so the hexes are the slots
- [x] a city covers the hexes nearest its spot (town 1, small city 2, city 3, metropolis 5, megacity 7: downtown, then blocks and houses); every other hex is a building spot. buildings keep their hex in the save; you can pick the hex or take the next free one
- [x] annexing: a city takes in a province next to it ($3M, 6 weeks) and its hexes become the city's, city buildings can go up there and its homes and jobs count for the city; from the tray and the province card. at the start washington (too small for a single hex) holds Fauquier to its west and Prince George's to its east, and any city with fewer than 4 free spots takes in its nearest neighbors (baltimore holds baltimore county, new orleans st. tammany, new york orange)
- [x] zoom levels: the County Level from where province lines show, and the City Level (zoom 27, an 18px hex) where the hexes get their terrain and building sprites and build mode picks a hex; the map stops at 84. buildings and cities stay the same size on screen at every zoom; at the County Level only each city's downtown shows, small. a chip by the Build button says which level you're at
- [x] the full map (robby's full map pack): the whole world on one pointy-top hex grid in our own projection, 3,000 hexes around (about 10 km in the us), 1,793 rows from 84n to 62s, wrapping east to west with no seam (tools/map/bake-hexmap.mjs, public/maps/hexmap*, src/render/hexmap.ts). every land hex belongs to one province of the war graph: the 1,494 combined us counties and the 4,380 states and provinces abroad. terrain per hex (the pack's tuned model over north america, a rough climate and mountain model elsewhere), relief shading, sea depth
- [x] drawing it like the pack's demo: soft ground and sea from small images (2 px a hex, made per chunk when first seen), baked coast, state and country lines zoomed out, live hexes from 16px (land clipped to its hexes, beach and foam on the coast, grid, county, state and country lines along hex edges, the political tint fading up close), terrain and building sprites from 34px (public/art/hex). picking, outlines, province shapes and land checks all come from the hexes; the old painted terrain is gone
- [x] the county's hexes are its build spots now (src/scenarios/1936/hexes.json from the same bake): a median us province has 42. a us province smaller than 4 hexes gives them to the neighbor it borders most (newport, staten island), so no city has hexes to itself; washington has none of its own and builds on the provinces it holds. the coast flags in the war graph come from the hexes too (211 us provinces on the water)
- [x] cities and buildings drawn with the pack's sprites on their hexes: city and town blocks, each building on its lot, harbors, shipyards and coastal batteries facing the sea; cities abroad get blocks on the hexes around them, their bases with a spy network
- [x] troops as the art pack's animated units (public/units, src/render/units, src/modules/theater/ui/UnitOverlay.ts): a figure per stack on a hex of its county at a fixed 72px, with a count badge and strength and organization bars; idle, move, attack and die clips tinted to the owner's color; move and attack hold while paused; counters at the Map View and State Level; "Unit animations" on or off in the pause menu's settings
- [ ] only three of the pack's 51 units are used (infantry, medium tank, artillery): the war has three kinds of division. planes, ships and the rest wait for divisions of those kinds
- [x] armies take whole provinces, never hexes: the war graph is unchanged, divisions march and fight province to province and draw on the new map
- [ ] events left waiting should cost something over time (robby's plan): for now they just sit in the event log
- [ ] invading only goes over land: a front against a country across the sea doesn't plan its own landings yet
- [ ] old saves keep their buildings' old hex numbers: they land on different hexes of the same province
- [ ] terrain outside north america is a rough model (deserts, jungles, ranges by hand); real elevation data would make it better
- [ ] the war graph's neighbors still come from the old shapes: rebuild them from hex adjacency so every border on the map is a border armies can cross
- [ ] no art for the embassy row, sites going up and a few buildings (police, hospital) at every size: they use the old art or one size
- [x] top bar from robby's prototype (src/ui/shell/TopBar.tsx, Globe.tsx, src/ui/topbar.css): flag frame, six stat wells (treasury, capital, approval, stability, jobless, influence) with trends, meters on the percent ones and the hover cards, panel keys in row two with badges, manpower, men under arms and naval strength at the right end, the date plate with pause, slower, faster and five pips, and the world tension globe (hot spots from real wars and crises); the news wire is a thin strip under it; it shrinks in steps below 1470, 1300, 1160 and 1100px
- [ ] the prototype's space and +/- speed keys: space already pauses, but + and - zoom the map, so speed stays on the buttons and pips
- [x] civ-style city look at the City Level: a hex of ground under everything that stands (paving in town, yards, fields, parks, bases), every building sized to fit inside its hex so nothing overlaps, and streets joining each hex to its nearest neighbor from downtown out instead of lines out to every district
- [x] embassies take a hex: washington's embassy row is a building on the free hex nearest downtown (put down and taken away by the sim while any foreign embassy is open, never built or torn down); ours abroad stand on the hex right after the capital's blocks and houses (cities abroad get the same hex pattern around their downtown, and spy-network bases go on the two hexes after it). embassies only show at the City Level, the same size as the buildings
- [x] buildings work together (adjacency, like civ districts): each kind gets jobs, homes or happiness for certain neighbors on the six hexes around it (industry by rail and harbors, suburbs by parks and downtown, farms by farms, steel by mines and rail and so on), and suburbs lose homes next to smoke. the tray shows what a building would get on the picked spot, built ones show what they get, and in build mode a green or red chip under each building says it on the map
- [ ] dc, staten island, nantucket and newport fit no whole hex: staten island should start as part of new york
- [ ] auto-annex at the start picks nearest first, so new york took orange; brooklyn, queens and the bronx are already merged into its province, but it would read better if it took long island or staten island
- [ ] rivers, so river cities (st. louis, pittsburgh, kansas city) can build harbors
- [ ] routed roads and rail along the land instead of curves
- [ ] era art for the 1950, 2001 and 2026 starts (glass towers, highways, modern airports)
- [ ] make terrain tiles in a worker (or on the gpu); headless chrome draws political mode at about 12 fps against 17 for the other modes
- [ ] busy counties: some districts sit far out from their city

### HOI-style map pass

- [x] fewer, bigger provinces: small counties join their smallest neighbor in the same state until each is about 0.22 square degrees (latitude-corrected), 3,142 counties into 1,494 provinces (dc stays its own); big-city counties keep their names (tools/map/bake.mjs, MIN_AREA); the war graph, coasts and tiles follow
- [x] water: a bluer sea with soft swells that stay put as you pan, and shallow water glowing out from every coast and lake shore
- [x] terrain under the whole world, not just north america: the big mountain ranges (andes, alps, himalaya, tibet, urals, atlas, caucasus and more), deserts, rain forest, boreal and tundra, blended into the hand-tuned north american colors
- [x] a light glow just inside every country's edge (hoi style); the us, mexico and canada glow along their outline only, not between provinces
- [x] the shelf and the glow are baked once into world tiles (src/render/bakedTiles.ts), so a frame only copies images
- [ ] real elevation data for the world (the ranges are hand-placed lines)
- [ ] make terrain and baked tiles in a worker: new tiles stutter for a moment while you pan

### Performance pass

- [x] terrain tiles are made by web workers (src/render/terrain.worker.ts, math in terrainCore.ts), sampling the slow height and color math every other pixel; the map shows a coarser tile until the sharp one comes back
- [x] the coast shelf and border glow tiles are only made once the camera stops moving, one a frame
- [x] building sprites are pre-shrunk by halves, so stamping them small is a copy, not a big downscale
- [x] smoke moves only up close (40px and bigger), a few times a second; the map no longer redraws nonstop with smoke on screen
- [x] the map skips recoloring when nothing changed (the sim asks a few times a second), and build mode redraws only when the tiles change, not every sim day
- [x] the see-through color layer draws at half resolution; the map canvas draws at 1.5x on retina screens instead of 2x
- [x] build mode outlines a merged province once, not every old county inside it
- [ ] headless chrome without a gpu still spends most of a frame filling pixels; a webgl map would be the next big step

### Overlays you work in: military first

- [x] overlays can turn on tools, not just colors. the military overlay (8) is where you run the army: the divisions show as counters and take orders; in other overlays they're hidden in peacetime (at war they show everywhere)
- [x] the army is on the map from day one: the war department's 12 land divisions (9 infantry, 2 artillery, 1 armor) stand at their real 1936 posts; new ones turn up at their base
- [x] peacetime moves: right click to send divisions anywhere we hold; behind the lines they go by rail (about a province a day), island posts need a landing
- [x] a war no longer teleports anyone: idle divisions move up to the front (or the ports nearest the enemy) through our own ground, then march the last stretch
- [x] the overlay's look: a quiet steel map over the terrain, our ground steel blue, allies lighter, enemies red, every base marked
- [x] the forces panel: the army's armies with where they stand, click one to select it, form an army from the selection, disband one; select all, hold, front lines at war
- [x] fixed: a right click no longer counts as a left click (it used to drop the selection)
- [x] the cities overlay (3) is where you build: picking it opens build mode, B or the Build button switch to it, Esc twice or another overlay closes it
- [x] the war department's real bases stand on their province tiles: forts as army bases, fields as airfields, navy yards as harbors, named in the tray; they follow bases opening and closing, and are run from the military panel, not torn down from the tray. the starting map no longer makes up army bases around cities
- [x] troops show in every overlay; clicking one outside the military overlay opens it with them selected, and orders are given there (or anywhere at war)
- [x] cities and infrastructure are one overlay, Development (3): states by roads, rail and power, cities as circles with the trunk rail lines, the county builder up close; the Build button only shows there
- [x] troops stand on the map as little figures in the building art's style (soldiers with a flag, a tank, a field gun with its crew, in their country's uniform color), above their counters, from the start view in
- [x] capitals: at the zoom the state names show, every country's 1936 capital is a star with its name and the big cities abroad are dots (more as you zoom in); provinces abroad stay unnamed unless we hold them (public/maps/world-cities.json, tools/map/bake-cities.mjs)
- [x] cities abroad up close: the town and its houses for everyone; with a spy network in that country we also see its army base and airfield
- [x] the army bar (military overlay only, hoi style): a card per army with its commander's portrait, divisions out of 24, strength and organization; click to select, the portrait to pick a general, the + card forms an army (from the selection if any), x disbands; army names float over each army's main stack
- [x] the build tray has tabs: built, housing, industry, transport, services, military, defenses, land, state, national
- [x] homes, factories, power, transport and services need a town first; bases, airfields, defenses, farms and quarries don't
- [x] defenses: a bunker line makes defenders in its province fight 30% harder, a coastal battery makes landings there face 50% more (the ground war reads them)
- [x] state buildings (steel mill, shipyard, research lab) use the state's 3 slots, not the county's; national ones (nuclear research center from 1942, army proving ground) are one for the whole country
- [ ] army groups (field marshals over several armies) and battle plans drawn per army
- [ ] spy networks reveal real foreign bases once foreign militaries have them (today the base and airfield are shown at the capital and big cities)
- [ ] the next overlays to work this way: police and control, intel, diplomacy

### Cleanup and performance pass (2026-12-01)

- [x] sim: a day from about 8.4 ms to 4.5 ms (the daily game copy is a hand-written json deep copy, law effects are grouped once per policy state, the population source index is rebuilt only when sources change); `npm run bench` measures it
- [x] render: event markers pulse on a small canvas of their own, so the map doesn't redraw 25 times a second for them; no map redraws per sim day from the field card, the state names or perimeter rings; while the game runs the map redraws only when something on it changes
- [x] picking: a coarse grid of province boxes, so a hover tests a handful of shapes (about 0.005 ms a pick); clicks on a lake shore snap to the land a few pixels away
- [x] build: libraries and scenario data in their own cached chunks, big json loaded as JSON.parse of a string
- [x] dead code out: old list-panel components, unused calendar and modifier helpers, about 100 css rules for systems that are gone (dock, rail, the zoom-in city editor, the old government bar)
- [x] polish: dropdowns don't shrink to nothing in flex rows, +1 day, an empty front page that explains itself, tooltips kept on screen, readable disabled card actions
- [ ] a webgl map renderer: most of a frame left is the browser filling pixels

### Full-screen screens and the pause menu

- [x] big panels open full screen over a blurred map: research, laws, budget, the world, military, elections, the event log (PanelDef size: "full"); the government panels and the smaller overviews stay in the drawer
- [x] research is a tech tree: a column per branch, techs down by year and never above what they need, lines to prerequisites (blue once researched), a details card with effects and the research button, the budget slider and current project on top
- [x] a real pause menu: esc (or the menu button at the end of the panel strip) stops the clock, blurs the game and shows resume, save, load, settings and quit in the middle of the screen; quitting asks first and offers to save; the clock goes back to how it was when you resume
- [ ] give the other full-screen panels layouts made for the wide sheet (they reuse their drawer layout, centered)

### The inspector and province clicks

- [x] clicking a country, state, city or province opens the same left paper drawer as the nation view (the flag in the top bar), instead of the paper card pinned to the map: a big flag for countries with their leader (simple 1936 flags for the majors, plain bands in the map color for the rest), a seal for the others, the numbers that matter, and the actions as plain buttons with no description under each
- [x] actions that do something ask first in a small window that says what will happen (enter does it, esc backs out); buttons that only open things (the full file, a panel, build mode) go straight there
- [x] a picked state's border is drawn in gold; zoomed in far enough to see province lines, a click picks the province (its own inspector: town, slots, build here, found a town, its state) with its outline in gold; zoom out to pick the state
- [x] real flags: public/flags holds the svg files Robby supplied (by today's two-letter code) for every country whose flag is the same as in 1936; the ones that changed since (germany, the soviet union, canada, spain, ethiopia, egypt, south africa, iran, iraq, afghanistan, yugoslavia, tibet, newfoundland) are drawn as their 1936 flags, plain, no party emblems. a flag keeps its own shape (switzerland is square, nepal isn't a rectangle)
- [x] no decorative stamps on data: a country's stance is a plain labelled line, states show no stamp
- [x] one window at a time: opening a panel, the inspector, a file or the news closes whichever was open, so pop-ups never stack on each other (only the confirm window sits over its own drawer, and the pause menu over everything)
- [ ] richer "what happens" lines: modules can give actions structured costs and effects instead of the short hint

### Embassies on the map

- [x] our embassy stands in the capital of every country we have one in (a stone chancery behind a fence, the stars and stripes on the pole, a US EMBASSY tag), from about zoom 12, beside the city art; clicking it opens that country
- [x] a capital with more than one embassy gets one embassy row (a street of chanceries with the first flags on their poles and a count) instead of a building each: washington starts with 58. clicking it lists every embassy there by flag, majors first, with how they see us; one more click opens that country
- [x] opening or closing an embassy shows on the map right away
- [ ] embassies between other countries (the sim only knows ours, so only ours abroad and theirs in washington show)
- [ ] an embassy row in a foreign capital once ai countries open embassies with each other

### Research slots and alerts (hoi style)

- [x] research has slots: the us starts with 3 (scenario data researchSlots), plus one for each research lab and national research center standing, up to 6. every slot works at the national rate; switching a slot keeps half its progress; a tech can't be in two slots
- [x] the research drawer lists the slots (what, how far, days left; idle ones dashed); click a slot and the tech tree takes the whole screen below the top bar: years across the top, a band per branch, elbow lines to what each tech leads to, green done, gold open, blue in a slot, grey locked; hover for what it does, click to put it in that slot
- [x] the research budget slider moved to the budget's set spending tab
- [x] alerts under the panel strip: an idle research slot, a bill on your desk, an event waiting, low approval or stability, an empty treasury, mass unemployment, an uprising, at war, an enemy beaten badly enough to concede, no public works under way. hover says what, a click opens the place to fix it; modules supply them (AlertDef)
- [ ] ai countries actually offering peace (now the alert only says when they'd accept our terms)
- [ ] national spirits being developed (a focus tree) and its alert

### Main menu and country select (hoi style)

- [x] the title page sits over our world map, blurred: continue (the latest save), new game, load game (saves and file import) and settings (chief of staff tips)
- [x] new game shows the whole world map sharp behind the menu, just land and political colors, no cities or names; start dates across the top (1936 open; 1950, 2001 and 2026 greyed out)
- [x] the country picker: the seven majors as big flags, a curated row of others (china, canada, mexico, spain, poland, czechoslovakia, turkey, brazil, argentina, australia, sweden, ethiopia), and "pick on map" hides the panel so you click any country on the map; the picked country is lit on the map and the rest dim. unpicked flags sit a little dim, the picked one grows with a brass edge and underline
- [x] the picked country shows as one dossier under the flags: on the left the flag, name, rank, government and capital over leader, army and economy; on the right the history with the select button beside it (no back button: you just pick another; main menu sits top left); select country opens a confirm window with leader name, difficulty and history mode. only the us starts; any other country says it isn't playable yet
- [ ] playing a country other than the united states
- [ ] the 1950, 2001 and 2026 starts

### One drawer, pause glow, press photos (Robby asked)

- [x] no text highlighting anywhere (inputs still select); the map stops panning as soon as no mouse button is held, loses its grip when the window loses focus, and can't start a native drag, so a swallowed right click release no longer leaves the camera stuck
- [x] one left drawer for everything (places and panels): full height from under the panel strip to the bottom, sliding in from the left, with folder tabs down its right edge. every drawer has an "Overview" tab; a place's file tabs (fileTabs) sit next to it, so the old bottom file folder is gone and "open file" buttons open the drawer on its first file tab. tabs scroll when they don't fit, and the sheet slides when you switch
- [x] the state file's old "Overview" tab is now "Profile", so it doesn't clash with the drawer's overview
- [x] paused: a soft pulsing brass glow round the whole game under the top bar
- [x] art pack 2 (press photos): event cards use the banner, the 1930s paper and the website lead use the rectangle, website cards and the event log use the square. one asset module (src/ui/eventArt.tsx) picks a picture from the event id and words, with a scene's setting or the story kind as fallback; the drawn halftone scenes are gone
- [x] art pack 1 (painted icons): 49 icons in public/art/icons, loaded by name through src/ui/art.tsx. the kit's Icon draws the painted one wherever ICON_ART maps a name (top bar, panel strip, map modes, stat cards, groups, spirits), so every module switches at once; the date has the clock
- [x] alerts are the pack's riveted tiles, drawn live (a port of tile() from the pack's make_alerts.py): red for a problem, green for something to do now; an alert can name its own painted icon (art)
### Map and city fixes (Robby asked)

- [x] flags never show as broken images: a flag file that fails to load falls back to the drawn flag, and the map's embassy poles draw the drawn 1936 flags (germany, the soviet union) instead of a plain stripe
- [x] up close (zoom 9 and in, where the city art shows) a click on plain land does nothing: only cities, markers and map layers take a click; the report slips step aside there too
- [x] no road in front of embassy row
- [x] the overlays panel has a hide button: it slides off the right edge and leaves a small vertical tab (with the mode's name) that brings it back; remembered per browser
- [x] washington dc is a province of its own again (the merge had folded four maryland counties into it); the map, the war graph and the coast flags were rebaked, so the us has 1,494 provinces and every foreign province moved up one index (old saves keep their old indexes)
- [ ] painted icons for the political, states and terrain map modes and the map tools (the pack has none that fit yet)
- [ ] diplomatic request tiles (blue, a flag plate) once ai countries make requests; ArtTile already takes a flag
- [ ] photos for the dispatch slips and the news ticker header
- [ ] more photos per kind, so two strikes in a row don't look the same

### Diplomacy overhaul: alliances (Robby asked)

- [x] alliances are real things in the sim (name, leader, members, founding day, color) and replace the loose alignment string as who is with whom. the 1936 blocs (Allies, Axis, Comintern) start as alliances run by their ai leaders; `alignment` is kept in step for old code and old saves build alliances from it
- [x] found an alliance (name and color), invite countries; they say yes or no from opinion, trust, ideology, fear and how much the alliance asks, and the answer with its reasons shows before you ask
- [x] four requirements a leader sets: a minimum army for the size of the economy, yearly dues to the leader, joining the alliance's wars, and shunning a named rival. members comply each month as far as they are willing; heavy demands build strain and drive them out
- [x] compliance report: per member and per requirement, a dot, twelve monthly bars, a trend arrow and one line of why. warn, sanction or expel, each with its price shown
- [x] members join when one is attacked; a puppet joins its master's alliance; ai leaders tighten their rules when war is near, lean on laggards, and ask neighbors in when the world is frightened
- [x] the player can ask to join an ai alliance or be asked in, is held to its rules like anyone, and can leave
- [x] the diplomacy screen rebuilt: Overview, Alliances, Countries, Wars and crises. the country page shows alliance and standing first, then actions in four groups with costs
- [x] alliances view of the political map (key 7, or the Countries / Alliances switch in the lens) with a legend
- [ ] members voting on things (sanctions, who gets in), and a say in the leader's wars
- [ ] the common fund paying members at war, not only the leader
- [ ] ai members trade with each other for real, so "trading with the rival" is more than a flag
- [ ] alliance colors on the peace conference and the theater's front lines

### V1.1 (ideas after the UI pass)

- [ ] foreign outlets for the modern news site (how London, Moscow or Tokyo report on us) and real slant in the wording, not just in what leads; the outlets list is already per country

- [ ] 1936 borders: the county layer is modern (a few counties were split or merged later); bake 1936 county lines and give split-off states their own shapes
- [ ] county-level numbers for map modes (the sim works on states; counties wobble around their state's color for now)
- [ ] real 1936 mayors are already in localgov; real governors next
- [ ] hand-written quotes per event instead of the briefing line from the event text
- [ ] armies drawn on the map as counters at their fronts
- [ ] a proper settings screen (advisor on or off, ui scale, reduced motion)

### Backlog (after the First Run, still V1)

- [ ] performance pass: a sim day costs about 7.5ms late game (structuredClone of a 380KB state is 3ms of it). options: cheaper cloning, ticking slow modules less often, a web worker for the sim

- [ ] 1950, 2001 and 2026 start dates with full data
- [ ] full Custom Game mode (base country, size, government, economy, people, military, diplomacy, world settings, shareable presets)
- [ ] deep occupation and integration
- [ ] many more events and scenes (goal: hundreds)
- [ ] postwar, cold war, global and digital tech eras
- [ ] full blocs, subjects, refugees and the UN
- [ ] deeper supply and naval invasions
- [ ] deeper black projects, rogue operations and cover-ups
- [ ] other agencies by era (CIA, NSA, DIA, WITSEC) and departments by era
- [ ] sound and music
- [ ] balance passes
- [ ] fact-check every `// verify` item
- [ ] replace or license the 1936 world borders
- [ ] Steam desktop build (Electron or Tauri) and achievements

### V2

- [ ] multiplayer (lockstep on top of the deterministic sim)
- [ ] more playable countries (USSR, UK, China and France first)
- [ ] modding support


---

## 3. Project rules

### stack

- vite + typescript (strict mode on)
- canvas 2d for the province map and the city editor (pixi was dropped in the ui pass, see the decision log)
- react for ui panels, zustand for ui state only
- vitest for tests
- fonts via @fontsource (self hosted, no cdn): Inter, Barlow Condensed, Archivo, Source Serif 4, Playfair Display
- map data: us-atlas counties (ISC) baked by tools/map/bake.mjs, 1938 world regions baked by scripts/prepare-maps.mjs
- saves: localStorage + export/import as a .json file

### architecture rules (don't break these)

1. **sim and ui are separate.** `src/core` and every module's sim files (everything except `ui/`) are plain typescript. no dom, no react, no pixi, no `window`. the sim is basically `step(state, orders) -> state` for one day.
2. **the sim is deterministic.** use the seeded rng in `src/core/rng.ts` (each module gets its own rng stream from the context). never `Math.random()`, never `Date.now()` inside the sim. same seed + same orders = same game. this is what makes V2 multiplayer possible, so test it.
3. **game state is plain data.** json serializable, no classes with methods inside state, no functions, no maps/sets (use records/arrays). saving = `JSON.stringify(state)`.
4. **content is data.** countries, states, people, laws, events, techs, units, buildings live in each module's `data/` folder or in `src/scenarios/`, as json or typed ts objects, checked with zod schemas on load. adding an event or a policy should never need engine changes.
5. **track causes.** every modifier on a number stores where it came from (`{ value, source: "law:social_security", label: "Social Security Act" }`). events store the chain of conditions that fired them. this powers the "why did this happen?" button, so it's not optional.
6. **ui reads snapshots, sends orders.** the ui never edits state directly. it dispatches orders (`{ type: "economy/set_tax", rate: 0.2 }`) that the sim applies at the next tick (or right away while paused).

### modules (the big one)

the game is built out of modules. every system is one: `economy`, `population`, `congress`, `courts`, `executive`, `departments`, `police`, `policy`, `territory` (state borders/regions), `regime` (democracy to dictatorship), `justice`, `localgov` (governors/mayors), `unrest` (perimeters/sieges), `diplomacy`, `ai`, `military`, `bases`, `intel`, `cities`, `tiles` (county builder), `theater` (ground war), `projects`, `tech`, `events`, `news`.

each module lives in `src/modules/<name>/` and looks the same:

```
src/modules/police/
  index.ts      the ONLY thing other code imports. exports the module object + public api + types
  state.ts      this module's slice of game state (types + initial state)
  orders.ts     orders this module accepts ("police/set_budget", ...)
  tick.ts       daily update for this slice
  api.ts        read-only functions other modules may call (getCrimeRate(state, cityId))
  events.ts     events this module emits on the bus ("police/riot_started")
  data/         this module's content (json + zod schema)
  ui/           this module's react panel(s)
  police.test.ts
```

every module exports the same shape:

```ts
export const policeModule: GameModule<PoliceState> = {
  id: "police",
  dependsOn: ["population", "localgov"], // modules whose api it reads
  initState,      // (scenario) -> PoliceState
  handleOrder,    // (state, order) -> state
  tick,           // (state, ctx) -> state, runs once per day
  onEvent,        // (state, busEvent) -> state, optional
}
```

encapsulation rules:

- a module only writes its own state slice. it never touches another module's slice
- to read another module, go through that module's `api.ts`, imported from its `index.ts`. no deep imports (`../economy/state` is not allowed). add an eslint rule for this
- to affect another module, emit an event on the bus or apply a modifier through the target's api (`economy.api.addModifier(...)` returns a request the economy module applies on its own tick)
- the core (`src/core/`) only knows about `GameModule`. it registers modules, sorts them by `dependsOn`, runs ticks in that order, routes orders by prefix, and delivers bus events. the core has zero game logic
- turning a module off in `src/modules/registry.ts` should still leave a game that runs (other modules check if an api exists before using it)
- every module has its own tests that run it alone with a fake context

### folder layout

```
src/
  core/       game loop, module registry, event bus, rng, save format, GameModule type
  modules/    one folder per module (see above)
  scenarios/  1936/ (full), 1950/ 2001/ 2026/ (stubs). starting data per module
  render/     canvas 2d province map, labels, projection (no game logic, colors come from map modes)
  ui/         app shell (ui/shell), shared kit, the plug-in contract (contrib.ts) and its lists (registry.ts).
              module panels, map modes, card actions and file tabs live inside their own module's ui/
tools/map/    the province bake script
tests/        whole-game tests (determinism, save/load round trip)
```

### code style

- write it like a solid student project: readable over clever
- lowercase comments, short and plain (`// figure out how mad each group is`)
- natural variable names (`unemployment`, `senateVotes`), no abbreviations soup
- small files, one module per folder, no giant god-objects
- the module pattern above is the only abstraction we need. no di frameworks, no class hierarchies, no generic "manager" layers

### look and feel

- see "The UI" in Part 4 and docs/HANDOFF.md. the map is the screen; grainy gunmetal steel for chrome, parchment paper for anything you read, brass #d6ad55 is the one accent, stamp red #a3352a means urgent
- reading text in Source Serif 4 at 15 to 17px, numbers in Inter, Barlow Condensed caps only for short labels (13px and up). muted text on paper at least #4d4333, labels on steel at least #bdb4a0
- every panel is visual first: gauges, bars, portraits, seat charts, pips and chips. no plain rows of label and number
- it should NOT look like a saas dashboard or generic ai template. no soft pastel cards, no emoji, no rounded-everything
- no em dashes anywhere in ui text, events or news. use commas, periods or colons instead
- writing in events and news: casual, punchy, like a real newspaper or a real aide talking, not corporate

### content rules

- real countries and real history
- real leaders only on day one of the 1936, 1950 and 2001 starts. everyone after is generated. the 2026 start uses generated leaders from day one
- conspiracies are generated by the sim, never real-world conspiracy theories
- genocide and ethnic cleansing are never player options. occupation, executions and sieges stay abstract: a decision plus its consequences, never graphic
- authoritarian moves (emergency powers, dissolving congress, secret police, perimeters) are allowed but always cost something: unrest, defections, sanctions, world opinion
- historical facts in `src/scenarios/1936` that are marked `// verify` need a fact check before release

### commands

- `npm run dev` start the game
- `npm test` run sim tests
- `npm run build` production build
- `npm run maps:provinces` rebake the county map

---

## 4. Game design

This is the rulebook. When the game and this section disagree, fix one of them right away and log it in the changelog.

### Overview

You run one country, inside and out. It's HOI4's map and fronts plus Civ's eras and diplomacy, with a deep inner sim that most strategy games skip.

**Pillars**

1. **Everything is connected.** A law, a war or a trade deal ripples through regions, people and the economy. Nothing happens randomly.
2. **Home pays for everything.** Armies, influence and diplomacy all run on how healthy your country is.
3. **You can step inside.** Big moments become event scenes you play out, not just popups.
4. **Military matters, but isn't the whole game.** It's about as deep as Civ, not HOI4's division designer.
5. **Diplomacy is a full system.** Countries remember, hold grudges, form blocs and have their own goals.

**Time span:** you pick one of four start dates, and every campaign can run to 2075 (a sandbox mode keeps going after that). Time runs in days, with pause and speeds 1 to 5, like Paradox games.

| Start | Date | What's going on |
| --- | --- | --- |
| Before the War | Jan 1, 1936 | The US is recovering from the Depression under the New Deal while Europe and Japan rearm |
| Cold War | Jan 1, 1950 | A superpower standoff, the Korean War months away, decolonization |
| New Millennium | Jan 1, 2001 | The US at the height of its power, with the dot-com bust and the War on Terror ahead |
| Modern | Jan 1, 2026 | Today's world |

The 1936 start gets built first. In Historical mode, World War 2 can happen on schedule. In Dynamic mode, it might come early, late or not at all.

**Map:** the world is split into countries, then regions (states or provinces), then cities. Every region has terrain, resources, population, infrastructure and a border it shares with its neighbors.

**Decided:** real countries.

#### Real countries

The game uses real countries, with real borders, regions, populations and economies as of each start date.

- **Start dates:** four of them, from 1936 to 2026 (see Time span).
- **Historical leaders at the start**, then leaders get generated. In the 1936, 1950 and 2001 starts, the day-one leader is real, and every leader after that is a fictional successor. The Modern start uses made-up leaders from day one, so the game never puts real current politicians on screen.
- **Two modes:** **Historical**, where real events like the Suez Crisis or the oil shocks can fire when their conditions are met, and **Dynamic**, where history goes wherever the sim takes it.
- **Disputed territory** shows up as disputed on the map, claimed by both sides, instead of picking a winner.
- **Data sources:** Natural Earth for borders (public domain), UN and World Bank numbers for population and economy, and the CIA World Factbook (public domain) for government and industry details.
- **Hard lines:** genocide and ethnic cleansing are never player options. Occupation stays abstract (Lenient, Standard or Harsh), not graphic.
- **Platform risk:** real borders and real politics can get a game blocked in some countries (HOI4 isn't sold in China, for example). Roblox also has rules on real-world political content, so check its policies before picking it as the engine.

#### Custom Game mode

Custom Game lets you build your own starting setup on top of any real country and any start date.

- **Base country:** pick any real country as the starting point, then change whatever you want. The US gets full content in V1. Other base countries use generic events until they get their own flavor packs.
- **Leader:** use the real one or make your own, with a name, portrait, age, ideology and traits.
- **Identity:** the country's name, flag (from a simple flag editor), map color and capital.
- **Size:** add or remove regions on the map, or pick a preset: Small, Normal, Large or Superpower.
- **Government:** government type, ruling party, which parties exist, and the laws you start with.
- **Economy:** starting money, debt, industry levels and resources.
- **People:** population size, the mix of population groups, and starting approval and stability.
- **Military:** starting army size and tech level.
- **Diplomacy:** starting alliances, bloc membership and rivals.
- **World settings:** how aggressive the AI is, how often events fire, Historical or Dynamic mode, difficulty, and which victory conditions are on.
- **Sharing:** save a setup as a preset file and share it with other players. This ties into modding later.
- Achievements only count in standard games, not Custom Game.

### Zoom levels

You scroll smoothly from the world map down to a single city, and the controls change at each level.

| Level | What you see | What you do |
| --- | --- | --- |
| Map View | All countries, alliances, trade routes, wars | Diplomacy, declare war, move fleets, watch blocs |
| State Level | States, their lines and names, fronts | Pick a state, budget, laws, set a governor, place armies |
| County Level | The hexes of every county, the county lines, the cities | Pick a county, found a town, annex a neighbor into a city |
| City Level | Terrain and buildings, one building on each hex (the zoom stops here) | Pick a spot and build on it, fund police, schools and hospitals, deal with protests and local elections |
| Event scene | A single moment up close | Make the calls on the ground (see Events) |

Most players live at the national level. The deeper levels are optional, but they're where you find problems early and fix them cheaply.

### Inside the country

Your real resource is stability: a country with money, support and order can do anything, and one without them falls apart.

#### Government

- **Government type** (democracy, one-party state, monarchy, military junta and so on) decides what tools you get. Democracies have elections and a parliament. Juntas skip elections but risk coups.
- **Ministers:** finance, defense, foreign affairs, interior, industry, health and education. Each has traits, loyalty and ambition, and some might be corrupt or plotting.
- **Laws:** taxes, conscription, press freedom, trade policy, labor rights, policing, healthcare and so on. Passing them takes political capital, and in a democracy it takes votes.
- **Political capital:** you earn it each month from approval and stability, and spend it on laws, decrees and big decisions.

#### Politics

- **Parties** have ideologies, leaders and seats. You can form coalitions, cut deals and get stabbed in the back.
- **Elections:** you campaign region by region and can win, lose, or rig them (rigging carries risk).
- **Media** shapes how people see you. A free press means scandals come out, while controlling it brings international criticism.
- **Threats:** coups, revolutions, separatists and assassination attempts.

#### Population groups

Every region holds a mix of groups, such as workers, farmers, students, business owners, the military, religious groups, retirees and ethnic minorities.

- Each group has **needs** (jobs, safety, cheap food, freedom), **approval** of you and **radicalism**.
- Unhappy groups protest, then strike, then riot, and may eventually rebel or back a coup.
- Groups have leaders you can bribe, jail, negotiate with or bring into government.

#### Economy

- **Budget:** money comes in from taxes, tariffs and state companies, and goes out on the military, services, debt and subsidies.
- **Industries** live in specific regions (steel, farming, oil, tech, tourism), and each one has jobs, output and pollution.
- **Supply chains** run between regions. If a port closes, the factories that rely on it slow down.
- **Trade** with other countries (see Diplomacy).
- Inflation, debt and unemployment are what you watch. Printing money works, until it really doesn't.

#### Regions and cities

- Each region has a governor, infrastructure (roads, rail, power, internet), services, crime and a local mood.
- Cities grow or shrink based on jobs and services.
- Regions can ask for autonomy. You can give it, refuse it, or crush the movement.

### Running the US government

You're the President, and the other two branches can block you. Most of your power comes from deals, not orders. Other countries get the same setup, matched to their own system (a parliament and prime minister, a politburo, a monarchy and so on).

#### Executive branch (you)

- **Executive orders:** fast and need no vote, but the courts can strike them down and the next president can undo them.
- **Veto:** block bills from Congress. Congress can override with 2/3 of both chambers.
- **Appointments:** the cabinet, agency heads, ambassadors, generals and judges. Most need Senate confirmation.
- **Commander in chief:** you can send troops without Congress for a while, but a long war without a vote causes a backlash.
- **Treaties** need 2/3 of the Senate. Executive agreements skip that, but they're weaker.
- **Pardons:** useful and risky.

#### Congress

- **House:** 435 seats. **Senate:** 96 seats in 1936 and 1950 (48 states), and 100 once Alaska and Hawaii are states.
- Every member is a named character with a party, state, ideology, loyalty and ambitions. Some want your job.
- **Leaders** like the Speaker, the majority leaders and committee chairs control what gets a vote.

#### How a bill becomes law

1. **Write the bill:** pick the policy, then add riders and spending for specific states to buy votes.
2. **Committee:** the chair can kill it, change it or fast-track it.
3. **House vote**, then **Senate vote**. A whip count shows you who's a yes, a no or undecided before each vote.
4. **Filibuster:** in the Senate, ending debate takes 2/3 of senators before 1975 and 3/5 after.
5. **Sign or veto.**
6. **Court challenges:** anyone affected can sue, and the case might reach the Supreme Court.

To get votes, you can trade projects in a member's home state, endorsements, appointments or favors, or apply pressure. Pressure works, but members remember it.

#### Supreme Court

- There are 9 justices, each with an age, a judicial philosophy and health.
- You appoint a justice when a seat opens from retirement or death, and the Senate has to confirm them.
- The Court can strike down your laws and executive orders.
- **Court packing** (adding seats) is possible, but it's a political earthquake, just like in 1937.

#### Elections and limits

- Presidential elections are every 4 years. The whole House and 1/3 of the Senate are up every 2 years.
- **Term limits:** before the 22nd Amendment (1951), you can run as many times as you want.
- **Constitutional amendments** need 2/3 of Congress and 3/4 of the states.
- **Impeachment:** scandals and abuse of power build up until the House impeaches you and the Senate holds a trial.
- **States:** each state has a governor and a legislature that can work with you or fight you.

### Departments and agencies

Every department is something you actively run. It has a leader, a budget and its own priorities, and it can make you look good or blow up in your face.

#### What every department has

- **A secretary** (a character): skill, loyalty, ambition, party and scandals waiting to happen.
- **Budget:** set by you, but Congress has to approve it.
- **Efficiency, morale and corruption.**
- **Priorities:** you pick 2 or 3 focuses, like "crack down on organized crime" or "build highways."
- **Reports and requests:** each department sends you briefings, warnings and asks for more money or power.

#### US departments by era

In Historical mode, departments get founded on their real dates. In any mode, you can found one early by passing the law, or never found it at all.

| Department | Founded | What you do with it |
| --- | --- | --- |
| State | 1789 | Embassies, diplomats, trips abroad, visas |
| Treasury | 1789 | Taxes, money supply, debt, the Secret Service (until 2003) |
| War and Navy (merged into Defense in 1947 to 1949) | 1789 and 1798 | Army, navy, bases, generals |
| Justice | 1870 | FBI, prosecutions, US Marshals, prisons |
| Interior | 1849 | Federal land, national parks, resources |
| Agriculture | 1862 | Farm prices, subsidies, food supply |
| Commerce and Labor (split in 1913) | 1903 | Business, trade, unions, workplace rules |
| Health, Education and Welfare | 1953 | Hospitals, schools, Social Security (split in 1979) |
| Housing and Urban Development | 1965 | Public housing, city renewal |
| Transportation | 1967 | Highways, airports, rail, high-speed rail later |
| Energy | 1977 | Power grid, oil reserves, nuclear power |
| Veterans Affairs | 1989 | Veteran care and benefits |
| Homeland Security | 2002 | Borders, disasters, counterterrorism |

Independent agencies like NASA (1958), the EPA (1970) and FEMA (1979) follow the same rule.

#### Sending people abroad

- Send your Secretary of State, Secretary of Defense, the Vice President or yourself on a trip. You pick the destination and the goal, like a treaty, an arms deal, calming a crisis or simply showing support.
- The outcome depends on their skill, relations with the host and how well the trip is prepared.
- **Risk:** depending on how stable the host country is, how active hostile groups are there, your intel and the security detail, trips can bring protests, diplomatic incidents, kidnappings or assassination attempts.
- If an attempt succeeds, it triggers an event scene, a national crisis and possibly a reason for war. A good security detail and good intel lower the odds, and canceling the trip has its own costs.

### Intelligence and secret operations

This is the shadow side of running the country. It's powerful, it's cheap compared to war, and it's a scandal waiting to happen if it leaks.

#### Agencies

| Agency | Founded | What it does in the game |
| --- | --- | --- |
| FBI | 1908 (named FBI in 1935) | Catches foreign spies, organized crime and domestic threats. A director who stays too long can start keeping files on you |
| OSS | 1942 to 1945 | The wartime spy agency, which can grow into the CIA |
| CIA | 1947 | Foreign intel, covert ops, assets and defectors abroad |
| NSA | 1952 | Signals intel, code breaking and surveillance |
| DIA | 1961 | Military intel, enemy army strength, readiness |
| WITSEC (US Marshals) | 1971 | Protects witnesses who flip on the mob, cartels or spy rings |

Each agency has a **director** (a character), **budget**, **capability**, and **reach** in each country. You also decide how much **oversight** it gets.

#### What you can do

- **Run spy networks** in other countries. These power all the covert actions in Diplomacy.
- **Turn people:** recruit assets, accept defectors and flip informants.
- **Domestic surveillance:** it catches threats faster, but if it leaks, you get a huge scandal and lose support from groups that care about civil liberties.
- **Witness protection:** flip a mob boss's accountant or a captured spy to bring down a whole network. If the witness gets found, the case collapses and someone dies.
- **Moles:** enemy spies hide inside your agencies, and counterintelligence has to find them before they leak your plans.
- **Black projects:** off-the-books programs for aircraft, weapons or space tech. You get tech faster, but you're hiding money from Congress.

#### Conspiracies

These are plots the sim generates on its own. They are never based on real-world conspiracy theories.

- **Military plots:** officers who are unhappy about budget cuts, a lost war or your politics can start planning. That ranges from leaking documents, to running their own operations, to a coup.
- **Rogue operations:** an agency that's been given too little oversight starts acting without your OK.
- **Cover-ups:** accidents, failed operations or scandals that you can bury, at least until someone talks.
- **Investigations:** use the FBI, inspectors general or loyal officers to uncover plots before they act.
- **Getting caught:** leaks, whistleblowers, reporters and congressional hearings can expose anything. Real history has its own version of this in the 1975 Church Committee.

### Military bases

Bases are real places on the map that you build, upgrade and manage. Your armies, fleets and air wings live there, and they're tied to politics at home.

#### Base types

| Type | What it does |
| --- | --- |
| Army base | Trains and houses land units, and sets how fast you can mobilize |
| Air base | Sets how far your aircraft can reach and how many can fly |
| Naval base | Fleet home port, repairs, shipbuilding |
| Training center | Better troops, and better generals over time |
| Missile site | Deterrence (Cold War onward) |
| Intelligence station | Listening posts that boost NSA and DIA reach |
| Secret site | Black projects and testing, hidden from Congress and the public |

#### Managing a base

- Each base has a **commander** (a character), **capacity**, **readiness**, **upkeep**, **morale** and a **security** level.
- Upgrades include runways, dry docks, barracks, hardened bunkers and radar.
- Bases can have events of their own, like accidents, spy break-ins, scandals, protests outside the gates, or a commander gone rogue.

#### Bases abroad

- You need **basing rights** from the host country (see Diplomacy).
- A base abroad lets you project power and protect allies, but it can make locals angry, become a target, or get you kicked out if the government there changes.

#### Bases and politics at home

- Bases bring jobs to the region they're in. Closing one makes its senators and the local population groups furious.
- Members of Congress fight to keep bases in their states, so a base can be a bargaining chip when you need votes.

### Cities and building

Like in Civ, your cities are visible on the map and you watch them grow. You can zoom into any city and build in it.

#### Cities on the map

- Each city has a visible footprint that grows with its population. Skylines get taller, suburbs spread and ports get busier.
- You can **found new cities**, like planned towns, military towns or company towns near new industry.

#### Inside a city (zoomed in)

- The city view is a stylized 2D or 2.5D map of its **districts**: residential, industrial, commercial, port, government, university, military and so on.
- **Grow it:** zone new districts, add housing, expand the city's edges.
- **Build services:** hospitals, schools, police, fire stations, transit.
- **Landmarks:** stadiums, airports, research labs, monuments.
- How a city grows depends on jobs, housing, services, crime and pollution, the same numbers that drive its population groups.
- Events happen at real places in the city, like a strike at a specific factory or a protest at city hall.

#### Big projects by era

Big projects take years, need money from Congress, create jobs, and can run over budget or get hit by scandals.

| Era | Examples |
| --- | --- |
| Interwar | Giant dams and power projects (like the TVA), airfields, the first highways |
| Postwar | The interstate highway system, nuclear power plants, jet airports |
| Cold War | A space program and launch centers, missile defense, a national rail network |
| Global | Internet backbone, container megaports, modern airports |
| Digital | High-speed rail, a green power grid, AI data centers, a space station |

High-speed rail is possible starting in the 1960s (Japan opened the first line in 1964), but it's very expensive until the Digital era makes it cheaper.

#### Between cities

- Roads, rail, air routes and power lines connect your cities on the map, and these are the same routes supply and trade run on.
- Better connections make cities grow faster and help your armies move.

### Police, policy and control

You can run the country gently or with an iron fist. Every power you take has a price, and the sim keeps track of who pays it.

#### Police

- Police exist at three levels: federal (FBI, Marshals), state police and city police. Each has a budget, size, training, equipment, corruption and how aggressive it is.
- **Policing style:** community, standard, tough or paramilitary. Tougher policing cuts crime fast, but it raises radicalism in some groups and the risk of riots.
- **Police chiefs** are characters. They can be good, corrupt or loyal only to themselves.
- Events include corruption scandals, a shooting that sparks protests, a mob bribing a department, and police strikes.

#### Make your own policies

- A **policy builder** lets you write any law: pick a target (everyone, a state, a city, a group, an industry), what it does (ban, require, tax, subsidize, limit), and how strictly it's enforced.
- Examples: **No Pets**, a 10 pm curfew, banning cars downtown, a four-day work week, mandatory military service, a national dress code, or tax-free Fridays.
- The game reads what the policy touches and works out its effects from that. A No Pets ban hits the middle class and retirees hardest, needs police to enforce it, creates a black market, kills off the pet industry and gets mocked by the press.
- Crazy policies are allowed. They just have real consequences, and in a democracy you still need Congress and the courts to go along.

#### Redrawing the map

- **Change states:** merge two states, split one in half, rename them, move counties from one state to another, or move the capital.
- **Create new regions:** carve out administrative zones, military districts or special economic zones.
- Redrawing borders changes Senate seats, House districts, state budgets and identities. People get angry when their state disappears.
- In a democracy, changing a state needs Congress and the states involved to agree. In a dictatorship you just decree it, but resistance follows.

#### Turning the US into a dictatorship

You can get there step by step, and each step has a cost.

1. **Emergency powers:** declare an emergency, then rule by decree for a while.
2. **Pack or ignore the courts.**
3. **Delay elections** or rig them.
4. **Suspend or dissolve Congress.**
5. **Control the press**, ban parties, and set up a secret police.
6. **Self-coup:** officially change the government type.

Each step raises the risk of a backlash at home (protests, states refusing your orders, generals refusing to march), and abroad (sanctions, allies leaving). Going back to democracy is possible but hard, the same way it is in real life.

#### Punishment and justice

- **Death penalty** as a law: on or off, which crimes, and in which states.
- **Political prisoners and executions** are only possible in a dictatorship. They scare people into line, but they create martyrs, radicalize groups, tank world opinion and can trigger sanctions. These stay abstract (a decision and its consequences), never shown graphically.
- **Prisons:** capacity, conditions and labor programs, each with its own events.

#### State and city management

- **Governors and mayors** are characters you can work with, fight, back in elections or, as a dictator, appoint and remove.
- States and cities have their own budgets, laws, police and mood. You can override them, fund them or cut them off.
- **Tools for unrest:** curfews, martial law, sending in the National Guard, federalizing a state's police, or taking over a city's government.

#### Perimeters and sieges

When a city or a state revolts, you can lock it down.

- **Set up a perimeter** around a city or state. Checkpoints block movement, goods and money in and out.
- **Squeeze them:** cut food, power, fuel and communications in steps. Each step lowers the rebels' strength, and also their morale and supplies.
- **Ways it can end:** they surrender, you negotiate terms, you storm it, or the perimeter breaks.
- **The costs:** a humanitarian crisis, world opinion crashing, sympathy uprisings in other states, soldiers defecting, and reporters sneaking stories out. A long siege can win the battle and lose the country.
- Every siege is an event scene, played day by day with the key people inside and outside the wall.

### Events and event scenes

Events come from the sim's own numbers, not from a random roll, so every event has a cause you can trace back.

**How an event fires:** each event has conditions it checks for, like "steel jobs fell 20% in a region with a strong union." When those conditions are met, the event fires, and it pulls in names and places from that region.

**Event chains:** a strike can lead to a march on the capital, which can lead to a crackdown or a deal. Depending on what you choose there, you end up with martial law or a new labor law.

**Two ways to handle any big event:**

1. **From the map:** pick an option from a card, quick and HOI4-style.
2. **Step into the scene:** a zoomed-in view of the place with the key people. You talk to them, look at what's going on and make choices along the way. It takes longer, but you get better outcomes and see details the map version hides.

**Scene types to start with:**

- Negotiating a strike (talk to the union leader, the factory owner and the police chief)
- Responding to a disaster (a flood or an earthquake: send aid, choose which areas to save first)
- Handling a protest (let it run, negotiate, or break it up)
- A cabinet crisis (a minister threatens to resign or leak something)
- A summit (face-to-face diplomacy, see Diplomacy)
- A battle or siege (big moments only, see Military)
- An election night (watch results come in, decide whether to accept or contest them)

Decided: scenes are 2D illustrated and choice-based, like Suzerain. That's far cheaper to build and scales to hundreds of events.

### Military

Military is about as deep as Civ: you choose where to fight and how hard, and the game handles the fighting itself.

#### Forces

| Branch | Units | Role |
| --- | --- | --- |
| Land | Infantry, motorized, armor, artillery, special forces | Take and hold regions |
| Air | Fighters, bombers, transport | Air superiority, bombing, airlifting supplies |
| Navy | Patrol boats, destroyers, subs, carriers, transports | Control the sea, blockades, landings |
| Strategic | Missiles, later nukes | Deterrence (with huge diplomatic costs) |

Each unit type gets upgrade tiers through tech. Units have **strength**, **organization** (morale) and **experience**.

#### Armies and fronts

- You group units into **armies** and give each one a **general**, who has 2 or 3 traits and gains experience over time.
- **Drag an army onto a border** to create a front. Then you pick a stance: **Defend**, **Hold**, **Push** or **All-out**.
- Fights are resolved region by region. The result depends on terrain, supply, air cover, numbers and experience.
- You can draw simple arrows for offensives, but there's no micromanaging individual divisions.

#### Supply

- Supply flows out from your industry along roads, rail and ports.
- Push too far past your infrastructure, and your armies starve and lose organization.
- You can bomb or blockade an enemy's supply lines, and they can do the same to you.

#### War at home

- **Conscription laws** decide how many soldiers you can draft, and every soldier is a worker you lose.
- **War weariness** builds up from casualties and how long the war drags on. Each population group feels it differently.
- Bombed regions lose industry and suffer unrest.
- Military spending competes with schools, hospitals and subsidies in the same budget.

#### The military as a political actor

- The armed forces are a population group. If they're neglected or humiliated, their coup risk goes up.
- Your generals can become popular enough to be a political threat themselves.

### Diplomacy

Diplomacy runs on three numbers per country pair (opinion, trust and leverage), plus a memory of what you've done to each other.

#### The core numbers

- **Opinion** (from -100 to +100) is how much they like you. It's shaped by ideology, shared enemies, trade, history and insults.
- **Trust** is whether they believe you'll keep your word. Breaking treaties tanks it with everyone who was watching, not just the country you betrayed.
- **Leverage** is what you hold over them, like trade they depend on, debt they owe you, your troops on their border, or secrets.
- **Memory:** every country remembers events ("invaded us in 1962", "sent aid during the flood"). These fade over time, but big ones never fully go away.

#### Diplomatic currency

- **Influence points** are earned monthly from your embassies, your economy's size and your culture. You spend them on diplomatic actions.
- **Diplomats:** you have a limited number to send at any one time, which forces you to choose who matters.

#### Relations and embassies

- Open or close **embassies**. Without one, most actions cost more or aren't possible.
- **Expel diplomats** or **recall your ambassador** as a protest.
- **Improve relations** or **insult** a country, both of which are slow and cheap.

#### Treaties and agreements

| Agreement | What it does |
| --- | --- |
| Non-aggression pact | Both sides promise not to attack for X years |
| Defense pact | Two countries: join the war if the other is attacked. Needs two thirds of the Senate |
| Full alliance | Join each other's wars, offensive ones included |
| Military access | Move troops through their land |
| Basing rights | Station your forces in their country |
| Guarantee of independence | Protect a smaller country from being attacked |
| Trade agreement | Lower tariffs between the two of you, both economies grow |
| Free trade zone | Multi-country trade bloc |
| Research pact | Share tech progress |
| Arms deal | Sell or buy weapons and equipment |
| Border treaty | Settle a disputed region peacefully |
| Extradition and intel sharing | Hunt rebels and spies across borders |

Every treaty has a **length**, **terms** and a **break cost**. You can renegotiate when the deal comes up for renewal.

#### Alliances

An alliance is a standing group of countries, not a treaty between two. It has a name, a leader, members, a founding day and a color. It is the one answer to "who is with whom": the old `alignment` label on a country is just the id of its alliance, kept in step.

- **From the start:** the Allies (led by Britain), the Axis (Germany) and the Comintern (the Soviets) exist in 1936, run by their ai leaders.
- **Standing together:** attack a member and the others join its side (a cautious one may stay home in a calm world). In a crisis only signed defense pacts and guarantees count; the wider alliance moves once shooting starts. Two countries already fighting on the same side never open a second war on each other.
- **Founding:** the player can found one for 25 influence (young voters cool a little: "entangling alliances"), pick its name and color, and lead it. A country we have made our puppet comes in with us.
- **Invitations (15 influence):** a country adds up how much it likes the leader, whether it trusts our word, whether its government is like the leader's, how frightened it is (world tension, a stronger hostile neighbor, a crisis or war at its door), what the alliance demands, whether it would have to leave another alliance, and whether it would rather stay neutral. 35 or more and it joins. The sum is not random, so the screen shows the answer and every reason before you ask. A refusal names the biggest thing in the way.
- **Requirements** the leader sets, four of them: keep an army (3K, 6K or 12K soldiers per $1B of economy), pay dues (0.5%, 1% or 2% of the economy a year, to the leader), fight the alliance's wars, and shun a named rival (no trade or pacts).
- **Compliance:** once a month each member decides how far to go along. Its willingness comes from its opinion of the leader, its stability, how heavy the demands are, how much they already chafe, and whether war is near. Willing members raise men toward the pledge, pay in full, join wars and cut off the rival; unwilling ones pay half or nothing and drag their feet. Every requirement gets a score for the month, twelve months are kept, and each has one line of why ("army 40% under the pledge", "paid in full", "trading with Germany").
- **Strain:** heavy demands on an unwilling member build strain and cost the leader its goodwill; light ones ease it. Past 85 the member walks out. A puppet does as it is told.
- **The leader's tools:** warn (free: they try harder for six months, a little goodwill lost), sanction (10 influence: they try much harder for a year, their economy shrinks 3% and they resent it), expel (they never forgive it, and throwing out a member in good standing shakes the rest). The leader can also call the allies into a war (10 influence); the unwilling may refuse.
- **Ai leaders** set rules to their temperament, tighten them when war is near, warn and expel laggards, and ask a neighboring country in now and then once tension passes 45.
- **Being a member:** the player can ask to join an alliance (same sum, from their side) or be asked in when the world looks dangerous. We are then held to its rules: our army is measured, dues leave the Treasury each month unless we stop paying, the rival means sanctions, and its wars are ours to join. Fall behind and the leader warns us, then throws us out.
- **On the map:** the political map has an Alliances view (key 7, or the switch in the lens): each alliance in its color with its leader a shade darker, everyone else a neutral tan, and a legend with ours first.
- **The screen:** Diplomacy has four tabs. Overview (tension, the alliances, the powers, anything waiting on you), Alliances (ours with its rules, the compliance table, who to invite, its wars; the others to read and ask into), Countries (alliance and standing first, then actions grouped as Relations, Deals, Money and arms, Pressure, each with its cost; trips as three steps; war behind a two-click confirm that lists who else you would be fighting), and Wars and crises.

#### Economic diplomacy

- **Loans:** lend money to get leverage. If they default, you can seize assets, demand concessions or let it slide.
- **Foreign aid:** buys opinion and influence, and can also prop up a government you like.
- **Sanctions:** targeted (on specific people or industries) or full. They hurt both sides, and work better if your allies join in.
- **Embargoes and blockades** cut a country off completely.
- **Investment:** your companies build in their regions, which gives you leverage and possibly a reason to intervene later.

#### Covert actions

- **Spy network** in a country: it's slow to build and gets you intel on their army, economy and leaders.
- **Fund the opposition**, back rebels or separatists, rig their elections, or **stage a coup**.
- **Propaganda** to shift their population groups' opinions.
- **Sabotage** industry or infrastructure.
- Getting caught causes a diplomatic incident, which lowers opinion and trust, and can even give them a reason to go to war with you.

#### Blocs and international bodies

- **Blocs** are the real ones, like NATO, the Warsaw Pact, the EU and the Non-Aligned Movement, with their real members at the start date. You can create a bloc, join one, leave it or get kicked out.
- Bloc members vote on things like admitting new members, sanctions and joint wars.
- A **world assembly** (like the UN): proposals, votes, resolutions, peacekeepers and condemnations. Its resolutions give countries legitimacy, or take it away.
- **Spheres of influence:** big powers compete over smaller countries. Pushing too hard into another power's sphere causes tension.

#### Subjects

- **Puppets** have their own government, but you control their foreign policy.
- **Protectorates** get protected in exchange for tribute or bases.
- **Satellites** are your ideology installed in their government.
- Subjects can push back and demand independence, especially if you weaken.

#### Pressure and crises

- **Demand** a region, a payment, a policy change or a leader's removal, backed by threats.
- **Ultimatums** have a deadline, and refusing one means war.
- **Mobilize on the border** to scare them. It's costly, and they might mobilize too.
- **Crises** are a tension meter that rises with every move. If it maxes out, war breaks out, unless someone backs down or a third party mediates.
- **Mediation:** you can offer to broker peace between two other countries for influence and prestige.

#### Casus belli (reasons for war)

- War without a valid reason causes huge **infamy**, which hurts trust worldwide and angers your own population groups.
- You get a reason for war from disputed borders, your people living in their land, a broken treaty, an attack on an ally, a caught spy or a world assembly resolution, or you can fabricate one with covert action.
- How easily your country goes to war depends on your government type. Democracies need public support first.

#### Summits (event scenes)

For big deals, you go into a summit scene: you sit across from the other leader, put terms on the table, read their reactions, bluff and trade concessions. Their personality and memory of you decide what they'll accept.

#### Refugees and migration

- Wars and disasters push refugees across borders. You can take them in (gaining population but causing tension with some groups) or close the border (which hurts opinion abroad).
- Migration agreements let you trade workers for goodwill.

### Conquest, occupation and peace

Taking land is where a new problem starts: its people join your inner sim, and they didn't ask to.

#### Peace deals

- **War score** builds up from regions taken, battles won and blockades held.
- When the war ends, you spend war score on peace terms: annex regions, demand reparations, install a puppet, force a change of government, disarm them, or impose a treaty.
- Other countries can **join the peace conference** and push back if your demands are too greedy.
- Your options at the table: a **white peace** (no gains), **conditional surrender** or **unconditional surrender**.

#### Occupation

- Occupied regions get an **occupation policy**: Lenient, Standard or Harsh.
- Lenient means less resistance, but you get less out of the region. Harsh gets you more output, but brings more resistance, infamy and anger abroad.
- **Resistance** grows over time, leading to sabotage, partisans and attacks on supply.
- You can **set up a collaborator government** to run the region for you.

#### Integration

- Annexed regions start out as **unintegrated**, which means low output and no loyalty.
- Their population groups keep their own culture and their memory of the war.
- Integration happens over years through investment, services, rights and time, or you can force it, which carries the risk of revolt.
- Neglected regions can break away and form their own country later on.

### Tech, eras, culture and victory

Tech moves you through five eras, and there are four ways to win.

#### Eras

| Era | Rough years | Unlocks |
| --- | --- | --- |
| Interwar | 1936 to 1945 | Tanks, early aircraft, radio, rearmament, the first jets and atomic research by the end |
| Postwar | 1945 to 1970 | Jets, early nukes, mass media, industrial build-up |
| Cold War | 1970 to 1990 | Missiles, satellites, computers, oil economy |
| Global | 1990 to 2015 | Internet, free trade blocs, precision weapons |
| Digital | 2015 onward | AI, drones, cyber warfare, green energy |

#### Tech trees

There are four branches: **Industry**, **Military**, **Society** (laws, healthcare, education) and **Information** (media, intel, cyber). Research speed comes from your universities, your budget and research pacts.

#### Culture and influence

- **Culture score** comes from your media, education, tourism and stability.
- High culture spreads your ideology, makes other countries' population groups like you, and makes diplomacy cheaper.

#### Victory conditions

- **Domination:** control a set share of the world's land or population.
- **Economic:** have the biggest economy for X years in a row.
- **Diplomatic:** lead the strongest bloc, or win a world assembly leadership vote.
- **Survival:** reach 2075 with your country stable and intact, and get scored on how well it's doing.
- **Sandbox:** no win condition, just play.

### AI nations and "any country"

Every country runs on the same sim as yours, so the AI plays by your rules and doesn't cheat.

#### How AI countries think

- Each leader has a **personality**: aggressive, cautious, greedy, idealist or paranoid.
- Each country has **goals**, like reclaiming a lost region, becoming the top power in its area, getting rich or just surviving.
- Every month, the AI scores its options against its goals and personality, and picks one.
- AI countries also have their own inner sims, so they can collapse, have coups or change ideology. The world changes even if you do nothing.

#### Making any country playable

Every country is a **data file** listing its regions, population groups, industries, government, parties, leaders, starting relations and claims.

- **Events are templates** that fill in from that data, so a "port strike" only fires in countries with ports and uses the real port city's name.
- **Flavor packs** add handwritten events, leaders and storylines for a few countries, layered on top of the generic ones.
- **Modding:** since everything is data, players can add countries or events themselves, which keeps the game alive for a long time.

### The map

- **Provinces:** the US is about 3,100 counties from us-atlas (Census TIGER), grouped into the sim's 50 states (DC is folded into Maryland). The rest of the world is the 1938 regions the First Run already had, owned by the sim's 1936 countries, so colonies show up as their owner's. The bake (`npm run maps:provinces`) stores the shared county arcs, each county's state, center, neighbors and a terrain height. The sim never reads it: it works on states, and the map shows them as counties.
- **Picking:** a hidden canvas fills every province with its own color. Hover and clicks read one pixel. Event markers and city dots are hit-tested first, in screen space.
- **Look:** muted country colors, paper grain over everything at 22% overlay, a faint graticule, county lines after one zoom step, thin state lines (rebuilt from county owners whenever states merge or split), a thick dark national border with a light core, and a vignette. Switching modes cross-fades.
- **Camera:** Miller projection. The world draws once per copy that touches the screen, so it wraps east to west; up and down stop at 84 N and 62 S. Zoom runs from 0.5 to 1400 with the wheel, pinch, double click, the - and = keys (+ too, toward the cursor when it's over the map) and the lens buttons.
- **Labels:** country names in Archivo 800, dark with a thin light edge. Each one is placed automatically on the longest near-level line inside the country (a distance field) and curved gently along its middle; Canada, Mexico, Greenland, the Soviet Union, Brazil, China, Australia, Argentina, Chile, Norway, Japan and the Dutch East Indies use hand-placed lines (labelPins). The US name fades out after one zoom step while state names fade in at each state's deepest point; city names show up close.
- **Map modes:** Borders, States, Cities, Unrest, Support (pick a group), Jobs, Infrastructure, Army, Crime and police, Votes, Diplomacy, Intel and Terrain, on keys 1 to 0, Q, W and E (number keys pick choices while an event is open). The Political mode has a second view, Alliances (key 7), switched in the lens head. Each one lives in its module's `ui/mapModes.ts` and gives its lens icon, a color per state (counties wobble a little around it) or per county, a color per country, a legend, optional icons (bases, perimeters, rail lines, city circles) and the hover line. Adding a mode never touches the renderer.

### The UI

- **Layout (HOI style):** the map is the whole screen. A 60px steel top bar (the flag and leader, the numbers packed together, the date and speed). Under it a 40px strip: Cabinet, Congress and Court, then the 11 overview buttons (icons, names on hover), then the news wire. Every panel opens on the left, under the strip, with just a title and a lede (no stamps). Dispatch slips stack on the right, the map lenses sit bottom right, and a file folder slides up from the bottom. Only one panel is open at a time; esc closes things from the top down.
- **Acting on the world:** clicking a state, city or country pins a paper field card to that spot with its numbers and up to 6 actions. The actions are real orders (a presidential visit, the guard, a curfew, a perimeter, campaign stops, embassies, trade deals, envoys, sanctions, spy networks, city police, taking over city hall) or open the place's file. Event markers pulse where something needs you.
- **Files:** a state file has Overview, Economy, People, Congress, Election, Governor, Police, Cities and Redraw tabs; a city file has its districts and services; a foreign file has the country and our intelligence there.
- **Panels:** all share one header (a stamp, a condensed title, a serif lede, Close) and the shared kit. The nation view (flag, government, leader card, party popularity, national spirits, quick stats), Cabinet (portrait cards with loyalty and skill pips), Congress (half-circle seat charts, the bill on the floor with a whip bar, leaders), Court (the nine as portraits framed by lean, a balance bar, cases with risk stamps), and on the rail The people, Laws, Budget, Public works, Research, The world, Military, Intelligence, Police and control, Elections and the Event log.
- **Top bar numbers:** treasury, capital, approval, stability, jobless, tension and influence. No labels: each is an icon badge and its number (a dollar coin, a star, thumbs up, a shield with a check, a person searching for work, crossed swords, a handshake; all from lucide, ISC, so they share one stroke and sit centered), with a small green or red arrow on the badge when it moved against a week ago (green means better, so falling unemployment is green). Hovering opens a card that leads with the icon, the name and a few plain words on what it is ("Cash on hand", "How close the world is to war"). Hovering one opens a card with what it means in the sim, its history line, and what's pushing it, from the owning module's own explain functions (budget lines, capital per month, the groups pulling approval, radicals and crime against stability, the hardest-hit states, the tension log, influence income). Clicking opens its panel. Esc with nothing open opens the game menu.
- **Events:** an event opens in a paper card in the middle of the screen, over a blurred map (the top bar stays sharp). Only important events open by themselves and stop the clock; the rest wait as dispatch slips and map markers until you click them, and the staff decides any left for 30 days. Esc, Later or a click outside puts it off. The card fits on screen without scrolling: a halftone scene banner across the top, then two columns, the story on the left and the decision on the right. It shows a halftone scene banner with the title and place, the story, a quoted official with a portrait, "Why did this happen?" as linked boxes, and numbered choice cards with green or red effect chips. Keys 1 to 9 pick. Events with nothing to decide (news from abroad you can't change, deaths, results) show what they mean and one acknowledge button (Enter). The map flies to the place behind the card.
- **News:** every event and big decision writes a story. The wire scrolls them; the news view looks like the media of the in-game year: a broadsheet (up to the 1980s), a website (90s and 2000s), a modern news website (2020s). The look follows the in-game year only; there is no era switcher. Outlets are made up: The Washington Ledger, NetLedger, and four modern sites you can switch between (Meridian News, Liberty Daily, Capitol Signal, Heartland Herald), each with its own brand, sections and slant: what it leads with (Liberty leads with markets and courts, Capitol Signal with polls and Congress, Heartland with local news and jobs). Outlets live in src/modules/news/ui/outlets.ts. Smaller headlines print in headline case. The news opens as a card in the middle of the screen over a blurred map, sized to its content; headlines wrap evenly, and every event story carries the first sentence of the event as its copy.
- **City editor:** there's no separate city screen. Zoom deep into one of the 20 cities and the city fades in on the real coastline: the rest of the map dims, the city hall card shows (mayor, population, jobs, happiness, services cost, land use, info views, what the city wants), and the tool bar sits at the bottom (Zoning, Roads, Transit, Services, Districts, Landmarks, Bulldoze) with era locks. Zoning, services, landmarks and expanding the limits send real city orders for the district under the brush; roads and districts are plans for now.
- **How modules plug in:** `src/ui/contrib.ts` defines panels, card sources, file tabs, map modes and top stats. Each module's `ui/` folder exports its own; `src/ui/registry.ts` lists them. The shell (`src/ui/shell`) only lays them out.
- **Style tokens:** steel #151a20 to #1d232b with grain and a 1px rgba(230,222,200,.13) edge; paper #d8ceb2 to #cbbf9f with grain, ink #2a231a, muted #4d4333; brass #d6ad55; stamp red #a3352a; blue #2f4f7a; green #2f5a2c. Cut corners on steel panels, square everything else. Panels slide in 0.26s; news items fade in staggered; nothing else moves.

### The county builder

- **Tiles:** every US county is a tile. It holds an optional city and buildings. A city's level comes from its people: town under 250K, small city 250K, city 600K, metropolis 1.5M, megacity 5M.
- **Hexes:** the whole world is one hex grid (the full map), and a province's hexes are the ones on its land: a hex belongs to the province its middle is in. Small provinces (under 4 hexes) are folded into the neighbor they border most, so no city has hexes of its own. One building stands on each hex, so a province's hexes are its slots: a median province has 14, a small one about 7, a big western one hundreds. A city covers the hexes nearest its real spot (town 1, small city 2, city 3, metropolis 5, megacity 7), and grows onto free ones as it levels up; every other hex is a building spot. State and national buildings stand on a hex too.
- **Annexing:** a city can take in a province next to one of its own ($3M, 6 weeks). The province's hexes become the city's, city buildings can go up there, and what's built there counts for the city. A province with a town of its own, or part of another city, can't be annexed. This is how small places work: Washington is too small for a single hex, so it starts holding the Virginia side to its west (Fauquier) and Prince George's to its east, and covers its hexes there. At the start, any city with fewer than 4 free spots takes in its nearest neighbors.
- **Zoom levels:** the County Level is from where province lines show; the City Level (zoom 27, an 18px hex) is where the sprites start, and the map stops at 84 (a 56px hex). In build mode at the City Level the hexes show (open ones outlined, the city's tinted, the picked one gold) and a click picks a hex as well as the province. Buildings and cities stay the same size on screen at every zoom: a building fits inside its hex at the City Level, on a hex of ground (paving, a yard, a field), with streets joining neighbors from downtown out; at the County Level only each city's downtown shows, small. Cities abroad get the same hex pattern around their downtown.
- **Embassies:** Washington's Embassy Row stands on its own hex in the city, the free one nearest downtown, while any foreign country has an embassy here. It can't be built or torn down. Our embassy in a foreign capital stands on the hex right after that city's blocks and houses.
- **Buildings that work together:** like districts in Civ, a building gets more from the right neighbors on the six hexes around it: an industrial zone +3K jobs per rail yard or harbor next door (up to 2) and +2K by a power plant, a suburb +5K homes per park and +4K next to downtown but -4K per smoky neighbor (industry, steel, power), farms +0.5K jobs per farm next door, stadiums happiness next to downtown, and so on (ADJACENCY in src/modules/tiles/data.ts). It counts once the building stands. The tray shows what a building would get on the picked spot.
- **What goes where:** farmland, parks, quarries, industrial zones, rail yards, army bases, airfields, power plants and (from 1958) jet airports go anywhere. Harbors need the county to touch the sea or a big lake. Suburbs, universities, hospitals, police headquarters and stadiums need a city.
- **Cost and time:** the treasury pays up front; the site counts down by game week. Founding a town costs $4M and takes 12 weeks. Tearing down costs a quarter of the build and takes 2 weeks; a site still going up just stops.
- **What it does:** homes and jobs go to the city in that county (suburbs 25K homes, an industrial zone 12K jobs and so on), so they grow it like its districts do. Factories, harbors, rail, bases, power, farms and quarries add capacity to the state's goods. Hospitals help retirees' approval in the state, stadiums and parks everyone's, police headquarters lower crime. Universities add to research. What stands at the start is already counted in the economy, so it adds nothing new.
- **On the map:** from about zoom 9 cities stand on the painted land with soft shadows, sorted back to front; at the City Level every building stands on its hex. Build mode (B) flies in to the City Level, outlines built counties (and the whole city when you pick one of its provinces) and opens the tray along the bottom.

### The ground war

- **Where:** when the US goes to war, the war is fought on the province map: the 3,142 US counties plus about 4,400 provinces abroad (states, provinces and prefectures from Natural Earth), all joined into one graph of neighbors. Owners come from the 1938 country map, so Korea is Japan's and Austria is Germany's.
- **Divisions:** our divisions are the War Department's land units (infantry, armor, artillery). The enemy fields one division per 20,000 men in its army, from 2 to 40. Each has strength (men, from the War Department for ours) and organization (how ready it is to fight right now). Holding still digs in, up to +50% defense.
- **Starting positions:** both sides line up on their shared border. With no land border, ours wait in the ports nearest the enemy.
- **Orders:** select divisions and right click a province. Over land they march along the cheapest path through ground we hold or are fighting for, slowed by hills (x1.5), mountains (x2.3) and the size of the province. A march into enemy ground with defenders is an attack; empty enemy ground is taken by walking in. A coastal province with no land path is a naval landing. Front line orders spread divisions evenly along the border with one enemy.
- **Battles:** attack against defense, scaled by organization, terrain (hills x1.35, mountains x1.8 for the defender), digging in, and half strength for troops coming off the boats. Organization breaks before men die. When the defenders break they fall back to a friendly neighbor, or are destroyed if there isn't one; the attackers move in. Attacks that run out of organization stop.
- **The sea:** a landing needs at least 40% of the sea against that enemy (the War Department's naval superiority), and takes 3 days plus a day per 450 km.
- **War score:** a province is worth its share of its country's victory points (capitals 10, big cities 3 to 6, the rest 1), times 90, plus 15 for a capital. A county is a sliver of the US; a Mexican state is a real chunk of Mexico.
- **The enemy:** every other day it retakes its own ground, attacks where the odds are better than 58%, walks into empty ground only when it started the war, and moves idle divisions to the thinnest part of the front. An island power that holds the sea lands three divisions on our nearest coast every 30 days.
- **Peace:** occupied ground goes back to its owner (an annexation has already changed the owner), the enemy army leaves the map, and once we're at peace with everyone, ours leave it too.

### Design decisions

These are the answers to all 44 design questions, all confirmed.

#### The big picture

- **Title:** *Mandate*.
- **Audience:** strategy players who like HOI4's idea but find it overwhelming. Easy to learn, deep to master.
- **Game length:** a full campaign from 1936 to 2075 takes about 60 to 100 hours, and later starts are shorter. Short scenarios take 3 to 5 hours, like a single crisis or one decade.
- **Players:** single player in V1. Multiplayer comes in V2. The sim is built so the same inputs always give the same result, which makes adding multiplayer later much easier.
- **Engine:** web. It's built in TypeScript and runs in the browser (see Build plan).
- **Team:** you build it solo with AI help. Since everything is data-driven, content can be added without touching the code.
- **Business:** paid on Steam for $20. A free demo can come later.

#### Countries and the map

- **Start:** four start dates (1936, 1950, 2001, 2026). The 1936 start gets built first.
- **Playable countries:** in V1, only the US is playable. Every other country runs as an AI. More playable countries come in later updates.
- **First country:** the United States. Every other country exists as a full AI nation from day one, so you can trade, ally, spy, sanction and go to war with any of them.
- **Regions:** states or provinces, which is about 10 to 50 per country (tiny countries get 1 to 3).
- **Cities:** cities show up on the map like in Civ, and you can zoom into any of them to see it, grow it and build in it (see Cities and building).

#### Government and politics

- **Government changes:** yes, through elections, reforms, coups or revolutions.
- **Who you are:** you play as the country, like in Paradox games. The leader is a character who can be replaced.
- **Losing power:** you keep playing as the country. It's only game over if your country gets annexed. An optional Leader mode ends the game when you lose power.
- **Parliament:** a real wall in democracies. You get around it with coalitions, deals and political capital.
- **Corruption:** both something you manage and something you can use. Every corrupt move carries scandal risk.

#### People

- **Groups:** 8 to 10 broad groups per country, split by region where it matters.
- **Religion and ethnicity:** included as identity groups with neutral, respectful labels. They shape opinion and politics, but they're never something you can target.
- **Named people:** yes, recurring characters. Union leaders, journalists, rivals and generals all remember what you did.

#### Economy

- **Trade:** about 12 real goods (food, oil, coal, steel, chemicals, machinery, consumer goods, electronics, arms, rare minerals and more).
- **Companies:** a few big companies per country act on their own and lobby you. Everything else is handled as part of the economy.
- **Bankruptcy:** yes. You choose between an IMF-style bailout with strings attached or a default that throws the economy into crisis.

#### Events and scenes

- **Scenes:** 2D illustrated and choice-based, with characters and dialogue.
- **How often:** small events about weekly, and 3 to 6 major events a year.
- **Skipping:** you can auto-resolve any scene. It's quicker, but the outcome is a bit worse on average.
- **Choices:** always real trade-offs, never a hidden right answer.
- **First events:** a steel strike, a coup plot, an oil shock, election night, a hurricane, the space race and a refugee crisis.

#### Military

- **Units:** factories build units in a production queue. There are a limited number of unit types.
- **Naval and air:** both are in from the start at a simple level.
- **Nukes:** in, but they come late and have huge consequences worldwide.
- **Battle scenes:** you make command calls at key moments, not play an RTS minigame.

#### Diplomacy

- **Top 3 features:** the memory and trust system, crises and ultimatums, and summits.
- **AI personalities:** some traits are visible. Hidden ones get revealed as you build up intel.
- **Summits:** you talk to other leaders directly by picking dialogue lines.
- **Spying:** a medium-sized system, important but not the core of the game.
- **World assembly:** in, as the real UN, which already exists in 1950.

#### Feel and UI

- **Look:** serious and stylized: a 1936 war room. Steel instrument bars around the edge, paper files dropped on the map (see The UI below).
- **News:** yes, a news wire plus a news view that changes with the era, reacting to what you do.
- **Advisor:** an optional chief of staff who explains what's going on. You can turn them off.
- **Pace:** slow and thoughtful by default. Higher speeds are there when you want chaos.

#### Scope

- **The unique feature:** a **"Why did this happen?"** button on every event that shows its full chain of causes, plus stepping into the event itself. No other strategy game does both.
- **Never in:** HOI4-style division micromanagement, Civ's late-game slog of clicking units, random events with no cause, and AI that cheats.
- **V1 done means:** you play the US from any start date to 2075 against a full world of AI countries, with every system in this doc working.

### Build plan

V1 is the full game for one country: you play the United States from any of the four start dates, and every other country in the world runs as an AI you can deal with. This is the big-picture order. The detailed, living task list is Part 2.

1. **Core sim:** the US map (48 states, plus Alaska and Hawaii as territories until 1959), the day clock, the budget and population groups.
2. **Inner sim:** laws, the cabinet, Congress, parties, elections, industries and supply chains.
3. **The world:** every country as a data file with its own AI, regions and economy.
4. **Diplomacy:** every system in the Diplomacy section.
5. **Military:** armies, fronts, supply, war score and peace deals.
6. **Event scenes** and the "Why did this happen?" button.
7. **Tech, eras and victory.**
8. **Polish and balance.**

**After V1:** V2 adds multiplayer, more playable countries (the USSR, the UK, China and France first) and modding.

**Engine:** web. The game is written in TypeScript, with a Canvas 2D province map, React for the UI panels, and save games stored in the browser. Full stack and rules are in Part 3. For Steam, it can be wrapped as a desktop app later with Electron or Tauri.

#### Open questions

Nothing open right now.

---

## 5. Changelog

Newest first. One line per change: date, what changed, why.

- 2026-12-02: the land looks like land under the tiles (Robby asked): from the County Level in, the ground is a detailed image made in code per chunk (src/render/hexmap.ts, makeDetail), the soft per-hex colors scaled up and worked over pixel by pixel: relief lit from the north west with long wandering ridgelines in the high ground, bare rock on the slopes and snow only along the highest ridges, broad mottling, a quilt of crops on farmland, a darker speckled canopy under forest. two sizes (8 and 22 pixels a hex), made one a frame as they come into view (10 to 18 ms each) over the soft ground, which shows until then. the hex sprites stand on top as before
- 2026-12-02: hexes twice as wide, kept (Robby asked, and liked it): the grid is baked at 1500 across the world instead of 3000 (a 27 km hex; HEX_COLS=3000 node tools/map/bake-hexmap.mjs then bake-abroad-spots.mjs would put the old one back), the zoom levels stay where they were (the drawing steps are tied to the zoom, not the hex's pixels), the shallows keep their width, and cities cover fewer hexes (1, 1, 2, 3, 4 by level, was 1, 2, 3, 5, 7). a median us county has 11 build spots instead of 42, and the biggest cities start nearly full (chicago 2 open spots, manhattan none): they grow by annexing the county next door
- 2026-12-02: the land no longer swells past its coast as you zoom in: between the far view and the hexes (6 to 8px hexes) the soft land image ran three hexes out to sea with nothing over it, so the sea alone is drawn back on top there, as it already was closer in; and the zoom goes in further, to 125 (an 84px hex, was 84 and a 56px hex) (Robby asked)
- 2026-12-02: the peace conference shows land being taken as you pick it (Robby asked): a clicked province is carved out of their country at once, in the same blue as the us land beside it with the border moved around it (a white edge marks it as part of this treaty); after the peace, land we took takes the color of the us county it touches (not a country's flat blue, and no more tint on top) and is outlined like a state. while the conference is open it has the whole map: no troops, arrows or front lines are drawn, any picked troops are let go, and hovering no longer offers march orders. the panel redone again: the war score as a budget (what's left, a bar split into land, country and treaties), one switch for what a click does (take it, or make a military zone), the picked land as a ledger (flip a row between ours and zone, or give it back), the rest of the country as three rows, treaties as checkboxes, and the whole treaty in a plain sentence above Sign
- 2026-12-02: fluid fighting (Robby asked: troops teleported all over): every figure and counter glides from where it was drawn to where the sim has it (src/modules/theater/ui/motion.ts), walking with its move clip, instead of hopping hex by hex or jumping into a county it just took; a division that splits off slides out of its stack; while anything moves or fights the troops draw every frame. battles: attackers push up toward the county they hit (stopping short of the defenders), both sides fire with muzzle flashes and tracers, shells arc over and burst with a shockwave, smoke, thrown dirt and scorch marks that fade; a fight over in a day keeps firing a moment longer so it reads
- 2026-12-02: alliances are real now: the Allies, the Axis and the Comintern exist from 1936 with leaders and members, attack one member and the rest join in, and a puppet follows its master into his alliance (Robby asked)
- 2026-12-02: you can found your own alliance (name it, pick its color) for 25 influence and invite countries for 15 each; the screen shows whether they would say yes and every reason before you ask, and a refusal says why in plain words (Robby asked)
- 2026-12-02: alliance leaders set what members owe: a minimum army for their economy, yearly dues, joining the alliance's wars, and shunning a named rival. members keep up as far as they are willing; ask too much of someone who dislikes you and they walk out (Robby asked)
- 2026-12-02: a compliance report for every alliance: each member, each requirement, a dot, the last twelve months as bars, a trend arrow and one line of why; the leader can warn, sanction or expel a member, and call the allies into a war, each with its cost beside the button (Robby asked)
- 2026-12-02: we can ask to join someone else's alliance or be asked in when the world looks dangerous; an invitation waits under the Diplomacy button's badge, and as a member we are held to the leader's rules (Robby asked)
- 2026-12-02: the World panel is now the Diplomacy screen with four tabs (Overview, Alliances, Countries, Wars and crises); a country's page shows its alliance and standing first, then actions in four groups with their costs, trips as three numbered steps, and declaring war takes two clicks and lists who else you would fight (Robby asked)
- 2026-12-02: the political map has an Alliances view like hoi: press 7 or use the Countries / Alliances switch in the lens; each alliance in its color, the unaligned in tan, with a legend that lists ours first (Robby asked)
- 2026-12-01: the game stays paused while the peace conference is open: it pauses when it appears, and play, a speed key or a save loading can't start the clock again ("Sign the peace or close the conference first") until you sign or close it (Robby asked)
- 2026-12-01: we can build abroad: on land we took or annexed (anything but state and national buildings, towns too), and military buildings only in our military zones and on our puppets' land; build mode picks those provinces like counties, each has up to 30 spots near its middle (tools/map/bake-abroad-spots.mjs adds them to hexes.json) (Robby asked)
- 2026-12-01: land that changes hands moves the map with it: provinces taken at a peace table and whole annexed countries take the new holder's color, and the national borders (and their colored bands) move; a puppet keeps its own color under a pale wash of ours on the political map (Robby asked)
- 2026-12-01: the peace conference redone (Robby asked: too confusing): its own panel with three steps, a tool to pick (Take, Military zone, Give back) and then clicks on the map, three buttons for the rest of the country, treaties as checkboxes, and the war score and Sign always in view at the bottom; it switches the map to the political overlay while open (and back after); the occupation stripes clear the moment the peace is signed, and while paused a signed peace takes full effect at once (orders' follow-on events play out right away instead of the next day)
- 2026-12-01: the peace conference is drawn on the map now, in the left drawer instead of a menu: click the beaten country's provinces to take them (each costs its share of the country in war score), again to make one a military zone (still theirs, our troops stand and move there freely, half price, hatched in our color for good), a third time to leave it; then the rest of the country (give it back, a puppet, or annex it all) and treaties on top (reparations, resource rights, bases, access, demilitarize); a war score bar shows what it costs; it opens by itself when they surrender, and from "Peace talks" in the forces panel or the military panel any time in a war (Robby asked)
- 2026-12-01: no more event pop ups: events never open on their own or stop the clock, and they're off the slips on the right; they wait in the event log under "Waiting on you" (with the count on its button) and open only when you click one there or its mark on the map. a bill on your desk doesn't stop the clock either. the clock still stops for election day, a war starting or ending and a siege (Robby asked)
- 2026-12-01: a beaten enemy surrenders instead of the war ending by itself: at a war score of 100, or holding a tenth or less of its own land, it lays down its arms (its divisions leave the map, ours hold where they stand), the news runs it, the clock stops and the peace conference opens; the war only ends when you sign (Robby asked: beating mexico just gave it all back with no conference)
- 2026-12-01: the line holds: divisions on a front on Hold or Fortify cover it, so an enemy stepping into one of our provinces fights whoever stands there or next door (or the nearest two on an empty stretch of the line); the only way through is to beat them. at a war's start the divisions moving up man the border as a front on Hold. troops on Advance hunt down enemy divisions loose behind our lines, and marching into a province with an enemy in it is a fight even on our own ground (Robby asked: mexico was walking deep into the us)
- 2026-12-01: no state names on the military overlay (Robby asked)
- 2026-12-01: a peace conference like hoi4: tick what to take from a beaten country, each costing war score (annex 85 alone; puppet 50; keep what we hold 30; reparations 30; resource rights 25, a weekly cut of their wealth for ten years; bases 15, our bases by their capital; free military access 10; demilitarize 15, their army cut to 40% for twenty years); nothing ticked is a white peace that gives it all back (and they like us for it); a puppet is allied, lets our troops through and hosts our bases; kept land stays ours after the war, tinted in our color (Robby asked)
- 2026-12-01: orders like hoi4, but hands off if you like: right click a border line with troops selected and they spread evenly along it (it glows gold under the cursor), in war or peace; Hold, Fortify (digs in twice as fast, up to 80%) and Advance (attacks where the odds are 60% or better, walks into empty ground, keeps the line filled as it moves) from the panel or H, F, A; "Invade X" puts every division (or the selection) on that front on Advance and the generals run the war; a move by hand takes a division off its front; a front on Advance stands down to Hold at peace; a small mark by each figure shows its stance (Robby asked)
- 2026-12-01: at the City Level a stack spreads out: as many figures as its county has room for (each on its own hex, clear of the border and spaced so they don't overlap on screen, up to 12), its divisions split among them by kind; a tiny county keeps them stacked; clicking a figure selects just its divisions (Robby asked)
- 2026-12-01: clicking a country, state, county or city whose card is already open closes it: one click shows it, the next hides it (Robby asked)
- 2026-12-01: double click no longer zooms the map (Robby asked)
- 2026-12-01: troops stand well inside their county, near its middle and leaning a little toward the front, at least two hexes back from any border with another country, never on the border line (Robby asked)
- 2026-12-01: the old drawn city markers are gone from the County Level: a city there is just its name; at the City Level its blocks stand on its hexes (Robby asked)
- 2026-12-01: civ-style national borders up close: a thick dark line with a band of each country's own color on its side (the color its troops wear: blue for us, green for mexico), drawn over the terrain and buildings, from the County Level in; each side glows softly in its color and the dark line has a bright thread down its middle, like the old borders (Robby asked)
- 2026-12-01: sending troops somewhere lets go of them: the selection clears once the move order is given (Robby asked)
- 2026-12-01: animated troops (Robby's art pack 6): from the County Level in, every stack of divisions is an animated figure standing on a hex of its county, the same size at every zoom, idle, marching (hex by hex toward the next county, facing the way it goes), attacking (facing the enemy) and dying (plays once, then fades); on a canvas of their own at about 12 frames a second so the map isn't repainted; counters further out; a "Unit animations" switch in the settings (Robby asked)
- 2026-12-01: terrain and buildings sooner: the City Level starts at zoom 27 (an 18px hex) instead of 60, the map mode's tint fades out between 8px and 22px hexes so the land's own colors show from the County Level, a small sprite size so they stay clean that small, and county and state lines that keep their width over the terrain (Robby asked)
- 2026-12-01: four zoom levels: Map View, State Level (from 2.2), County Level (from 12, where the hexes show at 8px with their grid and the county lines) and City Level (terrain and buildings); the zoom stops at 84, inside the City Level; the level chip shows at every zoom; the grid at the County Level is a pattern, not a stroke per hex edge (Robby asked)
- 2026-12-01: the zoomed out border lines draw over the cached ground instead of into it (a tile coming in no longer repaints the whole ground), the ground re-centers when the camera stops, and county clicks work again up to the City Level, where land clicks stop (Robby asked)
- 2026-12-01: map performance: the ground is cached in a buffer bigger than the screen (panning slides it, it repaints only off the edge, on a zoom or when what it shows changes), plain bilinear scaling for the ground images, the paper grain baked into the ground, the vignette in css, recolors held to a couple a second while the game runs, the world view's images made in idle time after load, and build mode's hex outlines only for provinces on screen. a frame went from 34 to 55ms to about 10ms (Robby asked)
- 2026-12-01: the full map from Robby's pack: the whole world on one hex grid that wraps east to west, every hex a province's (our combined counties at home, states and provinces abroad), a painted ground and sea, live hexes with terrain and building sprites up close, county hexes as the building spots, small provinces folded into a neighbor so no city has hexes to itself, armies taking whole provinces (Robby asked)
- 2026-12-01: a new top bar from Robby's prototype: the flag in a brass frame, the headline numbers in sunken wells with trends and meters, the panel keys moved up into the bar (the branches in gold), military counts, a date plate with speed pips, and a world tension globe that turns and catches fire as tension rises, with every war and crisis glowing where it is (Robby asked)
- 2026-12-01: civ-style cities at the City Level: a hex of ground under every building, art that fits its hex, streets between neighbors, embassies on hexes of their own (washington's embassy row and ours abroad), only at the City Level, and adjacency bonuses so buildings work together (Robby asked)
- 2026-12-01: invisible hexes fill every province, one building per hex (the hexes are the slots), cities cover the hexes around them, cities can annex the provinces next to them (washington holds the provinces west and east of it), and the City Level: the closest zoom, where the hexes show and buildings stay the same size (Robby asked)

- 2026-12-01: flags fall back instead of breaking, land clicks off up close, report slips hide up close, no road at embassy row, a hideable overlays panel, dc its own province (Robby asked)
- 2026-12-01: Robby's art pack 1: painted icons across the top bar, panel strip and map modes, and riveted alert tiles (Robby asked)
- 2026-12-01: one left drawer with folder tabs down its right edge for places and panels, no text highlighting, a fix for the camera sticking after right clicks, a brass glow while paused, and Robby's press photos on events, the news and the event log (Robby asked)
- 2026-12-01: a hoi-style main menu over the world map, a new game page with start dates, flags and pick-on-the-map country select, and a confirm window; the description next to the research slot is gone (Robby asked)
- 2026-12-01: research slots with a hoi-style tech tree, the research budget moved to the budget, alerts under the panel strip (Robby asked)
- 2026-12-01: embassies on the map: ours in each capital, theirs on one embassy row in washington with a clickable list (Robby asked)
- 2026-12-01: real flags from Robby's svg set (1936 versions drawn where the flag has changed), flags at their own shape, the stance as a plain line instead of a stamp (Robby asked)
- 2026-12-01: the inspector is the nation view's left drawer (flag, leader, numbers, buttons); only one window open at a time (Robby asked)
- 2026-12-01: the inspector drawer with flags and confirm windows replaces the pinned field card; states highlight their border; province clicks once province lines show (Robby asked)
- 2026-12-01: full-screen panels over a blurred map, a research tech tree, and a pause menu in the middle of the screen (Robby asked)
- 2026-12-01: cleanup and performance pass: sim days about 45% faster, no idle map redraws, fast picking, smaller css, dead code removed, a round of polish (Robby asked)
- 2026-12-01: the army bar sits in the middle of the bottom edge like hoi; the overlay icons are two rows of six, so the lens is about half as wide (Robby asked)
- 2026-12-01: capitals as stars and cities abroad, spy-network city views, a hoi-style army bar in the military overlay, and the build tray by category with the town rule, defenses, and state and national buildings (Robby asked)
- 2026-12-01: troops drawn as figures on the map; dispatch slips lose the stamp row and the date: the kind of slip is a big faint stamp in its color behind the text (Robby asked)
- 2026-12-01: fix: event options and their effect chips fill in the event's details ("Feed {countryName}..." showed the raw placeholder, opinion chips said "Their"); a test checks every option only uses details its event has
- 2026-12-01: fixes: event opinion chips name the country (one choice can move several countries), march arrows show the whole way to the destination, one per destination in a stack (they stopped after 14 provinces)
- 2026-12-01: troops visible in every overlay (orders in the military one), the cities and infrastructure overlays merged into Development, the Build button only in Development (Robby asked)
- 2026-12-01: bases on the map tiles (army bases, airfields and navy yards where the war department's real bases are) and build mode tied to the cities overlay (Robby asked)
- 2026-12-01: military overlay: the army stands at its bases from day one and moves in peacetime (by rail behind the lines); the military overlay is where you see and order it, with armies in the forces panel; wars send divisions up to the front instead of placing them there; distances now go the short way across the date line (Robby asked)
- 2026-12-01: performance pass: terrain in web workers, baked tiles wait for the camera to stop, sprite mipmaps, smoke only up close, no redraws when nothing changed, half-resolution color wash, 1.5x canvas on retina. in headless chrome a frame went from about 300 ms to 14 ms at the start view and 70 ms to 4 ms over chicago; an idle map no longer redraws. build mode now outlines a merged province as one shape (Robby: the map was laggy)
- 2026-12-01: hoi-style map: 3,142 counties merged into 1,493 provinces, a textured sea with shallow coasts, terrain under the whole world, a light glow inside every border (Robby asked for a simpler, hoi-like map with detailed water and fewer counties)
- 2026-12-01: map terrain and the county builder (docs/HANDOFF-map-city.md): painted hoi-style terrain under north america with see-through political colors; a tiles module where every county is a tile with a city and slots, real costs on the treasury and weeks on the clock, effects on cities, goods, approval, crime and research; isometric cities and buildings on the map; build mode (B) with the tray; a baked water check per county; the zoom-in city editor removed
- 2026-12-01: hoi-style layout: panel buttons in a strip under the top bar beside the news wire, every panel opens on the left, no stamps on panel headers, top bar numbers packed together, news view without its header bar (Robby asked)

- 2026-12-01: ground war on the province map: divisions, fronts on real borders, attacks, capture, naval landings, enemy ai, arrows and counters (Robby asked)

- 2026-11-30: the 2026 news is a modern news website with four made-up american outlets to switch between, each leading with what it cares about (Robby asked)

- 2026-11-30: news view centered over a blurred map, fits its content (no scrolling, no empty space), balanced headline wrapping, an "also today" and "in brief" list on the paper; event stories use the event's first sentence instead of a stock line (Robby asked)

- 2026-11-30: the map lens lost its country color key and notes and packs into one header line plus one row of 13 icons (Robby asked)
- 2026-11-30: fixed the hidden city editor toolbar catching clicks at the bottom middle of the screen

- 2026-11-30: the map lens is a compact icon panel: an icon per mode with the name and key on hover, icon tools in the header, a one-line legend (Robby asked)

- 2026-11-30: unemployment on the top bar is a person searching for work instead of a struck-out briefcase (Robby asked)

- 2026-11-30: news view drops the tv bulletin, the newspaper runs up to the 1980s; smaller headlines in headline case so names keep their capitals (Robby asked)
- 2026-11-30: every icon centers itself on what it draws, and the top bar's stat groups sit at even gaps (Robby asked)

- 2026-11-30: political capital is a star, all top bar icons come from one set (lucide) and every cell's icon and number sit centered on one line (Robby asked)

- 2026-11-30: influence on the top bar is a clean handshake (after lucide's, ISC) instead of the globe (Robby asked)

- 2026-11-30: world tension is crossed swords and influence a globe on the top bar; the gauge and handshake were muddy at that size (Robby asked)

- 2026-11-30: clearer top bar icons, and the hover card now leads with the name and a short line on what each number is (Robby asked)

- 2026-11-30: top bar numbers lost their labels; the icon badges speak, with the trend as a dot on the badge (Robby asked)

- 2026-11-30: the event card fits on screen without scrolling: banner across the top, the story, quote and why on the left, the decision on the right, even margins (Robby asked)

- 2026-11-30: events open in a card in the middle of the screen over a blurred map; only important events open by themselves and stop the clock, the rest wait on the dispatch slips (Robby asked)

- 2026-11-30: top bar cleaned up (icons, short labels, week trends) and every number explains itself on hover: what it means in the sim, its history, and what's pushing it (Robby asked)
- 2026-11-30: news you can't change (the Rhineland, wars between other countries) is a single acknowledge now; every one-option event shows one acknowledge button (Enter or 1) instead of a numbered card (Robby asked)
- 2026-11-30: the game menu moved from the top bar to Esc (with nothing open) and the nation view, to make room

- 2026-11-30: the - and = keys zoom toward the cursor instead of the middle of the screen (Robby asked)

- 2026-12-01: border cleanup: the rough 1938 outline of the US itself is no longer drawn or picked (the counties are the US), which removes the stray dark line inside Mexico; Mexico and Canada get a same-color edge that closes hairline gaps between their simplified provinces; lakes trimmed from 411 to 32
- 2026-12-01: map fixes. Picking tests the real shapes under the cursor (box, then point in path) instead of reading a color pick buffer, whose blended edge pixels decoded to provinces far away, so clicks and hovers land on the state you point at. Counties are hidden until you zoom in (zoom 6, about two steps past the start view): states fill flat, one merged shape per color, with no county lines or shading. Mexico and Canada are drawn from their Natural Earth provinces instead of the coarse 1938 shapes, so their border meets the county border with no slivers or double lines (world-provinces.json now carries each province's owner and the `border` owners)
- 2026-12-01: lakes: the 1938 country shapes and the provinces abroad ran across the Great Lakes, Victoria, Baikal and the rest, so they read as land. public/maps/lakes.json (Natural Earth 1:50m, trimmed to the 32 big natural lakes over 4,000 km2: no reservoirs or salt pans, which read as holes in the land; baked by `npm run maps:lakes -- <ne_50m_lakes.geojson>`) is painted over the land and cut out of the pick buffer, so hovering or clicking a lake hits nothing. The top bar stat card now sits above the panel strip
- 2026-12-01: news era switcher removed (the paper changes only when the game reaches a new era); report slips sit flush right with room under the panel strip
- 2026-11-30: ui and map pass (docs/HANDOFF.md): county province map with color picking, labels, wrap and 13 module-owned map modes; new steel and paper shell (top bar, rail, dispatches, lenses, field cards, file folder, event folder, era news, nation view); every panel rebuilt visual with real data; zoom-in city editor; old left menu, list panels and pixi views removed
- 2026-11-30: United States v. Butler now lands 6 to 3 (it was forced to a bare majority, so 5 to 4); historical rulings carry their real splits
- 2026-11-30: new executive/visit order for presidential visits from a state's card

- 2026-11-30: fixed a circular import (event metrics), sped up population 3x, added a six-year smoke test
- 2026-11-30: developer menu on the backtick key, with dev orders for ai goals, annexations, crises and tension
- 2026-11-30: layer 9 built: police, policy builder, territory redraws, regime, justice, localgov, unrest, 11 new events, control panel, governor, police and redraw sections, siege scene. the first run is complete
- 2026-11-30: layer 8 built: cities (20 cities, 2.5D city view, zoning, services, new towns), projects (5 types, congress funding, overruns, scandals), tech (30 techs), advisor, 3 project events
- 2026-11-30: layer 7 intelligence built: fbi, oss, networks, covert actions, moles, surveillance, plot chain, 9 new events, intel panel and country section
- 2026-11-30: layer 6 military built: units, production, bases, armies, generals, fronts, combat, naval war, peace deals, war weariness; military panel and map markers; mexican oil event
- 2026-11-30: layer 5 world built: diplomacy (72 countries, relations, actions, treaties, crises, trips, league, abstract wars) and ai (historical and dynamic goals), world panel, country section, opinion and bloc map modes, 7 new world events
- 2026-11-30: population tick sped up about 35% with a per-day cache
- 2026-11-30: layer 4 events built: event engine with metrics and why chains, 33 events, 5 scenes, news ticker and newspaper, event log
- 2026-11-30: layer 3 government built: executive, departments, congress, courts, elections, with cabinet, congress (whip count), court and elections panels
- 2026-11-30: layer 2 inner us built: territory, policy (15 laws), economy (12 goods, supply flow, budget), population (8 groups per state), with panels and map modes
- 2026-11-30: layer 1 skeleton built: core engine, clock module template, pixi world map, top bar, save/load/export/import, determinism and module removal tests
- 2026-11-30: repo cleared (old Flag-Guesser README and Apache LICENSE removed) and repurposed for Mandate
- 2026-11-30: design handed off to Claude Code.

---

## 6. Decisions and questions

### Decision log

Calls Claude Code made on its own, each with a one line reason.

- alliance ids for the three 1936 blocs are the old alignment strings ("allies", "axis", "comintern") and `country.alignment` is written from membership after every change, so old code, old events and old saves keep reading right
- whether a country joins an alliance is a plain sum with no dice, so the screen can show the real answer and its reasons before the player spends influence
- founding an alliance is an executive act (influence and a hit with young voters), not a Senate treaty: the two-country defense pact keeps the two thirds vote
- in a crisis only signed defense pacts and guarantees back the target; the wider alliance joins once war is declared. otherwise the Allies turned the Sudetenland into a war in 1938 every game
- ai leaders only ask in neighbors of a member with an army of 10K or more, never below tension 45, and careful governments weigh neutrality heavily: without that the Allies swallowed Switzerland, Liberia and half of Latin America by 1941
- ai members answer a leader's war of choice slowly (about 15% a month times willingness) and a defensive war quickly (50%), so Italy and Japan join Germany's war months later, not the same day
- dues go to the leader only (our Treasury, or an ai leader's army at $20M per thousand men); paying members at war is on the to-do list
- ai countries don't trade with each other in the sim, so "trading with the rival" is a flag a member flips when it complies (and loses 1% of its economy once); for us it means sanctions on the rival
- the military module tells diplomacy our men under arms once a month (diplomacy/army_change with `set`), so an alliance we join can hold us to its army pledge without diplomacy reading military state
- a war goal of "puppet" between ai countries now also writes a puppet treaty, so the beaten country stays in its master's alliance instead of leaving over ideology
- the alliances map view is a variant of the political mode (`variantOf` on MapModeDef): it shares the lens button and gets a switch in the lens head, and the lens now draws a mode's swatch legend for variants
- the selected country and tab in the Diplomacy screen are local to the screen and reset when it closes
- the engine clones the whole game once per step (structuredClone) and module handlers mutate their private copy in place, then return it. simple to write, still pure from outside
- cross-module requests ("add a modifier", "spend capital") are bus events the target handles in onEvent. one mechanism instead of two
- events raised while handling events are delivered the next day, so the bus can never loop
- module apis take the whole GameState and return safe defaults when the module is off
- module panels are imported through src/modules/<name>/ui/index.ts, the only other allowed entry besides index.ts
- map projection: miller cylindrical, 1 unit = 1 degree of longitude
- map data is prepped by scripts/prepare-maps.mjs into public/maps (render only) and src/scenarios/1936/geo.json (neighbors + centroids for the sim)
- austria is overlaid from natural earth admin-0 because the 1938 basemap already includes the anschluss; 1938-only borders (germany with italy, hungary, yugoslavia) are removed by hand
- 1938 basemap quirks remapped for 1936: india and the israel shape go to the uk, cambodia and cochin china to france, ethiopia is independent, mesopotamia is iraq
- dc is left off the state map (it's not a state and is tiny at this scale)
- speeds 1 to 5 = 1, 3, 7, 15, 40 days per second
- autosave on the 1st of every month into an autosave slot
- react 18, pixi 8, zod 3, vite 6, vitest 3, eslint 9: current stable majors the code was written against
- per-state data (population, seats, infrastructure, specialties) lives in a territory module from layer 2, so layer 9's map redrawing extends it instead of moving it
- crime and mood live in population (crime depends on unemployment, and territory must not depend on economy)
- laws are levels with data effects (target, value, group, region); economy and population ask policyApi.getEffects(target) and get labeled modifiers back
- income tax and tariffs are laws; only the corporate tax is a slider (economy/set_tax)
- unemployment target = structural + depression slump (decays 2.4 points a year) + deficit stimulus + laws + shortages + temp modifiers; actual moves 2% of the gap a day
- budget numbers are yearly rates in millions, applied a 365th per day; the treasury sells B of bonds whenever cash drops under 00M
- supply flow is weekly: each state ships surplus to needy neighbors three rounds (scaled by rail and roads), then a national market, then imports
- approval targets are 50 + group base + state lean + unemployment + food prices + taxes + crime + laws + sources from other modules; approval moves 3% of the gap a day
- the player is assumed to be the democratic incumbent for state lean; party switching is not modeled yet
- other modules push on people through population/set_source (a named, optionally timed modifier), so every push has a label for the why button
- characters is a stateless module (shared Character type + name generator); each module stores its own people
- member support for a bill = 0.5 + ideology x bill direction + party loyalty + home-state effect of the law + riders + trades + grudges - controversy + approval + a fixed per member quirk (hash of ids, no rng)
- positions: yes at 56+, no at 44 or less, undecided resolved by rng at the vote
- committee gate: the least friendly chair (incl. house rules) bottles a bill under 33 support; a discharge petition (12 capital) forces it out; bills die after 70 days bottled
- filibuster: if more than a third of senators are strongly opposed (under 30) and controversy is 0.5+, cloture needs 2/3 of the senate
- trades: project 5M (+22), endorsement 3PC (+12), appointment 6PC (+28, 5 per bill), pressure 2PC (+18, leaves a permanent grudge and -4 loyalty)
- congress writes its own bill on about 12% of months, nudging a law toward its median ideology; it lands on your desk to sign or veto
- the president's party lives in executive; population learns it from executive/president_changed so there's no dependency loop
- court strike chance per justice = 0.42 + philosophy x 0.5 x new deal reach - public pressure on swing justices; historical cases (Butler, Jones and Laughlin, Helvering) are forced to their real outcome in historical mode
- in historical mode no justice leaves the court before 1937
- a law only gets sued when it moves toward more federal power, with chance = its courtRisk
- election share for the president's party = 0.5 + (turnout-weighted approval - 50) x 0.009 + lean x 0.04, midterm -3, plus noise and campaign stops (+1.5)
- the 1936 republican nominee is generated, not alf landon (real leaders only on day one)
- losing a presidential election hands the presidency to a generated opponent on jan 20; you keep playing the country
- political capital per month = 6 + (approval - 50) / 2.5 + (stability - 60) / 10, capped at 250 total
- event conditions read named metrics (metrics.ts), e.g. "radicalism:industrial_workers" or "in:FL,LA,TX"; other modules can register more through extraMetrics
- event effects are data translated into bus requests (effects.ts); string payload values can use {vars}
- the why chain = the top two modifiers behind the first explainable condition, then each condition as read, then the event itself; bus-triggered events carry the bus event's causes
- condition events roll weekly per state; each has a per-state cooldown and a global cooldown of a quarter of that, so one event can't sweep the map
- historical date events fire on the day in historical mode; in dynamic mode they need their conditions plus a dynamicChance roll
- scenes are scored: every choice adds points, the total picks the outcome; auto-resolve walks the average path and subtracts 1
- unanswered events resolve themselves after 30 days (first option, or auto-resolve for scenes)
- the 1936 republican nominee and the radio priest are generated names; real unions (UAW, SWOC, UMW) are named as organizations
- news headlines come from bus events plus a monthly poll and jobs report; the front page is the biggest stories of the last week
- -0 vs 0: tests compare saves as json text, since that is what a save is
- bus event payloads drop undefined fields in the engine so pending events stay plain json
- a country is one diplomatic unit; its colonies on the 1938 map belong to it and are drawn in its color
- opinion of us = starting opinion + every remembered event, each fading by half every two years; anything of 15+ never fades below a third
- full relation data (opinion, trust, leverage, memory, embassy, sanctions) is kept for us and every country; ai-to-ai opinion is kept only from the six majors, to keep saves small
- power = soldiers x equipment quality (gdp per soldier, 0.15 to 1.5) x industry x stability; defenders get +15%
- ai wars are abstract: each week the war score drifts by the power balance plus noise; at +100 the target falls, and the war continues against its remaining allies if they're still strong (1939 to 1940)
- crises gain tension daily by the aggressor's personality and lose it to the target's backing; cautious backers count for 30% until world tension passes 75, so 1938 tends to end in appeasement
- historical ai goals (anschluss, sudetenland, bohemia, poland, the west, china, albania, the winter war, the polish guarantee) fire on their real dates in historical mode; in dynamic mode they become possible a year early and the ai rolls monthly by boldness and odds
- an american oil embargo on japan after 1939 gives japan a 7% monthly chance to attack the united states
- defensive alliances need a 2/3 senate vote (congress confirmation with supermajority); other treaties are executive agreements
- the league becomes the united nations from oct 1945 once no great power is at war
- events can match and exclude bus payload fields, and use {vars} in opinion targets and emit payloads
- population caches per-day inputs (food price, tax rates, law effects) in a WeakMap keyed by the day's game object: a pure cache, no effect on results
- bases and units are one module (military); the design's separate bases module would just be its data
- carriers are an 8th unit type; the us starts with 3 because it had them in 1936
- one unit is roughly a division (or squadron, group, ship); the 1936 counts are approximate
- production: every item builds no faster than its build time, and all items share build points from national arms output (arms x 0.35 + 0.6 per day, plus navy priorities)
- manpower cap = 420K + conscription law share x half the population
- units cost upkeep beyond what the 1936 army and navy budgets already pay (70M a year), plus a production line, both as economy budget lines
- combat per front per day: our attack (land strength x stance x supply x air cover x general) against enemy garrison (their army split across their wars x quality x terrain x entrenchment); a province falls at 100 progress and is worth 90/depth war score
- overseas fronts need more than 45% naval control to land; whoever controls the sea gains war score weekly and can blockade
- with no front pushing on an enemy, the enemy gains war score on us each week
- peace terms need our war score: white peace -25, reparations 40, puppet 60, annex 85
- us wars are scored by the military module; diplomacy's abstract war scoring skips them while military is running
- war weariness rises 0.05% a day at war plus casualties, and costs approval (youth most)
- declaring war on someone who hasn't wronged us while tension is under 70 costs 8 approval for a year and world opinion
- before the oss exists, the fbi does foreign work at 45% of its capability
- agency capability drifts toward 0.1 + director skill x 0.04 + budget / 160 (capped)
- networks grow 0.16% a day x foreign capability (faster with an embassy); fascist and communist states build exposure twice as fast
- hostile majors (germany, japan, the soviets, italy) try to plant a mole each month at 3.5% x (1 - counterintel); monthly catch chance is counterintel x 22%, a mole hunt sweep is 40% + fbi capability x 40% per mole
- the military plot starts from veteran anger, war budget cuts or war weariness, and advances a stage every 40 to 80 days unless investigated, bought off, or the anger fades
- covert results go through diplomacy and tech requests (country_change, adjust_opinion, tech/stolen)
- a city's blocks scale by a per-city density set at the start so the 1936 layout is in balance; zoning adds capacity in proportion
- service coverage = level / recommended level for the city's size (population / 800 + 0.6, max 5); big cities start one level short
- city growth beyond normal state growth is sent to territory as a population shift; police, schools and hospitals feed the state's crime and group approval
- projects need congress: a new appropriation bill kind on congress carries the project's on-enact events, and members from the project's state get +25 support
- tech effects are sent once when researched (long economy modifiers, population sources); bonuses (land_attack, naval, capital, influence...) are read through techApi.getBonus
- researching ahead of a tech's real year costs 25% more per year early
- the us starts with carrier aviation, network radio and big hydroelectric researched
- the city view uses one pixi application that is never destroyed, because destroying a second pixi app breaks renderer pools the world map still uses
- the chief of staff advisor is ui only and can be switched off from the game menu (stored in localStorage)
- the policy module itself is layer 9's policy builder: a built law is a custom policy whose effects are worked out once from data (subjects with group likes, industry, police load, black market, silliness, intrusiveness) and then behaves like any law
- builder math: approval change = how much a group likes the subject x action direction (ban -1, limit -0.5, tax -0.35, require +0.6, subsidize +0.7) x 8 x enforcement
- law effects can be limited to one state (effect.stateId), so builder laws can target a state
- custom laws go to congress as appropriation-style bills; they can be sued (court risk from how intrusive they are), and a strike-down repeals them
- decrees go through the regime module (regime/decree_law, decree_policy, decree_redraw), which checks decree power; policy and territory stay unaware of the regime
- emergency powers last 180 days and lapse unless renewed; a suspended congress stops all bills; delayed elections are skipped; rigging adds 8 points; ignored courts' rulings change nothing
- you can only walk back your most recent regime step, for 25 capital, and only while stability is 35+
- democracies sanction a rogue us through import availability (0.9 above 30% foreign anger, 0.75 above 50%)
- merging moves a state's house seats and people into the other, deletes its two senate seats, and each module fixes its own per-state data from territory/borders_changed
- in a democracy, merging, splitting and moving counties need both states' mood at 48+ and then a congress vote; by decree it's instant and radicalizes the people affected
- police style trades crime reduction for radicalism: community 0.75x / -1 pt, standard 1x, tough 1.35x / +2.5 pts, paramilitary 1.7x / +6 pts
- revolts start when a state's average radicalism passes 40% (32% once the republic is gone); sieges run daily on supplies, morale, suffering, sympathy, defections and leaks
- territory reads population for state consent without declaring a dependency (that would loop); dependsOn lists tick order dependencies, order handlers may read any api
- the dev menu only sends orders (dev_* orders on each module), so a cheated game still replays deterministically; it is available in every build on the backtick key
- headless screenshots show a mirrored copy of the advisor card at the top right; it's a software-gpu compositing quirk, not in the game
- metrics that read diplomacy, military and intel live in the events module itself; registering them from those modules at import time made a circular import
- population indexes its standing sources once per day by target, state and group (a pure cache), cutting a late-game day from about 23ms to about 7.5ms

- the province map is Canvas 2D, not PixiJS: about 3,300 static filled shapes redraw faster as cached Path2Ds, and the pick buffer, per-letter curved labels and the paper overlay are all plain canvas calls. pixi is no longer a dependency
- the world layer keeps the First Run's 1938 regions instead of world-atlas: their owners are the sim's 1936 country ids (colonies included), which modern borders would break. the license question stays open (below)
- dc is folded into maryland and the territories (puerto rico, guam) are left out of the county layer; the world layer already draws them as us regions
- map modes color states and let counties wobble ±3.5% around the state color, since the sim has no county numbers; terrain and cities are true county modes
- a field card shows the first module's header, then everyone's meters and actions in registry order, at most 6; buttons that open a file go last
- the presidential visit costs 8 capital, adds +4 approval in the state for 120 days and has a 90 day cooldown per state
- historical rulings force their real split (strikeVotes) only while the bench is the original nine; a packed or changed court votes for itself
- court lean on screen: philosophy above 0.6 is conservative (the Four Horsemen), below -0.4 liberal, everything else swing (Hughes and Roberts)
- the event "voice" is the official the kicker points to (Senate leader for Capitol Hill, Secretary of State abroad, the Treasury for markets, else the state's governor, else the press secretary), quoting the story's last line
- the city editor's blocks map onto the city's district grid, so painting a zone sends cities/zone for that district; the block colors themselves are ui only and reset on reload
- outlet names are made up: The Washington Ledger, NetLedger (the prototype's NewsWire.net and Pulse read like real brands), The Wire Room
- foreign news the us can't change (the rhineland, wars between other countries) is acknowledge-only; you act on those countries from their map cards. events that ask a real question (ethiopia, spain, crises, an ally attacked) keep their choices
- stability and influence income got explain functions that the sim itself now uses, so the hover card and the numbers can't drift apart
- only events marked important pause the game and open by themselves; everyday events wait on the slips so the clock keeps running
- number keys 1 to 0 now pick map modes, so game speed moved to the speed buttons only (space still pauses)

- the ground war is a new theater module beside the war department's abstract fronts. the abstract fronts stay for now; the map war replaces the abstract enemy pressure for enemies we fight on the map
- provinces abroad are natural earth admin-1 (public domain): modern borders, owners from the 1938 regions; tiny ones (slovenian municipalities, maltese councils) are kept as they are for now
- the war graph lives in src/scenarios/1936/theater.json (about 500 KB) and is cached by scenario id outside the save, since it never changes
- the front line is drawn by clipping each side's frontier provinces and stroking the other side's outlines, so it sits exactly on the border in two colors
- wars between ai countries stay abstract; only wars with the us are fought on the map

- the county builder replaces the zoom-in city editor: cities and buildings stand on the map from zoom 9, and the city file keeps districts and services. the city card's action is now "Build here"
- tiles key on the war graph's county index (the same order as provinces.json), and a city's county is the nearest county middle in its state
- what stands at the start is marked as seed: it's already in the economy's numbers, so only what the player builds adds homes, jobs, capacity and approval
- tearing down takes 2 weeks and a quarter of the cost (the handoff suggested it shouldn't be free and instant)
- harbors use a sharper water check than the war graph had (324 counties now touch the water, from 245); landings use the same flag

- counties are merged into provinces at bake time, inside each state only, so state borders and the sim's states don't change; a province keeps the name of its biggest county, or of the county a big city sits in. tiles, the war and the map all use the provinces
- the country glow is a pale near-white line inside the border (not the country's own lighter color), so it can be baked once instead of redrawn with every color change

- overlays that work: in peacetime the counters only show in the military overlay, so the other maps stay clean; at war they show in every overlay so the front is never hidden
- rail moves need ground we hold on both ends and no enemy next door; the last province before the front is marched
- armies are the war department's armies (military module), so the army panel and the map share them

- capitals and cities abroad come from natural earth's populated places (public domain), matched to the 1936 capital names (Nanking, Ciudad Trujillo...); their sizes use today's numbers, only to rank the labels
- farms and quarries need no town (they're land, not a town's buildings); housing, industry, power, transport and services do
- state buildings take one of the state's 3 slots wherever in the state they stand; national buildings stand on a county but use none of its slots (since the hexes, both also need a free hex: one building per hex)
- hexes are 0.5 map units middle to corner: a median province fits 14, about what a city county had in slots before; the bake shifts the grid in 4 by 4 steps per province and keeps the shift that fits the most whole hexes
- a city covers the hexes nearest its spot that no building stands on, so it never pushes a building off; if a city grows with no free hex left, it covers fewer until one frees up
- the sim knows where every hex is (hexes.json is scenario data), so it and the map agree on which hexes the city covers; the sim has its own copy of the miller projection so it doesn't import the renderer
- washington annexes Fauquier and Prince George's at the start (scenario data under tiles.annex), Robby's "left and right" of dc; other cities annex nearest first only when they have fewer than 4 free spots
- a city's hex count: downtown only for a town, up to downtown plus a full ring for a megacity (1, 2, 3, 5, 7)
- with the full map the City Level is zoom 27 (an 18px hex, where the sprites start) and the map stops at 84 (a 56px hex); before it, every building and downtown is drawn at art size 54 at every zoom (its ground about 120px wide, the hex's ground plate shows under it), with 20 to 40px markers at the County Level. it was 74 and 118 with 58px art, but the art's ground is 2.3 times its size number, so neighbors overlapped
- the full map's grid is in our miller map units, not the pack's equal-area box, so it lines up with everything else on the map (cities, armies, labels) and wraps; hexes get smaller toward the poles, like the rest of the map
- abroad, a hex takes its province's 1938 country color; at home its county's
- the pack's 3,170 single counties were not used: the provinces stay our 1,494 combined counties (Robby's call, more room to build)
- adjacency is counted across province borders (hexes within 1.2 hex widths), counts buildings still going up for the preview, and only adds once the building stands; what stood at the start adds nothing (it's already in the economy)

- an embassy is one relation flag in the sim (we have one there, they have one here), so the map draws ours in their capital and theirs in washington from the same flag; capitals with several embassies get one embassy row, so washington doesn't fill up with 58 buildings
- the menu map is the real game map with labels and cities turned off, so it costs nothing extra to keep in step; countries other than the us can be picked and read about but the confirm window won't start them, and other start dates show but are disabled
- the menu game seed is random per confirm window; the custom game options moved from the old menu into the confirm window
- the place file folder at the bottom merged into the left drawer as tabs, so there is one place to look; tabs go down the right edge (Robby asked), and the drawer keeps one width so tabs don't jump
- press photos are jpg only (the svg copies stay out of the build to keep it small); a picture is picked from the words with a short ordered rule list, specific subjects first
- art pack 1's flags (30x18, simplified) aren't used: the game already has the full svg flag set; the request tiles are built at runtime with our flags instead of the pack's samples
- a kit icon with no painted match keeps its line icon, so nothing goes blank when new names appear

### Questions for Robby

Things that need Robby's call. Don't block on them: pick a sensible default, log it in the Decision log, keep going.

- where did the flag svgs come from, and under what license? (they look like the flag-icons set, which is MIT.) default: used as given, credited once we know the source
- the army card cap is 24 divisions like hoi, shown on the card but not enforced yet. enforce it?
- should foreign capitals show at every zoom (like hoi's world view), or only once state names show (now)?
- provinces are about half as many as counties (1,494). default: MIN_AREA 0.22. want them bigger still (0.3 gives about 1,200, 0.55 about 700)?
- tearing down a building is one click on it in the tray (it costs money and takes 2 weeks, and a site still going up just stops). default: no confirm. want a confirm step?
- the 1938 world borders (aourednik/historical-basemaps) are GPL-3.0. that's fine for development but likely not for a paid closed game. default: keep them for now, replace before release (already in Backlog)
- the 1936 republican nominee is a generated governor, not Alf Landon, since the rules say real people only on day one. default: generated. want Landon (he was nominated in June 1936, so arguably history, not a new leader)?
- J. Edgar Hoover and the big-city mayors (La Guardia, Kelly) are real day-one people. default: keep them. ok?
- the developer menu is on in every build, including production. default: on everywhere for now. hide it behind a setting before release?
- split-off states have no map shape of their own yet (they share their parent's). default: leave it until a real border editor. ok to push this to the backlog?
- historical mode keeps the 1936 Supreme Court intact until 1937 and fires real rulings on their real dates. default: on. ok?
- the handoff asked for world-atlas (modern borders) for the world layer; I kept the 1938 regions because the sim's countries are 1936 ones. default: keep 1938 until the license is sorted. ok?
- the ground war only covers wars the us is in. default: ai-vs-ai wars stay abstract. want them on the map too (slower, busier)?
- speed keys 1 to 5 clashed with the map mode keys 1 to 0, so speed is buttons only now. default: buttons only. want shift+1 to 5 for speed?
