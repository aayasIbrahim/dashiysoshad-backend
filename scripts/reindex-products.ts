import { prisma } from "../src/app/lib/prisma";
import { vectorPool } from "../src/app/lib/vectorStore";
import { ProductEmbeddingService } from "../src/app/module/product/product.embedding";

ProductEmbeddingService.reindexAllProducts()
	.then((count) => {
		console.info(`Product reindex complete. Indexed ${count} products.`);
	})
	.catch((error: unknown) => {
		console.error("Product reindex failed:", error);
		process.exitCode = 1;
	})
	.finally(async () => {
		await Promise.all([prisma.$disconnect(), vectorPool.end()]);
	});
