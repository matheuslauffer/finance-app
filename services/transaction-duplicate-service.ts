import { db } from '@/db';

import {
  transactions,
} from '@/db/schema/transactions';

import {
  and,
  desc,
  eq,
  ne,
} from 'drizzle-orm';

import {
  normalizeTransactionDescription,
} from '@/lib/normalize-transaction-description';

type Input = {
  userId: string;
  description: string;
  amount: string;
  occurredOn: string;
  paymentMethodId: string;
};

export async function findPossibleDuplicateTransaction({
  userId,
  description,
  amount,
  occurredOn,
  paymentMethodId,
}: Input) {
  const normalizedDescription =
    normalizeTransactionDescription(description);

  if (!normalizedDescription) {
    return null;
  }

  const candidates = await db
    .select({
      id: transactions.id,
      description: transactions.description,
      amount: transactions.amount,
      occurredOn: transactions.occurredOn,
      createdAt: transactions.createdAt,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.occurredOn, occurredOn),
        eq(transactions.amount, amount),
        eq(transactions.paymentMethodId, paymentMethodId),
        ne(transactions.status, 'CANCELLED')
      )
    )
    .orderBy(desc(transactions.createdAt))
    .limit(100);

  return candidates.find(
    (candidate) =>
      normalizeTransactionDescription(candidate.description)
      === normalizedDescription
  ) ?? null;
}
