import type { Request, Response } from "express";
import httpStatus from "http-status";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../utils/AppError";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { AdminNotificationService } from "./adminNotification.service";
import { AdminNotificationValidation } from "./adminNotification.validation";

const SSE_POLL_INTERVAL_MS = 3000;
const SSE_HEARTBEAT_INTERVAL_MS = 20000;

const parseEventCursor = (value: string | undefined) => {
	if (!value) {
		return {
			createdAt: new Date(Date.now() - 1000),
			id: "",
		};
	}

	const separator = value.indexOf("|");
	const timestamp = separator === -1 ? "" : value.slice(0, separator);
	const id = separator === -1 ? "" : value.slice(separator + 1);
	const createdAt = new Date(timestamp);
	if (
		!Number.isFinite(createdAt.getTime()) ||
		!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(
			id,
		)
	) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			"Invalid notification event cursor",
		);
	}

	return { createdAt, id };
};

const getNotifications = catchAsync(async (req: Request, res: Response) => {
	const parsed =
		AdminNotificationValidation.ListNotificationsQueryZodSchema.safeParse(
			req.query,
		);
	if (!parsed.success) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			parsed.error.issues[0]?.message ?? "Invalid notification query",
		);
	}

	const result = await AdminNotificationService.listNotifications(
		req.user!.userId,
		parsed.data.page,
		parsed.data.limit,
	);
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Notifications fetched successfully",
		data: {
			notifications: result.notifications,
			unreadCount: result.unreadCount,
		},
		meta: result.meta,
	});
});

const getUnreadCount = catchAsync(async (req: Request, res: Response) => {
	const unreadCount = await AdminNotificationService.getUnreadCount(
		req.user!.userId,
	);
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Unread notification count fetched successfully",
		data: { unreadCount },
	});
});

const markAsRead = catchAsync(async (req: Request, res: Response) => {
	const parsed = AdminNotificationValidation.NotificationIdZodSchema.safeParse(
		req.params,
	);
	if (!parsed.success) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			parsed.error.issues[0]?.message ?? "Invalid notification ID",
		);
	}

	const notification = await AdminNotificationService.markAsRead(
		req.user!.userId,
		parsed.data.id,
	);
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Notification marked as read",
		data: notification,
	});
});

const markAllAsRead = catchAsync(async (req: Request, res: Response) => {
	const result = await AdminNotificationService.markAllAsRead(req.user!.userId);
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Notifications marked as read",
		data: result,
	});
});

const streamNotifications = catchAsync(async (req: Request, res: Response) => {
	let cursor = parseEventCursor(req.get("Last-Event-ID"));
	const recipientId = req.user!.userId;
	let closed = false;
	let polling = false;

	res.status(httpStatus.OK);
	res.set({
		"Content-Type": "text/event-stream",
		"Cache-Control": "no-cache, no-transform",
		Connection: "keep-alive",
		"X-Accel-Buffering": "no",
	});
	res.flushHeaders();
	res.write("retry: 5000\n\n");

	const poll = async () => {
		if (closed || polling) {
			return;
		}
		polling = true;
		try {
			const notifications = await prisma.adminNotification.findMany({
				where: {
					recipientId,
					OR: [
						{ createdAt: { gt: cursor.createdAt } },
						{
							createdAt: cursor.createdAt,
							id: { gt: cursor.id },
						},
					],
				},
				orderBy: [{ createdAt: "asc" }, { id: "asc" }],
				take: 50,
			});

			for (const notification of notifications) {
				if (closed) {
					break;
				}
				const eventId = `${notification.createdAt.toISOString()}|${notification.id}`;
				res.write(
					`id: ${eventId}\nevent: notification\ndata: ${JSON.stringify(notification)}\n\n`,
				);
				cursor = {
					createdAt: notification.createdAt,
					id: notification.id,
				};
			}
		} catch (error) {
			console.error("Admin notification SSE polling failed", error);
			if (!closed) {
				res.write(
					`event: error\ndata: ${JSON.stringify({ message: "Notification stream failed; reconnect to resume" })}\n\n`,
				);
				res.end();
			}
			closed = true;
			clearInterval(pollInterval);
			clearInterval(heartbeatInterval);
		} finally {
			polling = false;
		}
	};

	const pollInterval = setInterval(() => {
		void poll();
	}, SSE_POLL_INTERVAL_MS);
	const heartbeatInterval = setInterval(() => {
		if (!closed) {
			res.write(": keep-alive\n\n");
		}
	}, SSE_HEARTBEAT_INTERVAL_MS);

	res.on("close", () => {
		closed = true;
		clearInterval(pollInterval);
		clearInterval(heartbeatInterval);
	});

	void poll();
});

export const AdminNotificationController = {
	getNotifications,
	getUnreadCount,
	markAsRead,
	markAllAsRead,
	streamNotifications,
};
