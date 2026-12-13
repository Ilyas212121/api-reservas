/**
 * Reglas de negocio de las reservas: funciones PURAS (sin base de datos ni reloj propio),
 * por eso se pueden probar de forma unitaria y exhaustiva.
 */
import type { BusinessHours } from '../../config/business-hours.js';
import type { Role } from '../../plugins/auth.js';
import { zonedParts, zonedTimeToUtc } from '../../shared/time.js';

export type BookingStatus = 'pending' | 'confirmed' | 'cancelled';
export interface Actor {
  id: string;
  role: Role;
}

export const computeEnd = (start: Date, durationMinutes: number): Date =>
  new Date(start.getTime() + durationMinutes * 60_000);

/** No se puede reservar en el pasado (ni en este mismo instante). */
export const isInPast = (start: Date, now: Date): boolean => start.getTime() <= now.getTime();

/** Dos intervalos [inicio, fin) se solapan; que uno acabe justo cuando empieza el otro NO es solape. */
export const overlaps = (aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean =>
  aStart.getTime() < bEnd.getTime() && bStart.getTime() < aEnd.getTime();

/** La cita completa debe caber en un día laborable, dentro del horario de apertura. */
export function isWithinBusinessHours(start: Date, end: Date, hours: BusinessHours): boolean {
  const s = zonedParts(start, hours.timeZone);
  const e = zonedParts(end, hours.timeZone);
  const sameDay = s.year === e.year && s.month === e.month && s.day === e.day;
  if (!sameDay) return false;
  if (!hours.days.includes(s.isoWeekday)) return false;
  const startMin = s.hour * 60 + s.minute;
  const endMin = e.hour * 60 + e.minute;
  return startMin >= hours.openMinutes && endMin <= hours.closeMinutes;
}

/** Un usuario solo ve y gestiona sus reservas; el admin, todas. */
export const canAccessBooking = (actor: Actor, booking: { userId: string }): boolean =>
  actor.role === 'admin' || booking.userId === actor.id;

export const canConfirmBooking = (actor: Actor): boolean => actor.role === 'admin';

/** Transiciones válidas: pendiente -> confirmada | cancelada; confirmada -> cancelada. */
const TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['cancelled'],
  cancelled: [],
};
export const canTransition = (from: BookingStatus, to: BookingStatus): boolean =>
  TRANSITIONS[from].includes(to);

/** Cada cuántos minutos se ofrece un hueco. */
export const SLOT_STEP_MINUTES = 30;

/** Horas de inicio libres de un día local `YYYY-MM-DD` para una cita de esa duración. */
export function freeSlots(
  date: string,
  durationMinutes: number,
  hours: BusinessHours,
  busy: { startsAt: Date; endsAt: Date }[],
  now: Date,
): Date[] {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const slots: Date[] = [];
  for (let min = hours.openMinutes; min < hours.closeMinutes; min += SLOT_STEP_MINUTES) {
    const start = zonedTimeToUtc(y, m, d, Math.floor(min / 60), min % 60, hours.timeZone);
    const end = computeEnd(start, durationMinutes);
    if (isInPast(start, now) || !isWithinBusinessHours(start, end, hours)) continue;
    if (busy.some((b) => overlaps(start, end, b.startsAt, b.endsAt))) continue;
    slots.push(start);
  }
  return slots;
}
