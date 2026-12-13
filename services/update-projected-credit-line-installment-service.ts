import { db } from '@/db';

import {
  installments,
} from '@/db/schema/installments';

import {
  paymentMethods,
} from '@/db/schema/payment-methods';

import {
  transactions,
} from '@/db/schema/transactions';

import {
  and,
  eq,
} from 'drizzle-orm';

import {
  recalculateFinancialMonth,
} from './recalculate-financial-month';

type Input = {
  userId: string;
  transactionId: string;
  amount: string;
};

export async function updateProjectedCreditLineInstallment({
  userId,
  transactionId,
  amount,
}: Input) {
  const [existing] = await db
    .select({
      financialMonthId: transactions.financialMonthId,
      transactionStatus: transactions.status,
      transactionType: transactions.transactionType,
      paymentMethodType: paymentMethods.methodType,
      installmentStatus: installments.status,
    })
    .from(transactions)
    .innerJoin(
      installments,
      eq(installments.transactionId, transactions.id)
    )
    .innerJoin(
      paymentMethods,
      eq(paymentMethods.id, transactions.paymentMethodId)
    )
    .where(
      and(
        eq(transactions.id, transactionId),
        eq(transactions.userId, userId)
      )
    );

  if (
    !existing
    || existing.paymentMethodType !== 'CREDIT_LINE'
    || existing.transactionType !== 'EXPENSE'
  ) {
    throw new Error('Projected credit line installment not found');
  }

  if (
    existing.transactionStatus !== 'PROJECTED'
    || existing.installmentStatus !== 'PENDING'
  ) {
    throw new Error('Projected credit line installment is no longer pending');
  }

  await db.transaction(async (tx) => {
    const [updatedTransaction] = await tx
      .update(transactions)
      .set({ amount })
      .where(
        and(
          eq(transactions.id, transactionId),
          eq(transactions.userId, userId),
          eq(transactions.status, 'PROJECTED')
        )
      )
      .returning({ id: transactions.id });

    if (!updatedTransaction) {
      throw new Error('Projected credit line installment is no longer pending');
    }

    const [updatedInstallment] = await tx
      .update(installments)
      .set({ amount })
      .where(
        and(
          eq(installments.transactionId, transactionId),
          eq(installments.status, 'PENDING')
        )
      )
      .returning({ id: installments.id });

    if (!updatedInstallment) {
      throw new Error('Projected credit line installment is no longer pending');
    }
  });

  await recalculateFinancialMonth(existing.financialMonthId);
}
