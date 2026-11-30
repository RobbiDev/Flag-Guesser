// congress: seats, bills in flight, the whip count and vote trading

import { useState } from "react";
import { congressApi, type Bill, type Chamber, type TradeKind } from "../index";
import { executiveApi } from "../../executive";
import { territoryApi } from "../../territory";
import { useDispatch, useGame } from "../../../ui/components";
import { Card2, Empty, H, Legend, Pips, Portrait, SeatChart, Stack, Stamp, Tabs } from "../../../ui/kit";

const LIVE = ["committee", "house", "senate", "desk", "override"];
const STATUS_LABEL: Record<string, string> = {
  committee: "In committee", house: "House floor", senate: "Senate", desk: "On your desk", signed: "Law",
  vetoed: "Vetoed", override: "Override vote", dead: "Dead",
};

const PARTY_COLOR: Record<string, string> = { D: "#2f4f7a", R: "#a3352a", P: "#6b5f4a", FL: "#8a7a52" };
const PARTY_NAME: Record<string, string> = { D: "Democrats", R: "Republicans", P: "Progressives", FL: "Farmer-Labor" };

export function CongressPanel() {
  const game = useGame();
  const [tab, setTab] = useState<"floor" | "bills" | "special" | "members">("floor");
  const bills = congressApi.getBills(game);
  const live = bills.filter((b) => LIVE.includes(b.status));
  const done = bills.filter((b) => !LIVE.includes(b.status)).slice(-10).reverse();
  const [openBill, setOpenBill] = useState<string | null>(live[0]?.id ?? null);
  const floor = live.find((b) => b.status === "desk") ?? live.find((b) => b.status === "senate" || b.status === "house" || b.status === "override") ?? live[0];
  return (
    <div>
      <SeatChartFor chamber="senate" />
      <SeatChartFor chamber="house" />
      <Legend items={(["D", "R", "P", "FL"] as const).filter((p) => congressApi.getSeatCounts(game, "house")[p] + congressApi.getSeatCounts(game, "senate")[p] > 0).map((p) => [PARTY_COLOR[p], PARTY_NAME[p]])} />
      <Tabs tabs={[["floor", "On the floor"], ["bills", `Bills (${live.length})`], ["special", "Propose"], ["members", "Leaders"]]} value={tab} onChange={setTab} />
      {tab === "floor" && (floor ? <FloorBill bill={floor} /> : <Empty>No bills in Congress. Change a law from Laws, or propose one.</Empty>)}
      {tab === "bills" && (
        <div>
          {live.length === 0 && <Empty>No bills in Congress. Draft one from the Laws panel or Propose.</Empty>}
          {live.map((bill) => <BillCard key={bill.id} bill={bill} open={openBill === bill.id} onToggle={() => setOpenBill(openBill === bill.id ? null : bill.id)} />)}
          {done.length > 0 && <H>Recent</H>}
          {done.map((bill) => (
            <Card2 key={bill.id}>
              <div className="lawc"><div><b>{bill.title}</b><small>{bill.log[bill.log.length - 1]}</small></div><Stamp tone={bill.status === "signed" ? "blue" : "red"}>{STATUS_LABEL[bill.status]}</Stamp></div>
            </Card2>
          ))}
          <Confirmations />
        </div>
      )}
      {tab === "special" && <SpecialBills />}
      {tab === "members" && <Leaders />}
    </div>
  );
}

function SeatChartFor({ chamber }: { chamber: Chamber }) {
  const game = useGame();
  const counts = congressApi.getSeatCounts(game, chamber);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const order = ["D", "P", "FL", "R"].filter((p) => counts[p]);
  return (
    <>
      <H sub={order.map((p) => `${counts[p]} ${p}`).join(", ")}>{chamber === "house" ? "House" : "Senate"}</H>
      <SeatChart seats={order.map((p) => [counts[p], PARTY_COLOR[p]] as [number, string])} total={total} />
    </>
  );
}

