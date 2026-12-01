import {
  auth,
} from '@clerk/nextjs/server';

import {
  redirect,
} from 'next/navigation';

import Link from 'next/link';

import {
  randomUUID,
} from 'node:crypto';

import {
  getTransactionFormData,
} from '@/services/transaction-form-service';

import {
  TransactionForm,
} from '@/app/components/transaction-form';

import {
  getTransactions,
} from '@/services/transaction-service';

import {
  formatDate,
} from '@/lib/date-format';

import {
  getEntrySessionPageData,
} from '@/services/entry-session-service';

type Props = {
  searchParams: Promise<{
    paymentMethodId?: string;
    categoryId?: string;
    sessionError?: string;
    sessionCompleted?: string;
    sessionStartUpdated?: string;
  }>;
};

export default async function
NewTransactionPage({ searchParams }: Props) {

  const authSession =
    await auth();

  const userId = authSession.userId;

  if (!userId) {

    redirect('/sign-in');
  }

  const query = await searchParams;

  const formData =
    await getTransactionFormData(
      userId
    );

  const entrySessionData =
    await getEntrySessionPageData(userId);

  const recentTransactions =
    await getTransactions({

      userId,

      limit:
        8,
    });

  const recentItems =
    [
      ...recentTransactions.map(
        (transaction) => ({

          id:
            transaction.id,

          kind:
            transaction.recurringTransactionId

              ? 'RECURRING' as const

              : 'TRANSACTION' as const,

          description:
            transaction.description,

          amount:
            transaction.amount,

          transactionType:
            transaction.transactionType,

          status:
            transaction.status,

          occurredOn:
            transaction.occurredOn,

          createdAt:
            transaction.createdAt,
        })
      ),
    ]
      .slice(
        0,
        8
      );

  const selectedCategory = [
    ...formData.mainCategories,
    ...formData.subcategories,
  ].find((category) => category.id === query.categoryId);

  const selectedPaymentMethodId =
    formData.paymentMethods.some(
      (method) => method.id === query.paymentMethodId
    )
      ? query.paymentMethodId
      : undefined;

  const sessionItems = entrySessionData.recentTransactions.map(
    (transaction) => ({
      id: transaction.id,
      kind: 'TRANSACTION' as const,
      description: transaction.description,
      amount: transaction.amount,
      transactionType: transaction.transactionType,
      occurredOn: transaction.occurredOn,
      createdAt: transaction.createdAt,
    })
  );

  const visibleRecentItems = entrySessionData.activeSession
    ? sessionItems
    : recentItems;

  const sessionErrorMessage = {
    'invalid-end': 'A data final precisa estar entre o início da sessão e hoje, e não pode anteceder os lançamentos.',
    closed: 'A sessão vinculada a este envio não está mais ativa. Atualize a tela e confira a sessão antes de tentar novamente.',
    'invalid-date': 'Não foi possível usar essa data para a sessão.',
    'before-start': 'A data de ocorrência é anterior ao início da sessão. Ajuste o início da sessão ou revise a data do lançamento.',
    'start-locked': 'O início da sessão só pode ser alterado antes do primeiro lançamento.',
  }[query.sessionError ?? ''];

  return (

    <main className="
      p-10
      bg-[#f5f6f8]
      min-h-screen
    ">

      <div className="
        flex
        items-center
        justify-between
        mb-8
      ">

        <div>

          <h1 className="
            text-4xl
            font-bold
            text-zinc-900
          ">
            Nova transação
          </h1>

          <p className="
            text-zinc-500
            mt-2
          ">
            Registre uma nova movimentação financeira
          </p>

        </div>

        <Link
          href="/transactions"

          className="
            border
            border-zinc-300
            bg-white
            px-5
            py-3
            rounded-2xl
            hover:bg-zinc-50
            transition
            font-medium
            text-zinc-900
          "
        >
          Voltar
        </Link>

      </div>

      {query.sessionCompleted === '1' && (
        <div
          role="status"
          className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm text-emerald-800"
        >
          Sessão concluída. Seu próximo cadastro poderá começar no dia seguinte ao período informado.
        </div>
      )}

      {query.sessionStartUpdated === '1' && (
        <div
          role="status"
          className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm text-emerald-800"
        >
          Início da sessão atualizado.
        </div>
      )}

      {sessionErrorMessage && (
        <div
          role="alert"
          className="mb-6 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800"
        >
          {sessionErrorMessage}
        </div>
      )}

      <section className="mb-8 rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm">
        {entrySessionData.activeSession ? (
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-zinc-900">Sessão de cadastro ativa</h2>
              <p className="mt-1 text-sm text-zinc-600">
                Período desde {formatDate(entrySessionData.activeSession.startDate)}
                {' · '}{entrySessionData.transactionCount} lançamento(s) registrado(s)
              </p>
            </div>
            <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-end">
              {entrySessionData.transactionCount === 0 && (
                <details className="text-sm">
                  <summary className="cursor-pointer font-medium text-zinc-700">Ajustar início</summary>
                  <form action="/api/entry-sessions" method="POST" className="mt-3 flex flex-wrap items-end gap-3">
                    <input type="hidden" name="intent" value="update-start" />
                    <input type="hidden" name="sessionId" value={entrySessionData.activeSession.id} />
                    <label className="flex flex-col gap-1 font-medium text-zinc-700">
                      Começar em
                      <input
                        type="date"
                        name="startDate"
                        required
                        max={entrySessionData.today}
                        defaultValue={entrySessionData.activeSession.startDate}
                        className="rounded-xl border border-zinc-300 px-3 py-2 text-zinc-900"
                      />
                    </label>
                    <button type="submit" className="rounded-xl border border-zinc-300 px-4 py-2.5 font-medium text-zinc-800 hover:bg-zinc-50">
                      Salvar início
                    </button>
                  </form>
                </details>
              )}
              <form action="/api/entry-sessions" method="POST" className="flex flex-wrap items-end gap-3">
                <input type="hidden" name="intent" value="complete" />
                <input type="hidden" name="sessionId" value={entrySessionData.activeSession.id} />
                <label className="flex flex-col gap-1 text-sm font-medium text-zinc-700">
                  Cadastro concluído até
                  <input
                    type="date"
                    name="endDate"
                    required
                    min={entrySessionData.activeSession.startDate}
                    defaultValue={entrySessionData.today}
                    className="rounded-xl border border-zinc-300 px-3 py-2 text-zinc-900"
                  />
                </label>
                <button
                  type="submit"
                  className="rounded-xl bg-zinc-900 px-4 py-2.5 font-medium text-white hover:bg-zinc-700"
                >
                  Concluir sessão
                </button>
              </form>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-zinc-900">Iniciar sessão de cadastro</h2>
              {entrySessionData.lastCompletedSession?.endDate ? (
                <p className="mt-1 text-sm text-zinc-600">
                  Último período concluído até {formatDate(entrySessionData.lastCompletedSession.endDate)}.
                  {' '}A sugestão começa no dia seguinte.
                </p>
              ) : (
                <p className="mt-1 text-sm text-zinc-600">
                  Informe a data inicial do período que você vai cadastrar.
                </p>
              )}
            </div>
            <form action="/api/entry-sessions" method="POST" className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="intent" value="start" />
              <label className="flex flex-col gap-1 text-sm font-medium text-zinc-700">
                Começar em
                <input
                  type="date"
                  name="startDate"
                  required
                  max={entrySessionData.today}
                  defaultValue={entrySessionData.suggestedStartDate}
                  className="rounded-xl border border-zinc-300 px-3 py-2 text-zinc-900"
                />
              </label>
              <button
                type="submit"
                className="rounded-xl bg-zinc-900 px-4 py-2.5 font-medium text-white hover:bg-zinc-700"
              >
                Iniciar cadastro
              </button>
            </form>
          </div>
        )}
      </section>

      <div className="
        grid
        grid-cols-1
        xl:grid-cols-[700px_1fr]
        gap-8
        items-start
      ">

        <TransactionForm
          mainCategories={formData.mainCategories}
          subcategories={formData.subcategories}
          paymentMethods={formData.paymentMethods}
          entrySessionId={entrySessionData.activeSession?.id}
          idempotencyKey={entrySessionData.activeSession ? randomUUID() : undefined}
          requiresEntrySession={!entrySessionData.activeSession}
          initialPaymentMethodId={selectedPaymentMethodId}
          initialMainCategoryId={selectedCategory?.parentCategoryId ?? selectedCategory?.id}
          initialSubcategoryId={selectedCategory?.parentCategoryId ? selectedCategory.id : undefined}
        />

        <div className="
          bg-white
          border
          border-zinc-200
          rounded-3xl
          p-6
          shadow-sm
          min-h-[400px]
        ">

          <div className="
            flex
            items-center
            justify-between
            mb-6
          ">

            <div>

              <h2 className="
                text-2xl
                font-bold
                text-zinc-900
              ">
                {entrySessionData.activeSession ? 'Lançamentos desta sessão' : 'Últimos lançamentos'}
              </h2>

              <p className="
                text-zinc-500
                mt-1
              ">
                {entrySessionData.activeSession
                  ? 'Os itens adicionados ao lote atual'
                  : 'Transações e recorrências recentes'}
              </p>

            </div>

          </div>

          <div className="
            flex
            flex-col
            gap-3
          ">

            {
              visibleRecentItems.length === 0 ? (
                <p className="rounded-xl bg-zinc-50 px-4 py-5 text-sm text-zinc-500">
                  Nenhum lançamento registrado nesta sessão ainda.
                </p>
              ) : visibleRecentItems
                .map(
                  (item) => (

                    <div
                      key={`${item.kind}-${item.id}`}

                      className="
                        border
                        border-zinc-200
                        rounded-2xl
                        p-4
                        flex
                        items-center
                        justify-between
                      "
                    >

                      <div>

                        <p className="
                          font-semibold
                          text-zinc-900
                        ">
                          {
                            item.description
                          }
                        </p>

                        <div className="
                          flex
                          items-center
                          flex-wrap
                          gap-2
                          mt-2
                        ">

                          <span className="
                            text-sm
                            text-zinc-500
                          ">
                            {
                              item.transactionType
                            }
                          </span>

                          <span className="
                            text-sm
                            text-zinc-500
                          ">
                            Ocorreu em {
                              formatDate(
                                item.occurredOn
                              )
                            }
                          </span>

                          <span className="
                            text-sm
                            text-zinc-400
                          ">
                            Cadastrado em {
                              formatDate(
                                item.createdAt
                              )
                            }
                          </span>

                          {
                            item.kind === 'RECURRING'
                            && (

                              <span className="
                                rounded-full
                                bg-sky-100
                                px-2
                                py-0.5
                                text-xs
                                font-medium
                                text-sky-700
                              ">
                                Recorrente
                              </span>
                            )
                          }

                        </div>

                      </div>

                      <p className={`
                        font-bold

                        ${
                          item.transactionType
                          === 'INCOME'

                            ? 'text-emerald-600'

                            : 'text-red-500'
                        }
                      `}>
                        R$
                        {
                          Number(
                            item.amount
                          ).toFixed(2)
                        }
                      </p>

                    </div>
                  )
                )
            }

          </div>

        </div>

      </div>

    </main>
  );
}
