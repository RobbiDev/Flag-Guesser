// the white house: the cabinet as portrait cards with loyalty and skill pips, the vice president,
// political capital and pardons. and the nation view behind the flag.

import { useState } from "react";
import { executiveApi, VISIT_COOLDOWN, VISIT_COST } from "../index";
import { departmentsApi } from "../../departments";
import { populationApi } from "../../population";
import { economyApi } from "../../economy";
import { electionsApi } from "../../elections";
import { policyApi } from "../../policy";
import { regimeApi } from "../../regime";
import { territoryApi } from "../../territory";
import { clockApi } from "../../clock";
import { daysFromCivil, type GameState } from "../../../core";
import { useDispatch, useGame } from "../../../ui/components";
import { useGameStore } from "../../../ui/store";
import { Bar3, Card2, Chips, H, Icon, Person, Pips, PanelHead, Portrait, Stack, Stamp, TONE, UsFlag, type IconName } from "../../../ui/kit";
import type { CardSource, TopStat } from "../../../ui/contrib";
import { reasonsFrom, signed as signedText } from "../../../ui/statkit";
import { WhyChips } from "../../population/ui";
import { pct } from "../../../ui/format";

export function CabinetPanel() {
  const game = useGame();
  const dispatch = useDispatch();
  const [open, setOpen] = useState<string | null>(null);
  const vp = executiveApi.getVicePresident(game);
  const capital = executiveApi.explainCapital(game);
  const pardons = executiveApi.getPardonRequests(game);
  const depts = departmentsApi.getDepartments(game);
  return (
    <div>
      <div className="grid2">
        {depts.map((dept) => {
          const info = departmentsApi.infoById[dept.id];
          const name = dept.vacant ? "Vacant" : dept.secretary.name;
          return (
            <div key={dept.id} className="sec fold" onClick={() => setOpen(open === dept.id ? null : dept.id)} style={open === dept.id ? { boxShadow: "inset 0 0 0 2px #2a231a" } : undefined}>
              <Portrait name={name} />
              <div>
                <b>{name}</b>
                <small>{info.name}</small>
                {dept.vacant ? <div style={{ marginTop: 6 }}><Stamp>Vacant</Stamp></div> : (
                  <>
                    <small style={{ marginTop: 4 }}>Loyalty</small>
                    <Pips value={Math.round(dept.secretary.loyalty * 5)} />
                    <small style={{ marginTop: 3 }}>Skill</small>
                    <Pips value={Math.round(dept.secretary.skill / 2)} />
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {open && <DepartmentDetail id={open} />}
      {vp && (
        <>
          <H>Vice President</H>
          <Person name={vp.name} lines={`Age ${vp.age}. Presides over the Senate and breaks ties.`} />
        </>
      )}
      <H sub={`${Math.round(executiveApi.getCapital(game))} now, +${capital.value.toFixed(1)} a month`}>Political capital</H>
      <WhyChips modifiers={capital.modifiers} scale={1} />
      {pardons.length > 0 && <H sub={`${pardons.length} waiting`}>Pardon requests</H>}
      {pardons.map((p) => (
        <Card2 key={p.id}>
          <p className="note2" style={{ marginTop: 0 }}>{p.text}</p>
          <div className="btns">
            <button className="pbtn" onClick={() => dispatch({ type: "executive/pardon", requestId: p.id })}>Pardon</button>
            <button className="pbtn" onClick={() => dispatch({ type: "executive/deny_pardon", requestId: p.id })}>Deny</button>
          </div>
        </Card2>
      ))}
      <H>Briefings</H>
      {departmentsApi.getBriefings(game).slice(-5).reverse().map((b, i) => <p key={i} className="log">{b.text}</p>)}
    </div>
  );
}

function DepartmentDetail({ id }: { id: string }) {
  const game = useGame();
  const dispatch = useDispatch();
  const dept = departmentsApi.getDepartment(game, id)!;
  const info = departmentsApi.infoById[id];
  const eff = departmentsApi.explainEfficiency(game, id);
  const toggle = (priorityId: string) => {
    const has = dept.priorities.includes(priorityId);
    const next = has ? dept.priorities.filter((p) => p !== priorityId) : [...dept.priorities, priorityId].slice(-3);
    if (next.length) dispatch({ type: "departments/set_priorities", deptId: id, priorities: next });
  };
  return (
    <Card2>
      <div className="lawc">
        <div><b>{info.name}</b><small>{dept.vacant ? "No secretary." : `${info.title}, age ${dept.secretary.age}. Ambition ${pct(dept.secretary.ambition, 0)}.${dept.secretary.traits.length ? ` ${dept.secretary.traits.join(", ")}.` : ""}`}</small></div>
        {!dept.vacant && <button className="pbtn danger" onClick={() => dispatch({ type: "departments/fire", deptId: id })}>Ask to resign</button>}
      </div>
      <Bar3 label="Efficiency" value={eff.value} text={pct(eff.value, 0)} color={eff.value < 0.4 ? TONE.bad : eff.value > 0.7 ? TONE.good : TONE.blue} />
      <Bar3 label="Morale" value={dept.morale} text={pct(dept.morale, 0)} color={TONE.ink} />
      <Bar3 label="Corruption" value={dept.corruption} text={pct(dept.corruption, 0)} color={TONE.bad} />
      <Chips effects={eff.modifiers.filter((m) => Math.abs(m.value) > 0.005).map((m) => ({ icon: "stability", good: m.value > 0, text: `${m.label} ${m.value > 0 ? "+" : ""}${Math.round(m.value * 100)}` }))} />
      <H sub="pick up to 3">Priorities</H>
      <div className="row2">
        {info.priorities.map((p) => <button key={p.id} className={`pbtn ${dept.priorities.includes(p.id) ? "on" : ""}`} onClick={() => toggle(p.id)}>{p.label}</button>)}
      </div>
      {dept.vacant && (
        <>
          <H sub={dept.pendingConfirmation ? "waiting on the Senate" : "the Senate must confirm"}>Candidates</H>
          {dept.candidates.map((c) => (
            <div key={c.id} className="member">
              <Portrait name={c.name} />
              <div><b>{c.name}</b><small>Age {c.age}, skill {c.skill}, {c.ideology < -0.2 ? "liberal" : c.ideology > 0.2 ? "conservative" : "moderate"}</small></div>
              <button className="pbtn" disabled={!!dept.pendingConfirmation} onClick={() => dispatch({ type: "departments/nominate", deptId: id, candidateId: c.id })}>Nominate</button>
            </div>
          ))}
        </>
      )}
    </Card2>
  );
}

// ---------- the nation view (the flag) ----------
interface Spirit {
  icon: IconName;
  title: string;
  text: string;
}
function spirits(game: GameState): Spirit[] {
  const out: Spirit[] = [];
  const u = economyApi.getNationalUnemployment(game);
  if (economyApi.getSlump(game) > 0.01 || u > 0.1) out.push({ icon: "slump", title: "The Great Depression", text: `Unemployment ${(u * 100).toFixed(1)}%. Factories run at half speed.` });
  if (policyApi.getLevelIndex(game, "public_works") >= 2) out.push({ icon: "newdeal", title: "The New Deal", text: "Public works put people back to work, but the Court is wary." });
  if (policyApi.getLevelIndex(game, "neutrality") >= 1) out.push({ icon: "shield", title: "Isolationism", text: "The Neutrality Act. Declaring war is very hard." });
  if (clockApi.getDate(game).year < 1940) out.push({ icon: "wind", title: "The Dust Bowl", text: "Plains farms lose output each month the drought holds." });
  if (regimeApi.getType(game) !== "democracy") out.push({ icon: "eagle", title: regimeApi.getType(game) === "emergency rule" ? "Emergency rule" : "Dictatorship", text: "The republic bends. People and the world are watching." });
  return out.slice(0, 4);
}

export function NationView() {
  const game = useGame();
  const setOpenPanel = useGameStore((s) => s.setOpenPanel);
  const president = executiveApi.getPresident(game);
  const next = electionsApi.getNextElection(game);
  const days = next ? daysFromCivil(next.date) - daysFromCivil(clockApi.getDate(game)) : null;
  const party = executiveApi.getParty(game);
  // party popularity: the forecast's popular vote, if the election were today
  let mine = 0, total = 0;
  for (const s of territoryApi.getStates(game)) {
    if (s.kind === "territory") continue;
    mine += electionsApi.forecast(game, s.id) * s.population;
    total += s.population;
  }
  const share = total ? mine / total : 0.5;
  const dem = party === "D" ? share : 1 - share;
  const approval = populationApi.getApproval(game);
  const stability = populationApi.getStability(game);
  const u = economyApi.getNationalUnemployment(game);
  const type = regimeApi.getType(game);
  return (
    <>
      <PanelHead stamp="Nation file" title="United States of America" onClose={() => setOpenPanel(null)} />
      <UsFlag className="bigflag" />
      <p className="gov">
        {type === "democracy" ? "Constitutional republic" : type === "emergency rule" ? "Republic under emergency rule" : "Dictatorship"}. Ruling party: {party === "D" ? "Democratic" : "Republican"}.
        {days !== null && days > 0 ? ` Next election in ${days} days.` : ""}
      </p>
      {president && (
        <div className="leader">
          <Portrait name={president.name} />
          <div>
            <b>{president.name}</b>
            <small>President since {president.firstTermYear === 1933 ? "March 1933" : president.firstTermYear}. Trait: {president.traits.length ? president.traits.join(", ") : "steady hand"}.</small>
          </div>
        </div>
      )}
      <H sub="if the election were today">Party popularity</H>
      <Stack className="pop" parts={[{ value: dem, color: "#2f4f7a", label: `Dem ${Math.round(dem * 100)}%` }, { value: 1 - dem - 0.07, color: "#a3352a", label: `Rep ${Math.round((1 - dem - 0.07) * 100)}%` }, { value: 0.07, color: "#6b5f4a" }]} />
      <H sub="what shapes the country right now">National spirit</H>
      <div className="spirits">
        {spirits(game).map((s) => (
          <div key={s.title} className="spirit">
            <div className="ic"><Icon name={s.icon} /></div>
            <div><b>{s.title}</b><small>{s.text}</small></div>
          </div>
        ))}
      </div>
      <H>At a glance</H>
      <Bar3 label="Approval" value={approval / 100} text={`${Math.round(approval)}%`} />
      <Bar3 label="Stability" value={stability / 100} text={`${Math.round(stability)}%`} />
      <Bar3 label="Unemployment" value={u / 0.3} text={pct(u)} />
      <div className="quick">
        <button className="act" onClick={() => setOpenPanel("cabinet")}>Cabinet</button>
        <button className="act" onClick={() => setOpenPanel("congress")}>Congress</button>
        <button className="act" onClick={() => setOpenPanel("court")}>Court</button>
      </div>
      <div className="acts" style={{ gridTemplateColumns: "1fr" }}>
        <button className="act" onClick={() => setOpenPanel("game")}>Save, load and quit<small>or press Esc with nothing open</small></button>
      </div>
    </>
  );
}

// the president's own button on a state's field card
export const executiveCard: CardSource = {
  kind: "state",
  actions: (game, id) => {
    if (!executiveApi.isActive(game)) return [];
    const last = executiveApi.lastVisit(game, id);
    const wait = last === undefined ? 0 : VISIT_COOLDOWN - (game.meta.day - last);
    return [{
      id: "visit",
      label: "Presidential visit",
      hint: wait > 0 ? `again in ${wait} days` : `-${VISIT_COST} capital, approval up`,
      disabled: wait > 0 || !executiveApi.canAfford(game, VISIT_COST),
      order: { type: "executive/visit", stateId: id },
      orderText: `The President will visit ${territoryApi.getStateName(game, id)}`,
    }];
  },
};

export function executiveStats(game: GameState): TopStat[] {
  if (!executiveApi.isActive(game)) return [];
  const c = executiveApi.getCapital(game);
  return [{
    id: "capital", label: "Political capital", hint: "Clout you spend on bills and orders", icon: "dome", value: Math.round(c).toString(), num: c, higherIsBetter: true, panel: "cabinet", delta: (d) => signedText(d, 0),
    detail: (g) => {
      const monthly = executiveApi.explainCapital(g);
      const recent = executiveApi.getCapitalLog(g).filter((e) => e.label !== "Monthly political capital").slice(-3).reverse();
      return {
        about: `Political capital is what you spend to push bills, appoint people and give orders. You earn ${monthly.value.toFixed(1)} on the first of every month.`,
        reasonsTitle: "Earned each month",
        reasons: [
          ...reasonsFrom(monthly.modifiers, (v) => `${signedText(v)} a month`, { min: 0.1, limit: 5 }),
          ...recent.map((e) => ({ label: e.label, text: signedText(e.value, 0), good: e.value > 0 })),
        ],
        foot: "Click for the cabinet",
      };
    },
  }];
}
