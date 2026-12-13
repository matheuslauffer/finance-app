'use client';

import {
  useState,
  useRef,
} from 'react';

import type {
  FormEvent,
} from 'react';

import {
  SubmitButton,
} from './submit-button';

import type {
  PaymentMethodType,
} from '@/db/schema/enums';

import {
  resolvePaymentSchedule,
} from '@/lib/payment-schedule';

import {
  formatDate,
} from '@/lib/date-format';

type Props = {

  entrySessionId?: string;

  requiresEntrySession?: boolean;

  idempotencyKey?: string;

  initialPaymentMethodId?: string;

  initialMainCategoryId?: string;

  initialSubcategoryId?: string;

  initialData?: {
    id: string;

    paymentMethodId: string;

    categoryId: string;

    description: string;

    amount: string;

    transactionType:
      | 'INCOME'
      | 'EXPENSE';

    occurredOn: string;

    dueDate?: string;
  };

  mainCategories: {

    id: string;

    name: string;

    parentCategoryId: string | null;
  }[];

  subcategories: {

    id: string;

    name: string;

    parentCategoryId: string | null;
  }[];

  paymentMethods: {
    id: string;

    name: string;

    supportsInstallments: boolean;

    methodType: PaymentMethodType;

    closingDay: number | null;

    closingMonthOffset: number;

    dueDay: number | null;
  }[];
};

type DuplicateCandidate = {
  id: string;
  description: string;
  amount: string;
  occurredOn: string;
  createdAt: string;
};

