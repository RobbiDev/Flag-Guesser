# Mandate: map and city builder handoff

This package is just two things: the **map** (HOI4 style terrain under the political colors) and the **city builder** (every county is a tile, cities and buildings stand right on the land). Everything else in the game stays as it is.

Open `Mandate Map and City Builder.html` in a browser to see the working prototype. Zoom into the Northeast or Chicago, or press **B** to build.

## Prompt for Claude Code

> I'm giving you a working prototype of Mandate's map and city builder (`Mandate Map and City Builder.html`, source in `src/`). Rebuild these two systems in our real TypeScript codebase so they match the prototype's look and behavior. Keep our existing architecture: the map renderer, the city/county data and the build UI should be separate, encapsulated modules that talk through our game state and events, not globals. Hook building into the real sim (treasury, construction time, city growth, jobs). Don't change other systems. Screenshots and `tile-art-sheet.png` show the target look. Read this whole doc first.

## What's in the package

| File | What it is |
|---|---|
| `Mandate Map and City Builder.html` | The full working prototype, one file, opens offline |
| `src/map.js` | Map renderer: projection, counties, states, countries, world wrap, labels, zoom and pan, province picking, map modes |
| `src/terrain.js` | Painted terrain tiles under the political colors |
| `src/art.js` | Every building and city level drawn as an isometric sprite |
| `src/city.js` | County tiles, layout of cities on the land, roads, build mode and the build tray |
| `tile-art-sheet.png` | Every city level and building on one sheet |
| `shot-*.png` | What it should look like |

The prototype files are plain JS that share globals. In the real code, split them into modules. `city.js` uses a few things from the rest of the prototype UI: `ui.day`, `ui.treasury`, `order()` (posts a dispatch), `renderStats()`, `esc()`, `hideCard()`. Swap those for the real game state and event bus.

## 1. The map

- **Projection:** Miller-style, `projection([lon, lat])` gives world coords, `unproj(x, y)` goes back. The world wraps east to west (copies drawn every `WORLD_W`).
- **Data:** US counties (us-atlas) and world countries (world-atlas 50m), baked into the page as JSON.
- **Picking:** a hidden canvas with one color per province. Edges are antialiased, so a pixel can blend two ids into a random third county. `provinceAt` checks the hit against the real shape and tries nearby pixels if it's wrong. Keep that fix.

### Terrain (`terrain.js`)

- Only covers North America, cut to the county shapes (not the US outline, so the Great Lakes stay water) plus Canada and Mexico.
- How a pixel gets its color:
  - **Height:** from `elevation(lon, lat)` plus ridged noise in the mountains, so they have ridgelines instead of soft lumps.
  - **Wetness:** wet in the east and up the Pacific Northwest, dry across the west.
  - **Land type by place:** a wheat belt across the plains, desert in the southwest, California's Central Valley farmed, swampy southeast coast, boreal forest then tundra up in Canada.
  - **Forests:** patchy noise in the wet areas.
  - **Mountains:** rock, then a little snow only on the highest peaks.
  - **Hill shading:** light from the upper left, computed from the height of the pixels next to it.
  - **Up close:** farmland shows a half mile field grid (some fields merged into long ones) with crop rows, and forests get canopy speckle. These fade in once a field is a few pixels wide.
- **Tiles:**
  - 192px square tiles. The tile size in world units is picked from the zoom so detail matches the screen.
  - Coarse tiles are drawn first as a backdrop, sharp ones on top.
  - At most 3 new sharp tiles are made per frame, so panning stays smooth, and the cache gets trimmed past about 420 tiles.
  - In the real game, do this in a worker or on the GPU.
- **Political overlay:** country and county colors go on top see-through. Alpha is 0.78 zoomed out (solid like HOI4) and fades to 0.16 by zoom 9. Only the Political and States modes do this. The data modes (unrest, votes, crime and so on) stay solid.
- `elevation()` has smooth ramps at its lat and lon edges now. Hard cutoffs made bright lines across the shading, so don't put them back.

## 2. The city builder

### The rules

- **Every county is a tile.** A tile holds an optional city plus buildings.
- **Slots:** 3 for a county with no city. With a city it's 3 + 2 per level: Town 5, Small city 7, City 9, Metropolis 11, Megacity 13.
- **City levels** come from population: Town under 250K, Small city 250K+, City 600K+, Metropolis 1.5M+, Megacity 5M+.
- **What can be built where:**
  - **Anywhere:** farmland, park, quarry, industrial zone, rail yard, army base, airfield, power plant, jet airport (unlocks 1958).
  - **Needs water:** harbor.
  - **Needs a city in that county:** suburb, university, hospital, police HQ, stadium.
