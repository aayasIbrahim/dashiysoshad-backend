import type { z } from "zod";
import type { StatsValidation } from "./stats.validation";

export type DashboardQuery = z.infer<
	typeof StatsValidation.DashboardQueryZodSchema
>;
