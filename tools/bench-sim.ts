// how long a sim day takes: npm run bench (node --cpu-prof works through NODE_OPTIONS)
import { runDays } from "../src/core";
import { startGame } from "../tests/helpers";

const start = startGame(1);
let game = runDays(start.game, start.registry, 10);
const t = performance.now();
game = runDays(game, start.registry, 200);
console.log(`ms per sim day: ${((performance.now() - t) / 200).toFixed(2)} (state ${Math.round(JSON.stringify(game).length / 1024)} KB)`);
