// research alerts
import type { AlertDef } from "../../../ui/contrib";
import { techApi } from "../index";

export const techAlerts: AlertDef[] = [{
  id: "research_idle", icon: "research", tone: "warn", panel: "research",
  when: (game) => techApi.isActive(game) && techApi.slots(game).some((s) => !s.techId),
  title: () => "Research slot idle",
  text: (game) => { const n = techApi.slots(game).filter((s) => !s.techId).length; return `${n} research slot${n > 1 ? "s are" : " is"} doing nothing. Pick a technology.`; },
}];
