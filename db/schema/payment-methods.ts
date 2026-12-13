import {
  pgTable,
  uuid,
  text,
  integer,
  timestamp,
  boolean
} from 'drizzle-orm/pg-core';

import { users } from './users';

import { paymentMethodTypeEnum } from './enums';

export const paymentMethods = pgTable(
  'payment_methods',
  {
    id: uuid('id')
      .defaultRandom()
      .primaryKey(),

    userId: text('user_id')
      .references(() => users.id)
      .notNull(),

    name: text('name')
      .notNull(),

    methodType: paymentMethodTypeEnum(
      'method_type'
    ).notNull(),

    closingDay: integer('closing_day'),

    closingMonthOffset: integer('closing_month_offset')
      .notNull()
      .default(0),

    dueDay: integer('due_day'),

    createdAt: timestamp('created_at')
      .defaultNow()
      .notNull(),

    isActive: 
      boolean('is_active')
        .notNull()
        .default(true),

    supportsInstallments:
      boolean(
        'supports_installments'
      )
        .notNull()
        .default(false),
      
    requiresManualPayment: 
      boolean(
        'requires_manual_payment'
      )
      .notNull()
      .default(false)
      
  }
);
