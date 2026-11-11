import type { Request, Response } from "express";
import httpStatus from "http-status";
import { AppError } from "../../utils/AppError";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { StatsService } from "./stats.service";
import { StatsValidation } from "./stats.validation";

const getDashboard = catchAsync(async (req: Request, res: Response) => {
	const parsed = StatsValidation.DashboardQueryZodSchema.safeParse(req.query);
	if (!parsed.success) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			parsed.error.issues[0]?.message ?? "Invalid dashboard query",
		);
	}

	const dashboard = await StatsService.getDashboard(parsed.data);
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Dashboard statistics fetched successfully",
		data: dashboard,
	});
});

export const StatsController = {
	getDashboard,
};
