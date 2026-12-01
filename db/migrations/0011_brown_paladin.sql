ALTER TABLE "transactions" ADD COLUMN "occurred_on" date;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "paid_at" date;--> statement-breakpoint
UPDATE "transactions" AS t
SET "occurred_on" = COALESCE(
  (
    SELECT rt."due_date"
    FROM "recurring_transactions" AS rt
    WHERE rt."id"::text = t."recurring_transaction_id"
  ),
  CASE
    WHEN (
      pm."method_type" = 'CREDIT_CARD'
      OR t."status" = 'PROJECTED'
    ) AND EXISTS (
      SELECT 1
      FROM "installments" AS i
      WHERE i."transaction_id" = t."id"
    ) THEN CASE
      WHEN t."occurred_at"::time >= TIME '20:00:00'
        THEN t."occurred_at"::date + 1
      ELSE t."occurred_at"::date
    END
    ELSE t."effective_date"
  END
)
FROM "payment_methods" AS pm
WHERE t."payment_method_id" = pm."id";--> statement-breakpoint
UPDATE "transactions" AS t
SET "due_date" = COALESCE(
  (
    SELECT rt."due_date"
    FROM "recurring_transactions" AS rt
    WHERE rt."id"::text = t."recurring_transaction_id"
  ),
  (
    SELECT i."due_date"
    FROM "installments" AS i
    WHERE i."transaction_id" = t."id"
  ),
  CASE
    WHEN pm."method_type" IN ('CREDIT_CARD', 'CREDIT_LINE')
      OR pm."due_day" IS NOT NULL
    THEN to_date(fm."reference_month" || '-01', 'YYYY-MM-DD')
      + LEAST(
          COALESCE(pm."due_day", 1),
          EXTRACT(
            DAY FROM (
              to_date(fm."reference_month" || '-01', 'YYYY-MM-DD')
              + INTERVAL '1 month - 1 day'
            )
          )::integer
        ) - 1
    ELSE t."occurred_on"
  END
)
FROM "payment_methods" AS pm,
     "financial_months" AS fm
WHERE t."payment_method_id" = pm."id"
  AND t."financial_month_id" = fm."id"
  AND t."due_date" IS NULL;--> statement-breakpoint
UPDATE "transactions" AS t
SET "paid_at" = COALESCE(t."effective_date", t."occurred_on")
FROM "payment_methods" AS pm
WHERE t."payment_method_id" = pm."id"
  AND t."status" = 'CONFIRMED'
  AND (
    pm."method_type" <> 'CREDIT_CARD'
    OR t."recurring_transaction_id" IS NOT NULL
  );--> statement-breakpoint
ALTER TABLE "transactions" ALTER COLUMN "occurred_on" SET NOT NULL;
