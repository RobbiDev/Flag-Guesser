// public works: nothing being built
import type { AlertDef } from "../../../ui/contrib";
import { projectsApi } from "../index";

export const projectAlerts: AlertDef[] = [{
  id: "no_works", icon: "works", art: "construction", tone: "warn", panel: "works",
  when: (game) => projectsApi.isActive(game) && !projectsApi.getProjects(game).some((p) => p.status === "building" || p.status === "awaiting_funding"),
  title: () => "No public works under way",
  text: () => "Nothing is being built. A project puts people to work and builds the country.",
}];
