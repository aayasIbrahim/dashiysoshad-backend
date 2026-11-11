import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { auth } from "../../middleware/checkAuth";
import { StatsController } from "./stats.controller";

const router = Router();

router.get(
	"/dashboard",
	auth(Role.SUPER_ADMIN, Role.ADMIN),
	StatsController.getDashboard,
);

export const StatsRoutes = router;
