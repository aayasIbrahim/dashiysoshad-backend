import z from "zod";

const NotificationIdZodSchema = z.object({
	id: z.uuid(),
});

const ListNotificationsQueryZodSchema = z
	.object({
		page: z.coerce.number().int().min(1).default(1),
		limit: z.coerce.number().int().min(1).max(100).default(20),
	})
	.strict();

export const AdminNotificationValidation = {
	NotificationIdZodSchema,
	ListNotificationsQueryZodSchema,
};
