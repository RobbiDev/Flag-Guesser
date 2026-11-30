// founding a new town, shown on a state's page

import { useState } from "react";
import { useDispatch } from "../../../ui/components";

export function FoundCityForm({ id }: { id: string }) {
  const dispatch = useDispatch();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"planned" | "military" | "company">("planned");
  return (
    <div className="row wrap">
      <input placeholder="Town name" value={name} onChange={(e) => setName(e.target.value)} style={{ width: 130 }} />
      <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
        <option value="planned">Planned town</option>
        <option value="military">Military town</option>
        <option value="company">Company town</option>
      </select>
      <button className="small" disabled={!name.trim()} onClick={() => { dispatch({ type: "cities/found", name, stateId: id, kind }); setName(""); }}>Found ($40M)</button>
    </div>
  );
}
