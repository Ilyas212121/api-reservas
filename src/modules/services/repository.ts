import { and, count, eq, ilike, type SQL } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { services } from '../../db/schema.js';
import { offsetOf } from '../../shared/pagination.js';
import type { CreateServiceInput, ListServicesQuery, UpdateServiceInput } from './schemas.js';

export type ServiceRow = typeof services.$inferSelect;

export interface ServiceRepository {
  list(q: ListServicesQuery): Promise<{ rows: ServiceRow[]; total: number }>;
  findById(id: string): Promise<ServiceRow | undefined>;
  create(data: CreateServiceInput): Promise<ServiceRow>;
  update(id: string, data: UpdateServiceInput): Promise<ServiceRow | undefined>;
  delete(id: string): Promise<boolean>;
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

export function createServiceRepository(db: Database): ServiceRepository {
  return {
    async list(q) {
      const filters: SQL[] = [];
      if (q.active !== undefined) filters.push(eq(services.active, q.active));
      if (q.search) filters.push(ilike(services.name, `%${escapeLike(q.search)}%`));
      const where = filters.length ? and(...filters) : undefined;

      const [rows, [totalRow]] = await Promise.all([
        db
          .select()
          .from(services)
          .where(where)
          .orderBy(services.name, services.id)
          .limit(q.pageSize)
          .offset(offsetOf(q)),
        db.select({ total: count() }).from(services).where(where),
      ]);
      return { rows, total: totalRow?.total ?? 0 };
    },
    async findById(id) {
      const [row] = await db.select().from(services).where(eq(services.id, id)).limit(1);
      return row;
    },
    async create(data) {
      const [row] = await db
        .insert(services)
        .values({ ...data, price: data.price.toFixed(2) })
        .returning();
      return row!;
    },
    async update(id, data) {
      const { price, ...rest } = data;
      const [row] = await db
        .update(services)
        .set({ ...rest, ...(price === undefined ? {} : { price: price.toFixed(2) }) })
        .where(eq(services.id, id))
        .returning();
      return row;
    },
    async delete(id) {
      const rows = await db
        .delete(services)
        .where(eq(services.id, id))
        .returning({ id: services.id });
      return rows.length > 0;
    },
  };
}
