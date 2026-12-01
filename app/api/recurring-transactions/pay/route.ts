import {
  auth,
} from '@clerk/nextjs/server';

import {
  NextResponse,
} from 'next/server';

import {
  payRecurringTransaction,
} from '@/services/pay-recurring-transaction-service';

import {
  payProjectedInstallmentTransaction,
} from '@/services/pay-projected-installment-transaction-service';

import {
  parseDateOnlyAsUTCNoon,
} from '@/lib/date';

function
redirectBack(
  request: Request
) {

  return NextResponse.redirect(

    new URL(

      request.headers.get('referer')
      ?? '/projections',

      request.url
    ),

    303
  );
}

export async function
POST(
  request: Request
) {

  const session =
    await auth();

  if (!session.userId) {

    return NextResponse.json(

      {
        error:
          'Unauthorized',
      },

      {
        status: 401,
      }
    );
  }

  /*
  FORM DATA
  */

  const formData =
    await request.formData();

  const recurringTransactionId =
    String(
      formData.get(
        'recurringTransactionId'
      )
    );

  const paidAt =
    formData.get(
      'paidAt'
    )?.toString()
    || null;

  /*
  VALIDATION
  */

  if (
    !recurringTransactionId
    ||
    recurringTransactionId === 'null'
    ||
    recurringTransactionId === 'undefined'
  ) {

    return NextResponse.json(

      {
        error:
          'Recurring transaction id is required',
      },

      {
        status: 400,
      }
    );
  }

  try {
    if (paidAt) {
      parseDateOnlyAsUTCNoon(paidAt);
    }
  } catch {

    return NextResponse.json(

      {
        error:
          'Invalid payment date',
      },

      {
        status: 400,
      }
    );
  }

  /*
  PAY
  */

  try {

    await payRecurringTransaction({

      userId:
        session.userId,

      recurringTransactionId,

      paidAt,
    });
  } catch (error) {

    if (
      error instanceof Error
      &&
      error.message
      === 'Recurring transaction not found'
    ) {

      try {

        await payProjectedInstallmentTransaction({

          userId:
            session.userId,

          transactionId:
            recurringTransactionId,

          paidAt,
        });
      } catch (fallbackError) {

        if (
          fallbackError instanceof Error
          &&
          fallbackError.message
          === 'Projected installment transaction not found'
        ) {

          return NextResponse.json(

            {
              error:
                'Recurring transaction not found',
            },

            {
              status: 404,
            }
          );
        }

        throw fallbackError;
      }
    } else {

      throw error;
    }
  }

  /*
  REDIRECT BACK
  */

  return redirectBack(
    request
  );
}
