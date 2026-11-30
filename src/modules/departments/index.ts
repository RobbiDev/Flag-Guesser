// departments: the cabinet. secretaries, budgets, efficiency and priorities.

import type { GameModule } from "../../core";
import { departmentsApi } from "./api";
import { DEPARTMENTS_EVENTS } from "./events";
import { handleDepartmentsOrder } from "./orders";
import { initDepartmentsState, type DepartmentsState } from "./state";
import { onDepartmentsEvent, tickDepartments } from "./tick";

export const departmentsModule: GameModule<DepartmentsState> = {
  id: "departments",
  dependsOn: ["economy", "population"],
  initState: initDepartmentsState,
  handleOrder: handleDepartmentsOrder,
  tick: tickDepartments,
  onEvent: onDepartmentsEvent,
};

export { departmentsApi, DEPARTMENTS_EVENTS };
export type { DepartmentsState, Department } from "./state";