// the bill everyone is talking about: the whip count as a bar, and what you can do about it
function FloorBill({ bill }: { bill: Bill }) {
  const game = useGame();
  const dispatch = useDispatch();
  const chamber: Chamber = bill.status === "senate" ? "senate" : "house";
  const count = congressApi.whipCount(game, bill, chamber);
  const need = Math.floor(count.total / 2) + 1;
  return (
    <Card2>
      <div className="lawc">
        <div><b>{bill.title}</b><small>{bill.sponsor === "president" ? "Your bill" : "Written by Congress"}. {STATUS_LABEL[bill.status]}.</small></div>
        <Stamp tone={bill.status === "desk" ? "red" : "blue"}>{bill.status === "desk" ? "Your desk" : "Vote"}</Stamp>
      </div>
      {bill.status !== "desk" && (
        <>
          <Stack parts={[
            { value: count.yes, color: "#2f5a2c", label: `${count.yes} yes` },
            { value: count.undecided, color: "#8a7a52", label: `${count.undecided}` },
            { value: count.no, color: "#7a2a20", label: `${count.no} no` },
          ]} />
          <small className="mini">{need} needed in the {chamber === "house" ? "House" : "Senate"}. {count.undecided} undecided.</small>
        </>
      )}
      <div className="acts">
        {bill.status === "desk" ? (
          <>
            <button className="act" onClick={() => dispatch({ type: "congress/sign", billId: bill.id })}>Sign it<small>it becomes law</small></button>
            <button className="act" onClick={() => dispatch({ type: "congress/veto", billId: bill.id })}>Veto<small>two thirds can override</small></button>
          </>
        ) : (
          <>
            <button className="act" onClick={() => document.getElementById(`whip-${bill.id}`)?.scrollIntoView({ behavior: "smooth" })}>Work the undecided<small>trade favors, below</small></button>
            {bill.sponsor === "president" && ["committee", "house", "senate"].includes(bill.status) && <button className="act" onClick={() => dispatch({ type: "congress/withdraw", billId: bill.id })}>Withdraw it<small>save your capital</small></button>}
          </>
        )}
      </div>
      {bill.status !== "desk" && <div id={`whip-${bill.id}`}><WhipCount bill={bill} chamber={chamber} /></div>}
    </Card2>
  );
}

function BillCard({ bill, open, onToggle }: { bill: Bill; open: boolean; onToggle: () => void }) {
  const dispatch = useDispatch();
  const chamber: Chamber = bill.status === "senate" ? "senate" : "house";
  return (
    <Card2>
      <div className="lawc fold" onClick={onToggle}>
        <div><b>{bill.title}</b><small>{bill.sponsor === "president" ? "Your bill" : "Written by Congress"}</small></div>
        <Stamp tone={bill.status === "desk" ? "red" : "blue"}>{STATUS_LABEL[bill.status]}</Stamp>
      </div>
      {bill.status === "desk" && (
        <div className="row" style={{ marginTop: 6 }}>
          <button className="primary" onClick={() => dispatch({ type: "congress/sign", billId: bill.id })}>Sign it</button>
          <button className="danger" onClick={() => dispatch({ type: "congress/veto", billId: bill.id })}>Veto</button>
        </div>
      )}
      {open && (
        <div style={{ marginTop: 8 }}>
          {bill.status !== "desk" && <WhipCount bill={bill} chamber={chamber} />}
          {bill.status !== "desk" && bill.status !== "override" && <Riders bill={bill} />}
          <h4>History</h4>
          {bill.log.map((line, i) => <p key={i} className="log">{line}</p>)}
          {["committee", "senate"].includes(bill.status) && !bill.dischargeUsed && bill.log.some((l) => l.includes("committee") && (l.includes("bottled") || l.includes("holding"))) && (
            <button className="small" style={{ marginTop: 6 }} onClick={() => dispatch({ type: "congress/discharge", billId: bill.id })}>Discharge petition (12 capital)</button>
          )}
          {bill.sponsor === "president" && ["committee", "house", "senate"].includes(bill.status) && (
            <button className="small ghost" style={{ marginTop: 6, marginLeft: 6 }} onClick={() => dispatch({ type: "congress/withdraw", billId: bill.id })}>Withdraw</button>
          )}
        </div>
      )}
    </Card2>
  );
}

