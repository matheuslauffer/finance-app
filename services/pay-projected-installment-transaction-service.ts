import {
  db,
} from '@/db';

import {
  financialMonths,
} from '@/db/schema/financial-months';

import {
  installments,
} from '@/db/schema/installments';

import {
  transactions,
} from '@/db/schema/transactions';

import {
  getOrCreateFinancialMonth,
} from '@/services/financial-month-service';

import {
  recalculateFinancialMonth,
} from '@/services/recalculate-financial-month';

import {
  and,
  eq,
} from 'drizzle-orm';

type Input = {
  userId: string;
  transactionId: string;
  paidAt?: string | null;
};

export async function
payProjectedInstallmentTransaction({
  userId,
  transactionId,
  paidAt,
}: Input) {

  const paymentDateText =
    paidAt
    || new Date()
      .toISOString()
      .split('T')[0];

  const [existing] =
    await db

      .select({

        transaction:
          transactions,

        financialMonth:
          financialMonths,

        installmentId:
          installments.id,

      })

      .from(transactions)

      .innerJoin(

        installments,

        eq(
          installments.transactionId,
          transactions.id
        )
      )

      .innerJoin(

        financialMonths,

        eq(
          financialMonths.id,
          transactions.financialMonthId
        )
      )

      .where(
        and(

          eq(
            transactions.id,
            transactionId
          ),

          eq(
            transactions.userId,
            userId
          )
        )
      );

  if (!existing) {

    throw new Error(
      'Projected installment transaction not found'
    );
  }

  if (
    existing.transaction.status
    !== 'PROJECTED'
  ) {

    return;
  }

  const targetFinancialMonth =
    await getOrCreateFinancialMonth(
      userId,
      paymentDateText.slice(0, 7)
    );

  await db

    .update(transactions)

    .set({

      financialMonthId:
        targetFinancialMonth.id,

      status:
        'CONFIRMED',

      paidAt:
        paymentDateText,

      effectiveDate:
        paymentDateText,
    })

    .where(
      eq(
        transactions.id,
        transactionId
      )
    );

  await db

    .update(installments)

    .set({

      status:
        'PAID',
    })

    .where(
      eq(
        installments.transactionId,
        transactionId
      )
    );

  await recalculateFinancialMonth(
    existing.transaction.financialMonthId
  );

  if (
    targetFinancialMonth.id
    !== existing.transaction.financialMonthId
  ) {

    await recalculateFinancialMonth(
      targetFinancialMonth.id
    );
  }
}
