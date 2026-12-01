import {
  auth,
} from '@clerk/nextjs/server';

import {
  NextResponse,
} from 'next/server';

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
      ?? '/dashboard',

      request.url
    ),

    303
  );
}

type Props = {
  params: Promise<{
    id: string;
  }>;
};

export async function
POST(
  request: Request,

  {
    params,
  }: Props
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

  const { id } =
    await params;

  const formData =
    await request.formData();

  const paidAt =
    formData.get(
      'paidAt'
    )?.toString()
    || new Date()
      .toISOString()
      .split('T')[0];

  try {
    parseDateOnlyAsUTCNoon(paidAt);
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

  try {

    await payProjectedInstallmentTransaction({

      userId:
        session.userId,

      transactionId:
        id,

      paidAt,
    });
  } catch (error) {

    if (
      error instanceof Error
      &&
      error.message
      === 'Projected installment transaction not found'
    ) {

      return NextResponse.json(

        {
          error:
            'Transaction not found',
        },

        {
          status: 404,
        }
      );
    }

    throw error;
  }

  return redirectBack(
    request
  );
}
