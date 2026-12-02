// the alliances view: a list of every alliance on the left, one alliance's page on the right.
// ours gets the working page (what we ask, who keeps up, who to invite); the others are read only,
// with a way to ask in.

import { useState } from "react";
import type { GameState } from "../../../core";
import { useDispatch, useGame } from "../../../ui/components";
import { Bar3, Empty, H, TONE } from "../../../ui/kit";
import { diplomacyApi, type Alliance, type ComplianceRow, type JoinAnswer, type LeaderAction, type Level, type RequirementKind, type Requirements } from "../index";
import { AllianceTag, Choice, Confirm, Dot, FlagName, Spark, Step, Trend, nm, signed, whenText } from "./bits";

const A = diplomacyApi.alliance;
const REQ_NAME: Record<RequirementKind, string> = { army: "Army", dues: "Dues", troops: "Wars", embargo: "Rival" };
const pctText = (v: number) => `${Math.round(v * 100)}%`;
const weightWord = (s: number) => (s === 0 ? "Nothing asked" : s < 0.3 ? "Light" : s < 0.6 ? "Moderate" : "Heavy");

// what an alliance asks, as plain lines (for alliances we don't lead)
function asks(game: GameState, req: Requirements): string[] {
  const out: string[] = [];
  if (req.army) out.push(`Keep ${A.armyRate[req.army]}K soldiers for every $1B of economy.`);
  if (req.dues) out.push(`Pay ${A.duesRate[req.dues] * 100}% of the economy a year into the common fund.`);
  if (req.troops) out.push("Join the alliance's wars.");
  if (req.rival) out.push(`No trade or pacts with ${nm(game, req.rival)}.`);
  return out.length ? out : ["Nothing. Members only promise to defend each other."];
}

function Answer({ answer }: { answer: JoinAnswer }) {
  return (
    <div className="danswer">
      <b className={answer.accept ? "good" : "bad"}>{answer.accept ? "They would say yes." : "They would say no."}</b>
      {!answer.accept && <span> {answer.reason}</span>}
      {answer.factors.length > 0 && (
        <div className="dfactors">
          {answer.factors.map((f) => <span key={f.key} className={f.value >= 0 ? "good" : "bad"}>{signed(f.value)} {f.label}</span>)}
          <span className="sum">{answer.score} of {answer.need} needed</span>
        </div>
      )}
    </div>
  );
}

// ---------- founding ----------
function Found({ onPick }: { onPick: (id: string) => void }) {
  const game = useGame();
  const dispatch = useDispatch();
  const [name, setName] = useState("The American Pact");
  const [color, setColor] = useState<string>(A.colors[0]);
  const influence = diplomacyApi.getInfluence(game);
  const others = diplomacyApi.getAlliances(game);
  return (
    <div>
      <h3 className="dtitle">Found an alliance</h3>
      <p className="note2">An alliance is a promise: attack one member and you fight them all. You lead it, you set what members owe, and you decide who gets in.</p>
      <Step n={1} title="Name it">
        <input type="text" value={name} maxLength={32} onChange={(e) => setName(e.target.value)} aria-label="Alliance name" style={{ width: 260 }} />
      </Step>
      <Step n={2} title="Pick its color on the map">
        <div className="dswatches">
          {A.colors.map((c) => <button key={c} className="dswatch" aria-pressed={c === color} aria-label={`Color ${c}`} style={{ background: c }} onClick={() => setColor(c)} />)}
        </div>
      </Step>
      <Step n={3} title="Sign the charter">
        <Choice label="Found the alliance" cost={influence < A.costs.found ? `needs ${A.costs.found} influence, you have ${Math.round(influence)}` : `${A.costs.found} influence`} disabled={influence < A.costs.found || !name.trim()} onClick={() => dispatch({ type: "diplomacy/found_alliance", name, color })} />
        <p className="dfine">Isolationists will grumble: young voters cool on you a little for a year. Then invite countries from the alliance's page.</p>
      </Step>
      {others.length > 0 && (
        <>
          <H sub="you can ask to join instead">Or join one that exists</H>
          <div className="dbtnrow">{others.map((a) => <button key={a.id} className="pbtn" onClick={() => onPick(a.id)}><i className="dsq" style={{ background: a.color }} />{a.name}</button>)}</div>
        </>
      )}
    </div>
  );
}

