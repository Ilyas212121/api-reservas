import type { FastifyError, FastifyInstance } from 'fastify';
import fp from 'fastify-plugin';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import { AppError } from '../shared/errors.js';

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

const body = (code: string, message: string, details?: unknown): ErrorBody => ({
  error: { code, message, ...(details !== undefined ? { details } : {}) },
});

/**
 * Formato de error único: { error: { code, message, details? } }.
 * Los errores 5xx nunca exponen detalles internos al cliente.
 */
export const errorHandlerPlugin = fp(async (app: FastifyInstance) => {
  app.setNotFoundHandler((req, reply) => {
    reply.status(404).send(body('NOT_FOUND', `Ruta no encontrada: ${req.method} ${req.url}`));
  });

  app.setErrorHandler((err: FastifyError | AppError, req, reply) => {
    if (err instanceof AppError) {
      return reply.status(err.statusCode).send(body(err.code, err.message, err.details));
    }

    if (hasZodFastifySchemaValidationErrors(err)) {
      // Body con datos inválidos -> 422; parámetros/query mal formados -> 400.
      const isBody = err.validationContext === 'body';
      const details = err.validation.map((v) => ({
        field: v.instancePath.replace(/^\//, '').replaceAll('/', '.'),
        message: v.message ?? 'valor inválido',
      }));
      return reply
        .status(isBody ? 422 : 400)
        .send(body('VALIDATION_ERROR', 'Los datos enviados no son válidos', details));
    }

    const status = 'statusCode' in err && typeof err.statusCode === 'number' ? err.statusCode : 500;
    if (status >= 400 && status < 500) {
      return reply.status(status).send(body('BAD_REQUEST', err.message));
    }

    req.log.error({ err }, 'Error interno');
    return reply.status(500).send(body('INTERNAL_ERROR', 'Error interno del servidor'));
  });
});
