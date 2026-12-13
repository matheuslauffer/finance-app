import Link from 'next/link';

import {
  auth,
} from '@clerk/nextjs/server';

import {
  redirect,
} from 'next/navigation';

type Props = {
  searchParams: Promise<{
    error?: string;
  }>;
};

export default async function
NewPaymentMethodPage({ searchParams }: Props) {

  const session =
    await auth();

  const userId =
    session.userId;

  if (!userId) {

    redirect('/sign-in');
  }

  const { error } = await searchParams;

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
            Novo método
          </h1>

          <p className="
            text-zinc-500
            mt-2
          ">
            Cadastre cartões,
            PIX e contas
          </p>

        </div>

        <Link
          href="
            /payment-methods
          "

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

      {error === 'calendar' && (
        <p role="alert" className="mb-4 max-w-2xl text-sm text-red-700">
          Informe dias válidos. Cartões exigem fechamento e vencimento; linhas de crédito exigem vencimento.
        </p>
      )}

      <form
        action="
          /api/payment-methods
        "

        method="POST"

        className="
          bg-white
          border
          border-zinc-200
          rounded-3xl
          p-8
          shadow-sm
          max-w-2xl
          space-y-6
        "
      >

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
            Nome
          </label>

          <input
            type="text"

            name="name"

            required

            placeholder="
              Ex: Nubank,
              Carteira,
              Itaú...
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
              outline-none
              transition
              focus:border-zinc-900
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
            Tipo
          </label>

          <select
            name="methodType"

            required

            className="
              border
              border-zinc-300
              rounded-2xl
              px-4
              py-3
              bg-white
              text-zinc-900
              outline-none
              transition
              focus:border-zinc-900
            "
          >

            <option value="CREDIT_CARD">
              Cartão de crédito
            </option>

            <option value="DEBIT">
              Cartão de débito
            </option>

            <option value="PIX">
              PIX
            </option>

            <option value="BOLETO">
              Boleto
            </option>

            <option value="CREDIT_LINE">
              Linha de crédito
            </option>

            <option value="AUTO_DEBIT">
              Débito automático
            </option>

            <option value="BANK_TRANSFER">
              Transferência bancária
            </option>

          </select>

          <label className="
            flex
            items-center
            gap-3
            ">

            <input
                type="checkbox"

                name="
                supportsInstallments
                "
            />

            <span className="
                text-sm
                text-zinc-700
            ">
                Permite parcelamento
            </span>

            </label>

        </div>

        <div className="
          grid
          grid-cols-1
          md:grid-cols-2
          gap-4
        ">

          <label className="
            grid
            gap-2
            text-sm
            font-medium
            text-zinc-700
          ">
            Dia de vencimento
            <input
              type="number"
              name="dueDay"
              min="1"
              max="31"
              placeholder="Dia do mês"
              className="
                border border-zinc-300 rounded-2xl
                px-4 py-3 bg-white text-zinc-900
              "
            />
          </label>

          <label className="
            grid
            gap-2
            text-sm
            font-medium
            text-zinc-700
          ">
            Fechamento da fatura
            <input
              type="number"
              name="closingDay"
              min="1"
              max="31"
              placeholder="Somente para cartão"
              className="
                border border-zinc-300 rounded-2xl
                px-4 py-3 bg-white text-zinc-900
              "
            />
          </label>

        </div>

        <label className="
          grid
          gap-2
          text-sm
          font-medium
          text-zinc-700
        ">
          Mês do fechamento
          <select
            name="closingMonthOffset"
            defaultValue="0"
            className="
              border border-zinc-300 rounded-2xl
              px-4 py-3 bg-white text-zinc-900
            "
          >
            <option value="0">
              No mesmo mês da compra
            </option>
            <option value="1">
              No mês seguinte à compra
            </option>
          </select>
        </label>

        <p className="-mt-4 text-sm text-zinc-500">
          Cartões exigem dia de fechamento e vencimento. Linhas de crédito exigem dia de vencimento.
        </p>

        <label className="
          flex
          items-center
          gap-3
          text-sm
          text-zinc-700
        ">
          <input
            type="checkbox"
            name="requiresManualPayment"
            className="h-4 w-4 accent-zinc-900"
          />
          Exige confirmação manual do pagamento
        </label>

        <button
          type="submit"

          className="
            bg-zinc-900
            text-white
            px-6
            py-3
            rounded-2xl
            hover:bg-zinc-800
            transition
            font-medium
          "
        >
          Salvar método
        </button>

      </form>

    </main>
  );
}
