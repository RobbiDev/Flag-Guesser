// congress: seats, bills in flight, the whip count and vote trading

import { useState } from "react";
import { congressApi, type Bill, type Chamber, type TradeKind } from "../index";
import { executiveApi } from "../../executive";
import { territoryApi } from "../../territory";
import { KV, Tabs, useDispatch, useGame } from "../../../ui/components";

const LIVE = ["committee", "house", "senate", "desk", "override"];
const STATUS_LABEL: Record<string, string> = {
  committee: "In committee", house: "House floor", senate: "Senate", desk: "On your desk", signed: "Law",
  vetoed: "Vetoed", override: "Override vote", dead: "Dead",
};

export function CongressPanel() {
  const game = useGame();
  const [tab, setTab] = useState<"bills" | "members" | "special">("bills");
  const bills = congressApi.getBills(game);
  const live = bills.filter((b) => LIVE.includes(b.status));
  const done = bills.filter((b) => !LIVE.includes(b.status)).slice(-10).reverse();
  const [openBill, setOpenBill] = useState<string | null>(live[0]?.id ?? null);
  return (
    <div>
      <SeatBar chamber="house" />
      <SeatBar chamber="senate" />
      <KV k="Political capital" v={executiveApi.getCapital(game).toFixed(0)} />
      <Tabs tabs={[["bills", `Bills (${live.length})`], ["special", "Propose"], ["members", "Leaders"]]} value={tab} onChange={setTab} />
      {tab === "bills" && (
        <div>
          {live.length === 0 && <div className="muted">No bills in Congress. Draft one from the Laws panel or Propose.</div>}
          {live.map((bill) => <BillCard key={bill.id} bill={bill} open={openBill === bill.id} onToggle={() => setOpenBill(openBill === bill.id ? null : bill.id)} />)}
          {done.length > 0 && <h3>Recent</h3>}
          {done.map((bill) => (
            <div key={bill.id} className="card small">
              <div className="row between"><span>{bill.title}</span><span className={bill.status === "signed" ? "good" : "bad"}>{STATUS_LABEL[bill.status]}</span></div>
              <div className="faint">{bill.log[bill.log.length - 1]}</div>
            </div>
          ))}
          <Confirmations />
        </div>
      )}
      {tab === "special" && <SpecialBills />}
      {tab === "members" && <Leaders />}
    </div>
  );
}

function SeatBar({ chamber }: { chamber: Chamber }) {
  const game = useGame();
  const counts = congressApi.getSeatCounts(game, chamber);
  const total = Object.values(counts).reduce((a, b) => a + b, 0) || 1;
  const colors: Record<string, string> = { D: "var(--blue)", R: "var(--red)", P: "#8a6fb3", FL: "#4f9a7a" };
  return (
    <div style={{ marginBottom: 8 }}>
      <div className="row between small">
        <span className="muted">{chamber === "house" ? "House" : "Senate"} ({congressApi.getCongressNumber(game)}th Congress)</span>
        <span>{Object.entries(counts).filter(([, n]) => n).map(([p, n]) => `${p} ${n}`).join("  ")}</span>
      </div>
      <div style={{ display: "flex", height: 8 }}>
        {Object.entries(counts).map(([party, n]) => <div key={party} style={{ width: `${(n / total) * 100}%`, background: colors[party] }} />)}
      </div>
    </div>
  );
}

function BillCard({ bill, open, onToggle }: { bill: Bill; open: boolean; onToggle: () => void }) {
  const dispatch = useDispatch();
  const chamber: Chamber = bill.status === "senate" ? "senate" : "house";
  return (
    <div className={`card ${open ? "selected" : ""}`}>
      <div className="row between" style={{ cursor: "pointer" }} onClick={onToggle}>
        <span className="title">{bill.title}</span>
        <span className={bill.status === "desk" ? "accent" : "muted"}>{STATUS_LABEL[bill.status]}</span>
      </div>
      <div className="small faint">{bill.sponsor === "president" ? "Your bill" : "Written by Congress"}</div>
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
          {bill.log.map((line, i) => <div key={i} className="small muted">{line}</div>)}
          {["committee", "senate"].includes(bill.status) && !bill.dischargeUsed && bill.log.some((l) => l.includes("committee") && (l.includes("bottled") || l.includes("holding"))) && (
            <button className="small" style={{ marginTop: 6 }} onClick={() => dispatch({ type: "congress/discharge", billId: bill.id })}>Discharge petition (12 capital)</button>
          )}
          {bill.sponsor === "president" && ["committee", "house", "senate"].includes(bill.status) && (
            <button className="small ghost" style={{ marginTop: 6, marginLeft: 6 }} onClick={() => dispatch({ type: "congress/withdraw", billId: bill.id })}>Withdraw</button>
          )}
        </div>
      )}
    </div>
  );
}

