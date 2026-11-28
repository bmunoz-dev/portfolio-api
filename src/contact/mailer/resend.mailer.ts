import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import type {
  ContactNotification,
  Mailer,
  SendOptions,
} from './mailer.port.js';

@Injectable()
export class ResendMailer implements Mailer {
  private readonly resend: Resend;
  private readonly from: string;
  private readonly to: string;

  constructor(config: ConfigService) {
    this.resend = new Resend(config.getOrThrow<string>('RESEND_API_KEY'));
    this.from = config.getOrThrow<string>('CONTACT_FROM_EMAIL');
    this.to = config.getOrThrow<string>('CONTACT_TO_EMAIL');
  }

  async sendContactNotification(
    msg: ContactNotification,
    options: SendOptions = {},
  ): Promise<void> {
    const { error } = await this.resend.emails.send(
      {
        from: this.from,
        to: this.to,
        replyTo: msg.email,
        subject: `Portfolio · ${msg.name}`,
        text: `${msg.name} <${msg.email}>\n\n${msg.message}`,
      },
      options,
    );
    if (error) {
      throw new Error(`Resend error: ${error.name}`);
    }
  }
}
