import { prisma } from "../src/app/lib/prisma";

const demoCategories = ["Health & Wellness", "Personal Care", "Medical Devices"];

const demoProducts = [
	{
		name: "Digital Thermometer",
		description: "Digital thermometer for routine temperature measurement.",
		price: 650,
		sku: "DEMO-THERMOMETER-001",
		stock: 30,
		weight: "100 g",
		category: "Medical Devices",
	},
	{
		name: "First Aid Kit",
		description: "Compact first aid kit with basic first-aid supplies.",
		price: 850,
		sku: "DEMO-FIRST-AID-001",
		stock: 20,
		weight: "500 g",
		category: "Health & Wellness",
	},
	{
		name: "Hand Sanitizer 250 ml",
		description: "250 ml hand sanitizer for everyday personal hygiene.",
		price: 180,
		sku: "DEMO-SANITIZER-250",
		stock: 50,
		weight: "250 ml",
		category: "Personal Care",
	},
	{
		name: "Cotton Gauze Roll",
		description: "Cotton gauze roll for general first-aid use.",
		price: 120,
		sku: "DEMO-GAUZE-001",
		stock: 40,
		weight: "100 g",
		category: "Health & Wellness",
	},
];

const seedProducts = async () => {
	const categories = await Promise.all(
		demoCategories.map((name) =>
			prisma.category.upsert({
				where: { name },
				update: { isDeleted: false, deletedAt: null },
				create: { name },
				select: { id: true, name: true },
			}),
		),
	);
	const categoryIds = new Map(
		categories.map((category) => [category.name, category.id]),
	);

	await Promise.all(
		demoProducts.map((product) => {
			const categoryId = categoryIds.get(product.category);
			if (!categoryId) {
				throw new Error(`Missing seeded category: ${product.category}`);
			}

			return prisma.product.upsert({
				where: { sku: product.sku },
				update: { isDeleted: false, deletedAt: null },
				create: {
					name: product.name,
					description: product.description,
					price: product.price,
					sku: product.sku,
					stock: product.stock,
					weight: product.weight,
					categoryId,
				},
			});
		}),
	);

	console.info(
		`Product seed complete. Ensured ${demoProducts.length} demo products; existing product details were left unchanged.`,
	);
};

seedProducts()
	.catch((error: unknown) => {
		console.error("Product seed failed:", error);
		process.exitCode = 1;
	})
	.finally(() => prisma.$disconnect());
