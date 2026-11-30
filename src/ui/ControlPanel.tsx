// one panel for the iron-fist side of the game: police, the republic, justice, uprisings

import { useState } from "react";
import { Tabs } from "./components";
import { PolicePanel } from "../modules/police/ui";
import { RegimePanel } from "../modules/regime/ui";
import { JusticePanel } from "../modules/justice/ui";
import { UnrestPanel } from "../modules/unrest/ui";

export function ControlPanel() {
  const [tab, setTab] = useState<"police" | "republic" | "justice" | "unrest">("police");
  return (
    <div>
      <Tabs tabs={[["police", "Police"], ["republic", "The republic"], ["justice", "Justice"], ["unrest", "Uprisings"]]} value={tab} onChange={setTab} />
      {tab === "police" && <PolicePanel />}
      {tab === "republic" && <RegimePanel />}
      {tab === "justice" && <JusticePanel />}
      {tab === "unrest" && <UnrestPanel />}
    </div>
  );
}
