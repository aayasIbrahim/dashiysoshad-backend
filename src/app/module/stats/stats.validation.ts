import z from "zod";

const dateParameter = z
	.string()
	.refine((value) => Number.isFinite(Date.parse(value)), "Invalid date");

const DashboardQueryZodSchema = z
	.object({
		from: dateParameter.optional(),
		to: dateParameter.optional(),
		lowStockThreshold: z.coerce.number().int().min(1).max(1000).default(5),
	})
	.strict()
	.superRefine((query, context) => {
		const to = query.to ? Date.parse(query.to) : Date.now();
		const from = query.from
			? Date.parse(query.from)
			: to - 30 * 24 * 60 * 60 * 1000;

		if (from >= to) {
			context.addIssue({
				code: "custom",
				path: ["from"],
				message: "'from' must be earlier than 'to'",
			});
		}

		if (to - from > 366 * 24 * 60 * 60 * 1000) {
			context.addIssue({
				code: "custom",
				path: ["from"],
				message: "Date range cannot exceed 366 days",
			});
		}

		if (query.to && to > Date.now()) {
			context.addIssue({
				code: "custom",
				path: ["to"],
				message: "'to' cannot be in the future",
			});
		}
	});

export const StatsValidation = {
	DashboardQueryZodSchema,
};
