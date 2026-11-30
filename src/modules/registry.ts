// every module in the game. comment one out and the game should still run.

import { createRegistry, type AnyModule } from "../core";
import { clockModule } from "./clock";
import { territoryModule } from "./territory";
import { policyModule } from "./policy";
import { economyModule } from "./economy";
import { populationModule } from "./population";
import { charactersModule } from "./characters";
import { executiveModule } from "./executive";
import { departmentsModule } from "./departments";
import { congressModule } from "./congress";
import { courtsModule } from "./courts";
import { electionsModule } from "./elections";
import { eventsModule } from "./events";
import { newsModule } from "./news";
import { diplomacyModule } from "./diplomacy";
import { aiModule } from "./ai";
import { militaryModule } from "./military";
import { intelModule } from "./intel";
import { citiesModule } from "./cities";
import { projectsModule } from "./projects";
import { techModule } from "./tech";

export const allModules: AnyModule[] = [
  clockModule,
  territoryModule,
  policyModule,
  economyModule,
  populationModule,
  charactersModule,
  executiveModule,
  departmentsModule,
  congressModule,
  courtsModule,
  electionsModule,
  eventsModule,
  newsModule,
  diplomacyModule,
  aiModule,
  militaryModule,
  intelModule,
  citiesModule,
  projectsModule,
  techModule,
];

export const registry = createRegistry(allModules);
