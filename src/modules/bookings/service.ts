import type { BusinessHours } from '../../config/business-hours.js';
import { pgErrorCode } from '../../shared/db-errors.js';
import { conflict, forbidden, notFound, unprocessable } from '../../shared/errors.js';
import { buildPage, type Page } from '../../shared/pagination.js';
import { localDayRange } from '../../shared/time.js';
import type { ServiceRepository } from '../services/repository.js';
import type { BookingRepository, BookingRow } from './repository.js';
import type { BookingDto, CreateBookingInput, ListBookingsQuery } from './schemas.js';
import {
  canAccessBooking,
  canConfirmBooking,
  canTransition,
  computeEnd,
  freeSlots,
  isInPast,
  isWithinBusinessHours,
  type Actor,
} from './rules.js';

export interface BookingServiceDeps {
  bookings: BookingRepository;
  services: Pick<ServiceRepository, 'findById'>;
  hours: BusinessHours;
  /** Reloj inyectable: permite probar "reservar en el pasado" sin depender de la fecha real. */
  now: () => Date;
}

export interface BookingService {
  availability(serviceId: string, date: string): Promise<{ date: string; slots: Date[] }>;
  create(actor: Actor, input: CreateBookingInput): Promise<BookingDto>;
  list(actor: Actor, query: ListBookingsQuery): Promise<Page<BookingDto>>;
  get(actor: Actor, id: string): Promise<BookingDto>;
  cancel(actor: Actor, id: string): Promise<BookingDto>;
  confirm(actor: Actor, id: string): Promise<BookingDto>;
}

const toDto = (r: BookingRow): BookingDto => ({
  id: r.id,
  userId: r.userId,
  serviceId: r.serviceId,
  startsAt: r.startsAt,
  endsAt: r.endsAt,
  status: r.status,
  createdAt: r.createdAt,
});

const slotTaken = () => conflict('SLOT_TAKEN', 'Ese hueco ya está ocupado por otra reserva');

export function createBookingService(deps: BookingServiceDeps): BookingService {
  const { bookings, services, hours, now } = deps;

  /** Devuelve la reserva si el actor puede verla; si no, 404 (no revela que existe). */
  async function loadAccessible(actor: Actor, id: string): Promise<BookingRow> {
    const booking = await bookings.findById(id);
    if (!booking || !canAccessBooking(actor, booking)) throw notFound('Reserva no encontrada');
    return booking;
  }

  async function transition(id: string, booking: BookingRow, to: 'confirmed' | 'cancelled') {
    if (!canTransition(booking.status, to)) {
      throw conflict(
        'INVALID_STATUS_TRANSITION',
        `No se puede pasar una reserva de "${booking.status}" a "${to}"`,
      );
    }
    const from = to === 'confirmed' ? (['pending'] as const) : (['pending', 'confirmed'] as const);
    const updated = await bookings.updateStatus(id, [...from], to);
    // Otra petición cambió el estado entre la lectura y la escritura.
    if (!updated) {
      throw conflict(
        'INVALID_STATUS_TRANSITION',
        'La reserva cambió de estado, vuelve a consultarla',
      );
    }
    return toDto(updated);
  }

  return {
    async availability(serviceId, date) {
      const service = await services.findById(serviceId);
      if (!service) throw notFound('Servicio no encontrado');
      if (!service.active)
        throw unprocessable('SERVICE_INACTIVE', 'El servicio no está disponible');
      const { from, to } = localDayRange(date, hours.timeZone);
      const busy = await bookings.findActiveBetween(from, to);
      return { date, slots: freeSlots(date, service.durationMinutes, hours, busy, now()) };
    },

    async create(actor, input) {
      const service = await services.findById(input.serviceId);
      if (!service) throw notFound('Servicio no encontrado');
      if (!service.active)
        throw unprocessable('SERVICE_INACTIVE', 'El servicio no está disponible');

      const startsAt = new Date(input.startsAt);
      if (isInPast(startsAt, now())) {
        throw unprocessable('BOOKING_IN_PAST', 'No se puede reservar en el pasado');
      }
      const endsAt = computeEnd(startsAt, service.durationMinutes);
      if (!isWithinBusinessHours(startsAt, endsAt, hours)) {
        throw unprocessable(
          'OUTSIDE_BUSINESS_HOURS',
          'La cita debe estar dentro del horario laboral',
        );
      }

      // Comprobación previa para dar un error claro...
      if (await bookings.findOverlapping(startsAt, endsAt)) throw slotTaken();

      // ...y la restricción EXCLUDE de PostgreSQL es la garantía real ante peticiones simultáneas.
      try {
        return toDto(
          await bookings.create({ userId: actor.id, serviceId: service.id, startsAt, endsAt }),
        );
      } catch (err) {
        if (pgErrorCode(err) === '23P01') throw slotTaken();
        throw err;
      }
    },

    async list(actor, query) {
      const range = query.date ? localDayRange(query.date, hours.timeZone) : undefined;
      const { rows, total } = await bookings.list({
        // Un usuario normal SIEMPRE queda limitado a sus reservas, diga lo que diga la query.
        userId: actor.role === 'admin' ? query.userId : actor.id,
        status: query.status,
        from: range?.from,
        to: range?.to,
        page: query.page,
        pageSize: query.pageSize,
      });
      // El nombre del cliente solo se le enseña a la administración.
      const data = rows.map((r) =>
        actor.role === 'admin' ? { ...toDto(r), userName: r.userName } : toDto(r),
      );
      return buildPage(data, total, query);
    },

    async get(actor, id) {
      return toDto(await loadAccessible(actor, id));
    },

    async cancel(actor, id) {
      const booking = await loadAccessible(actor, id);
      return transition(id, booking, 'cancelled');
    },

    async confirm(actor, id) {
      if (!canConfirmBooking(actor))
        throw forbidden('Solo un administrador puede confirmar reservas');
      const booking = await bookings.findById(id);
      if (!booking) throw notFound('Reserva no encontrada');
      return transition(id, booking, 'confirmed');
    },
  };
}
