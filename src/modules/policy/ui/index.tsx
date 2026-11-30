// the laws of the land. in a democracy most changes go to congress as a bill;
// laws the president can set by executive order change right away.

import { useState } from "react";
import { isActive } from "../../../core";
import { LAWS, policyApi } from "../index";
import type { Law } from "../index";
import { regimeApi } from "../../regime";
import { PolicyBuilder } from "./PolicyBuilder";
import { Tabs } from "../../../ui/components";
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
      <Tabs tabs={[["laws", "The laws"], ["builder", "Write a new law"]]} value={tab} onChange={setTab} />
      {tab === "laws" ? <LawList /> : <PolicyBuilder />}
    </div>
  );
}

function LawList() {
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
          <h3>{label}</h3>
          {LAWS.filter((law) => law.category === category).map((law) => {
            const current = policyApi.getLevel(game, law.id);
            const expanded = open === law.id;
            return (
              <div key={law.id} className={`card ${expanded ? "selected" : ""}`}>
                <div className="row between" style={{ cursor: "pointer" }} onClick={() => setOpen(expanded ? null : law.id)}>
                  <span className="title">{law.name}</span>
                  <span className="accent">{current?.label}</span>
                </div>
                {expanded && (
                  <div style={{ marginTop: 6 }}>
                    <div className="small muted" style={{ marginBottom: 6 }}>{law.description}</div>
                    <div className="row small faint wrap" style={{ marginBottom: 6, gap: 10 }}>
                      {law.executiveOrder && <span className="tag">Executive order</span>}
                      {law.newDeal && <span className="tag">New Deal</span>}
                      <span>Controversy {Math.round(law.controversy * 100)}</span>
                      {law.courtRisk > 0 && <span>Court risk {Math.round(law.courtRisk * 100)}</span>}
                    </div>
                    {law.levels.map((level) => {
                      const isCurrent = level.id === current?.id;
                      const route = lawRouting.orderFor(game, law, level.id);
                      return (
                        <div key={level.id} className="row between" style={{ padding: "4px 0", borderTop: "1px solid var(--line)" }}>
                          <div style={{ flex: 1 }}>
                            <div className={isCurrent ? "accent" : ""}>{level.label}</div>
                            <div className="small muted">{level.description}</div>
                          </div>
                          {!isCurrent && (
                            <button
                              className="small"
                              onClick={() => {
                                dispatch(route.order);
                                if (route.order.type === "congress/draft_bill") {
                                  showToast("Bill drafted. See Congress.");
                                  setOpenPanel("congress");
                                }
                              }}
                            >
                              {route.label}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}
      {custom.length > 0 && (
        <>
          <h3>Custom policies</h3>
          {custom.map((p) => (
            <div key={p.id} className="card row between">
              <div>
                <div className="title">{p.name}</div>
                <div className="small muted">{p.summary}</div>
              </div>
              <button className="small danger" onClick={() => dispatch({ type: "policy/repeal_custom", policyId: p.id })}>Repeal</button>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
