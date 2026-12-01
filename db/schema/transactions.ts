import {
  pgTable,
  uuid,
  text,
  numeric,
  timestamp,
  date,
} from 'drizzle-orm/pg-core';

import { users } from './users';

import { accounts } from './accounts';

import { categories } from './categories';

import { paymentMethods } from './payment-methods';

import { financialMonths } from './financial-months';

import { financialOperations } from './financial-operations';

import { entrySessions } from './entry-sessions';

import {
  transactionTypeEnum,
  transactionStatusEnum,
} from './enums';

export const transactions = pgTable(
  'transactions',
  {
    id: uuid('id')
      .defaultRandom()
      .primaryKey(),

    userId: text('user_id')
      .references(() => users.id)
      .notNull(),

    financialOperationId: uuid(
      'financial_operation_id'
    ).references(
      () => financialOperations.id
    ),

    entrySessionId: uuid('entry_session_id')
      .references(() => entrySessions.id),

    accountId: uuid('account_id')
      .references(() => accounts.id),

    paymentMethodId: uuid(
      'payment_method_id'
    )
      .references(() => paymentMethods.id)
      .notNull(),

    categoryId: uuid('category_id')
      .references(() => categories.id)
      .notNull(),

    financialMonthId: uuid(
      'financial_month_id'
    )
      .references(() => financialMonths.id)
      .notNull(),

    description: text('description')
      .notNull(),

    amount: numeric('amount', {
      precision: 14,
      scale: 2,
    }).notNull(),

    transactionType:
      transactionTypeEnum(
        'transaction_type'
      ).notNull(),

    // CONFIRMED records a real occurrence; paidAt independently records settlement.
    status: transactionStatusEnum(
      'status'
    ).notNull(),

    // Calendar date when the purchase or recurring occurrence happened.
    occurredOn: date(
      'occurred_on'
    ).notNull(),

    // Null means payment has not been confirmed (card purchase settlement is not tracked here).
    paidAt: date(
      'paid_at'
    ),

    // Legacy timestamp mirror. occurredOn is the date-only source of truth.
    occurredAt: timestamp(
      'occurred_at'
    ).notNull(),

    // Compatibility date used by existing month/projection views.
    effectiveDate: date(
      'effective_date'
    ).notNull(),

    createdAt: timestamp(
      'created_at'
    )
      .defaultNow()
      .notNull(),

    recurringTransactionId:
    text(
      'recurring_transaction_id'
    ),

    // Scheduled date for payment, independent from occurrence and confirmation.
    dueDate: date(
      'due_date'
    ),
  }
);