function WhipCount({ bill, chamber }: { bill: Bill; chamber: Chamber }) {
  const game = useGame();
  const dispatch = useDispatch();
  const [view, setView] = useState<Chamber>(chamber);
  const [openMember, setOpenMember] = useState<string | null>(null);
  const count = congressApi.whipCount(game, bill, view);
  const need = Math.floor(count.total / 2) + 1;
  const color = { yes: "#2f5a2c", no: "#7a2a20", undecided: "#8a7a52" };
  const swing = count.members
    .filter((m) => m.position !== "yes")
    .sort((a, b) => b.support - a.support)
    .slice(0, 18);
  return (
    <div>
      <div className="row between">
        <h4>Whip count</h4>
        <div className="row">
          <button className={`small ${view === "house" ? "primary" : ""}`} onClick={() => setView("house")}>House</button>
          <button className={`small ${view === "senate" ? "primary" : ""}`} onClick={() => setView("senate")}>Senate</button>
        </div>
      </div>
      <div className="row small" style={{ gap: 14, marginBottom: 4 }}>
        <span className="good">Yes {count.yes}</span>
        <span className="warn">Undecided {count.undecided}</span>
        <span className="bad">No {count.no}</span>
        <span className="muted">Need {need}{view === "senate" ? " (64 to break a filibuster)" : ""}</span>
      </div>
      <div className="whipgrid">
        {[...count.members].sort((a, b) => b.support - a.support).map((m) => <i key={m.id} style={{ background: color[m.position] }} />)}
      </div>
      <h4>Persuadable</h4>
      {swing.map((entry) => {
        const member = congressApi.getMember(game, entry.id)!;
        const traded = bill.trades[member.id] ?? [];
        const breakdown = openMember === member.id ? congressApi.memberSupport(game, member.id, bill) : null;
        return (
          <div key={member.id}>
            <div className="member fold" onClick={() => setOpenMember(openMember === member.id ? null : member.id)}>
              <Portrait name={member.name} />
              <div><b><span className={`party ${member.party}`}>{member.party}</span>{member.name}</b><small>{territoryApi.getStateName(game, member.stateId)}{member.role ? `, ${member.role}` : ""}</small></div>
              <span className="score" style={{ fontSize: 18 }}>{Math.round(entry.support * 100)}<i className={entry.position === "undecided" ? "" : "down"}>{entry.position}</i></span>
            </div>
            {breakdown && (
              <div className="small" style={{ paddingLeft: 8 }}>
                {breakdown.parts.filter((p) => Math.abs(p.value) > 0.005).map((p, i) => (
                  <div key={i} className="kv"><span className="k">{p.label}</span><span>{p.value > 0 ? "+" : ""}{Math.round(p.value * 100)}</span></div>
                ))}
              </div>
            )}
            <div className="row wrap" style={{ gap: 4, marginTop: 2 }}>
              {(Object.keys(congressApi.tradeInfo) as TradeKind[]).map((trade) => {
                const info = congressApi.tradeInfo[trade];
                return (
                  <button
                    key={trade}
                    className="small"
                    title={info.describe}
                    disabled={traded.includes(trade) || executiveApi.getCapital(game) < info.capital}
                    onClick={() => dispatch({ type: "congress/offer_trade", billId: bill.id, memberId: member.id, trade })}
                  >
                    {info.label} {info.capital ? `${info.capital}PC` : `$${info.money}M`}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Riders({ bill }: { bill: Bill }) {
  const game = useGame();
  const dispatch = useDispatch();
  const [stateId, setStateId] = useState("PA");
  return (
    <div>
      <h4>Riders</h4>
      {bill.riders.map((r) => <div key={r.stateId} className="small muted">${r.amount}M for {territoryApi.getStateName(game, r.stateId)}</div>)}
      <div className="row" style={{ marginTop: 4 }}>
        <select value={stateId} onChange={(e) => setStateId(e.target.value)}>
          {territoryApi.getStates(game).filter((s) => s.kind === "state").map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <button className="small" onClick={() => dispatch({ type: "congress/add_rider", billId: bill.id, stateId })}>Add ${congressApi.riderCost}M of spending</button>
      </div>
      <div className="faint small">Every member from that state likes the bill more. The money is spent when it's signed.</div>
    </div>
  );
}

function SpecialBills() {
  const game = useGame();
  const dispatch = useDispatch();
  return (
    <div>
      <p className="note2">Law changes are drafted from the Laws panel. These are one-off bills.</p>
      {congressApi.specialBills.map((special) => (
        <Card2 key={special.id}>
          <div className="lawc">
            <div><b>{special.name}</b><small>{special.description}</small></div>
            <button className="pbtn" disabled={executiveApi.getCapital(game) < special.capitalCost} onClick={() => dispatch({ type: "congress/draft_special", specialId: special.id })}>
              Send it<small>{special.capitalCost} capital</small>
            </button>
          </div>
        </Card2>
      ))}
    </div>
  );
}

function Leaders() {
  const game = useGame();
  const leaders = congressApi.getMembers(game).filter((m) => m.role || m.real);
  return (
    <div>
      {leaders.map((m) => (
        <div key={m.id} className="member">
          <Portrait name={m.name} />
          <div><b><span className={`party ${m.party}`}>{m.party}</span>{m.name}</b><small>{m.role ?? (m.chamber === "senate" ? "Senator" : "Representative")}, {m.stateId}</small></div>
          <div style={{ width: 90 }}><small className="mini">Loyalty</small><Pips value={Math.round(m.loyalty * 5)} /></div>
        </div>
      ))}
    </div>
  );
}

function Confirmations() {
  const game = useGame();
  const list = congressApi.getConfirmations(game);
  if (!list.length) return null;
  return (
    <>
      <H>Senate confirmations</H>
      {list.map((c) => (
        <div key={c.id} className="member">
          <Portrait name={c.name} />
          <div><b>{c.name}</b><small>{c.title}</small></div>
          <Stamp tone="black">Day {c.voteDay}</Stamp>
        </div>
      ))}
    </>
  );
}

export function StateDelegationSection({ id }: { id: string }) {
  const game = useGame();
  const members = congressApi.getMembers(game).filter((m) => m.stateId === id);
  const senators = members.filter((m) => m.chamber === "senate");
  const house = members.filter((m) => m.chamber === "house");
  const counts = house.reduce<Record<string, number>>((acc, m) => ({ ...acc, [m.party]: (acc[m.party] ?? 0) + 1 }), {});
  return (
    <div>
      <h2>In Congress</h2>
      <p className="lede">{senators.length} senators and {house.length} representatives.</p>
      {senators.map((m) => (
        <div key={m.id} className="member">
          <Portrait name={m.name} />
          <div><b><span className={`party ${m.party}`}>{m.party}</span>Sen. {m.name}</b><small>{m.role ?? "Senator"}</small></div>
          <div style={{ width: 90 }}><small className="mini">Loyalty</small><Pips value={Math.round(m.loyalty * 5)} /></div>
        </div>
      ))}
      <H sub={`${house.length} seats`}>House delegation</H>
      <SeatChart seats={["D", "P", "FL", "R"].filter((p) => counts[p]).map((p) => [counts[p], PARTY_COLOR[p]] as [number, string])} total={house.length} />
    </div>
  );
}

// the bill on your desk shows as a badge on the congress button
export function congressBadge(game: Parameters<typeof congressApi.getBillsOnDesk>[0]) {
  return congressApi.getBillsOnDesk(game).length;
}
