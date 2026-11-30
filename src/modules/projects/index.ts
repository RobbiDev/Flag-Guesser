// projects: dams, highways, airfields, power lines. years of work, congress
// has to pay for them, they create jobs while they're built, and they can run
// over budget.

import { isActive, readSlice, type BusEvent, type GameModule, type GameState, type ModuleContext, type Order } from "../../core";
import { CLOCK_EVENTS } from "../clock";
import { territoryApi } from "../territory";
import { techApi } from "../tech";
import { PROJECTS, PROJECTS_BY_ID, type ProjectTemplate } from "./data/projects";

export interface Project {
  id: string;
  templateId: string;
  name: string;
  stateId: string | null;
  lon: number;
  lat: number;
  cost: number; // millions, original estimate
  overrun: number; // extra share on top of cost
  days: number;
  progress: number; // 0 to 1
  status: "awaiting_funding" | "building" | "done" | "cancelled";
  proposedDay: number;
  startDay: number | null;
  scandal: boolean;
}

export interface ProjectsState {
  projects: Project[];
  nextId: number;
}

export type ProjectsOrder =
  | { type: "projects/propose"; templateId: string; stateId?: string }
  | { type: "projects/cancel"; projectId: string }
  | { type: "projects/dev_finish"; projectId: string };

function startBuilding(project: Project, ctx: ModuleContext) {
  project.status = "building";
  project.startDay = ctx.game.meta.day;
  ctx.emit({ type: "projects/started", payload: { projectId: project.id, name: project.name } });
}

function complete(project: Project, template: ProjectTemplate, ctx: ModuleContext) {
  project.status = "done";
  project.progress = 1;
  const game = ctx.game;
  const where = project.stateId;
  const neighbors = where ? territoryApi.getNeighbors(game, where) : [];
  for (const effect of template.onComplete) {
    switch (effect.kind) {
      case "infrastructure": {
        const targets = effect.scope === "rural"
          ? territoryApi.getStates(game).filter((s) => s.urban < 0.45).map((s) => s.id)
          : effect.scope === "neighbors" ? neighbors : where ? [where] : [];
        for (const stateId of targets) ctx.emit({ type: "territory/improve_infrastructure", payload: { stateId, [effect.key]: effect.value } });
        break;
      }
      case "capacity":
        if (where) ctx.emit({ type: "economy/add_capacity", payload: { stateId: where, good: effect.good, amount: effect.value } });
        break;
      case "growth":
        ctx.emit({ type: "economy/temp_modifier", payload: { target: "growth", value: effect.value, days: 36500, source: `project:${project.id}`, label: project.name } });
        break;
      case "approval":
        ctx.emit({ type: "population/set_source", payload: { key: `project:${project.id}:${effect.group ?? "all"}`, target: "approval", group: effect.group, stateId: effect.scope === "nation" ? undefined : where ?? undefined, value: effect.value, label: project.name, days: 1095 } });
        break;
      case "emit":
        ctx.emit({ type: effect.type, payload: { ...effect.payload, stateId: where ?? "" } });
        break;
    }
  }
  ctx.emit({ type: "projects/completed", payload: { projectId: project.id, name: project.name, stateId: where ?? "" } });
}

function tickProjects(state: ProjectsState, ctx: ModuleContext): ProjectsState {
  for (const project of state.projects) {
    if (project.status !== "building") continue;
    project.progress = Math.min(1, Math.round((project.progress + 1 / project.days) * 100000) / 100000);
    if (project.progress >= 1) complete(project, PROJECTS_BY_ID[project.templateId], ctx);
  }
  // spending and jobs, weekly
  if (ctx.game.meta.day % 7 === 0) {
    const building = state.projects.filter((p) => p.status === "building");
    const yearly = building.reduce((sum, p) => sum + (p.cost * (1 + p.overrun)) / (p.days / 365), 0);
    ctx.emit({ type: "economy/set_external_line", payload: { line: "projects", value: Math.round(yearly), label: "Big projects" } });
    for (const p of building) {
      const template = PROJECTS_BY_ID[p.templateId];
      ctx.emit({ type: "economy/temp_modifier", payload: { target: "unemployment", stateId: p.stateId ?? undefined, value: -template.jobs, days: 8, source: `project:${p.id}:jobs`, label: `Work on ${p.name}` } });
    }
  }
  return state;
}

