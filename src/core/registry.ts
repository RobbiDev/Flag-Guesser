// keeps the list of modules and the order they run in.

import type { AnyModule } from "./types";

export interface Registry {
  modules: AnyModule[]; // sorted so dependencies run first
  byId: Record<string, AnyModule>;
}

// topological sort by dependsOn. missing dependencies are skipped (the module
// is expected to cope), ties are broken by id so the order never changes.
export function createRegistry(modules: AnyModule[]): Registry {
  const byId: Record<string, AnyModule> = {};
  for (const module of modules) {
    if (byId[module.id]) throw new Error(`module registered twice: ${module.id}`);
    byId[module.id] = module;
  }

  const sorted: AnyModule[] = [];
  const visiting = new Set<string>();
  const done = new Set<string>();

  const visit = (id: string, trail: string[]) => {
    if (done.has(id)) return;
    if (visiting.has(id)) throw new Error(`module dependency loop: ${[...trail, id].join(" -> ")}`);
    const module = byId[id];
    if (!module) return;
    visiting.add(id);
    for (const dep of [...module.dependsOn].sort()) visit(dep, [...trail, id]);
    visiting.delete(id);
    done.add(id);
    sorted.push(module);
  };

  for (const id of Object.keys(byId).sort()) visit(id, []);
  return { modules: sorted, byId };
}
