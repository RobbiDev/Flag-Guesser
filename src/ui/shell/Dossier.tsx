// the event card in the middle of the screen. (a place's file is a tab of the left drawer now.)

import { useGameStore } from "../store";
import { EventFile } from "../../modules/events/ui";

// events get their own card in the middle of the screen, over a blurred map. only when you open one
// (from the event log or its mark on the map): they never pop up on their own
export function EventModal() {
  const file = useGameStore((s) => s.file);
  const openFile = useGameStore((s) => s.openFile);
  if (file?.kind !== "event") return null;
  const close = () => openFile(null);
  return (
    <div className="evmodal" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <section className="folder paper evcard" role="dialog" aria-label="Event">
        <button className="close" onClick={close} title="Decide later (Esc)">Later</button>
        <EventFile instanceId={file.id} onClose={close} />
      </section>
    </div>
  );
}
