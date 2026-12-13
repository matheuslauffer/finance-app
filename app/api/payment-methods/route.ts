import {
  auth,
} from '@clerk/nextjs/server';

import {
  NextResponse,
} from 'next/server';

import { db } from '@/db';

import {
  paymentMethods,
} from '@/db/schema/payment-methods';

import type {
  PaymentMethodType,
} from '../../../db/schema/enums';

import {
  paymentMethodTypeEnum,
} from '@/db/schema/enums';

export async function
POST(
  request: Request
) {

  const session =
    await auth();

  const userId =
    session.userId;

  if (!userId) {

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

  const formData =
    await request.formData();

  const methodType =
    String(formData.get('methodType') ?? '');

  const parseOptionalDay = (key: string) => {
    const rawValue = formData.get(key)?.toString();
    if (!rawValue) return null;

    const value = Number(rawValue);
    return Number.isInteger(value) && value >= 1 && value <= 31
      ? value
      : Number.NaN;
  };

  const closingDay = parseOptionalDay('closingDay');
  const dueDay = parseOptionalDay('dueDay');
  const closingMonthOffset = Number(
    formData.get('closingMonthOffset') ?? 0
  );

  if (
    !paymentMethodTypeEnum.enumValues.includes(
      methodType as PaymentMethodType
    )
    || Number.isNaN(closingDay)
    || Number.isNaN(dueDay)
    || (
      methodType === 'CREDIT_CARD'
      && ![0, 1].includes(closingMonthOffset)
    )
    || (
      methodType === 'CREDIT_CARD'
      && (closingDay == null || dueDay == null)
    )
    || (
      methodType === 'CREDIT_LINE'
      && dueDay == null
    )
  ) {
    return NextResponse.redirect(
      new URL('/payment-methods/new?error=calendar', request.url),
      303
    );
  }

  await db

  .insert(
    paymentMethods
  )

  .values({

    userId,

    name:
      formData.get(
        'name'
      ) as string,

    methodType:
      methodType as PaymentMethodType,

    supportsInstallments:
      formData.get(
        'supportsInstallments'
      ) === 'on',

    closingDay,

    closingMonthOffset:
      methodType === 'CREDIT_CARD'
        ? closingMonthOffset
        : 0,

    dueDay,

    requiresManualPayment:
      formData.get(
        'requiresManualPayment'
      ) === 'on',
  });

  return NextResponse.redirect(

    new URL(
      '/payment-methods',
      request.url
    )
  );
}
