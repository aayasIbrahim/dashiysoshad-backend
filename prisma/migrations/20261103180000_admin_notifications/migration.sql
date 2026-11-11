CREATE TABLE "admin_notifications" (
    "id" TEXT NOT NULL,
    "recipientId" TEXT NOT NULL,
    "orderId" TEXT,
    "type" TEXT NOT NULL DEFAULT 'NEW_ORDER',
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_notifications_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "admin_notifications_recipientId_readAt_createdAt_idx"
ON "admin_notifications"("recipientId", "readAt", "createdAt");

CREATE INDEX "admin_notifications_orderId_idx"
ON "admin_notifications"("orderId");

ALTER TABLE "admin_notifications"
ADD CONSTRAINT "admin_notifications_recipientId_fkey"
FOREIGN KEY ("recipientId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "admin_notifications"
ADD CONSTRAINT "admin_notifications_orderId_fkey"
FOREIGN KEY ("orderId") REFERENCES "Order"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
