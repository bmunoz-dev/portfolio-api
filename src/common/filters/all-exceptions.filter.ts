import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { STATUS_CODES } from 'node:http';

function isClientError(
  exception: unknown,
): exception is { status?: number; statusCode?: number } {
  if (typeof exception !== 'object' || exception === null) return false;
  const { status, statusCode } = exception as Record<string, unknown>;
  const code = typeof status === 'number' ? status : statusCode;
  return typeof code === 'number' && code >= 400 && code <= 499;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';
    let error: string | undefined;

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else {
        const obj = body as { message?: string | string[]; error?: string };
        message = obj.message ?? exception.message;
        error = obj.error;
      }
    } else if (isClientError(exception)) {
      // Non-Nest errors that carry an HTTP status (e.g. body-parser: malformed
      // JSON -> 400, payload too large -> 413).
      statusCode = (exception.status ?? exception.statusCode)!;
      message = STATUS_CODES[statusCode] ?? 'Error';
    } else {
      this.logger.error(
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    // Errors must never be cached by shared caches or the browser.
    res.setHeader('Cache-Control', 'no-store');
    res.status(statusCode).json({
      statusCode,
      error: error ?? STATUS_CODES[statusCode] ?? 'Error',
      message,
      path: req.url,
      timestamp: new Date().toISOString(),
    });
  }
}
