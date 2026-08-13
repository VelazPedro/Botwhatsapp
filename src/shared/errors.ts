export type AppErrorOptions = {
  code: string;
  message: string;
  httpStatus?: number;
  details?: unknown[];
  cause?: unknown;
};

/**
 * Error esperable: el `message` es publico y se muestra tanto en la respuesta
 * del panel como en el mensaje de WhatsApp. Lo inesperado no se envuelve en
 * AppError, propaga al handler global.
 */
export class AppError extends Error {
  readonly code: string;
  readonly httpStatus: number;
  readonly details: unknown[];

  constructor(options: AppErrorOptions) {
    super(options.message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = 'AppError';
    this.code = options.code;
    this.httpStatus = options.httpStatus ?? 400;
    this.details = options.details ?? [];
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

export function notFound(code: string, message: string): AppError {
  return new AppError({ code, message, httpStatus: 404 });
}

export function invalidInput(message: string, details: unknown[] = []): AppError {
  return new AppError({ code: 'INVALID_INPUT', message, httpStatus: 400, details });
}

export function conflict(code: string, message: string): AppError {
  return new AppError({ code, message, httpStatus: 409 });
}

export function unauthorized(message = 'Token invalido o ausente'): AppError {
  return new AppError({ code: 'UNAUTHORIZED', message, httpStatus: 401 });
}

export function toPublicError(error: unknown): {
  code: string;
  message: string;
  details: unknown[];
  httpStatus: number;
} {
  if (isAppError(error)) {
    return {
      code: error.code,
      message: error.message,
      details: error.details,
      httpStatus: error.httpStatus,
    };
  }

  return {
    code: 'INTERNAL_ERROR',
    message: 'Ocurrio un error inesperado',
    details: [],
    httpStatus: 500,
  };
}
