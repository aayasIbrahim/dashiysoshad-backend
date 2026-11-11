import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { auth } from "../../middleware/checkAuth";
import { AdminNotificationController } from "./adminNotification.controller";

const router = Router();
const adminAuth = auth(Role.SUPER_ADMIN, Role.ADMIN);

router.get(
	"/stream",
	adminAuth,
	AdminNotificationController.streamNotifications,
);
router.get(
	"/unread-count",
	adminAuth,
	AdminNotificationController.getUnreadCount,
);
router.patch("/read-all", adminAuth, AdminNotificationController.markAllAsRead);
router.get("/", adminAuth, AdminNotificationController.getNotifications);
router.patch("/:id/read", adminAuth, AdminNotificationController.markAsRead);

export const AdminNotificationRoutes = router;
