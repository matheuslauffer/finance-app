export type CreateFinancialOperationInput =
{
  userId: string;

  paymentMethodId: string;

  categoryId: string;

  description: string;

  amount: string;

  installmentCount?: number;

  operationType:
    | 'PURCHASE'
    | 'PIX_CREDIT'
    | 'BOLETO_CREDIT'
    | 'INSTALLMENT_PURCHASE'
    | 'SIMPLE';

  transactionType:
    | 'INCOME'
    | 'EXPENSE';

  status:
    | 'PROJECTED'
    | 'CONFIRMED';

  occurredOn: string;

  paidAt?: string | null;

  effectiveDate?: string;

  dueDate?: string;

  referenceMonth?: string;

  recurringTransactionId?: string;

  entrySessionId?: string;

  idempotencyKey?: string;
};
