import {
  pgTable,
  uuid,
  text,
  date,
  timestamp,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

import {
  sql,
} from 'drizzle-orm';

import { users } from './users';

import {
  entrySessionStatusEnum,
} from './enums';

export const entrySessions = pgTable(
  'entry_sessions',
  {
    id: uuid('id')
      .defaultRandom()
      .primaryKey(),

    userId: text('user_id')
      .references(() => users.id)
      .notNull(),

    startDate: date('start_date')
      .notNull(),

    endDate: date('end_date'),

    status: entrySessionStatusEnum('status')
      .default('IN_PROGRESS')
      .notNull(),

    createdAt: timestamp('created_at')
      .defaultNow()
      .notNull(),

    completedAt: timestamp('completed_at'),
  },
  (table) => ({
    oneActiveSessionPerUser: uniqueIndex(
      'entry_sessions_one_active_per_user_idx'
    )
      .on(table.userId)
      .where(sql`${table.status} = 'IN_PROGRESS'`),

    userCreatedAtIndex: index(
      'entry_sessions_user_created_at_idx'
    ).on(table.userId, table.createdAt),
  })
);
