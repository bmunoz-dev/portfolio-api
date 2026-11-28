export const MAILER = Symbol('MAILER');

export interface ContactNotification {
  name: string;
  email: string;
  message: string;
}

export interface Mailer {
  sendContactNotification(msg: ContactNotification): Promise<void>;
}
