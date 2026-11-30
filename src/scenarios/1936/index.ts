// the jan 1, 1936 start. each module reads its own key out of data.
// anything historical here is marked // verify until it's been fact checked.

import type { Scenario } from "../../core";

export const scenario1936: Scenario = {
  id: "1936",
  name: "Before the War",
  startDate: { year: 1936, month: 1, day: 1 },
  data: {
    clock: { mode: "historical" },
  },
};
