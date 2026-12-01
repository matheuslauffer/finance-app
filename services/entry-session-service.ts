import { db } from '@/db';

import {
  entrySessions,
} from '@/db/schema/entry-sessions';

import {
  transactions,
} from '@/db/schema/transactions';

import {
  and,
  desc,
  eq,
  ne,
  sql,
} from 'drizzle-orm';

import {
  addDaysToDateOnly,
  parseDateOnlyAsUTCNoon,
} from '@/lib/date';

function getTodayInSaoPaulo() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value])
  );

  return `${values.year}-${values.month}-${values.day}`;
}

export async function getEntrySessionPageData(
  userId: string
) {
  const [activeSession] = await db
    .select()
    .from(entrySessions)
    .where(
      and(
        eq(entrySessions.userId, userId),
        eq(entrySessions.status, 'IN_PROGRESS')
      )
    )
    .orderBy(desc(entrySessions.createdAt))
    .limit(1);

  const [lastCompletedSession] = await db
    .select()
    .from(entrySessions)
    .where(
      and(
        eq(entrySessions.userId, userId),
        eq(entrySessions.status, 'COMPLETED')
      )
    )
    .orderBy(
      desc(entrySessions.endDate),
      desc(entrySessions.completedAt)
    )
    .limit(1);

  const today = getTodayInSaoPaulo();
  const suggestedStartDate = lastCompletedSession?.endDate
    ? addDaysToDateOnly(lastCompletedSession.endDate, 1)
    : today;

  if (!activeSession) {
    return {
      activeSession: null,
      lastCompletedSession: lastCompletedSession ?? null,
      suggestedStartDate,
      today,
      transactionCount: 0,
      recentTransactions: [],
    };
  }

  const [countResult] = await db
    .select({
      count: sql<string>`count(distinct coalesce(
        ${transactions.financialOperationId}::text,
        ${transactions.id}::text
      ))`,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.entrySessionId, activeSession.id),
        ne(transactions.status, 'CANCELLED')
      )
    );

  const recentTransactionRows = await db
    .select({
      id: transactions.id,
      financialOperationId: transactions.financialOperationId,
      description: transactions.description,
      amount: transactions.amount,
      transactionType: transactions.transactionType,
      occurredOn: transactions.occurredOn,
      createdAt: transactions.createdAt,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.entrySessionId, activeSession.id),
        ne(transactions.status, 'CANCELLED')
      )
    )
    .orderBy(desc(transactions.createdAt), desc(transactions.id))
    .limit(32);

  const seenOperations = new Set<string>();
  const recentTransactions = recentTransactionRows
    .filter((transaction) => {
      const operationKey = transaction.financialOperationId ?? transaction.id;
      if (seenOperations.has(operationKey)) {
        return false;
      }
      seenOperations.add(operationKey);
      return true;
    })
    .slice(0, 8)
    .map((transaction) => ({
      id: transaction.id,
      description: transaction.description,
      amount: transaction.amount,
      transactionType: transaction.transactionType,
      occurredOn: transaction.occurredOn,
      createdAt: transaction.createdAt,
    }));

  return {
    activeSession,
    lastCompletedSession: lastCompletedSession ?? null,
    suggestedStartDate,
    today,
    transactionCount: Number(countResult?.count ?? 0),
    recentTransactions,
  };
}

export async function startEntrySession({
  userId,
  startDate,
}: {
  userId: string;
  startDate: string;
}) {
  parseDateOnlyAsUTCNoon(startDate);

  if (startDate > getTodayInSaoPaulo()) {
    throw new Error('Session start date cannot be in the future');
  }

  const [existing] = await db
    .select()
    .from(entrySessions)
    .where(
      and(
        eq(entrySessions.userId, userId),
        eq(entrySessions.status, 'IN_PROGRESS')
      )
    )
    .limit(1);

  if (existing) {
    return existing;
  }

  const [created] = await db
    .insert(entrySessions)
    .values({
      userId,
      startDate,
      status: 'IN_PROGRESS',
    })
    .onConflictDoNothing()
    .returning();

  if (created) {
    return created;
  }

  const [concurrentSession] = await db
    .select()
    .from(entrySessions)
    .where(
      and(
        eq(entrySessions.userId, userId),
        eq(entrySessions.status, 'IN_PROGRESS')
      )
    )
    .limit(1);

  if (!concurrentSession) {
    throw new Error('Could not start entry session');
  }

  return concurrentSession;
}

export async function completeEntrySession({
  userId,
  sessionId,
  endDate,
}: {
  userId: string;
  sessionId: string;
  endDate: string;
}) {
  parseDateOnlyAsUTCNoon(endDate);

  if (endDate > getTodayInSaoPaulo()) {
    throw new Error('Session end date cannot be in the future');
  }

  const [session] = await db
    .select()
    .from(entrySessions)
    .where(
      and(
        eq(entrySessions.id, sessionId),
        eq(entrySessions.userId, userId),
        eq(entrySessions.status, 'IN_PROGRESS')
      )
    )
    .limit(1);

  if (!session) {
    throw new Error('Entry session not found or already completed');
  }

  if (endDate < session.startDate) {
    throw new Error('Session end date precedes its start date');
  }

  const [latestOccurrence] = await db
    .select({
      date: sql<string | null>`max(${transactions.occurredOn})`,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.entrySessionId, sessionId),
        ne(transactions.status, 'CANCELLED')
      )
    );

  if (latestOccurrence?.date && endDate < latestOccurrence.date) {
    throw new Error('Session end date precedes a recorded transaction');
  }

  const [completed] = await db
    .update(entrySessions)
    .set({
      endDate,
      status: 'COMPLETED',
      completedAt: new Date(),
    })
    .where(
      and(
        eq(entrySessions.id, sessionId),
        eq(entrySessions.userId, userId),
        eq(entrySessions.status, 'IN_PROGRESS')
      )
    )
    .returning();

  if (!completed) {
    throw new Error('Entry session could not be completed');
  }

  return completed;
}

export async function updateEntrySessionStartDate({
  userId,
  sessionId,
  startDate,
}: {
  userId: string;
  sessionId: string;
  startDate: string;
}) {
  parseDateOnlyAsUTCNoon(startDate);

  if (startDate > getTodayInSaoPaulo()) {
    throw new Error('Session start date cannot be in the future');
  }

  const [session] = await db
    .select()
    .from(entrySessions)
    .where(
      and(
        eq(entrySessions.id, sessionId),
        eq(entrySessions.userId, userId),
        eq(entrySessions.status, 'IN_PROGRESS')
      )
    )
    .limit(1);

  if (!session) {
    throw new Error('Entry session not found or is no longer active');
  }

  const [existingTransaction] = await db
    .select({ id: transactions.id })
    .from(transactions)
    .where(
      and(
        eq(transactions.entrySessionId, sessionId),
        ne(transactions.status, 'CANCELLED')
      )
    )
    .limit(1);

  if (existingTransaction) {
    throw new Error('Session start date cannot be changed after adding transactions');
  }

  const [updated] = await db
    .update(entrySessions)
    .set({ startDate })
    .where(
      and(
        eq(entrySessions.id, sessionId),
        eq(entrySessions.userId, userId),
        eq(entrySessions.status, 'IN_PROGRESS')
      )
    )
    .returning();

  if (!updated) {
    throw new Error('Entry session could not be updated');
  }

  return updated;
}
