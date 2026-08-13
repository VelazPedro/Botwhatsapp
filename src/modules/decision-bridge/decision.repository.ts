import { and, asc, desc, eq, inArray, lte } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import {
  decisionRequests,
  type DecisionRequestRow,
  type NewDecisionRequestRow,
} from '../../db/schema.js';
import type { DecisionStatus } from './decision.schema.js';

export type DecisionUpdate = Partial<
  Pick<
    DecisionRequestRow,
    'status' | 'answer' | 'answeredBy' | 'answeredAt' | 'sentAt' | 'outputPath'
  >
>;

export type DecisionRepository = {
  create: (input: NewDecisionRequestRow) => DecisionRequestRow;
  findById: (id: string) => DecisionRequestRow | undefined;
  listByStatus: (statuses: DecisionStatus[], limit: number) => DecisionRequestRow[];
  /** La mas vieja esperando respuesta: a esa se le atribuye el texto libre. */
  findOldestAwaitingAnswer: () => DecisionRequestRow | undefined;
  listExpired: (now: Date) => DecisionRequestRow[];
  update: (id: string, changes: DecisionUpdate) => DecisionRequestRow | undefined;
  listRecent: (limit: number) => DecisionRequestRow[];
};

const AWAITING: DecisionStatus[] = ['pending', 'sent'];

export function createDecisionRepository(db: Db): DecisionRepository {
  return {
    create(input) {
      const [row] = db.insert(decisionRequests).values(input).returning().all();
      if (row === undefined) {
        throw new Error('SQLite no devolvio la fila insertada de decision_requests');
      }
      return row;
    },

    findById(id) {
      return db.select().from(decisionRequests).where(eq(decisionRequests.id, id)).get();
    },

    listByStatus(statuses, limit) {
      return db
        .select()
        .from(decisionRequests)
        .where(inArray(decisionRequests.status, statuses))
        .orderBy(asc(decisionRequests.createdAt))
        .limit(limit)
        .all();
    },

    findOldestAwaitingAnswer() {
      return db
        .select()
        .from(decisionRequests)
        .where(eq(decisionRequests.status, 'sent'))
        .orderBy(asc(decisionRequests.sentAt))
        .limit(1)
        .get();
    },

    listExpired(now) {
      return db
        .select()
        .from(decisionRequests)
        .where(
          and(inArray(decisionRequests.status, AWAITING), lte(decisionRequests.expiresAt, now)),
        )
        .all();
    },

    update(id, changes) {
      const [row] = db
        .update(decisionRequests)
        .set(changes)
        .where(eq(decisionRequests.id, id))
        .returning()
        .all();
      return row;
    },

    listRecent(limit) {
      return db
        .select()
        .from(decisionRequests)
        .orderBy(desc(decisionRequests.createdAt))
        .limit(limit)
        .all();
    },
  };
}
