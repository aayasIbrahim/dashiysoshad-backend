import httpStatus from "http-status";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../utils/AppError";

const listNotifications = async (
	recipientId: string,
	page: number,
	limit: number,
) => {
	const where = { recipientId };
	const [notifications, total, unreadCount] = await prisma.$transaction([
		prisma.adminNotification.findMany({
			where,
			orderBy: [{ createdAt: "desc" }, { id: "desc" }],
			skip: (page - 1) * limit,
			take: limit,
		}),
		prisma.adminNotification.count({ where }),
		prisma.adminNotification.count({ where: { recipientId, readAt: null } }),
	]);

	return {
		notifications,
		unreadCount,
		meta: {
			page,
			limit,
			total,
			totalPages: Math.ceil(total / limit),
		},
	};
};

const getUnreadCount = (recipientId: string) =>
	prisma.adminNotification.count({ where: { recipientId, readAt: null } });

const markAsRead = async (recipientId: string, id: string) => {
	const updated = await prisma.adminNotification.updateMany({
		where: { id, recipientId, readAt: null },
		data: { readAt: new Date() },
	});

	if (updated.count === 0) {
		const notification = await prisma.adminNotification.findFirst({
			where: { id, recipientId },
		});
		if (!notification) {
			throw new AppError(httpStatus.NOT_FOUND, "Notification not found");
		}
		return notification;
	}

	return prisma.adminNotification.findFirstOrThrow({
		where: { id, recipientId },
	});
};

const markAllAsRead = async (recipientId: string) => {
	const result = await prisma.adminNotification.updateMany({
		where: { recipientId, readAt: null },
		data: { readAt: new Date() },
	});
	return { updatedCount: result.count };
};

export const AdminNotificationService = {
	listNotifications,
	getUnreadCount,
	markAsRead,
	markAllAsRead,
};
