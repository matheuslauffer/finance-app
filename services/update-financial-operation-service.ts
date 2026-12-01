import { db } from '@/db';

import {
  transactions,
} from '@/db/schema/transactions';

import {
  financialMonths,
} from '@/db/schema/financial-months';

import {
  eq,
} from 'drizzle-orm';

import {
  getOrCreateFinancialMonth,
} from './financial-month-service';

import {
  recalculateFinancialMonth,
} from './recalculate-financial-month';

import {
  parseDateOnlyAsUTCNoon,
} from '@/lib/date';

import {
  paymentMethods,
} from '@/db/schema/payment-methods';

import {
  resolvePaymentSchedule,
} from '@/lib/payment-schedule';

type Input = {

  transactionId:
    string;

  paymentMethodId:
    string;

  categoryId:
    string;

  description:
    string;

  amount:
    string;

  transactionType:
    | 'INCOME'
    | 'EXPENSE';

  occurredOn:
    string;

  dueDate:
    string | undefined;
};

export async function
updateFinancialOperation({
  transactionId,
  paymentMethodId,
  categoryId,
  description,
  amount,
  transactionType,
  occurredOn,
  dueDate,
}: Input) {

  /*
  CURRENT TRANSACTION
  */

  const [current] =
    await db

      .select()

      .from(
        transactions
      )

      .where(
        eq(
          transactions.id,

          transactionId
        )
      );

  if (!current) {

    throw new Error(
      'Transaction not found.'
    );
  }

  /*
  CURRENT FINANCIAL MONTH
  */

  const [currentFinancialMonth] =
    await db

      .select()

      .from(financialMonths)

      .where(
        eq(
          financialMonths.id,
          current.financialMonthId
        )
      );

  /*
  BLOCK CLOSED MONTH
  */

  if (
    currentFinancialMonth
    ?.status
    === 'CLOSED'
  ) {

    throw new Error(
      'Financial month is closed'
    );
  }

  /*
  NEW MONTH
  */

  const occurredAt =
    parseDateOnlyAsUTCNoon(
      occurredOn
    );

  const [paymentMethod] =
    await db
      .select()
      .from(paymentMethods)
      .where(eq(paymentMethods.id, paymentMethodId));

  if (!paymentMethod) {
    throw new Error('Payment method not found.');
  }

  const schedule = resolvePaymentSchedule({
    occurredOn,
    paymentMethod,
  });

  const resolvedDueDate =
    dueDate
    ?? (
      current.paymentMethodId === paymentMethodId
      && current.occurredOn === occurredOn
      && current.dueDate
        ? current.dueDate
        : schedule.dueDate
    );
  const referenceMonth = current.paidAt
    ? current.paidAt.slice(0, 7)
    : resolvedDueDate.slice(0, 7);

  const financialMonth =
    await getOrCreateFinancialMonth(
      current.userId,
      referenceMonth
    );

  /*
  UPDATE TRANSACTION
  */

  const [updated] =
    await db

      .update(
        transactions
      )

      .set({

        paymentMethodId,

        categoryId,

        description,

        amount,

        transactionType,

        occurredOn,

        dueDate:
          resolvedDueDate,

        effectiveDate:
          current.paidAt ?? resolvedDueDate,

        financialMonthId:
          financialMonth.id,

        occurredAt,
      })

      .where(
        eq(
          transactions.id,

          transactionId
        )
      )

      .returning();

  /*
  RECALCULATE OLD MONTH
  */

  await recalculateFinancialMonth(
    current.financialMonthId
  );

  /*
  RECALCULATE NEW MONTH
  */

  if (
    current.financialMonthId
    !== financialMonth.id
  ) {

    await recalculateFinancialMonth(
      financialMonth.id
    );
  }

  return updated;
}
