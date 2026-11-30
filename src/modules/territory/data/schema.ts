import { z } from "zod";

export const stateSeedSchema = z.object({
  id: z.string().length(2),
  name: z.string(),
  capital: z.string(),
  population: z.number().positive(),
  houseSeats: z.number().int().min(0),
  lean: z.number().min(-1).max(1),
  urban: z.number().min(0).max(1),
  region: z.enum(["northeast", "midwest", "south", "west"]),
  territory: z.boolean().optional(),
  specialties: z.record(z.number()),
});

export const territoryScenarioSchema = z.object({
  states: z.array(stateSeedSchema),
  neighbors: z.record(z.array(z.string())),
  centroids: z.record(z.array(z.number())),
});
