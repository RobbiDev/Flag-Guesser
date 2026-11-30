// drives the sim from requestAnimationFrame. speed decides how many days
// pass per second; we never run more than a handful of days per frame.

import { useEffect } from "react";
import { SPEED_DAYS_PER_SECOND, useGameStore } from "./store";

export function useGameLoop() {
  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    let carry = 0;
    const loop = (now: number) => {
      const elapsed = Math.min(0.25, (now - last) / 1000);
      last = now;
      const { paused, speed, game, advanceDays } = useGameStore.getState();
      if (!paused && game) {
        carry += elapsed * SPEED_DAYS_PER_SECOND[speed];
        const days = Math.min(4, Math.floor(carry));
        if (days > 0) {
          carry -= days;
          advanceDays(days);
        }
      } else {
        carry = 0;
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, []);
}
