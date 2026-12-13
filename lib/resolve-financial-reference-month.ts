type Input = {

  occurredAt: Date;

  paymentMethodType:
    | 'DEBIT'
    | 'CREDIT_CARD'
    | 'PIX'
    | 'BANK_TRANSFER'
    | 'BOLETO'
    | 'CREDIT_LINE'
    | 'AUTO_DEBIT';

  invoiceClosingDay?: number;

  invoiceClosingMonthOffset?: number;

  invoiceDueDay?: number;
};

export function
resolveFinancialReferenceMonth({
  occurredAt,
  paymentMethodType,
  invoiceClosingDay,
  invoiceClosingMonthOffset = 0,
  invoiceDueDay,
}: Input) {

  /*
  NON CREDIT CARD
  */

  if (
    paymentMethodType === 'CREDIT_LINE'
  ) {

    return new Date(
      Date.UTC(
        occurredAt.getUTCFullYear(),
        occurredAt.getUTCMonth() + 1,
        invoiceDueDay ?? 1
      )
    )
      .toISOString()
      .slice(0, 7);
  }

  if (
    paymentMethodType !== 'CREDIT_CARD'
  ) {

    if (invoiceDueDay != null) {

      const dueMonthOffset =
        invoiceDueDay >= occurredAt.getUTCDate()
          ? 0
          : 1;

      return new Date(
        Date.UTC(
          occurredAt.getUTCFullYear(),
          occurredAt.getUTCMonth() + dueMonthOffset,
          1
        )
      )
        .toISOString()
        .slice(0, 7);
    }

    return occurredAt

      .toISOString()

      .slice(0, 7);
  }

  const purchaseDay =
    occurredAt.getUTCDate();

  const goesToNextInvoice =

    invoiceClosingDay != null

    &&

    purchaseDay >= invoiceClosingDay;

  /*
  CREDIT CARD ALWAYS
  AFFECTS NEXT MONTH
  */

  const invoiceMonthOffset = Math.max(
    0,
    (
      goesToNextInvoice
        ? 2
        : 1
    ) - invoiceClosingMonthOffset
  );

  const competencyDate =
    new Date(
      Date.UTC(
        occurredAt.getUTCFullYear(),
        occurredAt.getUTCMonth() + invoiceMonthOffset,
        invoiceDueDay ?? 1
      )
    );


  return competencyDate

    .toISOString()

    .slice(0, 7);
}
