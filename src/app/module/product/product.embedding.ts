import { Document } from "@langchain/core/documents";
import type { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../lib/prisma";
import { vectorStore } from "../../lib/vectorStore";

const indexableProductSelect = {
	id: true,
	name: true,
	description: true,
	price: true,
	sku: true,
	isDeleted: true,
	category: {
		select: {
			id: true,
			name: true,
			isDeleted: true,
		},
	},
} satisfies Prisma.ProductSelect;

type TIndexableProduct = Prisma.ProductGetPayload<{
	select: typeof indexableProductSelect;
}>;

const INDEX_BATCH_SIZE = 64;

export const buildProductDocument = (product: TIndexableProduct) =>
	new Document({
		pageContent: [
			product.name,
			`SKU: ${product.sku}`,
			`Category: ${product.category.name}`,
			`Price: ${product.price.toString()} BDT`,
			product.description ? `Description: ${product.description}` : "",
		]
			.filter(Boolean)
			.join("\n"),
		metadata: {
			productId: product.id,
			categoryId: product.category.id,
			category: product.category.name,
			sku: product.sku,
		},
	});

const upsertProductEmbedding = async (productId: string) => {
	const product = await prisma.product.findUnique({
		where: { id: productId },
		select: indexableProductSelect,
	});

	await vectorStore.delete({ ids: [productId] });

	if (!product || product.isDeleted || product.category.isDeleted) {
		return;
	}

	await vectorStore.addDocuments([buildProductDocument(product)], {
		ids: [product.id],
	});
};

const reindexAllProducts = async () => {
	const products = await prisma.product.findMany({
		where: {
			isDeleted: false,
			category: { isDeleted: false },
		},
		select: indexableProductSelect,
		orderBy: { id: "asc" },
	});
	const productIds = products.map((product) => product.id);

	if (productIds.length) {
		await prisma.productEmbedding.deleteMany({
			where: { id: { notIn: productIds } },
		});
	} else {
		await prisma.productEmbedding.deleteMany();
	}

	for (let offset = 0; offset < products.length; offset += INDEX_BATCH_SIZE) {
		const batch = products.slice(offset, offset + INDEX_BATCH_SIZE);
		const ids = batch.map((product) => product.id);

		await vectorStore.delete({ ids });
		await vectorStore.addDocuments(batch.map(buildProductDocument), { ids });
		console.info(
			`Indexed ${Math.min(offset + batch.length, products.length)} / ${products.length} products`,
		);
	}

	return products.length;
};

export const ProductEmbeddingService = {
	upsertProductEmbedding,
	reindexAllProducts,
};
