// the supreme court: the justices as portraits framed by how they lean, the balance of the bench,
// the cases coming up with risk stamps, past rulings, and what you can do

import { courtsApi } from "../index";
import { congressApi } from "../../congress";
import { executiveApi } from "../../executive";
import { clockApi } from "../../clock";
import { addDays, type GameState } from "../../../core";
import { useDispatch, useGame } from "../../../ui/components";
import { Card2, Empty, H, Legend, Portrait, Stack, Stamp } from "../../../ui/kit";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LEAN_COLOR = { conservative: "#a3352a", swing: "#8a7a52", liberal: "#2f4f7a" };
function lean(p: number): keyof typeof LEAN_COLOR {
  if (p > 0.6) return "conservative"; // the four horsemen
  if (p < -0.4) return "liberal";
  return "swing";
}
const lastName = (name: string) => name.split(" ").slice(-1)[0];

export function courtLede(game: GameState) {
  const against = courtsApi.getJustices(game).filter((j) => j.philosophy > 0.6).length;
  return `${courtsApi.getSeats(game)} justices, appointed for life. ${against ? `${against} of them think the New Deal is unconstitutional.` : "None of them is a sure vote against you."}`;
}

export function CourtPanel() {
  const game = useGame();
  const dispatch = useDispatch();
  const justices = courtsApi.getJustices(game);
  const docket = [...courtsApi.getDocket(game)].sort((a, b) => a.decisionDay - b.decisionDay);
  const vacancies = courtsApi.getVacancies(game);
  const today = clockApi.getDate(game);
  const packing = congressApi.specialBills.find((b) => b.id === "court_packing");
  const counts = { conservative: 0, swing: 0, liberal: 0 };
  for (const j of justices) counts[lean(j.philosophy)] += 1;
  const oldest = [...justices].sort((a, b) => b.age - a.age)[0];
  return (
    <div>
      <div className="bench">
        {justices.map((j) => (
          <div key={j.id} title={`${j.name}, ${j.age}${j.chief ? ", Chief Justice" : ""}`}>
            <Portrait name={j.name} style={{ borderColor: LEAN_COLOR[lean(j.philosophy)] }} />
            <small>{lastName(j.name)}{j.chief ? " (C)" : ""}</small>
          </div>
        ))}
      </div>
      <Stack className="balance" parts={[{ value: counts.conservative, color: LEAN_COLOR.conservative }, { value: counts.swing, color: LEAN_COLOR.swing }, { value: counts.liberal, color: LEAN_COLOR.liberal }]} />
      <Legend items={[[LEAN_COLOR.conservative, `${counts.conservative} conservative`], [LEAN_COLOR.swing, `${counts.swing} swing`], [LEAN_COLOR.liberal, `${counts.liberal} liberal`]]} />
      <H>Cases coming up</H>
      {docket.length === 0 && <Empty>No New Deal cases pending.</Empty>}
      {docket.map((c) => {
        const f = courtsApi.forecast(game, c);
        const d = addDays(today, c.decisionDay - game.meta.day);
        const risk = f.strikeVotes > f.seats / 2;
        const close = Math.abs(f.strikeVotes - f.seats / 2) < 1;
        return (
          <Card2 key={c.id}>
            <div className="lawc">
              <div>
                <b>{c.name}</b>
                <small>Challenges the {c.lawId?.replace(/_/g, " ")} law. Decision around {MONTHS[d.month - 1]} {d.day}, {d.year}. The clerks expect about {f.strikeVotes.toFixed(1)} of {f.seats} votes to strike it.</small>
              </div>
              <Stamp tone={risk ? "red" : close ? "black" : "blue"}>{risk ? "At risk" : close ? "Close" : "Likely safe"}</Stamp>
            </div>
          </Card2>
        );
      })}
      {courtsApi.getDecided(game).length > 0 && <H>Decided</H>}
      {courtsApi.getDecided(game).slice(-6).reverse().map((c) => (
        <Card2 key={c.id}>
          <div className="lawc">
            <div><b>{c.name}</b><small>{c.result?.strike ? "Struck down" : "Upheld"} {c.result?.votes} to {c.result?.against}.</small></div>
            <Stamp tone={c.result?.strike ? "red" : "blue"}>{c.result?.strike ? "Struck" : "Upheld"}</Stamp>
          </div>
        </Card2>
      ))}
      {vacancies > 0 && (
        <>
          <H sub={courtsApi.getPendingNominee(game) ? "waiting on the Senate" : `${vacancies} open seat${vacancies > 1 ? "s" : ""}`}>Nominate a justice</H>
          {courtsApi.getNominees(game).map((n) => (
            <div key={n.id} className="member">
              <Portrait name={n.name} style={{ border: `3px solid ${LEAN_COLOR[lean(n.ideology)]}` }} />
              <div><b>{n.name}</b><small>Age {n.age}, {lean(n.ideology)}</small></div>
              <button className="pbtn" disabled={!!courtsApi.getPendingNominee(game)} onClick={() => dispatch({ type: "courts/nominate", nomineeId: n.id })}>Nominate</button>
            </div>
          ))}
        </>
      )}
      <H>What you can do</H>
      <div className="acts">
        <button className="act" disabled>Wait for a retirement<small>{oldest ? `${lastName(oldest.name)} is ${oldest.age}` : "nobody is old"}</small></button>
        {packing && (
          <button className="act" disabled={executiveApi.getCapital(game) < packing.capitalCost} title={packing.description} onClick={() => dispatch({ type: "congress/draft_special", specialId: packing.id })}>
            Pack the Court<small>a bill, {packing.capitalCost} capital, a huge fight</small>
          </button>
        )}
      </div>
    </div>
  );
}

// a case the clerks think will strike down a law shows as a badge on the court button
export function courtBadge(game: GameState) {
  return courtsApi.getDocket(game).filter((c) => courtsApi.forecast(game, c).strikeVotes > courtsApi.getSeats(game) / 2).length;
}
