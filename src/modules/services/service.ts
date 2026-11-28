import { conflict, notFound } from '../../shared/errors.js';
import { pgErrorCode } from '../../shared/db-errors.js';
import { buildPage, type Page } from '../../shared/pagination.js';
import type { ServiceRepository, ServiceRow } from './repository.js';
import type {
  CreateServiceInput,
  ListServicesQuery,
  ServiceDto,
  UpdateServiceInput,
} from './schemas.js';

export const toServiceDto = (r: ServiceRow): ServiceDto => ({
  id: r.id,
  name: r.name,
  durationMinutes: r.durationMinutes,
  price: Number(r.price),
  active: r.active,
});

export interface ServiceService {
  list(q: ListServicesQuery): Promise<Page<ServiceDto>>;
  get(id: string): Promise<ServiceDto>;
  create(input: CreateServiceInput): Promise<ServiceDto>;
  update(id: string, input: UpdateServiceInput): Promise<ServiceDto>;
  remove(id: string): Promise<void>;
}

export function createServiceService(repo: ServiceRepository): ServiceService {
  const missing = () => notFound('Servicio no encontrado');

  return {
    async list(q) {
      const { rows, total } = await repo.list(q);
      return buildPage(rows.map(toServiceDto), total, q);
    },
    async get(id) {
      const row = await repo.findById(id);
      if (!row) throw missing();
      return toServiceDto(row);
    },
    async create(input) {
      return toServiceDto(await repo.create(input));
    },
    async update(id, input) {
      const row = await repo.update(id, input);
      if (!row) throw missing();
      return toServiceDto(row);
    },
    async remove(id) {
      try {
        const deleted = await repo.delete(id);
        if (!deleted) throw missing();
      } catch (err) {
        // 23503: hay reservas que referencian el servicio.
        if (pgErrorCode(err) === '23503') {
          throw conflict(
            'SERVICE_IN_USE',
            'El servicio tiene reservas asociadas; desactívalo (active=false) en lugar de borrarlo',
          );
        }
        throw err;
      }
    },
  };
}
