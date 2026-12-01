ALTER TABLE "product_embeddings"
ALTER COLUMN "embedding" TYPE vector
USING "embedding"::vector;