// ---------- what we ask (the leader's editor) ----------
function Levels({ value, labels, onChange }: { value: number; labels: string[]; onChange: (v: Level) => void }) {
  return <div className="dseg">{labels.map((l, i) => <button key={l} aria-pressed={value === i} onClick={() => onChange(i as Level)}>{l}</button>)}</div>;
}

function Requirement({ title, line, children }: { title: string; line: string; children: React.ReactNode }) {
  return (
    <div className="dreq">
      <div><b>{title}</b><small>{line}</small></div>
      {children}
    </div>
  );
}

function Demands({ alliance }: { alliance: Alliance }) {
  const game = useGame();
  const dispatch = useDispatch();
  const req = alliance.requirements;
  const set = (requirements: Partial<Requirements>) => dispatch({ type: "diplomacy/set_requirements", requirements });
  const strict = diplomacyApi.getStrictness(game, alliance.id);
  const members = alliance.members.filter((m) => m !== alliance.leader);
  const yearly = members.reduce((t, m) => t + (diplomacyApi.getCountry(game, m)?.gdp ?? 0) * 1000 * A.duesRate[req.dues], 0);
  const rivals = diplomacyApi.getCountries(game).filter((c) => c.id !== "USA" && c.controller === c.id && !alliance.members.includes(c.id)).sort((a, b) => b.gdp - a.gdp);
  return (
    <>
      <H sub="changes take hold at the next monthly report">What we ask of members</H>
      <Requirement title="Keep an army" line={req.army ? `${A.armyRate[req.army]}K soldiers for every $1B of their economy.` : "No minimum."}>
        <Levels value={req.army} labels={A.levelNames} onChange={(army) => set({ army })} />
      </Requirement>
      <Requirement title="Pay dues" line={req.dues ? `${A.duesRate[req.dues] * 100}% of their economy a year, to our Treasury. About $${Math.round(yearly)}M a year if all pay.` : "No dues."}>
        <Levels value={req.dues} labels={["None", "0.5%", "1%", "2%"]} onChange={(dues) => set({ dues })} />
      </Requirement>
      <Requirement title="Fight our wars" line={req.troops ? "Members join when one is attacked, and when we go to war." : "Members defend each other when attacked. Nothing more."}>
        <Levels value={req.troops ? 1 : 0} labels={["Off", "On"]} onChange={(v) => set({ troops: v === 1 })} />
      </Requirement>
      <Requirement title="Shun a rival" line={req.rival ? `No trade or pacts with ${nm(game, req.rival)}.` : "Members may deal with anyone."}>
        <select aria-label="Rival" value={req.rival ?? ""} onChange={(e) => set({ rival: e.target.value || null })}>
          <option value="">No rival</option>
          {rivals.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </Requirement>
      <Bar3 label="Weight of demands" value={strict} text={weightWord(strict)} color={strict < 0.3 ? TONE.good : strict < 0.6 ? TONE.brass : TONE.bad} />
      <p className="dfine">Heavy demands make members less willing, cost you their goodwill, and make new countries harder to bring in.</p>
    </>
  );
}

// ---------- the compliance report ----------
const ACTIONS: LeaderAction[] = ["warn", "sanction", "expel"];

function Manage({ row }: { row: ComplianceRow }) {
  const game = useGame();
  const dispatch = useDispatch();
  const go = (action: LeaderAction) => dispatch({ type: "diplomacy/lead_member", action, country: row.id });
  return (
    <div className="dmanage">
      {ACTIONS.map((action) => {
        const info = A.leaderActions[action];
        const blocked = diplomacyApi.canLead(game, action, row.id);
        return (
          <div key={action} className="dmcard">
            <b>{info.label}</b>
            <p>{info.effect}</p>
            <p className="bad">{info.price}</p>
            {action === "expel"
              ? <Confirm label="Expel" cost={info.cost} sure={`Yes, expel ${row.name}`} warn={`${row.name} leaves the alliance and will not forgive it.${row.overall >= 0.6 ? " It has been keeping its word, so the other members will be shaken." : ""}`} onYes={() => go(action)} />
              : <Choice label={info.label} cost={blocked ?? info.cost} disabled={!!blocked} onClick={() => go(action)} />}
          </div>
        );
      })}
    </div>
  );
}

function Report({ alliance, lead, onCountry }: { alliance: Alliance; lead: boolean; onCountry?: (id: string) => void }) {
  const game = useGame();
  const [open, setOpen] = useState<string | null>(null);
  const rows = diplomacyApi.getCompliance(game, alliance.id);
  const kinds = A.kinds.filter((k) => rows[0]?.cells.find((c) => c.kind === k)?.active);
  if (!rows.length) return <Empty>{lead ? "No members yet. Invite a country below." : "The leader stands alone."}</Empty>;
  return (
    <div className="dreport" style={{ gridTemplateColumns: `minmax(150px,1.1fr) ${kinds.map(() => "minmax(150px,1.2fr)").join(" ")} 110px${lead ? " 96px" : ""}` }}>
      <div className="dr-h">Member</div>
      {kinds.map((k) => <div key={k} className="dr-h">{REQ_NAME[k]}</div>)}
      <div className="dr-h" title="How ready they are to do what is asked. Falls with heavy demands and low opinion.">Willing</div>
      {lead && <div className="dr-h" />}
      {rows.map((row) => (
        <div key={row.id} className="dr-row">
          <div className="dr-c">
            <FlagName game={game} id={row.id} onClick={onCountry ? () => onCountry(row.id) : undefined} />
            <small>
              {row.id === "USA" ? "That is us" : `Likes ${alliance.leader === "USA" ? "us" : nm(game, alliance.leader)} ${signed(diplomacyApi.getOpinionBetween(game, alliance.leader, row.id))}`}
              {row.strain >= 50 && <b className="bad"> · close to leaving</b>}
              {row.strain >= 20 && row.strain < 50 && <span className="warn"> · chafing</span>}
            </small>
          </div>
          {kinds.map((k) => {
            const cell = row.cells.find((c) => c.kind === k)!;
            return (
              <div key={k} className="dr-c">
                <div className="dr-line"><Dot score={cell.score} /><Spark values={cell.history} /><Trend trend={cell.trend} /></div>
                <small>{cell.why}</small>
              </div>
            );
          })}
          <div className="dr-c"><div className="dwill"><i style={{ width: pctText(row.willingness), background: row.willingness >= 0.6 ? TONE.good : row.willingness >= 0.4 ? TONE.brass : TONE.bad }} /></div><small>{pctText(row.willingness)}</small></div>
          {lead && <div className="dr-c"><button className="pbtn" aria-pressed={open === row.id} onClick={() => setOpen(open === row.id ? null : row.id)}>Manage</button></div>}
          {lead && open === row.id && <div className="dr-wide"><Manage row={row} /></div>}
        </div>
      ))}
      {kinds.length === 0 && <p className="dr-wide dfine">Nothing is asked of members, so there is nothing to report on.</p>}
    </div>
  );
}

// ---------- who to invite ----------
function Invite({ alliance, onCountry }: { alliance: Alliance; onCountry: (id: string) => void }) {
  const game = useGame();
  const dispatch = useDispatch();
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const list = diplomacyApi.getCountries(game)
    .filter((c) => c.id !== "USA" && c.controller === c.id && !alliance.members.includes(c.id) && c.government !== "colony")
    .map((c) => ({ c, answer: diplomacyApi.wouldJoin(game, alliance.id, c.id) }))
    .sort((a, b) => Number(b.answer.accept) - Number(a.answer.accept) || b.answer.score - a.answer.score || b.c.gdp - a.c.gdp);
  const shown = all ? list : list.slice(0, 8);
  return (
    <>
      <H sub={`${A.costs.invite} influence each. You see their answer before you ask.`}>Invite a country</H>
      <div className="dinvite">
        {shown.map(({ c, answer }) => {
          const blocked = diplomacyApi.canInvite(game, c.id);
          return (
            <div key={c.id} className="di-row">
              <FlagName game={game} id={c.id} onClick={() => onCountry(c.id)} />
              <button className="di-verdict" onClick={() => setOpen(open === c.id ? null : c.id)} title="Show the reasons">
                <b className={answer.accept ? "good" : "bad"}>{answer.accept ? "Would say yes" : "Would say no"}</b>
                {!answer.accept && <span> {answer.reason}</span>}
              </button>
              <Choice label="Invite" cost={blocked ?? `${A.costs.invite} influence`} disabled={!!blocked} onClick={() => dispatch({ type: "diplomacy/invite", country: c.id })} />
              {open === c.id && <div className="di-wide"><Answer answer={answer} /></div>}
            </div>
          );
        })}
      </div>
      {list.length > 8 && <button className="pbtn" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${list.length} countries`}</button>}
    </>
  );
}

function Wars({ alliance, lead }: { alliance: Alliance; lead: boolean }) {
  const game = useGame();
  const dispatch = useDispatch();
  const wars = diplomacyApi.getAllianceWars(game, alliance.id);
  if (!wars.length) return null;
  const influence = diplomacyApi.getInfluence(game);
  return (
    <>
      <H>The alliance at war</H>
      {wars.map((w) => {
        const inside = alliance.members.filter((m) => w.attackers.includes(m) || w.defenders.includes(m));
        const out = alliance.members.filter((m) => !inside.includes(m));
        const ours = w.attackers.includes("USA") || w.defenders.includes("USA");
        return (
          <div key={w.id} className="card2">
            <div className="lawc"><div><b>{w.name}</b><small>Fighting: {inside.map((m) => nm(game, m)).join(", ") || "nobody yet"}.{out.length ? ` Staying out: ${out.map((m) => nm(game, m)).join(", ")}.` : ""}</small></div></div>
            {lead && ours && out.length > 0 && (
              <div className="btns"><Choice label="Call the allies in" cost={influence < A.costs.call ? `needs ${A.costs.call} influence` : `${A.costs.call} influence. The unwilling may refuse, and resent being asked.`} disabled={influence < A.costs.call} onClick={() => dispatch({ type: "diplomacy/call_allies", warId: w.id })} /></div>
            )}
          </div>
        );
      })}
    </>
  );
}

function Log({ alliance }: { alliance: Alliance }) {
  const game = useGame();
  if (!alliance.log.length) return null;
  return (
    <>
      <H>Lately</H>
      <ul className="dlog">{[...alliance.log].reverse().slice(0, 8).map((l, i) => <li key={i}><span>{whenText(game, l.day)}</span>{l.text}</li>)}</ul>
    </>
  );
}

function Head({ alliance, onCountry }: { alliance: Alliance; onCountry: (id: string) => void }) {
  const game = useGame();
  const year = alliance.fund.reduce((t, v) => t + v, 0);
  return (
    <div className="dhead" style={{ borderLeftColor: alliance.color }}>
      <h3 className="dtitle">{alliance.name}</h3>
      <p className="note2">
        Led by <FlagName game={game} id={alliance.leader} onClick={alliance.leader === "USA" ? undefined : () => onCountry(alliance.leader)} />. {alliance.members.length} {alliance.members.length === 1 ? "member" : "members"}{alliance.founded > 0 ? `, founded ${whenText(game, alliance.founded)}` : ""}.
        {year > 0 && ` Dues collected over the last year: $${year}M.`}
      </p>
    </div>
  );
}

// ---------- our own alliance ----------
function Ours({ alliance, onCountry }: { alliance: Alliance; onCountry: (id: string) => void }) {
  const dispatch = useDispatch();
  return (
    <div>
      <Head alliance={alliance} onCountry={onCountry} />
      <Demands alliance={alliance} />
      <H sub="one bar a month, newest on the right">Who keeps their promises</H>
      <Report alliance={alliance} lead onCountry={onCountry} />
      <Invite alliance={alliance} onCountry={onCountry} />
      <Wars alliance={alliance} lead />
      <Log alliance={alliance} />
      <H>End it</H>
      <Confirm label="Leave and hand over the chair" sure="Yes, we are out" warn={alliance.members.length > 1 ? "The strongest member takes over. Every member remembers that we walked away, and trusts us less." : "With no other members, the alliance is dissolved."} onYes={() => dispatch({ type: "diplomacy/leave_alliance" })} />
    </div>
  );
}

// ---------- someone else's alliance ----------
function Theirs({ alliance, onCountry }: { alliance: Alliance; onCountry: (id: string) => void }) {
  const game = useGame();
  const dispatch = useDispatch();
  const mine = diplomacyApi.getAllianceOf(game, "USA");
  const member = alliance.members.includes("USA");
  const offer = diplomacyApi.getOffers(game).find((o) => o.allianceId === alliance.id);
  const leader = nm(game, alliance.leader);
  const power = diplomacyApi.getAlliancePower(game, alliance.id);
  const top = Math.max(...diplomacyApi.getAlliances(game).map((a) => diplomacyApi.getAlliancePower(game, a.id)), 1);
  const me = diplomacyApi.getCompliance(game, alliance.id).find((r) => r.id === "USA");
  return (
    <div>
      <Head alliance={alliance} onCountry={onCountry} />
      <Bar3 label="Strength in arms" value={power / top} text={pctText(power / top)} color={alliance.color} title="Soldiers, equipment and industry of every member, against the strongest alliance" />
      <H>What {leader} asks of members</H>
      <ul className="dasks">{asks(game, alliance.requirements).map((line) => <li key={line}>{line}</li>)}</ul>

      {member && me && (
        <>
          <H sub={me.warnedDay !== undefined && game.meta.day - me.warnedDay < 365 ? `${leader} warned us in ${whenText(game, me.warnedDay)}` : undefined}>How we are doing</H>
          {me.cells.filter((c) => c.active).length === 0 && <p className="dfine">Nothing is asked of us.</p>}
          {me.cells.filter((c) => c.active).map((cell) => (
            <div key={cell.kind} className="dmine"><Dot score={cell.score} /><b>{REQ_NAME[cell.kind]}</b><Spark values={cell.history} /><Trend trend={cell.trend} /><span>{cell.why}</span></div>
          ))}
          {alliance.requirements.dues > 0 && (
            <div className="dseg" style={{ marginTop: 8 }}>
              <button aria-pressed={diplomacyApi.getPayDues(game)} onClick={() => dispatch({ type: "diplomacy/pay_dues", on: true })}>Pay our dues</button>
              <button aria-pressed={!diplomacyApi.getPayDues(game)} onClick={() => dispatch({ type: "diplomacy/pay_dues", on: false })}>Stop paying</button>
            </div>
          )}
          <p className="dfine">Fall too far behind and {leader} warns us, then throws us out.</p>
        </>
      )}

      <H sub="one bar a month, newest on the right">Who keeps their promises</H>
      <Report alliance={alliance} lead={false} onCountry={onCountry} />
      <Wars alliance={alliance} lead={false} />
      <Log alliance={alliance} />

      {offer && !member && (
        <>
          <H sub={`open until ${whenText(game, offer.day + 180)}`}>{leader} has asked us to join</H>
          <div className="btns">
            <Choice label="Accept" cost="Young voters cool on you for a year" disabled={!!mine} onClick={() => dispatch({ type: "diplomacy/answer_offer", allianceId: alliance.id, accept: true })} />
            <Choice label="Decline" cost="No hard feelings" onClick={() => dispatch({ type: "diplomacy/answer_offer", allianceId: alliance.id, accept: false })} />
          </div>
        </>
      )}
      {!member && !offer && (
        <>
          <H>Join them</H>
          {mine ? <p className="dfine">We are in {mine.name}. Leave it first.</p> : (
            <>
              <Step n={1} title="Their answer today"><Answer answer={diplomacyApi.wouldJoin(game, alliance.id, "USA")} /></Step>
              <Step n={2} title="What it costs">
                <p className="dfine">We take on what {leader} asks, and their wars become ours. Young voters cool on you for a year.</p>
              </Step>
              <Step n={3} title="Ask">
                {(() => { const blocked = diplomacyApi.canAskJoin(game, alliance.id); const yes = diplomacyApi.wouldJoin(game, alliance.id, "USA").accept; return <Choice label="Ask to join" cost={blocked ?? (yes ? "Free" : "They will refuse")} disabled={!!blocked || !yes} onClick={() => dispatch({ type: "diplomacy/ask_join", allianceId: alliance.id })} />; })()}
              </Step>
            </>
          )}
        </>
      )}
      {member && (
        <>
          <H>Leave</H>
          <Confirm label="Leave the alliance" sure="Yes, we are out" warn="Every member remembers that we walked away, and trusts us less." onYes={() => dispatch({ type: "diplomacy/leave_alliance" })} />
        </>
      )}
    </div>
  );
}

// ---------- the view: the list and the page ----------
export function AlliancesView({ pick, onPick, onCountry }: { pick: string | null; onPick: (id: string | null) => void; onCountry: (id: string) => void }) {
  const game = useGame();
  const alliances = diplomacyApi.getAlliances(game);
  const mine = diplomacyApi.getAllianceOf(game, "USA");
  // "new" is the founding page; once we have an alliance there is nothing to found, so it's ours
  const shown = alliances.find((a) => a.id === pick) ?? (pick === "new" && !mine ? undefined : mine);
  const offers = diplomacyApi.getOffers(game);
  return (
    <div className="dsplit">
      <nav className="dside" aria-label="Alliances">
        <button aria-pressed={!shown || shown === mine} onClick={() => onPick(mine ? mine.id : "new")}>
          <i className="dsq" style={{ background: mine?.color ?? "transparent", borderStyle: mine ? "solid" : "dashed" }} />
          <span><b>{mine ? mine.name : "Found an alliance"}</b><small>{mine ? (mine.leader === "USA" ? "Yours. You lead it." : "We are a member.") : "We stand alone."}</small></span>
        </button>
        {alliances.filter((a) => a !== mine).map((a) => (
          <button key={a.id} aria-pressed={shown === a} onClick={() => onPick(a.id)}>
            <i className="dsq" style={{ background: a.color }} />
            <span><b>{a.name}</b><small>{nm(game, a.leader)} and {a.members.length - 1} {a.members.length === 2 ? "other" : "others"}{offers.some((o) => o.allianceId === a.id) ? " · asked us in" : ""}</small></span>
          </button>
        ))}
        <p className="dfine">Press 7 on the map to color the world by alliance.</p>
      </nav>
      <div className="dpage">
        {!shown ? <Found onPick={onPick} /> : shown.leader === "USA" ? <Ours alliance={shown} onCountry={onCountry} /> : <Theirs alliance={shown} onCountry={onCountry} />}
      </div>
    </div>
  );
}

export { AllianceTag };
