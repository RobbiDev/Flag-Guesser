// the war department: forces, production, bases, armies, fronts and peace

import { useState } from "react";
import { militaryApi, type PeaceTerm, type Stance, type UnitType } from "../index";
import { diplomacyApi } from "../../diplomacy";
import { territoryApi } from "../../territory";
import { Bar, KV, Tabs, useDispatch, useGame } from "../../../ui/components";
import { money, pct } from "../../../ui/format";

export function MilitaryPanel() {
  const [tab, setTab] = useState<"forces" | "armies" | "bases" | "war">("forces");
  const game = useGame();
  const atWar = diplomacyApi.getWarsOf(game, "USA").length > 0;
  return (
    <div>
      <Tabs tabs={[["forces", "Forces"], ["armies", "Armies"], ["bases", "Bases"], ["war", atWar ? "War (!)" : "War"]]} value={tab} onChange={setTab} />
      {tab === "forces" && <Forces />}
      {tab === "armies" && <Armies />}
      {tab === "bases" && <Bases />}
      {tab === "war" && <Wars />}
    </div>
  );
}

function Forces() {
  const game = useGame();
  const dispatch = useDispatch();
  const units = militaryApi.getUnits(game);
  const queue = militaryApi.getQueue(game);
  const men = militaryApi.getMenUnderArms(game);
  const cap = militaryApi.getManpowerCap(game);
  return (
    <div>
      <KV k="Men under arms" v={`${Math.round(men / 1000)}K of ${Math.round(cap / 1000)}K allowed`} />
      <Bar value={men / cap} />
      <KV k="Readiness" v={pct(militaryApi.getReadiness(game), 0)} />
      <KV k="Upkeep (yearly)" v={money(militaryApi.getUpkeep(game))} />
      <KV k="Factory output" v={`${militaryApi.getProductionPerDay(game).toFixed(2)} points a day`} />
      <KV k="War weariness" v={pct(militaryApi.getWarWeariness(game), 0)} tone={militaryApi.getWarWeariness(game) > 0.3 ? "bad" : ""} />
      <KV k="Casualties" v={Math.round(militaryApi.getCasualties(game)).toLocaleString("en-US")} />
      <h3>Order of battle</h3>
      <table className="data">
        <thead><tr><th>Type</th><th className="num">Units</th><th className="num">Strength</th><th></th></tr></thead>
        <tbody>
          {militaryApi.unitTypes.map((type) => {
            const list = units.filter((u) => u.type === type);
            const info = militaryApi.units[type];
            const avg = list.length ? list.reduce((s, u) => s + u.strength, 0) / list.length : 0;
            return (
              <tr key={type}>
                <td>{info.label}</td>
                <td className="num">{list.length}</td>
                <td className="num">{list.length ? pct(avg, 0) : "--"}</td>
                <td className="num"><button className="small" onClick={() => dispatch({ type: "military/queue_unit", unitType: type as UnitType })} title={`${money(info.cost)}, about ${info.days} days`}>Build</button></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <h3>Production queue</h3>
      {queue.length === 0 && <div className="muted small">Nothing being built.</div>}
      {queue.map((q) => (
        <div key={q.id} className="row between small" style={{ padding: "2px 0" }}>
          <span style={{ width: 150 }}>{militaryApi.units[q.type].label}</span>
          <span style={{ flex: 1, margin: "0 8px" }}><Bar value={q.progress} /></span>
          <button className="small ghost" onClick={() => dispatch({ type: "military/cancel_queue", itemId: q.id })}>Cancel</button>
        </div>
      ))}
      <h3>Recent</h3>
      {militaryApi.getLog(game).slice(-6).reverse().map((l, i) => <div key={i} className="small muted">{l.text}</div>)}
    </div>
  );
}

function Armies() {
  const game = useGame();
  const dispatch = useDispatch();
  const [open, setOpen] = useState<string | null>(null);
  const armies = militaryApi.getArmies(game);
  const units = militaryApi.getUnits(game);
  const free = units.filter((u) => !u.armyId && militaryApi.units[u.type].domain !== "sea");
  const generals = militaryApi.getGenerals(game);
  return (
    <div>
      <div className="row">
        <button className="small" onClick={() => dispatch({ type: "military/create_army" })}>New army</button>
        <button className="small ghost" onClick={() => dispatch({ type: "military/promote_general" })}>Promote a new general</button>
      </div>
      {armies.map((army) => {
        const strength = militaryApi.armyStrength(game, army.id);
        const front = militaryApi.getFronts(game).find((f) => f.armyId === army.id);
        return (
          <div key={army.id} className={`card ${open === army.id ? "selected" : ""}`}>
            <div className="row between" style={{ cursor: "pointer" }} onClick={() => setOpen(open === army.id ? null : army.id)}>
              <span className="title">{army.name}</span>
              <span className="small muted">{army.unitIds.length} units{front ? `, fighting ${diplomacyApi.getCountryName(game, front.enemy)}` : ""}</span>
            </div>
            <div className="small muted">Attack {strength.attack.toFixed(1)}, defense {strength.defense.toFixed(1)}, air {strength.air.toFixed(1)}. General: {strength.general?.name ?? "none"}</div>
            {open === army.id && (
              <div style={{ marginTop: 6 }}>
                <h4>General</h4>
                <select value={army.generalId ?? ""} onChange={(e) => dispatch({ type: "military/set_general", armyId: army.id, generalId: e.target.value || null })}>
                  <option value="">None</option>
                  {generals.map((g) => <option key={g.id} value={g.id}>{g.name} (skill {g.skill}, {g.traits.join(", ")})</option>)}
                </select>
                <h4>Units</h4>
                {army.unitIds.map((id) => {
                  const u = units.find((x) => x.id === id);
                  return u ? (
                    <div key={id} className="row between small">
                      <span>{u.name} <span className="faint">{pct(u.strength, 0)}</span></span>
                      <button className="small ghost" onClick={() => dispatch({ type: "military/assign_unit", unitId: id, armyId: null })}>Detach</button>
                    </div>
                  ) : null;
                })}
                <h4>Attach</h4>
                <div className="row wrap" style={{ gap: 4 }}>
                  {free.slice(0, 24).map((u) => (
                    <button key={u.id} className="small" onClick={() => dispatch({ type: "military/assign_unit", unitId: u.id, armyId: army.id })}>{u.name}</button>
                  ))}
                </div>
                <FrontControls armyId={army.id} />
                <button className="small danger" style={{ marginTop: 8 }} onClick={() => dispatch({ type: "military/disband_army", armyId: army.id })}>Disband</button>
              </div>
            )}
          </div>
        );
      })}
      {armies.length === 0 && <div className="muted small" style={{ marginTop: 8 }}>No field armies. Create one, attach units and give it a general.</div>}
    </div>
  );
}

function FrontControls({ armyId }: { armyId: string }) {
  const game = useGame();
  const dispatch = useDispatch();
  const wars = diplomacyApi.getWarsOf(game, "USA");
  const front = militaryApi.getFronts(game).find((f) => f.armyId === armyId);
  const [stance, setStance] = useState<Stance>("push");
  if (front) {
    const info = militaryApi.frontInfo(game, front.id);
    return (
      <div>
        <h4>Front: {diplomacyApi.getCountryName(game, front.enemy)}</h4>
        {game.meta.day < front.arriveDay ? <div className="small warn">Moving into position, {front.arriveDay - game.meta.day} days out.</div> : null}
        <KV k="Provinces taken" v={`${front.province} of ${front.depth}`} />
        <Bar value={front.progress / 100} />
        <KV k="Supply" v={pct(info?.supply ?? 0, 0)} tone={(info?.supply ?? 1) < 0.5 ? "bad" : ""} />
        <KV k="Enemy facing us" v={`${(info?.garrison ?? 0).toFixed(1)} divisions`} />
        {front.lastBattle && <KV k="Last fight" v={`${front.lastBattle.ours} vs ${front.lastBattle.theirs}`} tone={front.lastBattle.won ? "good" : "bad"} />}
        <div className="row wrap" style={{ marginTop: 4, gap: 4 }}>
          {(Object.keys(militaryApi.stances) as Stance[]).map((s) => (
            <button key={s} className={`small ${front.stance === s ? "primary" : ""}`} onClick={() => dispatch({ type: "military/set_stance", frontId: front.id, stance: s })}>{militaryApi.stances[s].label}</button>
          ))}
          <button className="small ghost" onClick={() => dispatch({ type: "military/close_front", frontId: front.id })}>Pull back</button>
        </div>
      </div>
    );
  }
  if (!wars.length) return <div className="small faint" style={{ marginTop: 6 }}>We're at peace. Fronts open when there's a war.</div>;
  return (
    <div>
      <h4>Send to a front</h4>
      <select value={stance} onChange={(e) => setStance(e.target.value as Stance)}>
        {(Object.keys(militaryApi.stances) as Stance[]).map((s) => <option key={s} value={s}>{militaryApi.stances[s].label}</option>)}
      </select>
      <div className="row wrap" style={{ gap: 4, marginTop: 4 }}>
        {wars.flatMap((war) => (war.attackers.includes("USA") ? war.defenders : war.attackers).map((enemy) => (
          <button key={`${war.id}:${enemy}`} className="small" onClick={() => dispatch({ type: "military/open_front", armyId, warId: war.id, enemy, stance })}>
            {diplomacyApi.getCountryName(game, enemy)} border
          </button>
        )))}
      </div>
    </div>
  );
}

function Bases() {
  const game = useGame();
  const dispatch = useDispatch();
  const [kind, setKind] = useState<"army" | "air" | "naval" | "training">("army");
  const [stateId, setStateId] = useState("TX");
  const units = militaryApi.getUnits(game);
  return (
    <div>
      {militaryApi.getBases(game).map((base) => (
        <div key={base.id} className="card">
          <div className="row between">
            <span className="title">{base.name}</span>
            <span className={base.open ? "muted small" : "bad small"}>{base.open ? `${base.kind}, ${territoryApi.getStateName(game, base.stateId)}` : "CLOSED"}</span>
          </div>
          <div className="small muted">
            Commander {base.commander.name}. {units.filter((u) => u.baseId === base.id).length} of {base.capacity} slots. Readiness {pct(base.readiness, 0)}. {base.upgrades.length ? `Has ${base.upgrades.join(", ")}.` : ""}
          </div>
          <div className="row wrap" style={{ gap: 4, marginTop: 4 }}>
            {base.open ? (
              <>
                {Object.entries(militaryApi.upgrades).filter(([id]) => !base.upgrades.includes(id)).map(([id, u]) => (
                  <button key={id} className="small" onClick={() => dispatch({ type: "military/upgrade_base", baseId: base.id, upgrade: id })}>{u.label} ${u.cost}M</button>
                ))}
                <button className="small danger" title="Saves money. The state's senators and voters will be furious." onClick={() => dispatch({ type: "military/close_base", baseId: base.id })}>Close</button>
              </>
            ) : (
              <button className="small" onClick={() => dispatch({ type: "military/reopen_base", baseId: base.id })}>Reopen ($10M)</button>
            )}
          </div>
        </div>
      ))}
      <h3>Build a base ($25M)</h3>
      <div className="row">
        <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
          <option value="army">Army post</option>
          <option value="air">Air field</option>
          <option value="naval">Naval station</option>
          <option value="training">Training center</option>
        </select>
        <select value={stateId} onChange={(e) => setStateId(e.target.value)}>
          {territoryApi.getStates(game).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <button className="small" onClick={() => dispatch({ type: "military/build_base", kind, stateId })}>Build</button>
      </div>
      <div className="faint small">A base brings jobs, and its senators will remember who put it there.</div>
    </div>
  );
}

function Wars() {
  const game = useGame();
  const dispatch = useDispatch();
  const wars = diplomacyApi.getWarsOf(game, "USA");
  if (!wars.length) return <div className="muted">We are at peace. You can declare war on a country from its page on the map, but voters won't like an unprovoked war.</div>;
  return (
    <div>
      {wars.map((war) => {
        const score = militaryApi.ourScore(game, war.id);
        const enemies = war.attackers.includes("USA") ? war.defenders : war.attackers;
        return (
          <div key={war.id} className="card">
            <div className="title">{war.name}</div>
            <div className="small muted">Against {enemies.map((e) => diplomacyApi.getCountryName(game, e)).join(", ")}</div>
            <KV k="War score" v={score.toFixed(0)} tone={score > 0 ? "good" : "bad"} />
            <Bar value={(score + 100) / 200} tone={score > 0 ? "good" : "bad"} />
            {enemies.map((enemy) => (
              <div key={enemy} className="small muted">Naval control against {diplomacyApi.getCountryName(game, enemy)}: {pct(militaryApi.getNavalSuperiority(game, enemy), 0)}</div>
            ))}
            <h4>Peace terms</h4>
            <div className="row wrap" style={{ gap: 4 }}>
              {(Object.entries(militaryApi.peaceTerms) as Array<[PeaceTerm, { label: string; needs: number }]>).map(([term, info]) => (
                <button key={term} className="small" disabled={score < info.needs} title={`Needs a war score of ${info.needs}`} onClick={() => dispatch({ type: "military/peace", warId: war.id, term })}>
                  {info.label} ({info.needs})
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
