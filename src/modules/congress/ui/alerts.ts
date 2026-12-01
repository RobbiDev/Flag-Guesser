// bills waiting for the president
import type { AlertDef } from "../../../ui/contrib";
import { congressApi } from "../index";

export const congressAlerts: AlertDef[] = [{
  id: "bill_on_desk", icon: "laws", art: "congress", tone: "warn", panel: "congress",
  when: (game) => congressApi.getBillsOnDesk(game).length > 0,
  title: () => "A bill is on your desk",
  text: (game) => { const n = congressApi.getBillsOnDesk(game).length; return `${n} bill${n > 1 ? "s" : ""} passed Congress and need${n > 1 ? "" : "s"} your signature or veto.`; },
}];
