import type { Env } from './env.js';

export interface BusinessHours {
  /** Minutos desde medianoche (hora local del negocio). */
  openMinutes: number;
  closeMinutes: number;
  /** Días laborables, 1 = lunes ... 7 = domingo. */
  days: number[];
  timeZone: string;
}

export const parseHHMM = (value: string): number => {
  const [h, m] = value.split(':').map(Number) as [number, number];
  return h * 60 + m;
};

export function getBusinessHours(env: Env): BusinessHours {
  return {
    openMinutes: parseHHMM(env.BUSINESS_OPEN),
    closeMinutes: parseHHMM(env.BUSINESS_CLOSE),
    days: env.BUSINESS_DAYS.split(',').map((d) => Number(d.trim())),
    timeZone: env.BUSINESS_TIMEZONE,
  };
}
