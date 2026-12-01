// the one left drawer everything opens in: full height from under the panel strip to the bottom of
// the screen, with folder tabs sticking out of its right edge. a place or panel with nothing else to show still
// gets its one "Overview" tab. the drawer slides in from the left; switching tabs slides the sheet.
// when the tabs don't fit, the column scrolls (wheel or the arrows at its ends).

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

export interface DrawerTab {
  id: string;
  label: string;
}

export function Drawer({ id, open, label, tabs, tab, onTab, children }: {
  id: string;
  open: boolean;
  label: string;
  tabs: DrawerTab[];
  tab: string;
  onTab?: (id: string) => void;
  children: ReactNode;
}) {
  // which way the sheet slides: toward the tab you picked
  const last = useRef({ tab, index: 0 });
  const index = Math.max(0, tabs.findIndex((t) => t.id === tab));
  const dir = tab === last.current.tab ? "" : index >= last.current.index ? "fwd" : "back";
  useEffect(() => { last.current = { tab, index }; });

  const strip = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  const measure = () => {
    const el = strip.current;
    if (!el) return;
    const next = { left: el.scrollTop > 2, right: el.scrollTop + el.clientHeight < el.scrollHeight - 2 };
    setEdges((e) => (e.left === next.left && e.right === next.right ? e : next));
  };
  useLayoutEffect(() => {
    // keep the picked tab in view
    const el = strip.current, btn = el?.querySelector<HTMLElement>("[aria-selected=true]");
    if (el && btn) {
      if (btn.offsetTop < el.scrollTop + 24) el.scrollTop = btn.offsetTop - 24;
      else if (btn.offsetTop + btn.offsetHeight > el.scrollTop + el.clientHeight - 24) el.scrollTop = btn.offsetTop + btn.offsetHeight - el.clientHeight + 24;
    }
    measure();
  }, [tab, tabs.length, label]);
  const nudge = (d: number) => strip.current?.scrollBy({ top: d * 160, behavior: "smooth" });

  return (
    <section id={id} className={`udrawer ${open ? "open" : ""}`} aria-label={label} aria-hidden={!open}>
      <div className="ud-sheet paper">
        <div key={`${label}:${tab}`} className={`ud-body ${dir}`}>{children}</div>
      </div>
      <div className={`ud-tabbar ${edges.left ? "l" : ""} ${edges.right ? "r" : ""}`}>
        {edges.left && <button className="ud-arrow left" aria-label="More tabs" tabIndex={-1} onClick={() => nudge(-1)}>▴</button>}
        <div className="ud-tabs" role="tablist" aria-orientation="vertical" ref={strip} onScroll={measure}>
          {tabs.map((t) => (
            <button key={t.id} role="tab" aria-selected={t.id === tab} onClick={() => t.id !== tab && onTab?.(t.id)}>{t.label}</button>
          ))}
        </div>
        {edges.right && <button className="ud-arrow right" aria-label="More tabs" tabIndex={-1} onClick={() => nudge(1)}>▾</button>}
      </div>
    </section>
  );
}
