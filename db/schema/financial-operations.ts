import {
  pgTable,
  uuid,
  text,
  numeric,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

import { users } from './users';

import { operationTypeEnum } from './enums';

export const financialOperations = pgTable(
  'financial_operations',
  {
    id: uuid('id')
      .defaultRandom()
      .primaryKey(),

    userId: text('user_id')
      .references(() => users.id)
      .notNull(),

    operationType: operationTypeEnum(
      'operation_type'
    ).notNull(),

    description: text('description')
      .notNull(),

    totalAmount: numeric(
      'total_amount',
      {
        precision: 14,
        scale: 2,
      }
    ).notNull(),

    idempotencyKey: text('idempotency_key'),

    interestAmount: numeric(
      'interest_amount',
      {
        precision: 14,
        scale: 2,
      }
    )
      .default('0')
      .notNull(),

    createdAt: timestamp('created_at')
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    userIdempotencyKeyIndex: uniqueIndex(
      'financial_operations_user_idempotency_key_idx'
    ).on(table.userId, table.idempotencyKey),
  })
);
