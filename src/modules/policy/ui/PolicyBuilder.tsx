// write any law from parts and see what it would do before you send it

import { useState } from "react";
import { buildPolicy, GROUP_IDS, PRESETS, SUBJECTS, type BuilderInput } from "../index";
import { regimeApi } from "../../regime";
import { territoryApi } from "../../territory";
import { useDispatch, useGame } from "../../../ui/components";
import { useGameStore } from "../../../ui/store";
import { signed } from "../../../ui/format";

const TARGET_LABEL: Record<string, string> = {
  approval: "Approval", radicalism: "Radicalism", crime: "Crime", unemployment: "Unemployment", capacity: "Output",
  revenue: "Revenue", spending: "Spending", world_opinion: "World opinion",
};

function valueText(target: string, value: number): string {
  if (["unemployment", "crime", "radicalism", "capacity"].includes(target)) return `${signed(value * 100)} pts`;
  if (target === "spending" || target === "revenue") return `${value} million a year`;
  return signed(value);
}

export function PolicyBuilder() {
  const game = useGame();
  const dispatch = useDispatch();
  const showToast = useGameStore((s) => s.showToast);
  const [input, setInput] = useState<BuilderInput>(PRESETS[0].input);
  const built = buildPolicy(input);
  const decree = regimeApi.canDecree(game);
  const set = (patch: Partial<BuilderInput>) => setInput({ ...input, ...patch });
  return (
    <div>
      <h4>Presets</h4>
      <div className="row wrap" style={{ gap: 4 }}>
        {PRESETS.map((p) => <button key={p.id} className="small" onClick={() => setInput(p.input)}>{p.label}</button>)}
      </div>
      <h4>Or build it</h4>
      <div className="grid2">
        <label className="small muted">Action
          <select value={input.action} onChange={(e) => set({ action: e.target.value as BuilderInput["action"] })} style={{ width: "100%" }}>
            <option value="ban">Ban</option><option value="limit">Limit</option><option value="require">Require</option><option value="tax">Tax</option><option value="subsidize">Subsidize</option>
          </select>
        </label>
        <label className="small muted">Subject
          <select value={input.subject} onChange={(e) => set({ subject: e.target.value })} style={{ width: "100%" }}>
            {SUBJECTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
        <label className="small muted">Who it applies to
          <select value={input.target} onChange={(e) => set({ target: e.target.value as BuilderInput["target"] })} style={{ width: "100%" }}>
            <option value="everyone">Everyone</option><option value="group">One group</option><option value="state">One state</option>
          </select>
        </label>
        {input.target === "group" && (
          <label className="small muted">Group
            <select value={input.group ?? "youth"} onChange={(e) => set({ group: e.target.value as BuilderInput["group"] })} style={{ width: "100%" }}>
              {GROUP_IDS.map((g) => <option key={g} value={g}>{g.replace(/_/g, " ")}</option>)}
            </select>
          </label>
        )}
        {input.target === "state" && (
          <label className="small muted">State
            <select value={input.stateId ?? "NY"} onChange={(e) => set({ stateId: e.target.value })} style={{ width: "100%" }}>
              {territoryApi.getStates(game).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
        )}
        <label className="small muted">Enforcement
          <select value={input.enforcement} onChange={(e) => set({ enforcement: e.target.value as BuilderInput["enforcement"] })} style={{ width: "100%" }}>
            <option value="lax">Lax</option><option value="standard">Standard</option><option value="strict">Strict</option>
          </select>
        </label>
        <label className="small muted">Name
          <input value={input.name ?? ""} placeholder={built?.name} onChange={(e) => set({ name: e.target.value })} style={{ width: "100%" }} />
        </label>
      </div>
      {built && (
        <div className="card" style={{ marginTop: 8 }}>
          <div className="title">{built.name}</div>
          <div className="small muted">{built.summary}</div>
          <h4>What it would do</h4>
          {built.effects.map((e, i) => (
            <div key={i} className="kv small">
              <span className="k">{TARGET_LABEL[e.target] ?? e.target}{e.group ? `: ${e.group.replace(/_/g, " ")}` : ""}{e.good ? `: ${e.good.replace(/_/g, " ")}` : ""}{e.stateId ? ` (${e.stateId})` : ""}</span>
              <span>{valueText(e.target, e.value)}</span>
            </div>
          ))}
          <div className="small faint" style={{ marginTop: 4 }}>Controversy {Math.round(built.controversy * 100)}. Court risk {Math.round(built.courtRisk * 100)}.</div>
          <button
            className="primary"
            style={{ marginTop: 8 }}
            onClick={() => {
              dispatch(decree ? { type: "regime/decree_policy", input } : { type: "policy/propose_custom", input });
              showToast(decree ? "Decreed." : "Sent to Congress.");
            }}
          >
            {decree ? "Decree it" : "Send it to Congress"}
          </button>
        </div>
      )}
    </div>
  );
}
