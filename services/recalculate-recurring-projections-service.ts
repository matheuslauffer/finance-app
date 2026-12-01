import { db } from '@/db';

import {
  recurringTransactions,
} from '@/db/schema/recurring-transactions';

import {
  financialMonths,
} from '@/db/schema/financial-months';

import {
  eq,
} from 'drizzle-orm';

import{
    findNextAvailableFinancialMonth,
} from '@/lib/find-next-available-financial-month';

type Input = {

  recurrenceId: string;
};

export async function
recalculateRecurringProjections({
  recurrenceId,
}: Input) {

  /*
  SNAPSHOTS
  */

  const snapshots =
    await db

      .select({

        recurring:
          recurringTransactions,
      })

      .from(
        recurringTransactions
      )

      .where(
        eq(
          recurringTransactions.recurrenceId,
          recurrenceId
        )
      );

  /*
  RECALCULATE
  */

  for (const item of snapshots) {

    const referenceMonth =
      item.recurring.dueDate.slice(0, 7);

    /*
    FIND MONTH
    */

    const [month] =
      await db

        .select()

        .from(
          financialMonths
        )

        .where(
          eq(
            financialMonths.referenceMonth,
            referenceMonth
          )
        );

    if (!month) {

      continue;
    }

    /*
FIND AVAILABLE SLOT
*/

const availableMonthId =
  await findNextAvailableFinancialMonth({

    recurrenceId:
      item.recurring.recurrenceId,

    startMonthId:
      month.id,
  });

    /*
    UPDATE SNAPSHOT
    */

    await db

    .update(
        recurringTransactions
    )

    .set({

        financialMonthId:
        availableMonthId,
    })

    .where(
        eq(
        recurringTransactions.id,
        item.recurring.id
        )
    );
  }
}
