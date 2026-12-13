import {
  auth,
} from '@clerk/nextjs/server';

import {
  NextResponse,
} from 'next/server';

import {
  updatePaymentMethod,
} from '@/services/update-payment-method-service';

import {
  paymentMethodTypeEnum,
  type PaymentMethodType,
} from '@/db/schema/enums';

type Props = {

  params: Promise<{
    id: string;
  }>;
};

export async function
POST(
  request: Request,
  { params }: Props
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

  const {
    id,
  } = await params;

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
      new URL(`/payment-methods/${id}/edit?error=calendar`, request.url),
      303
    );
  }

  await updatePaymentMethod({

    id,

    userId:
      session.userId,

    name: formData.get('name') as string,

    methodType: methodType as PaymentMethodType,

    closingDay,

    closingMonthOffset:
      methodType === 'CREDIT_CARD'
        ? closingMonthOffset
        : 0,

    dueDay,

    supportsInstallments:
      formData.get(
        'supportsInstallments'
      ) === 'on',

    requiresManualPayment:
      formData.get(
        'requiresManualPayment'
      ) === 'on',

    isActive:
      formData.get(
        'isActive'
      ) === 'on',
  });

  return NextResponse.redirect(
    new URL(
      '/payment-methods',
      request.url
    )
  );
}
