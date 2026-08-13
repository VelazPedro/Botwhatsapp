import { desc, lt } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { events, type EventRow } from '../../db/schema.js';

export type NewEvent = {
  level: EventRow['level'];
  type: string;
  message: string;
  dataJson: string | null;
};

export type EventsRepository = {
  insert: (event: NewEvent) => void;
  listRecent: (limit: number) => EventRow[];
  deleteOlderThan: (cutoff: Date) => number;
};

export function createEventsRepository(db: Db): EventsRepository {
  return {
    insert(event) {
      db.insert(events).values(event).run();
    },

    listRecent(limit) {
      return db.select().from(events).orderBy(desc(events.createdAt)).limit(limit).all();
    },

    deleteOlderThan(cutoff) {
      return db.delete(events).where(lt(events.createdAt, cutoff)).run().changes;
    },
  };
}
