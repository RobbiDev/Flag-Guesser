// the laws of the land. in a democracy most changes go to congress as a bill;
// laws the president can set by executive order change right away.

import { useState } from "react";
import { isActive } from "../../../core";
import { LAWS, policyApi } from "../index";
import type { Law } from "../index";
import { regimeApi } from "../../regime";
import { PolicyBuilder } from "./PolicyBuilder";
import { Card2, H, Stamp, Tabs, Want } from "../../../ui/kit";
import { useDispatch, useGame } from "../../../ui/components";
import { useGameStore } from "../../../ui/store";

const CATEGORIES: Array<[Law["category"], string]> = [
  ["economy", "Economy"],
  ["labor", "Labor"],
  ["social", "Social"],
  ["security", "Security"],
  ["foreign", "Foreign"],
  ["rights", "Rights"],
];

// other modules can say "this law change needs a bill" (congress) or "you can just decree it" (regime)
export const lawRouting = {
  // returns the order to send, or null if the change isn't allowed
  orderFor: (game: Parameters<typeof policyApi.getLevelId>[0], law: Law, level: string): { order: { type: string; [k: string]: unknown }; label: string } => {
    if (regimeApi.canDecree(game)) return { order: { type: "regime/decree_law", lawId: law.id, level }, label: "Decree" };
    if (law.executiveOrder || !isActive(game, "congress")) {
      return { order: { type: "policy/set_law", lawId: law.id, level, how: "executive order" }, label: "Sign order" };
    }
    return { order: { type: "congress/draft_bill", lawId: law.id, level }, label: "Draft bill" };
  },
};

export function LawsPanel() {
  const [tab, setTab] = useState<"laws" | "builder">("laws");
  return (
    <div>
      <Tabs tabs={[["laws", "Laws in force"], ["builder", "Write a new law"]]} value={tab} onChange={setTab} />
      {tab === "laws" ? <LawList onWrite={() => setTab("builder")} /> : <PolicyBuilder />}
    </div>
  );
}

function LawList({ onWrite }: { onWrite: () => void }) {
  const game = useGame();
  const dispatch = useDispatch();
  const setOpenPanel = useGameStore((s) => s.setOpenPanel);
  const showToast = useGameStore((s) => s.showToast);
  const [open, setOpen] = useState<string | null>(null);
  const custom = policyApi.getCustomPolicies(game).filter((p) => p.active);

  return (
    <div>
      {CATEGORIES.map(([category, label]) => (
        <div key={category}>
          <H>{label}</H>
          {LAWS.filter((law) => law.category === category).map((law) => {
            const current = policyApi.getLevel(game, law.id);
            const index = policyApi.getLevelIndex(game, law.id);
            const expanded = open === law.id;
            const inForce = index > 0;
            return (
              <Card2 key={law.id}>
                <div className="lawc fold" onClick={() => setOpen(expanded ? null : law.id)}>
                  <div>
                    <b>{law.name}</b>
                    <small>{current?.label}. {current?.description}</small>
                  </div>
                  <Stamp tone={inForce ? "blue" : "black"}>{inForce ? "In force" : "Not passed"}</Stamp>
                </div>
                {expanded && (
                  <div>
                    <p className="note2">{law.description}</p>
                    <div className="row2">
                      {law.executiveOrder && <Want>Executive order</Want>}
                      {law.newDeal && <Want>New Deal</Want>}
                      <Want>Controversy {Math.round(law.controversy * 100)}</Want>
                      {law.courtRisk > 0 && <Want>Court risk {Math.round(law.courtRisk * 100)}</Want>}
                    </div>
                    <div className="acts" style={{ gridTemplateColumns: "1fr" }}>
                      {law.levels.map((level) => {
                        const isCurrent = level.id === current?.id;
                        const route = lawRouting.orderFor(game, law, level.id);
                        return (
                          <button
                            key={level.id}
                            className="act"
                            disabled={isCurrent}
                            onClick={() => {
                              dispatch(route.order as never);
                              if (route.order.type === "congress/draft_bill") {
                                showToast("Bill drafted. See Congress.");
                                setOpenPanel("congress");
                              }
                            }}
                          >
                            {level.label}{isCurrent ? " (now)" : `: ${route.label}`}
                            <small>{level.description}</small>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </Card2>
            );
          })}
        </div>
      ))}
      {custom.length > 0 && <H>Your own laws</H>}
      {custom.map((p) => (
        <Card2 key={p.id}>
          <div className="lawc">
            <div><b>{p.name}</b><small>{p.summary}</small></div>
            <Stamp tone="blue">In force</Stamp>
          </div>
          <div className="btns"><button className="pbtn danger" onClick={() => dispatch({ type: "policy/repeal_custom", policyId: p.id })}>Repeal</button></div>
        </Card2>
      ))}
      <div className="acts" style={{ gridTemplateColumns: "1fr" }}>
        <button className="act" onClick={onWrite}>Write a new law<small>the policy builder, any law you can think of</small></button>
      </div>
    </div>
  );
}
