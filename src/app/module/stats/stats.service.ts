import { Prisma } from "../../../generated/prisma/client";
import { OrderStatus, UserStatus } from "../../../generated/prisma/enums";
import { prisma } from "../../lib/prisma";
import type { DashboardQuery } from "./stats.interface";

const DAY_IN_MS = 24 * 60 * 60 * 1000;

const money = (value: Prisma.Decimal | null | undefined) =>
	(value ?? new Prisma.Decimal(0)).toFixed(2);

const getDashboard = async (query: DashboardQuery) => {
	const now = new Date();
	const to = query.to ? new Date(query.to) : now;
	const from = query.from
		? new Date(query.from)
		: new Date(to.getTime() - 30 * DAY_IN_MS);
	const lowStockThreshold = query.lowStockThreshold;
	const periodFilter = { gte: from, lt: to };

	const [
		productTotals,
		inventoryValue,
		outOfStockCount,
		lowStockCount,
		categoryCount,
		categoryProductCounts,
		userTotals,
		totalUsers,
		customerCount,
		newCustomerCount,
		activeCustomerCount,
		blockedCustomerCount,
		deletedCustomerCount,
		adminCount,
		staffCount,
		orderTotals,
		orderStatusGroups,
		paymentMethodGroups,
		paidOrderTotals,
		unpaidOrderTotals,
		refundTotals,
		topProductGroups,
		lowStockProducts,
		categories,
		recentOrders,
		dailyTrend,
	] = await Promise.all([
		prisma.product.aggregate({
			where: { isDeleted: false },
			_count: { _all: true },
			_sum: { stock: true },
		}),
		prisma.$queryRaw<Array<{ value: string }>>(Prisma.sql`
			SELECT COALESCE(SUM("price" * "stock"), 0)::text AS value
			FROM "Product"
			WHERE "isDeleted" = false
		`),
		prisma.product.count({
			where: { isDeleted: false, stock: 0 },
		}),
		prisma.product.count({
			where: {
				isDeleted: false,
				stock: { gt: 0, lte: lowStockThreshold },
			},
		}),
		prisma.category.count({ where: { isDeleted: false } }),
		prisma.product.groupBy({
			by: ["categoryId"],
			where: {
				isDeleted: false,
				category: { isDeleted: false },
			},
			_count: { _all: true },
		}),
		prisma.user.groupBy({
			by: ["status"],
			_count: { _all: true },
		}),
		prisma.user.count({ where: { status: { not: UserStatus.DELETED } } }),
		prisma.user.count({
			where: {
				role: "CUSTOMER",
				status: { not: UserStatus.DELETED },
			},
		}),
		prisma.user.count({
			where: {
				role: "CUSTOMER",
				status: { not: UserStatus.DELETED },
				createdAt: periodFilter,
			},
		}),
		prisma.user.count({
			where: { role: "CUSTOMER", status: UserStatus.ACTIVE },
		}),
		prisma.user.count({
			where: { role: "CUSTOMER", status: UserStatus.BLOCKED },
		}),
		prisma.user.count({
			where: { role: "CUSTOMER", status: UserStatus.DELETED },
		}),
		prisma.user.count({
			where: {
				role: { in: ["ADMIN", "SUPER_ADMIN"] },
				status: { not: UserStatus.DELETED },
			},
		}),
		prisma.user.count({
			where: {
				role: "STAFF",
				status: { not: UserStatus.DELETED },
			},
		}),
		prisma.order.aggregate({
			where: { createdAt: periodFilter },
			_count: { _all: true },
		}),
		prisma.order.groupBy({
			by: ["orderStatus"],
			where: { createdAt: periodFilter },
			_count: { _all: true },
			_sum: { totalPrice: true },
		}),
		prisma.order.groupBy({
			by: ["paymentMethod"],
			where: {
				createdAt: periodFilter,
				orderStatus: { not: OrderStatus.CANCELLED },
			},
			_count: { _all: true },
			_sum: { totalPrice: true },
		}),
		prisma.order.aggregate({
			where: {
				createdAt: periodFilter,
				isPaid: true,
				orderStatus: { not: OrderStatus.CANCELLED },
			},
			_count: { _all: true },
			_sum: { totalPrice: true },
		}),
		prisma.order.aggregate({
			where: {
				createdAt: periodFilter,
				isPaid: false,
				orderStatus: { not: OrderStatus.CANCELLED },
			},
			_count: { _all: true },
			_sum: { totalPrice: true },
		}),
		prisma.payment.aggregate({
			where: {
				status: "REFUNDED",
				refundedAt: periodFilter,
			},
			_count: { _all: true },
			_sum: { refundAmount: true },
		}),
		prisma.orderItem.groupBy({
			by: ["productId", "productName", "productSku"],
			where: {
				order: {
					createdAt: periodFilter,
					orderStatus: { not: OrderStatus.CANCELLED },
				},
			},
			_sum: { quantity: true },
			orderBy: { _sum: { quantity: "desc" } },
			take: 10,
		}),
		prisma.product.findMany({
			where: {
				isDeleted: false,
				stock: { lte: lowStockThreshold },
			},
			select: {
				id: true,
				name: true,
				sku: true,
				stock: true,
				category: { select: { id: true, name: true } },
			},
			orderBy: [{ stock: "asc" }, { name: "asc" }],
			take: 10,
		}),
		prisma.category.findMany({
			where: { isDeleted: false },
			select: { id: true, name: true },
			orderBy: { name: "asc" },
		}),
		prisma.order.findMany({
			where: { createdAt: periodFilter },
			select: {
				id: true,
				customerName: true,
				totalPrice: true,
				paymentMethod: true,
				isPaid: true,
				orderStatus: true,
				createdAt: true,
			},
			orderBy: { createdAt: "desc" },
			take: 10,
		}),
		prisma.$queryRaw<
			Array<{
				day: Date;
				orderCount: number;
				activeOrderCount: number;
				grossSales: string;
				paidSales: string;
			}>
		>(Prisma.sql`
			SELECT
				date_trunc('day', "createdAt") AS day,
				COUNT(*)::int AS "orderCount",
				COUNT(*) FILTER (
					WHERE "orderStatus" <> 'CANCELLED'::"OrderStatus"
				)::int AS "activeOrderCount",
				COALESCE(
					SUM("totalPrice") FILTER (
						WHERE "orderStatus" <> 'CANCELLED'::"OrderStatus"
					),
					0
				)::text AS "grossSales",
				COALESCE(
					SUM("totalPrice") FILTER (
						WHERE "isPaid" = true
							AND "orderStatus" <> 'CANCELLED'::"OrderStatus"
					),
					0
				)::text AS "paidSales"
			FROM "Order"
			WHERE "createdAt" >= ${from} AND "createdAt" < ${to}
			GROUP BY date_trunc('day', "createdAt")
			ORDER BY day ASC
		`),
	]);

	const productCountByCategory = new Map(
		categoryProductCounts.map((entry) => [entry.categoryId, entry._count._all]),
	);
	const orderStatusCounts = Object.fromEntries(
		Object.values(OrderStatus).map((status) => [
			status,
			orderStatusGroups.find((entry) => entry.orderStatus === status)?._count
				._all ?? 0,
		]),
	);
	const activeOrderCount = orderStatusGroups
		.filter((entry) => entry.orderStatus !== OrderStatus.CANCELLED)
		.reduce((total, entry) => total + entry._count._all, 0);
	const orderValue = orderStatusGroups
		.filter((entry) => entry.orderStatus !== OrderStatus.CANCELLED)
		.reduce(
			(total, entry) =>
				total.plus(entry._sum.totalPrice ?? new Prisma.Decimal(0)),
			new Prisma.Decimal(0),
		);
	const trendByDay = new Map(
		dailyTrend.map((entry) => [entry.day.toISOString().slice(0, 10), entry]),
	);
	const dailyTrendWithEmptyDays: Array<{
		day: string;
		orders: number;
		activeOrders: number;
		orderValue: string;
		paidOrderValue: string;
	}> = [];
	const trendDay = new Date(
		Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()),
	);
	while (trendDay < to) {
		const day = trendDay.toISOString().slice(0, 10);
		const entry = trendByDay.get(day);
		dailyTrendWithEmptyDays.push({
			day,
			orders: entry?.orderCount ?? 0,
			activeOrders: entry?.activeOrderCount ?? 0,
			orderValue: entry?.grossSales ?? "0",
			paidOrderValue: entry?.paidSales ?? "0",
		});
		trendDay.setUTCDate(trendDay.getUTCDate() + 1);
	}
	const paymentMethodCounts = Object.fromEntries(
		paymentMethodGroups.map((entry) => [
			entry.paymentMethod,
			{
				orders: entry._count._all,
				orderValue: money(entry._sum.totalPrice),
			},
		]),
	);
	const userCounts = Object.fromEntries(
		userTotals.map((entry) => [entry.status, entry._count._all]),
	);

	return {
		generatedAt: now.toISOString(),
		period: { from: from.toISOString(), to: to.toISOString() },
		customers: {
			total: customerCount,
			newInPeriod: newCustomerCount,
			active: activeCustomerCount,
			blocked: blockedCustomerCount,
			deleted: deletedCustomerCount,
		},
		users: {
			total: totalUsers,
			admins: adminCount,
			staff: staffCount,
			active: userCounts[UserStatus.ACTIVE] ?? 0,
			blocked: userCounts[UserStatus.BLOCKED] ?? 0,
			deleted: userCounts[UserStatus.DELETED] ?? 0,
		},
		inventory: {
			activeProducts: productTotals._count._all,
			unitsInStock: productTotals._sum.stock ?? 0,
			stockValueAtCurrentPrices: inventoryValue[0]?.value ?? "0.00",
			outOfStockProducts: outOfStockCount,
			lowStockProducts: lowStockCount,
			lowStockThreshold,
			activeCategories: categoryCount,
		},
		categories: categories.map((category) => ({
			...category,
			productCount: productCountByCategory.get(category.id) ?? 0,
		})),
		orders: {
			total: orderTotals._count._all,
			byStatus: orderStatusCounts,
			byPaymentMethod: paymentMethodCounts,
			paid: paidOrderTotals._count._all,
			unpaid: unpaidOrderTotals._count._all,
			cancelled: orderStatusCounts[OrderStatus.CANCELLED] ?? 0,
			topProducts: topProductGroups.map((product) => ({
				productId: product.productId,
				name: product.productName,
				sku: product.productSku,
				unitsSold: product._sum.quantity ?? 0,
			})),
			recent: recentOrders.map((order) => ({
				...order,
				totalPrice: order.totalPrice.toFixed(2),
			})),
		},
		financials: {
			basis:
				"Order values use orders created in the selected period and their current payment state; refunds use refund date.",
			orderValue: money(orderValue),
			averageOrderValue: money(
				activeOrderCount
					? orderValue.div(activeOrderCount)
					: new Prisma.Decimal(0),
			),
			paidOrderValue: money(paidOrderTotals._sum.totalPrice),
			unpaidOrderValue: money(unpaidOrderTotals._sum.totalPrice),
			refundedAmount: money(refundTotals._sum.refundAmount),
			refundCount: refundTotals._count._all,
		},
		lowStock: lowStockProducts,
		dailyTrend: dailyTrendWithEmptyDays,
	};
};

export const StatsService = {
	getDashboard,
};
