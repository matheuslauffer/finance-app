import {
  createFinancialOperation,
} from '@/services/financial-operation-service';

import {
  updateFinancialOperation,
} from '@/services/update-financial-operation-service';

import { db } from '@/db';

import {
  transactions,
} from '@/db/schema/transactions';

import {
  desc,
} from 'drizzle-orm';

import {
  auth,
} from '@clerk/nextjs/server';

import {
  createRecurrence,
} from '@/services/create-recurrence-service';

import {
  normalizeDueDay,
  normalizeWeekDay,
} from '@/lib/recurrence-due-date';

import {
  parseDateOnlyAsUTCNoon,
} from '@/lib/date';

import {
  NextResponse,
} from 'next/server';

export async function GET() {

  const result =
    await db
      .select()
      .from(transactions)
      .orderBy(
        desc(
          transactions.createdAt
        )
      );

  return Response.json(result);
}

export async function POST(
  request: Request
) {

  const formData =
    await request.formData();

  const transactionId =
    formData.get(
      'transactionId'
    ) as string | null;

  const { userId } =
    await auth();

  if (!userId) {

    return Response.json(
      {
        error:
          'Unauthorized',
      },

      {
        status: 401,
      }
    );
  }

  const isRecurring =
    formData.get(
      'isRecurring'
    ) === 'on';

  const entrySessionId = String(
    formData.get('entrySessionId') ?? ''
  );

  const idempotencyKey = String(
    formData.get('idempotencyKey') ?? ''
  );

  /*
  DATES
  */

  const occurredOn =
    String(
      formData.get('occurredOn')
      ?? formData.get('effectiveDate')
      ?? ''
    );

  const dueDate =
    formData.get('dueDate')?.toString()
    || undefined;

  try {
    parseDateOnlyAsUTCNoon(occurredOn);
    if (dueDate) {
      parseDateOnlyAsUTCNoon(dueDate);
    }
  } catch {
    return Response.json(
      { error: 'Invalid occurrence or due date' },
      { status: 400 }
    );
  }

  /*
  INSTALLMENTS
  */

  const installmentCount =

    formData.get(
      'installmentCount'
    ) === 'custom'

      ? Number(

          formData.get(
            'customInstallmentCount'
          )
        )

      : Number(

          formData.get(
            'installmentCount'
          ) ?? 1
        );

  /*
  UPDATE
  */

  if (
    transactionId
  ) {

    const updated =
      await updateFinancialOperation({

        transactionId,

        paymentMethodId:
          formData.get(
            'paymentMethodId'
          ) as string,

        categoryId:
          formData.get(
            'categoryId'
          ) as string,

        description:
          formData.get(
            'description'
          ) as string,

        amount:
          formData.get(
            'amount'
          ) as string,

        transactionType:
          formData.get(
            'transactionType'
          ) as
            | 'INCOME'
            | 'EXPENSE',

        occurredOn,

        dueDate,
      });

    return Response.json(
      updated
    );
  }

  /*
  RECURRING
  */

  if (
    isRecurring
  ) {

    await createRecurrence({

      userId,

      categoryId:
        formData.get(
          'categoryId'
        ) as string,

      paymentMethodId:
        formData.get(
          'paymentMethodId'
        ) as string,

      description:
        formData.get(
          'description'
        ) as string,

      amount:
        formData.get(
          'amount'
        ) as string,

      frequency:
        formData.get(
          'frequency'
        ) as
          | 'DAILY'
          | 'WEEKLY'
          | 'BIWEEKLY'
          | 'MONTHLY'
          | 'YEARLY',

      transactionType:
        formData.get(
          'transactionType'
        ) as
          | 'INCOME'
          | 'EXPENSE',

      nextOccurrence:
        dueDate ?? occurredOn,

      dueDay:
        normalizeDueDay(
          parseDateOnlyAsUTCNoon(
            dueDate ?? occurredOn
          ).getUTCDate()
        ),

      weekDay:
        formData.get(
          'frequency'
        ) === 'WEEKLY'
          ? normalizeWeekDay(
              parseDateOnlyAsUTCNoon(
                dueDate ?? occurredOn
              ).getUTCDay()
            )
          : null,
    });

    return Response.redirect(
      new URL(
        '/recurring-transactions',
        request.url
      )
    );
  }

  /*
  CREATE
  */

  try {
    if (!isRecurring && !transactionId) {
      if (!entrySessionId || !idempotencyKey) {
        return NextResponse.json(
          { error: 'An active entry session and idempotency key are required' },
          { status: 400 }
        );
      }
    }

    await createFinancialOperation({

    userId,

    paymentMethodId:
      formData.get(
        'paymentMethodId'
      ) as string,

    categoryId:
    (
      formData.get(
        'categoryId'
      )

      ||

      formData.get(
        'subcategoryId'
      )

      ||

      formData.get(
        'mainCategoryId'
      )
    ) as string,

    description:
      formData.get(
        'description'
      ) as string,

    amount:
      formData.get(
        'amount'
      ) as string,

    operationType:
      installmentCount > 1

        ? 'INSTALLMENT_PURCHASE'

        : 'PURCHASE',

    transactionType:
      formData.get(
        'transactionType'
      ) as
        | 'INCOME'
        | 'EXPENSE',

    status:
      'CONFIRMED',

    occurredOn,

    dueDate,

    installmentCount,
    entrySessionId,
    idempotencyKey,
    });
  } catch (error) {
    if (
      error instanceof Error
      && error.message.includes('days configured')
    ) {
      return Response.json(
        { error: error.message },
        { status: 400 }
      );
    }

    if (
      error instanceof Error
      && error.message === 'Transaction occurrence precedes the entry session'
    ) {
      return NextResponse.redirect(
        new URL('/transactions/new?sessionError=before-start', request.url),
        303
      );
    }

    if (
      error instanceof Error
      && error.message === 'Entry session not found or is no longer active'
    ) {
      return NextResponse.redirect(
        new URL('/transactions/new?sessionError=closed', request.url),
        303
      );
    }

    throw error;
  }

  const redirectUrl = new URL('/transactions/new', request.url);
  if (formData.get('rememberSelection') === 'on') {
    const paymentMethodId = String(formData.get('paymentMethodId') ?? '');
    const categoryId = String(
      formData.get('categoryId')
      || formData.get('subcategoryId')
      || formData.get('mainCategoryId')
      || ''
    );
    if (paymentMethodId) {
      redirectUrl.searchParams.set('paymentMethodId', paymentMethodId);
    }
    if (categoryId) {
      redirectUrl.searchParams.set('categoryId', categoryId);
    }
  }

  return NextResponse.redirect(redirectUrl, 303);
}
