import { z } from 'zod';
import { isValidTimeZone } from '../shared/time.js';

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    HOST: z.string().default('0.0.0.0'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    DATABASE_URL: z.string().min(1, 'es obligatoria'),
    JWT_SECRET: z.string().min(32, 'debe tener al menos 32 caracteres'),
    JWT_EXPIRES_IN: z.string().default('1h'),
    // Orígenes permitidos separados por comas, o "*". Vacío = CORS desactivado.
    CORS_ORIGIN: z.string().default(''),
    // Actívalo solo si la API está detrás de un proxy de confianza (Render, Nginx...).
    TRUST_PROXY: z.stringbool().default(false),
    // Carpeta con la web ya compilada. Vacío = la API no sirve ninguna web.
    WEB_DIR: z.string().default(''),
    RATE_LIMIT_AUTH_MAX: z.coerce.number().int().min(1).default(10),
    RATE_LIMIT_AUTH_WINDOW_SECONDS: z.coerce.number().int().min(1).default(60),
    // Horario laboral configurable (hora local de BUSINESS_TIMEZONE).
    BUSINESS_OPEN: z.string().regex(HHMM, 'formato HH:MM').default('09:00'),
    BUSINESS_CLOSE: z.string().regex(HHMM, 'formato HH:MM').default('20:00'),
    // Días laborables, 1 = lunes ... 7 = domingo.
    BUSINESS_DAYS: z
      .string()
      .regex(/^[1-7](,[1-7])*$/, 'lista de números 1-7 separados por comas')
      .default('1,2,3,4,5,6'),
    BUSINESS_TIMEZONE: z
      .string()
      .refine(isValidTimeZone, 'zona horaria IANA no válida')
      .default('Europe/Madrid'),
  })
  .refine((e) => e.BUSINESS_OPEN < e.BUSINESS_CLOSE, {
    path: ['BUSINESS_CLOSE'],
    message: 'debe ser posterior a BUSINESS_OPEN',
  });

export type Env = z.infer<typeof envSchema>;

/** Valida las variables de entorno. Falla al arrancar si alguna es inválida. */
export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const detalle = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Configuración de entorno inválida: ${detalle}`);
  }
  return result.data;
}
