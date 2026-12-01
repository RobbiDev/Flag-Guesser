// an uprising under way
import type { AlertDef } from "../../../ui/contrib";
import { unrestApi } from "../index";

export const unrestAlerts: AlertDef[] = [{
  id: "uprising", icon: "fist", tone: "bad", panel: "control",
  when: (game) => unrestApi.getActive(game).length > 0,
  title: () => "An uprising is under way",
  text: (game) => `Armed rebels hold ${unrestApi.getActive(game).map((r) => r.place).join(", ")}. Police and control can set a perimeter.`,
}];
