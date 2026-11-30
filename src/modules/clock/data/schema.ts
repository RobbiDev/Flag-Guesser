// what a scenario may say about the clock
import { z } from "zod";

export const clockScenarioSchema = z.object({
  mode: z.enum(["historical", "dynamic"]).default("historical"),
});
