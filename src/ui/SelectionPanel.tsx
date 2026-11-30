// right dock: details about whatever is selected on the map

import { useGameStore } from "./store";
import { citySections, countrySections, stateSections } from "./panels";
import { mapNames } from "./mapNames";

export function SelectionPanel() {
  const selection = useGameStore((s) => s.selection)!;
  const select = useGameStore((s) => s.select);
  const sections = selection.kind === "state" ? stateSections : selection.kind === "country" ? countrySections : citySections;
  const name =
    selection.kind === "state"
      ? mapNames.states[selection.id] ?? selection.id
      : selection.kind === "country"
        ? mapNames.countries[selection.id] ?? selection.id
        : mapNames.cities[selection.id] ?? selection.id;

  return (
    <div className="dock-right">
      <div className="dock-head">
        <div>
          <div className="small faint" style={{ fontFamily: "var(--font-head)", letterSpacing: "0.12em", textTransform: "uppercase" }}>
            {selection.kind}
          </div>
          <h2>{name}</h2>
        </div>
        <button className="ghost small" onClick={() => select(null)}>Close</button>
      </div>
      <div className="dock-body">
        {sections.length === 0 && <div className="muted">Nothing to show yet.</div>}
        {sections.map((section) => (
          <div key={section.id}>
            <h3>{section.title}</h3>
            <section.component id={selection.id} />
          </div>
        ))}
      </div>
    </div>
  );
}
