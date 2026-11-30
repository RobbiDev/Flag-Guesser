// the supreme court: who sits on it and what they're about to decide

import { courtsApi } from "../index";
import { congressApi } from "../../congress";
import { executiveApi } from "../../executive";
import { clockApi } from "../../clock";
import { addDays, formatDate } from "../../../core";
import { KV, useDispatch, useGame } from "../../../ui/components";

function philosophyLabel(p: number) {
  if (p > 0.6) return "Four Horsemen";
  if (p > 0.2) return "Conservative";
  if (p < -0.4) return "Liberal";
  return "Swing";
}

export function CourtPanel() {
  const game = useGame();
  const dispatch = useDispatch();
  const docket = courtsApi.getDocket(game);
  const vacancies = courtsApi.getVacancies(game);
  const today = clockApi.getDate(game);
  const packing = congressApi.specialBills.find((b) => b.id === "court_packing");
  return (
    <div>
      <KV k="Seats" v={`${courtsApi.getSeats(game)}${vacancies ? `, ${vacancies} vacant` : ""}`} />
      <table className="data">
        <thead><tr><th>Justice</th><th className="num">Age</th><th>Leans</th></tr></thead>
        <tbody>
          {courtsApi.getJustices(game).map((j) => (
            <tr key={j.id}>
              <td>{j.name}{j.chief ? " (Chief)" : ""}</td>
              <td className="num">{j.age}</td>
              <td className={j.philosophy > 0.6 ? "bad" : j.philosophy < -0.4 ? "good" : "warn"}>{philosophyLabel(j.philosophy)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>Docket</h3>
      {docket.length === 0 && <div className="muted small">No New Deal cases pending.</div>}
      {[...docket].sort((a, b) => a.decisionDay - b.decisionDay).map((c) => {
        const f = courtsApi.forecast(game, c);
        return (
          <div key={c.id} className="card">
            <div className="title">{c.name}</div>
            <div className="small muted">
              Challenges the {c.lawId?.replace(/_/g, " ")} law. Decision around {formatDate(addDays(today, c.decisionDay - game.meta.day))}.
            </div>
            <div className={`small ${f.strikeVotes > f.seats / 2 ? "bad" : "good"}`}>
              Clerks expect about {f.strikeVotes.toFixed(1)} of {f.seats} votes to strike it down.
            </div>
          </div>
        );
      })}

      <h3>Decided</h3>
      {courtsApi.getDecided(game).slice(-6).reverse().map((c) => (
        <div key={c.id} className="small" style={{ marginBottom: 3 }}>
          <span className={c.result?.strike ? "bad" : "good"}>{c.result?.strike ? "Struck down" : "Upheld"} {c.result?.votes} to {c.result?.against}</span>: {c.name}
        </div>
      ))}

      {vacancies > 0 && (
        <>
          <h3>Nominate a justice</h3>
          {courtsApi.getPendingNominee(game) && <div className="small warn">Your nominee is waiting on the Senate.</div>}
          {courtsApi.getNominees(game).map((n) => (
            <div key={n.id} className="row between small" style={{ padding: "3px 0" }}>
              <span>{n.name}, {n.age}. {philosophyLabel(n.ideology)}</span>
              <button className="small" disabled={!!courtsApi.getPendingNominee(game)} onClick={() => dispatch({ type: "courts/nominate", nomineeId: n.id })}>Nominate</button>
            </div>
          ))}
        </>
      )}

      {packing && (
        <>
          <h3>Court packing</h3>
          <div className="small muted">{packing.description} Expect a political earthquake.</div>
          <button className="small danger" style={{ marginTop: 6 }} disabled={executiveApi.getCapital(game) < packing.capitalCost} onClick={() => dispatch({ type: "congress/draft_special", specialId: packing.id })}>
            Send the plan to Congress ({packing.capitalCost} PC)
          </button>
        </>
      )}
    </div>
  );
}
