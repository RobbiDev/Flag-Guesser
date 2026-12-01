// events waiting on a decision
import type { AlertDef } from "../../../ui/contrib";
import { eventsApi } from "../index";

export const eventAlerts: AlertDef[] = [{
  id: "event_waiting", icon: "events", tone: "warn",
  when: (game) => eventsApi.getPending(game).length > 0,
  title: () => "A decision is waiting",
  text: (game) => { const n = eventsApi.getPending(game).length; return `${n} event${n > 1 ? "s need" : " needs"} your answer.`; },
  file: (game) => { const e = eventsApi.getPending(game)[0]; return e ? { kind: "event", id: e.id } : null; },
}];