- **Found a town:** an empty county can do this for $4M over 12 weeks. It becomes a level 1 city.
- **Cost and time:** every building has a cost in $M and build time in weeks (see `builds` in `art.js`/`city.js`). It shows as a construction site until done, then counts down by game week.
- **Water check:** walk out from the county middle in 16 directions until you leave the county, look just past the edge, and if that point isn't land, the county is on the water.
- **Start state:** the 20 cities sit in their real counties with districts in town, and nearby counties get farms, factories, suburbs, quarries and bases.

### How it looks on the map

- No ground squares or tiles you can see. Buildings stand right on the terrain with soft shadows to the lower right.
- **A city:**
  - A downtown core sized by level.
  - Town blocks around it, then clusters of houses and trees further out.
  - The sprawl is placed in rings and only on land.
- **Districts** go on a hex grid of spots inside the county's real shape, just outside the built up area. They never go on water or in the next county, and they're sized from how big the county is. Harbors go on the city's own waterfront first.
- **Tiny counties:** if a county runs out of room, the extra buildings go just outside the city, a bit smaller.
- **Roads:**
  - Between big cities, drawn as soft curved lines. A pair is skipped if the straight line would cross water.
  - Thinner roads run from each city out to its districts.
- **Draw order:** everything on screen is sorted back to front together, so buildings from neighboring counties layer right.
- **Size by zoom:** cities show from about zoom 9. Art size is the world size times zoom, with caps so it doesn't get huge.

### The art (`art.js`)

- Each city level and building is a small isometric scene drawn once into a sprite (460x760, anchored at the tile center on the ground), then stamped at any size. Smoke is drawn live on top so it moves.
- Building blocks you can reuse:
  - `bldg`: a box with real windows, some lit, plus shop awnings, cornices, parapets and roof stuff.
  - `house`: gable roof, chimney, door.
  - `cyl`: tanks, silos and stacks.
  - `decoTower`: three setbacks and a spire.
  - Also `tree`, `car`, `fence`, `flagpole` and water tanks.
- **Ground:** grass ground isn't drawn at all, because the terrain is the grass. Only paved yards and lots show, faded out to a soft round edge.
- **City levels:**
  1. Town: crossroads, houses, church, store, water tower.
  2. Small city: street grid, brick shops, domed courthouse.
  3. City: mid-rise brick and stone blocks.
  4. Metropolis: art deco towers.
  5. Megacity: in 1936, the tallest deco towers.
  - `glassTower` is there for later start dates (1950 on), so swap level 4 and 5 blocks to glass by era.
- **Sprawl pieces:** `houses0` to `houses3` and `blocks{level}{variant}`.
- **Construction site:** scaffolding and a crane.
- These can stay procedural, or get swapped for painted sprites later with the same anchor and sizes.

### Build mode

- **Turning it on:** the Build button bottom left, or the **B** key. It zooms in if you're far out.
- **On the map:** counties with something built get a faint gold outline, the hovered county a white outline, the picked one a gold outline and fill.
- **Hover tooltip:** county name and state, what's on it, slots used, and whether it's on the water.
- **The tray:** click a county and the tray along the bottom shows what's built there (click one to tear it down) and what you can add, with a picture, cost and weeks. Things you can't build are greyed out with the reason (needs water, needs a city, unlocks in 1958, no free slots).
- **Leaving:** Esc deselects the county, and Esc again leaves build mode.
- **City card:** "Build here" jumps into build mode on that city's county.

## 3. What to hook up for real

- **Building:** costs come out of the treasury, construction advances on the game clock, and finished buildings change the county's stats (jobs, housing, unrest, smoke, food, research and so on).
- **Growth:** suburbs and jobs grow population, and population drives the city level and its slots.
- **Saving:** tiles go into the save file.
- **Undo:** tearing down should probably take a few weeks and cost something, not be free and instant.

## 4. Known gaps (good next steps)

- **No rivers yet**, so river cities like Kansas City, St. Louis and Pittsburgh can't build a harbor. Add the major rivers as map data and let counties on them count as "on the water".
- **Roads are straight curves,** not routed. A real road network (and rail) along the terrain would look better.
- **Era art:** only 1936 art is set. The 1950, 2001 and 2026 starts need their own building looks (glass towers, highways, modern airports).
- **Busy counties:** some districts sit far out from their city when the county is crowded.
