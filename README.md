# Mandate

A grand strategy game about running the United States from 1936, inside and out.

Everything about the game (design, build plan, to-do list, rules, decisions) lives in [MANDATE.md](MANDATE.md).

```
npm install
npm run dev     # start the game
npm test        # run sim tests
npm run build   # production build
```

## Controls

- drag to pan, scroll, pinch or double click to zoom, `-` and `=` (or `+`) zoom toward the cursor
- click a state, city or country to open its inspector on the right (zoomed in, a click picks the province); actions ask before they happen; event markers open the event
- `1` to `0`, `Q`, `W`, `E` switch the map mode (while an event is open, number keys pick a choice)
- `Space` pause and unpause; the speed buttons are in the top right
- the province id map is in the developer menu (`` ` ``), or press `I`
- `Esc` closes the news, the file folder, the field card or the panel; with nothing open it opens the pause menu (resume, save, load, settings, quit)
- hover a number on the top bar to see what's moving it; `Enter` acknowledges an event with nothing to decide
- `3` (the Development overlay: cities, buildings and infrastructure), `B` or the Build button turn on build mode: click a county, pick something from the tray; at the City Level (the closest zoom) the hexes show and a click picks the spot too; a city can annex the province next to it from the tray; `Esc` deselects, `Esc` again leaves
- `8` opens the military overlay (troops show everywhere, but you give orders here; clicking a counter elsewhere opens it): click a counter or an army in the forces panel to select, right click a province to move there (by rail behind the lines), Form army groups the selection
- at war: click a division counter to select it (shift adds), right click a province to march or attack there, right click a coastal province across the sea to land; `H` holds and digs in, `Esc` clears the selection
- `` ` `` (backtick) developer menu

## Performance

`npm run bench` prints how long a sim day takes (about 4.5 ms).

## Maps

`npm run maps:provinces` rebakes `public/maps/provinces.json` (us counties from us-atlas, small ones merged into provinces; `MIN_AREA` sets how big) with `tools/map/bake.mjs`. Run `maps:world` and `maps:hexes` after it.
`npm run maps:hexes` rebakes the world hex grid (`tools/map/bake-hexmap.mjs`): every hex's province, terrain, relief and sea depth (`public/maps/hexmap*.`), the us provinces' hexes for building (`src/scenarios/1936/hexes.json`) and the coast flags in the war graph. Run it after `maps:provinces` or `maps:world`. The hex sprites are in `public/art/hex` (Robby's full map pack).
`npm run maps:lakes -- <ne_50m_lakes.geojson>` rebakes the big lakes; `npm run maps:cities -- <places.geojson>` rebakes capitals and cities abroad; `npm run maps:coast` re-marks which counties touch the water.
`npm run maps:world -- <admin1.geojson> <places.geojson>` rebakes the world's provinces and the war graph (`public/maps/world-provinces.json`, `src/scenarios/1936/theater.json`) from Natural Earth's `ne_10m_admin_1_states_provinces` and `ne_10m_populated_places_simple`.