function WhipCount({ bill, chamber }: { bill: Bill; chamber: Chamber }) {
  const game = useGame();
  const dispatch = useDispatch();
  const [view, setView] = useState<Chamber>(chamber);
  const [openMember, setOpenMember] = useState<string | null>(null);
  const count = congressApi.whipCount(game, bill, view);
  const need = Math.floor(count.total / 2) + 1;
  const color = { yes: "var(--good)", no: "var(--bad)", undecided: "var(--warn)" };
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
      <div className="whip-grid">
        {[...count.members].sort((a, b) => b.support - a.support).map((m) => <i key={m.id} style={{ background: color[m.position] }} />)}
      </div>
      <h4>Persuadable</h4>
      {swing.map((entry) => {
        const member = congressApi.getMember(game, entry.id)!;
        const traded = bill.trades[member.id] ?? [];
        const breakdown = openMember === member.id ? congressApi.memberSupport(game, member.id, bill) : null;
        return (
          <div key={member.id} style={{ borderTop: "1px solid var(--line)", padding: "4px 0" }}>
            <div className="row between small" style={{ cursor: "pointer" }} onClick={() => setOpenMember(openMember === member.id ? null : member.id)}>
              <span>
                <span className={`tag ${member.party === "D" ? "dem" : member.party === "R" ? "rep" : ""}`}>{member.party}</span>{" "}
                {member.name} <span className="faint">{territoryApi.getStateName(game, member.stateId)}{member.role ? `, ${member.role}` : ""}</span>
              </span>
              <span className={entry.position === "undecided" ? "warn" : "bad"}>{Math.round(entry.support * 100)}</span>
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
      <div className="muted small" style={{ marginBottom: 6 }}>Law changes are drafted from the Laws panel. These are one-off bills.</div>
      {congressApi.specialBills.map((special) => (
        <div key={special.id} className="card">
          <div className="row between">
            <span className="title">{special.name}</span>
            <button className="small" disabled={executiveApi.getCapital(game) < special.capitalCost} onClick={() => dispatch({ type: "congress/draft_special", specialId: special.id })}>
              Send to Congress ({special.capitalCost} PC)
            </button>
          </div>
          <div className="small muted">{special.description}</div>
        </div>
      ))}
    </div>
  );
}

function Leaders() {
  const game = useGame();
  const leaders = congressApi.getMembers(game).filter((m) => m.role || m.real);
  return (
    <table className="data">
      <thead><tr><th>Member</th><th>Role</th><th className="num">Loyalty</th></tr></thead>
      <tbody>
        {leaders.map((m) => (
          <tr key={m.id}>
            <td><span className={`tag ${m.party === "D" ? "dem" : m.party === "R" ? "rep" : ""}`}>{m.party}</span> {m.name} <span className="faint">{m.stateId}</span></td>
            <td className="small muted">{m.role ?? (m.chamber === "senate" ? "Senator" : "Representative")}</td>
            <td className="num">{Math.round(m.loyalty * 100)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Confirmations() {
  const game = useGame();
  const list = congressApi.getConfirmations(game);
  if (!list.length) return null;
  return (
    <>
      <h3>Senate confirmations</h3>
      {list.map((c) => (
        <div key={c.id} className="card small row between">
          <span>{c.name}, {c.title}</span>
          <span className="muted">Vote on day {c.voteDay}</span>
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
      {senators.map((m) => <KV key={m.id} k={`Sen. ${m.name}`} v={`${m.party}, loyalty ${Math.round(m.loyalty * 100)}`} />)}
      <KV k="House delegation" v={Object.entries(counts).map(([p, n]) => `${n} ${p}`).join(", ") || "none"} />
    </div>
  );
}
