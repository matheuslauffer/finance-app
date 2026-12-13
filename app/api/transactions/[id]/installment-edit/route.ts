import {
  auth,
} from '@clerk/nextjs/server';

import {
  NextResponse,
} from 'next/server';

import {
  updateProjectedCreditLineInstallment,
} from '@/services/update-projected-credit-line-installment-service';

type Props = {
  params: Promise<{
    id: string;
  }>;
};

export async function POST(
  request: Request,
  { params }: Props
) {
  const session = await auth();

  if (!session.userId) {
    return NextResponse.json(
      { error: 'Unauthorized' },
      { status: 401 }
    );
  }

  const { id } = await params;
  const formData = await request.formData();
  const amount = formData.get('amount')?.toString() ?? '';

  if (
    !/^\d+(?:\.\d{1,2})?$/.test(amount)
    || !Number.isFinite(Number(amount))
    || Number(amount) <= 0
  ) {
    return NextResponse.json(
      { error: 'Invalid installment amount' },
      { status: 400 }
    );
  }

  try {
    await updateProjectedCreditLineInstallment({
      userId: session.userId,
      transactionId: id,
      amount,
    });
  } catch (error) {
    if (
      error instanceof Error
      && error.message === 'Projected credit line installment not found'
    ) {
      return NextResponse.json(
        { error: 'Installment not found' },
        { status: 404 }
      );
    }

    if (
      error instanceof Error
      && error.message === 'Projected credit line installment is no longer pending'
    ) {
      return NextResponse.json(
        { error: 'Installment is no longer pending' },
        { status: 409 }
      );
    }

    throw error;
  }

  return NextResponse.redirect(
    new URL('/dashboard', request.url),
    303
  );
}