export function
TransactionForm({
  mainCategories,
  subcategories,
  paymentMethods,
  initialData,
  entrySessionId,
  requiresEntrySession = false,
  idempotencyKey,
  initialPaymentMethodId,
  initialMainCategoryId,
  initialSubcategoryId,
}: Props) {

  const initialCategory = subcategories.find(
    (category) => category.id === initialData?.categoryId
  );

  const resolvedMainCategoryId =
    initialMainCategoryId
    ?? initialCategory?.parentCategoryId
    ?? initialData?.categoryId
    ?? mainCategories[0]?.id;

  const resolvedSubcategoryId =
    initialSubcategoryId
    ?? (initialCategory?.parentCategoryId
      ? initialCategory.id
      : '');

  const [
    transactionType,
    setTransactionType,
  ] = useState<
    'INCOME'
    | 'EXPENSE'
  >(
    initialData
      ?.transactionType

    ?? 'EXPENSE'
  );

  const [
    selectedPaymentMethodId,
    setSelectedPaymentMethodId,
  ] = useState(

    initialData
      ?.paymentMethodId

    ?? initialPaymentMethodId

    ?? paymentMethods[0]?.id
  );

  const [
    selectedMainCategoryId,
    setSelectedMainCategoryId,
  ] = useState(

    resolvedMainCategoryId

    ?? mainCategories[0]?.id
  );

  const [
    selectedCategoryId,
    setSelectedCategoryId,
  ] = useState(
    resolvedSubcategoryId
    || resolvedMainCategoryId
    || ''
  );

  const [
    installmentMode,
    setInstallmentMode,
  ] = useState('1');

  const [
    isRecurring,
    setIsRecurring,
  ] = useState(false);

  const [
    occurredOn,
    setOccurredOn,
  ] = useState(
    initialData?.occurredOn ?? ''
  );

  const formRef = useRef<HTMLFormElement>(null);
  const allowDuplicateRef = useRef(false);

  const [duplicateCandidate, setDuplicateCandidate] =
    useState<DuplicateCandidate | null>(null);

  const [duplicateCheckError, setDuplicateCheckError] =
    useState(false);

  const [checkingDuplicates, setCheckingDuplicates] =
    useState(false);

  const selectedPaymentMethod =
    paymentMethods.find(
      (method) => {

        return (
          method.id
          ===
          selectedPaymentMethodId
        );
      }
    );

  const dueDatePreview = (() => {
    if (
      !occurredOn
      || !selectedPaymentMethod
      || isRecurring
    ) {
      return null;
    }

    try {
      return resolvePaymentSchedule({
        occurredOn,
        paymentMethod: selectedPaymentMethod,
      }).dueDate;
    } catch {
      return null;
    }
  })();

  const paymentCalendarMissing =
    selectedPaymentMethod?.methodType === 'CREDIT_CARD'
      ? selectedPaymentMethod.closingDay == null
        || selectedPaymentMethod.dueDay == null
      : selectedPaymentMethod?.methodType === 'CREDIT_LINE'
        && selectedPaymentMethod.dueDay == null;

  const filteredSubcategories =
  subcategories.filter(
    (subcategory) => (

      subcategory.parentCategoryId
      ===
      selectedMainCategoryId
    )
  );

  const [
    amount,
    setAmount,
  ] = useState(

    initialData

      ? new Intl
          .NumberFormat(
            'pt-BR',
            {

              style:
                'currency',

              currency:
                'BRL',
            }
          )
          .format(
            Number(
              initialData.amount
            )
          )

      : ''
  );

  function
  formatCurrency(
    value: string
  ) {

    const numbers =
      value.replace(
        /\D/g,
        ''
      );

    const amount =
      Number(numbers)
      / 100;

    return new Intl
      .NumberFormat(
        'pt-BR',
        {

          style:
            'currency',

          currency:
            'BRL',
        }
      )
      .format(amount);
  }

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    if (
      initialData
      || isRecurring
      || !entrySessionId
      || allowDuplicateRef.current
    ) {
      return;
    }

    event.preventDefault();
    setCheckingDuplicates(true);
    setDuplicateCheckError(false);

    try {
      const response = await fetch('/api/transactions/duplicates', {
        method: 'POST',
        body: new FormData(event.currentTarget),
      });

      if (!response.ok) {
        throw new Error('Duplicate check failed');
      }

      const result = await response.json() as {
        duplicate: DuplicateCandidate | null;
      };

      if (result.duplicate) {
        setDuplicateCandidate(result.duplicate);
        return;
      }

      allowDuplicateRef.current = true;
      formRef.current?.submit();
    } catch {
      setDuplicateCheckError(true);
    } finally {
      setCheckingDuplicates(false);
    }
  }

  function submitAfterDuplicateWarning() {
    allowDuplicateRef.current = true;
    formRef.current?.submit();
  }

  function clearDuplicateWarning() {
    setDuplicateCandidate(null);
    setDuplicateCheckError(false);
    allowDuplicateRef.current = false;
  }

  return (

    <form
      ref={formRef}
      action="/api/transactions"

      method="POST"

      onSubmit={handleSubmit}

      onChange={clearDuplicateWarning}

      className="
        bg-white
        border
        border-zinc-200
        rounded-3xl
        p-8
        shadow-sm
        max-w-3xl
        space-y-6
      "
    >

      {
        requiresEntrySession
        && !entrySessionId
        && !initialData
        && (
          <p className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-800">
            Inicie uma sessão para registrar lançamentos avulsos. Recorrências podem ser cadastradas sem sessão.
          </p>
        )
      }

      {
        initialData && (

          <input
            type="hidden"

            name="transactionId"

            value={
              initialData.id
            }
          />
        )
      }

      {entrySessionId && (
        <>
          <input
            type="hidden"
            name="entrySessionId"
            value={entrySessionId}
          />
          <input
            type="hidden"
            name="idempotencyKey"
            value={idempotencyKey ?? ''}
          />
        </>
      )}

      <div className="
        grid
        grid-cols-1
        md:grid-cols-2
        gap-6
      ">

        <div className="
          flex
          flex-col
          gap-2
        ">

          <label className="
            text-sm
            font-medium
            text-zinc-700
          ">
            Descrição
          </label>

          <input
            type="text"

            name="description"

            required

            defaultValue={
              initialData
                ?.description
            }

            placeholder="
              Ex: Mercado,
              aluguel,
              salário...
            "

            className="
              border
              border-zinc-300
              rounded-2xl
              px-4
              py-3
              bg-white
              text-zinc-900
              placeholder:text-zinc-400
              appearance-none
              opacity-100
              font-medium
            "
          />

        </div>

        <div className="
          flex
          flex-col
          gap-2
        ">

          <label className="
            text-sm
            font-medium
            text-zinc-700
          ">
            Valor
          </label>

          <input
            type="text"

            value={amount}

            onChange={(e) => {

              setAmount(
                formatCurrency(
                  e.target.value
                )
              );
            }}

            placeholder="
              R$ 0,00
            "

            className="
              border
              border-zinc-300
              rounded-2xl
              px-4
              py-3
              bg-white
              text-zinc-900
              placeholder:text-zinc-400
              appearance-none
              opacity-100
              font-medium
            "
          />

          <input
            type="hidden"

            name="amount"

            value={
              amount

                .replace(
                  /\D/g,
                  ''
                )

                ? String(

                    Number(

                      amount.replace(
                        /\D/g,
                        ''
                      )
                    ) / 100
                  )

                : ''
            }
          />

        </div>

      </div>

      <div className="
        grid
        grid-cols-1
        md:grid-cols-2
        gap-6
      ">

        <div className="
          flex
          flex-col
          gap-2
        ">

          <div className="
            grid
            grid-cols-1
            md:grid-cols-2
            gap-6
          ">

            {/* MAIN CATEGORY */}

            <div className="
              flex
              flex-col
              gap-2
            ">

              <label className="
                text-sm
                font-medium
                text-zinc-700
              ">
                Categoria
              </label>

              <select

                name="mainCategoryId"

                value={
                  selectedMainCategoryId
                }

                onChange={(e) => {

                  setSelectedMainCategoryId(
                    e.target.value
                  );

                  const hasSubcategories =
                    subcategories.some(
                      (subcategory) =>
                        subcategory.parentCategoryId
                        === e.target.value
                    );

                  setSelectedCategoryId(
                    hasSubcategories
                      ? ''
                      : e.target.value
                  );
                }}

                className="
                  border
                  border-zinc-300
                  rounded-2xl
                  px-4
                  py-3
                  bg-white
                  text-zinc-900
                "
              >

                {
                  mainCategories.map(
                    (category) => (

                      <option
                        key={category.id}
                        value={category.id}
                      >
                        {category.name}
                      </option>
                    )
                  )
                }

              </select>

            </div>

            {/* SUBCATEGORY */}

            <div className="
              flex
              flex-col
              gap-2
            ">

              <label className="
                text-sm
                font-medium
                text-zinc-700
              ">
                Subcategoria
              </label>

              <select
                name="categoryId"

                value={selectedCategoryId}

                onChange={(event) => {
                  setSelectedCategoryId(event.target.value);
                }}

                required={
                  filteredSubcategories.length > 0
                }

                className="
                  border
                  border-zinc-300
                  rounded-2xl
                  px-4
                  py-3
                  bg-white
                  text-zinc-900
                "
              >

                {
                  filteredSubcategories.length > 0

                    ? (
                        <>

                          <option value="">
                            Selecione
                          </option>

                          {
                            filteredSubcategories.map(
                              (subcategory) => (

                                <option
                                  key={subcategory.id}
                                  value={subcategory.id}
                                >
                                  {subcategory.name}
                                </option>
                              )
                            )
                          }

                        </>
                      )

                    : (
                        <option
                          value={selectedMainCategoryId}
                        >
                          Sem subcategoria
                        </option>
                      )
                }

              </select>

            </div>

          </div>

        </div>

        <div className="
          flex
          flex-col
          gap-2
        ">

          <label className="
            text-sm
            font-medium
            text-zinc-700
          ">
            Método de pagamento
          </label>

          <select
            name="paymentMethodId"

            required

            value={
              selectedPaymentMethodId
            }

            onChange={(e) => {

              setSelectedPaymentMethodId(
                e.target.value
              );
            }}

            className="
              border
              border-zinc-300
              rounded-2xl
              px-4
              py-3
              bg-white
              text-zinc-900
              placeholder:text-zinc-400
              appearance-none
              opacity-100
            "
          >

            {
              paymentMethods.map(
                (
                  paymentMethod
                ) => (

                  <option
                    key={
                      paymentMethod.id
                    }

                    value={
                      paymentMethod.id
                    }
                  >
                    {
                      paymentMethod.name
                    }
                  </option>
                )
              )
            }

          </select>

        </div>

      </div>

      {
        !initialData && (

          <div className="
            border
            border-zinc-200
            rounded-2xl
            p-4
            bg-zinc-50
          ">

            <label className="
              flex
              items-center
              gap-3
              text-sm
              font-medium
              text-zinc-800
            ">
              <input
                type="checkbox"

                name="isRecurring"

                checked={isRecurring}

                onChange={(e) => {

                  setIsRecurring(
                    e.target.checked
                  );
                }}

                className="
                  h-4
                  w-4
                  accent-zinc-900
                "
              />

              Recorrente
            </label>

          </div>
        )
      }

      {
        !isRecurring
        &&
        selectedPaymentMethod
          ?.supportsInstallments && (

          <div className="
            flex
            flex-col
            gap-2
          ">

            <label className="
              text-sm
              font-medium
              text-zinc-700
            ">
              Parcelamento
            </label>

            <div className="
  flex
  flex-col
  gap-4
">

  <div className="
    flex
    flex-col
    gap-2
  ">

    <select
      value={installmentMode}

      onChange={(e) => {

        setInstallmentMode(
          e.target.value
        );
      }}

      name="installmentCount"

      className="
        border
        border-zinc-300
        rounded-2xl
        px-4
        py-3
        bg-white
        text-zinc-900
      "
    >

      {
        Array.from({
          length: 12,
        }).map(
          (_, index) => {

            const value =
              String(index + 1);

            return (

              <option
                key={value}

                value={value}
              >
                {value}x
              </option>
            );
          }
        )
      }

      <option value="custom">
        Outro...
      </option>

    </select>

  </div>

  {
    installmentMode
    === 'custom' && (

      <div className="
        flex
        flex-col
        gap-2
      ">

        <label className="
          text-sm
          font-medium
          text-zinc-700
        ">
          Quantidade de parcelas
        </label>

        <input
          type="number"

          min="1"

          max="999"

          name="customInstallmentCount"

          placeholder="
            Ex: 18
          "

          className="
            border
            border-zinc-300
            rounded-2xl
            px-4
            py-3
            bg-white
            text-zinc-900
          "
        />

      </div>
    )
  }

</div>

          </div>
        )
      }

      {
        isRecurring && (

          <div className="
            grid
            grid-cols-1
            md:grid-cols-2
            gap-6
          ">

            <div className="
              flex
              flex-col
              gap-2
            ">

              <label className="
                text-sm
                font-medium
                text-zinc-700
              ">
                Frequência
              </label>

              <select
                name="frequency"

                required={isRecurring}

                defaultValue="MONTHLY"

                className="
                  border
                  border-zinc-300
                  rounded-2xl
                  px-4
                  py-3
                  bg-white
                  text-zinc-900
                  placeholder:text-zinc-400
                  appearance-none
                  opacity-100
                "
              >

                <option value="DAILY">
                  Diário
                </option>

                <option value="WEEKLY">
                  Semanal
                </option>

                <option value="BIWEEKLY">
                  Quinzenal
                </option>

                <option value="MONTHLY">
                  Mensal
                </option>

                <option value="YEARLY">
                  Anual
                </option>

              </select>

            </div>

            <div className="
              flex
              flex-col
              gap-2
            ">

              <label className="
                text-sm
                font-medium
                text-zinc-700
              ">
                Fim
              </label>

              <input
                type="date"

                name="effectiveUntil"

                className="
                  border
                  border-zinc-300
                  rounded-2xl
                  px-4
                  py-3
                  bg-white
                  text-zinc-900
                  placeholder:text-zinc-400
                  appearance-none
                  opacity-100
                "
              />

            </div>

          </div>
        )
      }

      <div className="
        grid
        grid-cols-1
        md:grid-cols-2
        gap-6
      ">

        <div className="
          flex
          flex-col
          gap-2
        ">

          <label className="
            text-sm
            font-medium
            text-zinc-700
          ">
            Tipo
          </label>

          <select
            name="transactionType"

            value={transactionType}

            onChange={(e) => {

              setTransactionType(
                e.target.value as
                  | 'INCOME'
                  | 'EXPENSE'
              );
            }}

            required

            className={`
              border
              border-zinc-300
              rounded-2xl
              px-4
              py-3
              bg-white
              text-zinc-900
              placeholder:text-zinc-400
              appearance-none
              opacity-100
              font-medium

              ${
                transactionType
                === 'INCOME'

                  ? `
                    border-emerald-300
                    text-emerald-700
                  `

                  : `
                    border-red-300
                    text-red-700
                  `
              }
            `}
          >

            <option value="EXPENSE">
              Despesa
            </option>

            <option value="INCOME">
              Receita
            </option>

          </select>

        </div>

        <div className="
          flex
          flex-col
          gap-2
        ">

          <label className="
            text-sm
            font-medium
            text-zinc-700
          ">
            {
              isRecurring
                ? 'Início'
                : 'Data de ocorrência'
            }
          </label>

          <input
            type="date"

            name="occurredOn"

            required

            value={occurredOn}

            onChange={(event) => {
              setOccurredOn(event.target.value);
            }}

            className="
              border
              border-zinc-300
              rounded-2xl
              px-4
              py-3
              bg-white
              text-zinc-900
              placeholder:text-zinc-400
              appearance-none
              opacity-100
            "
          />

        </div>

      </div>

      {dueDatePreview && (
        <p className="-mt-3 text-sm text-zinc-500">
          Vencimento previsto: {formatDate(dueDatePreview)}
          {installmentMode !== '1' && ' (primeira parcela)'}
        </p>
      )}

      {entrySessionId && !initialData && (
        <label className="flex items-center gap-3 text-sm text-zinc-700">
          <input
            type="checkbox"
            name="rememberSelection"
            defaultChecked
            className="h-4 w-4 accent-zinc-900"
          />
          Manter método e categoria no próximo lançamento
        </label>
      )}

      {!isRecurring && occurredOn && paymentCalendarMissing && (
        <p className="-mt-3 text-sm text-red-600">
          {selectedPaymentMethod?.methodType === 'CREDIT_CARD'
            ? 'Configure fechamento e vencimento do cartão antes de cadastrar.'
            : 'Configure o vencimento da linha de crédito antes de cadastrar.'}
        </p>
      )}

      {duplicateCandidate && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
        >
          <p className="font-semibold">Possível lançamento duplicado</p>
          <p className="mt-1">
            {duplicateCandidate.description} · {formatDate(duplicateCandidate.occurredOn)} · R${' '}
            {Number(duplicateCandidate.amount).toLocaleString('pt-BR', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <a
              href={`/transactions/${duplicateCandidate.id}`}
              className="font-medium underline"
            >
              Ver lançamento existente
            </a>
            <button
              type="button"
              onClick={submitAfterDuplicateWarning}
              className="rounded-lg bg-zinc-900 px-3 py-2 text-white"
            >
              Registrar mesmo assim
            </button>
            <button
              type="button"
              onClick={clearDuplicateWarning}
              className="px-2 py-2 font-medium"
            >
              Revisar dados
            </button>
          </div>
        </div>
      )}

      {duplicateCheckError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <p>Não foi possível verificar duplicatas agora.</p>
          <button
            type="button"
            onClick={submitAfterDuplicateWarning}
            className="mt-2 font-semibold underline"
          >
            Continuar sem a verificação
          </button>
        </div>
      )}

      <SubmitButton
        disabled={
          (!isRecurring && Boolean(paymentCalendarMissing))
          || (requiresEntrySession && !entrySessionId && !isRecurring && !initialData)
          || checkingDuplicates
          || Boolean(duplicateCandidate)
          || duplicateCheckError
        }
        label={
          checkingDuplicates
            ? 'Verificando duplicatas...'
            : requiresEntrySession && !entrySessionId && !isRecurring && !initialData

            ? 'Inicie uma sessão para continuar'

            : initialData

            ? 'Salvar alterações'

            : isRecurring

              ? 'Criar recorrência'

              : 'Criar transação'
        }
      />

    </form>
  );
}
