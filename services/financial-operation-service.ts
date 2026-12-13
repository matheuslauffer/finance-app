import { db } from '@/db';

import {
  financialOperations,
} from '@/db/schema/financial-operations';

import {
  transactions,
} from '@/db/schema/transactions';

import {
  installmentPlans,
} from '@/db/schema/installment-plans';

import {
  installments,
} from '@/db/schema/installments';

import {
  calculateInstallmentAmount,
} from '@/lib/installment';

import {
  and,
  eq,
} from 'drizzle-orm';

import {
  CreateFinancialOperationInput,
} from '@/types/create-financial-operation';

import {
  recalculateForecast,
} from './forecast-service';

import {
  getOrCreateFinancialMonth,
} from './financial-month-service';

import {
  financialMonths,
} from '@/db/schema/financial-months';

import {
  entrySessions,
} from '@/db/schema/entry-sessions';

import {
  paymentMethods,
} from '@/db/schema/payment-methods';

import {
  resolveFinancialMonthStatus,
} from '@/lib/financial-month-status';

import {
  ensureFinancialProjectionCoverage,
} from './ensure-financial-projection-coverage-service';

import {
  reconcileRecurringTransaction,
} from './reconcile-recurring-transaction-service';

import {
  resolvePaymentSchedule,
} from '@/lib/payment-schedule';

import {
  parseDateOnlyAsUTCNoon,
} from '@/lib/date';

