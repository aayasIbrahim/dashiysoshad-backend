import pg from "pg";
import { PGVectorStore } from "@langchain/pgvector";
import config from "../config";
import { embeddings } from "./llm";

export const vectorPool = new pg.Pool({
	connectionString: config.database_url,
	idleTimeoutMillis: 10_000,
	keepAlive: true,
});

vectorPool.on("error", (error) => {
	console.error("Product vector store: idle database connection error", error);
});

export const vectorStore = new PGVectorStore(embeddings, {
	pool: vectorPool,
	tableName: "product_embeddings",
	columns: {
		idColumnName: "id",
		vectorColumnName: "embedding",
		contentColumnName: "content",
		metadataColumnName: "metadata",
	},
	distanceStrategy: "cosine",
});
