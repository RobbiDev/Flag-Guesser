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
- click a state, city or country to pin its field card; event markers open the event
- `1` to `0`, `Q`, `W`, `E` switch the map mode (while an event is open, number keys pick a choice)
- `Space` pause and unpause; the speed buttons are in the top right
- `I` shows the hidden province id map
- `Esc` closes the news, the file folder, the field card or the panel; with nothing open it opens the game menu
- hover a number on the top bar to see what's moving it; `Enter` acknowledges an event with nothing to decide
- keep zooming into a big city to open the city editor
- `` ` `` (backtick) developer menu

## Maps

`npm run maps:provinces` rebakes `public/maps/provinces.json` (us counties from us-atlas) with `tools/map/bake.mjs`.
