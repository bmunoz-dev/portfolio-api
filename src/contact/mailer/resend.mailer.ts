import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import type {
  ContactNotification,
  Mailer,
  SendOptions,
} from './mailer.port.js';
import { renderContactEmail } from './contact-email.js';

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
    const { html, text } = renderContactEmail(msg, new Date());
    const { error } = await this.resend.emails.send(
      {
        from: this.from,
        to: this.to,
        replyTo: msg.email,
        subject: `Portfolio · ${msg.name}`,
        html,
        text,
      },
      options,
    );
    if (error) {
      // The message says why (an unverified sender domain, a recipient a test account can't reach…). It describes
      // the request config, not the visitor's text, so it is safe to log.
      throw new Error(`Resend error: ${error.name}: ${error.message}`);
    }
  }
}
