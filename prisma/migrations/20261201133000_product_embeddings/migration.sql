CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE "product_embeddings" (
    "id" UUID NOT NULL,
    "content" TEXT NOT NULL,
    "metadata" JSONB NOT NULL,
    "embedding" vector(1536) NOT NULL,
    CONSTRAINT "product_embeddings_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "product_embeddings_metadata_idx"
ON "product_embeddings" USING GIN ("metadata");
