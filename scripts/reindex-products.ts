import { embeddings } from "../src/app/lib/llm";
import { prisma } from "../src/app/lib/prisma";
import { vectorPool } from "../src/app/lib/vectorStore";

const BATCH_SIZE = 64;
const EMBEDDING_DIMENSIONS = 1536;

const reindexProducts = async () => {
	const products = await prisma.product.findMany({
		where: { isDeleted: false, category: { isDeleted: false } },
		select: {
			id: true,
			name: true,
			description: true,
			price: true,
			sku: true,
			category: { select: { name: true } },
		},
		orderBy: { id: "asc" },
	});

	for (let offset = 0; offset < products.length; offset += BATCH_SIZE) {
		const batch = products.slice(offset, offset + BATCH_SIZE);
		const documents = batch.map((product) =>
			[
				`Product: ${product.name}`,
				`SKU: ${product.sku}`,
				`Category: ${product.category.name}`,
				`Price: ${product.price.toString()} BDT`,
				product.description ? `Description: ${product.description}` : "",
			]
				.filter(Boolean)
				.join("\n"),
		);
		const vectors = await embeddings.embedDocuments(documents);
		if (
			vectors.length !== batch.length ||
			vectors.some((vector) => vector.length !== EMBEDDING_DIMENSIONS)
		) {
			throw new Error(
				`Embedding model must return ${EMBEDDING_DIMENSIONS}-dimension vectors`,
			);
		}

		const client = await vectorPool.connect();
		try {
			await client.query("BEGIN");
			for (let index = 0; index < batch.length; index += 1) {
				const product = batch[index];
				const vector = vectors[index];
				if (!product || !vector) {
					throw new Error("Embedding batch did not match product batch");
				}

				await client.query(
					`INSERT INTO "product_embeddings" ("id", "content", "metadata", "embedding")
					 VALUES ($1::uuid, $2, $3::jsonb, $4::vector)
					 ON CONFLICT ("id") DO UPDATE SET
					   "content" = EXCLUDED."content",
					   "metadata" = EXCLUDED."metadata",
					   "embedding" = EXCLUDED."embedding"`,
					[
						product.id,
						documents[index],
						JSON.stringify({
							productId: product.id,
							sku: product.sku,
							category: product.category.name,
						}),
						`[${vector.join(",")}]`,
					],
				);
			}
			await client.query("COMMIT");
		} catch (error) {
			await client.query("ROLLBACK");
			throw error;
		} finally {
			client.release();
		}

		console.info(
			`Indexed ${Math.min(offset + batch.length, products.length)} / ${products.length} products`,
		);
	}

	const productIds = products.map((product) => product.id);
	await vectorPool.query(
		'DELETE FROM "product_embeddings" WHERE NOT ("id" = ANY($1::uuid[]))',
		[productIds],
	);

	console.info(`Product reindex complete. Indexed ${products.length} products.`);
};

reindexProducts()
	.catch((error: unknown) => {
		console.error("Product reindex failed:", error);
		process.exitCode = 1;
	})
	.finally(async () => {
		await Promise.all([prisma.$disconnect(), vectorPool.end()]);
	});
