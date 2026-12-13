import {
  and,
  count,
  desc,
  eq,
  getTableColumns,
  gt,
  gte,
  inArray,
  lt,
  ne,
  type SQL,
} from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { bookings, users } from '../../db/schema.js';
import { offsetOf } from '../../shared/pagination.js';
import type { BookingStatus } from './rules.js';

/** `userName` solo viene relleno en los listados. */
export type BookingRow = typeof bookings.$inferSelect & { userName?: string };

export interface BookingFilters {
  userId?: string;
  status?: BookingStatus;
  from?: Date;
  to?: Date;
  page: number;
  pageSize: number;
}

export interface BookingRepository {
  create(data: {
    userId: string;
    serviceId: string;
    startsAt: Date;
    endsAt: Date;
  }): Promise<BookingRow>;
  findById(id: string): Promise<BookingRow | undefined>;
  findOverlapping(start: Date, end: Date): Promise<BookingRow | undefined>;
  list(filters: BookingFilters): Promise<{ rows: BookingRow[]; total: number }>;
  /** Reservas no canceladas que tocan el intervalo [from, to). */
  findActiveBetween(from: Date, to: Date): Promise<BookingRow[]>;
  /** Cambia el estado solo si sigue en uno de los estados esperados (evita carreras). */
  updateStatus(
    id: string,
    from: BookingStatus[],
    to: BookingStatus,
  ): Promise<BookingRow | undefined>;
}

export function createBookingRepository(db: Database): BookingRepository {
  return {
    async create(data) {
      const [row] = await db.insert(bookings).values(data).returning();
      return row!;
    },
    async findById(id) {
      const [row] = await db.select().from(bookings).where(eq(bookings.id, id)).limit(1);
      return row;
    },
    async findOverlapping(start, end) {
      const [row] = await db
        .select()
        .from(bookings)
        .where(
          and(
            ne(bookings.status, 'cancelled'),
            lt(bookings.startsAt, end),
            gt(bookings.endsAt, start),
          ),
        )
        .limit(1);
      return row;
    },
    async list(f) {
      const filters: SQL[] = [];
      if (f.userId) filters.push(eq(bookings.userId, f.userId));
      if (f.status) filters.push(eq(bookings.status, f.status));
      if (f.from) filters.push(gte(bookings.startsAt, f.from));
      if (f.to) filters.push(lt(bookings.startsAt, f.to));
      const where = filters.length ? and(...filters) : undefined;

      const [rows, [totalRow]] = await Promise.all([
        db
          .select({ ...getTableColumns(bookings), userName: users.name })
          .from(bookings)
          .innerJoin(users, eq(users.id, bookings.userId))
          .where(where)
          .orderBy(desc(bookings.startsAt), bookings.id)
          .limit(f.pageSize)
          .offset(offsetOf(f)),
        db.select({ total: count() }).from(bookings).where(where),
      ]);
      return { rows, total: totalRow?.total ?? 0 };
    },
    async findActiveBetween(from, to) {
      return db
        .select()
        .from(bookings)
        .where(
          and(
            ne(bookings.status, 'cancelled'),
            lt(bookings.startsAt, to),
            gt(bookings.endsAt, from),
          ),
        );
    },
    async updateStatus(id, from, to) {
      const [row] = await db
        .update(bookings)
        .set({ status: to })
        .where(and(eq(bookings.id, id), inArray(bookings.status, from)))
        .returning();
      return row;
    },
  };
}
