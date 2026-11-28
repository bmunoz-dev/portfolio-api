export const MAILER = Symbol('MAILER');

export interface ContactNotification {
  name: string;
  email: string;
  message: string;
}

export interface SendOptions {
  /** Aborts the request when the caller stops waiting. */
  signal?: AbortSignal;
  /** Makes a retried send safe against duplicate emails. */
  idempotencyKey?: string;
}

export interface Mailer {
  sendContactNotification(
    msg: ContactNotification,
    options?: SendOptions,
  ): Promise<void>;
}
