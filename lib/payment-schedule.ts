import {
  resolveFinancialReferenceMonth,
} from './resolve-financial-reference-month';

import {
  parseDateOnlyAsUTCNoon,
} from './date';

import type {
  PaymentMethodType,
} from '@/db/schema/enums';

type PaymentMethodSchedule = {
  methodType: PaymentMethodType;

  closingDay: number | null;
  closingMonthOffset?: number;
  dueDay: number | null;
};

type Input = {
  occurredOn: string;
  paymentMethod: PaymentMethodSchedule;
};

function formatMonthDate(
  referenceMonth: string,
  day: number
) {
  const [year, month] = referenceMonth
    .split('-')
    .map(Number);

  const lastDay = new Date(
    Date.UTC(year, month, 0)
  ).getUTCDate();

  const safeDay = Math.min(day, lastDay);

  return [
    String(year).padStart(4, '0'),
    String(month).padStart(2, '0'),
    String(safeDay).padStart(2, '0'),
  ].join('-');
}

export function resolvePaymentSchedule({
  occurredOn,
  paymentMethod,
}: Input) {
  if (
    paymentMethod.methodType === 'CREDIT_CARD'
    && (
      paymentMethod.closingDay == null
      || paymentMethod.dueDay == null
    )
  ) {
    throw new Error(
      'Credit cards need closing and due days configured'
    );
  }

  if (
    paymentMethod.methodType === 'CREDIT_LINE'
    && paymentMethod.dueDay == null
  ) {
    throw new Error(
      'Credit lines need a due day configured'
    );
  }

  const occurredAt = parseDateOnlyAsUTCNoon(occurredOn);
  const referenceMonth = resolveFinancialReferenceMonth({
    occurredAt,
    paymentMethodType: paymentMethod.methodType,
    invoiceClosingDay: paymentMethod.closingDay ?? undefined,
    invoiceClosingMonthOffset:
      paymentMethod.closingMonthOffset,
    invoiceDueDay: paymentMethod.dueDay ?? undefined,
  });

  const hasScheduledDueDate =
    paymentMethod.methodType === 'CREDIT_CARD'
    || paymentMethod.methodType === 'CREDIT_LINE'
    || paymentMethod.dueDay != null;

  const occurredDay = Number(occurredOn.slice(8, 10));
  const dueDate = hasScheduledDueDate
    ? formatMonthDate(
        referenceMonth,
        paymentMethod.dueDay
          ?? occurredDay
      )
    : occurredOn;

  return {
    referenceMonth,
    dueDate,
  };
}
