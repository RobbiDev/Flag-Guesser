// the war department: forces, production, bases, armies, fronts and peace

import { useState } from "react";
import { militaryApi, type Demand, type Stance, type UnitType } from "../index";
import { diplomacyApi } from "../../diplomacy";
import { territoryApi } from "../../territory";
import { useDispatch, useGame } from "../../../ui/components";
import { ArcGauge, Bar3, BigStat, Card2, Empty, H, Stamp, Tabs, TONE, Tile } from "../../../ui/kit";
import { useGameStore } from "../../../ui/store";
import { money, pct } from "../../../ui/format";

export function MilitaryPanel() {
  const game = useGame();
  // a beaten enemy waiting on our terms opens straight to the peace conference
  const [tab, setTab] = useState<"forces" | "armies" | "bases" | "war">(() => (diplomacyApi.getWarsOf(game, "USA").some((w) => w.capitulated) ? "war" : "forces"));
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
  const setMapMode = useGameStore((s) => s.setMapMode);
  const units = militaryApi.getUnits(game);
  const queue = militaryApi.getQueue(game);
  const men = militaryApi.getMenUnderArms(game);
  const cap = militaryApi.getManpowerCap(game);
  const bases = militaryApi.getBases(game).filter((b) => b.open);
  const byDomain = (d: string) => units.filter((u) => militaryApi.units[u.type].domain === d);
  const readiness = (d: string) => { const list = byDomain(d); return list.length ? list.reduce((t, u) => t + u.strength, 0) / list.length : 0; };
  const count = (t: UnitType) => units.filter((u) => u.type === t).length;
  return (
    <div>
      <BigStat
        gauge={<ArcGauge value={militaryApi.getReadiness(game)} label="READINESS" />}
        rows={[
          ["Army", `${Math.round(byDomain("land").reduce((t, u) => t + militaryApi.units[u.type].men, 0) / 1000)}K soldiers`],
          ["Navy", `${count("battleships")} battleships, ${count("carriers")} carriers`],
          ["Air Corps", `${byDomain("air").length} groups`],
          ["Bases", `${bases.filter((b) => b.kind === "army").length} army, ${bases.filter((b) => b.kind === "air").length} air, ${bases.filter((b) => b.kind === "naval").length} naval`],
        ]}
      />
      <H sub="average strength of the units">Readiness</H>
      <Bar3 label="Army" value={readiness("land")} text={pct(readiness("land"), 0)} color={TONE.bad} />
      <Bar3 label="Navy" value={readiness("sea")} text={pct(readiness("sea"), 0)} color={TONE.blue} />
      <Bar3 label="Air Corps" value={readiness("air")} text={pct(readiness("air"), 0)} color={TONE.brass} />
      <Bar3 label="Manpower" value={men / cap} text={`${Math.round(men / 1000)}K of ${Math.round(cap / 1000)}K`} color={TONE.ink} />
      <div className="split" style={{ marginTop: 8 }}>
        <Tile label="Upkeep a year" value={money(militaryApi.getUpkeep(game))} />
        <Tile label="Factory output" value={`${militaryApi.getProductionPerDay(game).toFixed(2)}/day`} />
        <Tile label="War weariness" value={pct(militaryApi.getWarWeariness(game), 0)} />
        <Tile label="Casualties" value={Math.round(militaryApi.getCasualties(game)).toLocaleString("en-US")} />
      </div>
      <div className="acts" style={{ gridTemplateColumns: "1fr" }}>
        <button className="act" onClick={() => setMapMode("military")}>Show every base on the map<small>the Army map mode, key 8</small></button>
      </div>
      <H sub="click to build one more">Order of battle</H>
      {militaryApi.unitTypes.map((type) => {
        const list = units.filter((u) => u.type === type);
        const info = militaryApi.units[type];
        const avg = list.length ? list.reduce((t, u) => t + u.strength, 0) / list.length : 0;
        return (
          <Card2 key={type}>
            <div className="lawc">
              <div><b>{info.label}</b><small>{list.length} in service{list.length ? `, ${pct(avg, 0)} strength` : ""}. {money(info.cost)}, about {info.days} days.</small></div>
              <button className="pbtn" onClick={() => dispatch({ type: "military/queue_unit", unitType: type as UnitType })}>Build</button>
            </div>
          </Card2>
        );
      })}
      <H sub={`${queue.length} in the factories`}>Being built</H>
      {queue.length === 0 && <Empty>Nothing being built.</Empty>}
      {queue.map((q) => (
        <div key={q.id} className="row">
          <div style={{ flex: 1 }}><Bar3 label={militaryApi.units[q.type].label} value={q.progress} text={pct(q.progress, 0)} color={TONE.brass} /></div>
          <button className="pbtn" onClick={() => dispatch({ type: "military/cancel_queue", itemId: q.id })}>Cancel</button>
        </div>
      ))}
      <H>Recent</H>
      {militaryApi.getLog(game).slice(-6).reverse().map((l, i) => <p key={i} className="log">{l.text}</p>)}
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
      <div className="btns">
        <button className="pbtn" onClick={() => dispatch({ type: "military/create_army" })}>New army</button>
        <button className="pbtn" onClick={() => dispatch({ type: "military/promote_general" })}>Promote a new general</button>
      </div>
      {armies.map((army) => {
        const strength = militaryApi.armyStrength(game, army.id);
        const front = militaryApi.getFronts(game).find((f) => f.armyId === army.id);
        return (
          <Card2 key={army.id}>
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
          </Card2>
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
        <Bar3 label="Provinces taken" value={front.depth ? front.province / front.depth : 0} text={`${front.province} of ${front.depth}`} color={TONE.good} />
        <Bar3 label="Next province" value={front.progress / 100} text={`${Math.round(front.progress)}%`} color={TONE.brass} />
        <Bar3 label="Supply" value={info?.supply ?? 0} text={pct(info?.supply ?? 0, 0)} color={(info?.supply ?? 1) < 0.5 ? TONE.bad : TONE.blue} />
        <Bar3 label="Enemy facing us" value={Math.min(1, (info?.garrison ?? 0) / 20)} text={`${(info?.garrison ?? 0).toFixed(1)} div`} color={TONE.bad} />
        {front.lastBattle && <div className="row2"><Stamp tone={front.lastBattle.won ? "blue" : "red"}>{front.lastBattle.won ? "Won" : "Lost"}</Stamp><span className="mini">Last fight: {front.lastBattle.ours} vs {front.lastBattle.theirs}</span></div>}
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
        <Card2 key={base.id}>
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
        </Card2>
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
  const wars = diplomacyApi.getWarsOf(game, "USA");
  if (!wars.length) return <p className="empty">We are at peace. You can declare war on a country from its page on the map, but voters won't like an unprovoked war.</p>;
  return (
    <div>
      {wars.map((war) => {
        const score = militaryApi.ourScore(game, war.id);
        const enemies = war.attackers.includes("USA") ? war.defenders : war.attackers;
        return (
          <Card2 key={war.id}>
            <div className="lawc"><div><b>{war.name}</b></div><Stamp>{war.capitulated ? "Surrendered" : score > 0 ? "Winning" : "Losing"}</Stamp></div>
            {war.capitulated && <p className="pt-surrender">{enemies.map((e) => diplomacyApi.getCountryName(game, e)).join(", ")} surrendered. Their army has laid down its arms; the war is over once you sign. Pick what we take.</p>}
            <div className="small muted">Against {enemies.map((e) => diplomacyApi.getCountryName(game, e)).join(", ")}</div>
            <Bar3 label="War score" value={(score + 100) / 200} text={score.toFixed(0)} color={score > 0 ? TONE.good : TONE.bad} />
            {enemies.map((enemy) => (
              <Bar3 key={enemy} label={`Seas vs ${diplomacyApi.getCountryName(game, enemy)}`} value={militaryApi.getNavalSuperiority(game, enemy)} text={pct(militaryApi.getNavalSuperiority(game, enemy), 0)} color={TONE.blue} />
            ))}
            <PeaceTable warId={war.id} score={score} enemy={war.attackers.includes("USA") ? war.target : war.attackers[0]} />
          </Card2>
        );
      })}
    </div>
  );
}

// the peace conference (like hoi4): tick what to take, each costs war score; sign when it adds up.
// nothing ticked is a white peace: everything goes back
function PeaceTable({ warId, score, enemy }: { warId: string; score: number; enemy: string }) {
  const game = useGame();
  const dispatch = useDispatch();
  const [picked, setPicked] = useState<Demand[]>([]);
  const name = diplomacyApi.getCountryName(game, enemy);
  const cost = militaryApi.demandsCost(picked);
  const annexing = picked.includes("annex");
  const needs = picked.length ? cost : -25;
  const toggle = (d: Demand) => setPicked((now) => (now.includes(d) ? now.filter((x) => x !== d) : d === "annex" ? ["annex"] : [...now.filter((x) => x !== "annex"), d]));
  return (
    <div className="peace-table">
      <h4>Peace conference: what we take from {name}</h4>
      <div className="pt-list">
        {(Object.entries(militaryApi.demands) as Array<[Demand, { label: string; cost: number; hint: string }]>).map(([d, info]) => (
          <label key={d} className={`pt-row ${picked.includes(d) ? "on" : ""} ${annexing && d !== "annex" ? "off" : ""}`} title={info.hint}>
            <input type="checkbox" checked={picked.includes(d)} onChange={() => toggle(d)} />
            <span><b>{info.label}</b><small>{info.hint}</small></span>
            <em>{info.cost}</em>
          </label>
        ))}
      </div>
      <div className="pt-foot">
        <span className={score >= needs ? "ok" : "short"}>{picked.length ? `Costs ${cost} of our ${Math.max(0, Math.round(score))} war score` : score >= 0 ? "Nothing asked: a white peace, everything goes back" : `A white peace needs a war score of -25 (we're at ${Math.round(score)})`}</span>
        <button className="small" disabled={score < needs} onClick={() => { dispatch({ type: "military/peace", warId, demands: picked }); setPicked([]); }}>
          {picked.length ? "Sign the treaty" : "Make peace"}
        </button>
      </div>
    </div>
  );
}

export { armyMode } from "./mapModes";
export { militaryAlerts } from "./alerts";
