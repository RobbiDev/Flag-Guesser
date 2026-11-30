// the cities inside a selected state
import { citiesApi } from "../modules/cities";
import { useGame } from "./components";
import { useGameStore } from "./store";

export function StateCitiesSection({ id }: { id: string }) {
  const game = useGame();
  const select = useGameStore((s) => s.select);
  const cities = citiesApi.getCitiesIn(game, id);
  if (!cities.length) return <div className="small muted">No big cities. You could found one.</div>;
  return (
    <div className="row wrap" style={{ gap: 4 }}>
      {cities.map((c) => <button key={c.id} className="small" onClick={() => select({ kind: "city", id: c.id })}>{c.name} ({Math.round(c.population)}K)</button>)}
    </div>
  );
}