export async function
createFinancialOperation(
  input: CreateFinancialOperationInput,
) {

  return await db.transaction(

    async (tx) => {

      /*
      1. CREATE OPERATION
      */

      let operation:
        typeof financialOperations.$inferSelect
        | undefined;

      const operationValues = {
        userId: input.userId,
        operationType: input.operationType,
        description: input.description,
        totalAmount: input.amount,
        idempotencyKey: input.idempotencyKey ?? null,
      };

      if (input.idempotencyKey) {
        [operation] = await tx
          .insert(financialOperations)
          .values(operationValues)
          .onConflictDoNothing()
          .returning();

        if (!operation) {
          const [existingOperation] = await tx
            .select()
            .from(financialOperations)
            .where(
              and(
                eq(financialOperations.userId, input.userId),
                eq(
                  financialOperations.idempotencyKey,
                  input.idempotencyKey
                )
              )
            )
            .limit(1);

          if (!existingOperation) {
            throw new Error('Idempotent operation could not be recovered');
          }

          const existingTransactions = await tx
            .select()
            .from(transactions)
            .where(
              eq(
                transactions.financialOperationId,
                existingOperation.id
              )
            );

          return {
            operation: existingOperation,
            transaction: existingTransactions[0] ?? null,
            transactions: existingTransactions,
            idempotentReplay: true,
          };
        }
      } else {
        [operation] = await tx
          .insert(financialOperations)
          .values(operationValues)
          .returning();
      }

      if (!operation) {
        throw new Error('Financial operation was not created');
      }

      if (input.entrySessionId) {
        const [entrySession] = await tx
          .select()
          .from(entrySessions)
          .where(
            and(
              eq(entrySessions.id, input.entrySessionId),
              eq(entrySessions.userId, input.userId),
              eq(entrySessions.status, 'IN_PROGRESS')
            )
          )
          .limit(1);

        if (!entrySession) {
          throw new Error(
            'Entry session not found or is no longer active'
          );
        }

        if (input.occurredOn < entrySession.startDate) {
          throw new Error(
            'Transaction occurrence precedes the entry session'
          );
        }
      }

      /*
      2. RESOLVE FINANCIAL MONTH
      */

      const [paymentMethod] =
        await tx
          .select()
          .from(paymentMethods)
          .where(
            eq(
              paymentMethods.id,
              input.paymentMethodId
            )
          );

      if (!paymentMethod) {
        throw new Error('Payment method not found');
      }

      const schedule = resolvePaymentSchedule({
        occurredOn: input.occurredOn,
        paymentMethod,
      });

      const occurredAt =
        parseDateOnlyAsUTCNoon(input.occurredOn);

      const dueDate =
        input.dueDate ?? schedule.dueDate;

      const financialMonth =
        await getOrCreateFinancialMonth(
          input.userId,
          input.referenceMonth
            ?? input.dueDate?.slice(0, 7)
            ?? schedule.referenceMonth
        );

        if (
          financialMonth.status
          === 'CLOSED'
        ) {

          throw new Error(
            'Financial month is closed'
          );
        }

      /*
      3. SIMPLE TRANSACTION
      */

      if (
        !input.installmentCount
        ||
        input.installmentCount <= 1
      ) {

        const [transaction] =
          await tx

            .insert(
              transactions
            )

            .values({

              userId:
                input.userId,

              financialOperationId:
                operation.id,

              entrySessionId:
                input.entrySessionId ?? null,

              paymentMethodId:
                input.paymentMethodId,

              categoryId:
                input.categoryId,

              financialMonthId:
                financialMonth.id,

              description:
                input.description,

              amount:
                input.amount,

              transactionType:
                input.transactionType,

              status:
                input.status,

              occurredAt:
                occurredAt,

              occurredOn:
                input.occurredOn,

              paidAt:
                input.paidAt
                ?? (
                  paymentMethod.methodType === 'CREDIT_CARD'
                    ? null
                    : input.status === 'CONFIRMED'
                      ? input.occurredOn
                      : null
                ),

              effectiveDate:
                input.effectiveDate
                ?? dueDate,

              dueDate,

              recurringTransactionId:
                input.recurringTransactionId,
            })

            .returning();

        /*
        RECONCILE RECURRING
        */

        await reconcileRecurringTransaction({

          transactionId:
            transaction.id,

          financialMonthId:
            financialMonth.id,

          categoryId:
            input.categoryId,

          amount:
            input.amount,

          recurringTransactionId:
            input.recurringTransactionId,
        });

        /*
        RECALCULATE FORECAST
        */

        await recalculateForecast(
          financialMonth
        );

        return {

          operation,

          transaction,
        };
      }

      /*
      4. INSTALLMENT FLOW
      */

      const installmentAmount =
        calculateInstallmentAmount(

          Number(
            input.amount
          ),

          input.installmentCount,
        );

      const firstReferenceDate =
        new Date(
          `${financialMonth.referenceMonth}-01T00:00:00.000Z`
        );

      function
      getReferenceMonthAtOffset(
        offset: number
      ) {

        return new Date(
          Date.UTC(
            firstReferenceDate.getUTCFullYear(),
            firstReferenceDate.getUTCMonth() + offset,
            1
          )
        )
          .toISOString()
          .slice(0, 7);
      }

      const lastReferenceMonth =
        getReferenceMonthAtOffset(
          input.installmentCount - 1
        );

      const dueDay =
        Number(dueDate.slice(8, 10));

      const [referenceYear, referenceMonthNumber] =
        financialMonth.referenceMonth
          .split('-')
          .map(Number);

      const [dueYear, dueMonthNumber] =
        dueDate
          .slice(0, 7)
          .split('-')
          .map(Number);

      const installmentDueMonthOffset =
        (dueYear - referenceYear) * 12
        + dueMonthNumber
        - referenceMonthNumber;

      function
      getReferenceMonthDate(
        referenceMonth: string,
        monthOffset = 0
      ) {

        const [year, month] =
          referenceMonth
            .split('-')
            .map(Number);

        const date = new Date(
          Date.UTC(
            year,
            month - 1 + monthOffset,
            1
          )
        );

        const targetYear =
          date.getUTCFullYear();

        const targetMonth =
          date.getUTCMonth() + 1;

        const lastDay =
          new Date(
            Date.UTC(
              targetYear,
              targetMonth,
              0
            )
          ).getUTCDate();

        const day =
          Math.min(
            dueDay,
            lastDay
          );

        return [
          String(targetYear).padStart(4, '0'),
          String(targetMonth).padStart(2, '0'),
          String(day).padStart(2, '0'),
        ].join('-');
      }

      /*
      5. CREATE INSTALLMENT PLAN
      */

      const [installmentPlan] =
        await tx

          .insert(
            installmentPlans
          )

          .values({

            financialOperationId:
              operation.id,

            totalAmount:
              input.amount,

            installmentAmount:
              installmentAmount
                .toString(),

            installmentCount:
              input.installmentCount,

            startMonth:
              getReferenceMonthDate(
                financialMonth.referenceMonth,
                installmentDueMonthOffset
              ),

            endMonth:
              getReferenceMonthDate(
                lastReferenceMonth,
                installmentDueMonthOffset
              ),
          })

          .returning();

      const createdTransactions = [];

      /*
      6. CREATE INSTALLMENTS
      */

      let lastInstallmentDate:
        Date | null = null;

      for (
        let i = 0;
        i < input.installmentCount;
        i++
      ) {

        const installmentReferenceMonth =
          getReferenceMonthAtOffset(i);

        const installmentDate =
          getReferenceMonthDate(
            installmentReferenceMonth,
            installmentDueMonthOffset
          );

        lastInstallmentDate =
          new Date(
            `${installmentDate}T00:00:00.000Z`
          );

        let [installmentFinancialMonth] =
          await tx
            .select()
            .from(financialMonths)
            .where(
              and(
                eq(financialMonths.userId, input.userId),
                eq(financialMonths.referenceMonth, installmentReferenceMonth)
              )
            );

        if (!installmentFinancialMonth) {
          const [createdMonth] =
            await tx
              .insert(financialMonths)
              .values({
                userId: input.userId,
                referenceMonth: installmentReferenceMonth,
                projectedIncome: '0',
                projectedExpense: '0',
                projectedBalance: '0',
                committedAmount: '0',
                status: resolveFinancialMonthStatus(installmentReferenceMonth),
              })
              .returning();

          installmentFinancialMonth = createdMonth;
        }

        const transactionStatus =
          input.status === 'CONFIRMED'
          && (
            paymentMethod?.methodType !== 'CREDIT_CARD'
            || i > 0
          )
            ? 'PROJECTED'
            : input.status;

        const [transaction] =
          await tx

            .insert(
              transactions
            )

            .values({

              userId:
                input.userId,

              financialOperationId:
                operation.id,

              entrySessionId:
                input.entrySessionId ?? null,

              paymentMethodId:
                input.paymentMethodId,

              categoryId:
                input.categoryId,

              financialMonthId:
                installmentFinancialMonth.id,

              description:
                `${input.description} (${i + 1}/${input.installmentCount})`,

              amount:
                installmentAmount
                  .toString(),

              transactionType:
                input.transactionType,

              status:
                transactionStatus,

              occurredAt:
                occurredAt,

              occurredOn:
                input.occurredOn,

              paidAt:
                transactionStatus === 'CONFIRMED'
                  ? input.paidAt ?? null
                  : null,

              effectiveDate:
                installmentDate,

              dueDate:
                installmentDate,
            })

            .returning();

        /*
        RECONCILE RECURRING
        */

        await reconcileRecurringTransaction({

          transactionId:
            transaction.id,

          financialMonthId:
            installmentFinancialMonth.id,

          categoryId:
            input.categoryId,

          amount:
            installmentAmount.toString(),
        });

        /*
        CREATE INSTALLMENT RECORD
        */

        await tx

          .insert(
            installments
          )

          .values({

            installmentPlanId:
              installmentPlan.id,

            transactionId:
              transaction.id,

            installmentNumber:
              i + 1,

            dueDate:
              installmentDate,

            amount:
              installmentAmount
                .toString(),

            status:
              'PENDING',
          });

        createdTransactions.push(
          transaction
        );

        /*
        RECALCULATE FORECAST
        */

        await recalculateForecast(
          installmentFinancialMonth
        );
      }

      /*
      7. ENSURE PROJECTION COVERAGE
      */

      if (
        lastInstallmentDate
      ) {

        const lastReferenceMonth =
          lastInstallmentDate

            .toISOString()

            .slice(0, 7);

        await ensureFinancialProjectionCoverage({

          userId:
            input.userId,

          untilReferenceMonth:
            lastReferenceMonth,
        });
      }

      return {

        operation,

        installmentPlan,

        transactions:
          createdTransactions,
      };
    }
  );
}
