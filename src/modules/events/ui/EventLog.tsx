// everything that has happened, with the why chain for each

import { useState } from "react";
import { eventsApi, fillText } from "../index";
import { territoryApi } from "../../territory";
import { useGame } from "../../../ui/components";
import { WhyChain } from "./EventOverlay";

export function EventLogPanel() {
  const game = useGame();
  const [open, setOpen] = useState<string | null>(null);
  const history = [...eventsApi.getHistory(game)].reverse();
  return (
    <div>
      {history.length === 0 && <div className="muted">Nothing has happened yet. Give it a few days.</div>}
      {history.map((instance) => {
        const def = eventsApi.getDef(instance.eventId);
        const option = def.options.find((o) => o.id === instance.resolved);
        return (
          <div key={instance.id} className={`card ${open === instance.id ? "selected" : ""}`} style={{ cursor: "pointer" }} onClick={() => setOpen(open === instance.id ? null : instance.id)}>
            <div className="row between">
              <span className="title">{fillText(def.title, instance.vars)}</span>
              <span className="small faint">Day {instance.day}{instance.stateId ? `, ${territoryApi.getStateName(game, instance.stateId)}` : ""}</span>
            </div>
            <div className="small muted">{instance.outcome ? `Outcome: ${instance.outcome}` : option ? `You chose: ${option.label}` : ""}</div>
            {open === instance.id && <WhyChain instance={instance} />}
          </div>
        );
      })}
    </div>
  );
}
