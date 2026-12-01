import {
  auth,
} from '@clerk/nextjs/server';

import {
  NextResponse,
} from 'next/server';

import {
  parseDateOnlyAsUTCNoon,
} from '@/lib/date';

import {
  findPossibleDuplicateTransaction,
} from '@/services/transaction-duplicate-service';

export async function POST(request: Request) {
  const { userId } = await auth();

  if (!userId) {
    return NextResponse.json(
      { error: 'Unauthorized' },
      { status: 401 }
    );
  }

  const formData = await request.formData();
  const description = String(formData.get('description') ?? '');
  const amount = String(formData.get('amount') ?? '');
  const occurredOn = String(formData.get('occurredOn') ?? '');
  const paymentMethodId = String(
    formData.get('paymentMethodId') ?? ''
  );

  if (
    !description.trim()
    || !paymentMethodId
    || !Number.isFinite(Number(amount))
    || Number(amount) <= 0
  ) {
    return NextResponse.json(
      { error: 'Invalid duplicate check fields' },
      { status: 400 }
    );
  }

  try {
    parseDateOnlyAsUTCNoon(occurredOn);
  } catch {
    return NextResponse.json(
      { error: 'Invalid occurrence date' },
      { status: 400 }
    );
  }

  const duplicate = await findPossibleDuplicateTransaction({
    userId,
    description,
    amount,
    occurredOn,
    paymentMethodId,
  });

  return NextResponse.json({ duplicate });
}
