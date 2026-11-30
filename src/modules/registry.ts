// every module in the game. comment one out and the game should still run.

import { createRegistry, type AnyModule } from "../core";
import { clockModule } from "./clock";

export const allModules: AnyModule[] = [
  clockModule,
];

export const registry = createRegistry(allModules);
