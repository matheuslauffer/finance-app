ALTER TABLE "payment_methods" ADD COLUMN "closing_month_offset" integer DEFAULT 0 NOT NULL;

UPDATE "payment_methods"
SET "closing_month_offset" = 1
WHERE lower(trim("name")) = 'visa mercado pago'
  AND "method_type" = 'CREDIT_CARD';