function onProjectsEvent(state: ProjectsState, event: BusEvent, ctx: ModuleContext): ProjectsState {
  const p = event.payload ?? {};
  if (event.type === "projects/funded") {
    const project = state.projects.find((x) => x.id === p.projectId);
    if (project?.status === "awaiting_funding") startBuilding(project, ctx);
  }
  if (event.type === "congress/bill_failed") {
    // if congress kills the money, the project dies with it
    for (const project of state.projects) if (project.status === "awaiting_funding" && String(p.title).includes(project.name)) project.status = "cancelled";
  }
  if (event.type === "projects/accept_overrun") {
    const project = state.projects.find((x) => x.id === p.projectId);
    if (project) project.overrun = Math.round((project.overrun + 0.2) * 100) / 100;
  }
  if (event.type === "projects/cut_scope") {
    const project = state.projects.find((x) => x.id === p.projectId);
    if (project) project.days = Math.round(project.days * 1.15);
  }
  if (event.type === CLOCK_EVENTS.newMonth) {
    for (const project of state.projects.filter((x) => x.status === "building")) {
      if (ctx.rng.chance(0.035)) ctx.emit({ type: "projects/overrun", payload: { projectId: project.id, name: project.name, stateId: project.stateId ?? "" } });
      if (!project.scandal && ctx.rng.chance(0.008)) {
        project.scandal = true;
        ctx.emit({ type: "projects/scandal", payload: { projectId: project.id, name: project.name, stateId: project.stateId ?? "" } });
      }
    }
    if (state.projects.length > 40) state.projects = state.projects.filter((x) => x.status === "building" || x.status === "awaiting_funding" || state.projects.indexOf(x) > state.projects.length - 20);
  }
  return state;
}

function handleProjectsOrder(state: ProjectsState, order: Order, ctx: ModuleContext): ProjectsState {
  const o = order as ProjectsOrder;
  const game = ctx.game;
  switch (o.type) {
    case "projects/propose": {
      const template = PROJECTS_BY_ID[o.templateId];
      if (!template || !techApi.isUnlocked(game, template.id)) break;
      const stateId = template.national ? null : o.stateId ?? null;
      const usState = stateId ? territoryApi.getState(game, stateId) : undefined;
      if (!template.national && !usState) break;
      if (template.allowed && stateId && !template.allowed.includes(stateId)) break;
      if (state.projects.some((x) => x.templateId === template.id && x.stateId === stateId && x.status !== "cancelled" && x.status !== "done")) break;
      const name = template.national ? template.name : `${usState!.name} ${template.name}`;
      const project: Project = {
        id: `project_${state.nextId++}`, templateId: template.id, name, stateId,
        lon: usState ? usState.centroid[0] + ctx.rng.normal(0, 0.8) : -98, lat: usState ? usState.centroid[1] + ctx.rng.normal(0, 0.6) : 39,
        cost: template.cost, overrun: 0, days: template.days, progress: 0, status: "awaiting_funding", proposedDay: game.meta.day, startDay: null, scandal: false,
      };
      state.projects.push(project);
      if (isActive(game, "congress")) {
        ctx.emit({
          type: "congress/request_appropriation",
          payload: { title: `${name} Appropriation`, amount: template.cost, stateId: stateId ?? undefined, axis: 0.6, controversy: Math.min(0.8, 0.2 + template.cost / 1000), onEnact: [{ type: "projects/funded", payload: { projectId: project.id } }] },
        });
      } else {
        startBuilding(project, ctx);
      }
      break;
    }
    case "projects/cancel": {
      const project = state.projects.find((x) => x.id === o.projectId);
      if (project && project.status !== "done") project.status = "cancelled";
      break;
    }
    case "projects/dev_finish": {
      const project = state.projects.find((x) => x.id === o.projectId);
      if (project && project.status !== "done") {
        if (project.status === "awaiting_funding") project.startDay = game.meta.day;
        complete(project, PROJECTS_BY_ID[project.templateId], ctx);
      }
      break;
    }
  }
  return state;
}

function slice(game: GameState) {
  return readSlice<ProjectsState>(game, "projects");
}

export const projectsModule: GameModule<ProjectsState> = {
  id: "projects",
  dependsOn: ["territory", "economy", "clock", "tech"],
  initState: () => ({ projects: [], nextId: 1 }),
  handleOrder: handleProjectsOrder,
  tick: tickProjects,
  onEvent: onProjectsEvent,
};

export const projectsApi = {
  isActive: (game: GameState) => slice(game) !== undefined,
  getProjects: (game: GameState) => slice(game)?.projects ?? [],
  templates: PROJECTS,
  template: (id: string) => PROJECTS_BY_ID[id],
};

export type { ProjectTemplate } from "./data/projects";
