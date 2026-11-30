// every module in the game. comment one out and the game should still run.

import { createRegistry, type AnyModule } from "../core";
import { clockModule } from "./clock";
import { territoryModule } from "./territory";
import { policyModule } from "./policy";
import { economyModule } from "./economy";
import { populationModule } from "./population";

export const allModules: AnyModule[] = [
  clockModule,
  territoryModule,
  policyModule,
  economyModule,
  populationModule,
];

export const registry = createRegistry(allModules);
