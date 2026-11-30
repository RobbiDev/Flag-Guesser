// the 8 groups nationally, plus a state's groups when a state is selected

import { useState } from "react";
import { GROUPS, populationApi } from "../index";
import type { GroupId } from "../../policy";
import { Bar, Explained, KV, Sparkline, WhyList, useGame } from "../../../ui/components";
import { num, pct, signed } from "../../../ui/format";

export function PeoplePanel() {
  const game = useGame();
  const [open, setOpen] = useState<GroupId | null>(null);
  const history = populationApi.getHistory(game);
  return (
    <div>
      <KV k="National approval" v={`${num(populationApi.getApproval(game), 1)}%`} />
      <KV k="Stability" v={num(populationApi.getStability(game), 0)} />
      <Sparkline values={history.map((h) => h.approval)} />
      <h3>Groups</h3>
      {GROUPS.map((info) => {
        const g = populationApi.getGroupNational(game, info.id);
        return (
          <div key={info.id} className={`card ${open === info.id ? "selected" : ""}`} style={{ cursor: "pointer" }} onClick={() => setOpen(open === info.id ? null : info.id)}>
            <div className="row between">
              <span className="title">{info.label}</span>
              <span className={g.approval < 40 ? "bad" : g.approval > 60 ? "good" : ""}>{num(g.approval, 1)}%</span>
            </div>
            <Bar value={g.approval / 100} tone={g.approval < 40 ? "bad" : g.approval > 60 ? "good" : ""} />
            <div className="row between small muted" style={{ marginTop: 4 }}>
              <span>{(g.people / 1e6).toFixed(1)}M people. Wants: {info.needs.join(", ")}</span>
              <span className={g.radicalism > 0.3 ? "bad" : ""}>Radical {pct(g.radicalism, 0)}</span>
            </div>
            {open === info.id && (
              <div style={{ marginTop: 6 }}>
                <div className="faint small">What drives them (in New York, as an example):</div>
                <WhyList modifiers={populationApi.explainApproval(game, "NY", info.id).modifiers} format={(v) => signed(v)} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function StatePeopleSection({ id }: { id: string }) {
  const game = useGame();
  const people = populationApi.getStatePeople(game, id);
  if (!people) return <div className="muted">No data.</div>;
  const crime = populationApi.explainCrime(game, id);
  return (
    <div>
      <KV k="Mood (approval)" v={`${num(populationApi.getStateMood(game, id), 1)}%`} />
      <Explained label="Crime" value={pct(people.crime, 0)} modifiers={crime.modifiers} format={(v) => signed(v * 100)} tone={people.crime > 0.45 ? "bad" : ""} />
      {GROUPS.map((info) => {
        const g = people.groups[info.id];
        const why = populationApi.explainApproval(game, id, info.id);
        return (
          <Explained
            key={info.id}
            label={`${info.label} (${pct(g.share, 0)})`}
            value={`${num(g.approval, 0)}%${g.radicalism > 0.25 ? `, radical ${pct(g.radicalism, 0)}` : ""}`}
            modifiers={why.modifiers}
            format={(v) => signed(v)}
            tone={g.approval < 40 ? "bad" : g.approval > 60 ? "good" : ""}
          />
        );
      })}
    </div>
  );
}
