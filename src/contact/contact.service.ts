import { createHash } from 'node:crypto';
import {
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateContactDto } from './dto/create-contact.dto.js';
import { ContactMessage } from './entities/contact-message.entity.js';
import { MAILER, type Mailer } from './mailer/mailer.port.js';

const MAIL_TIMEOUT_MS = 1500;

@Injectable()
export class ContactService {
  private readonly logger = new Logger(ContactService.name);
  private readonly salt: string;

  constructor(
    @InjectRepository(ContactMessage)
    private readonly repo: Repository<ContactMessage>,
    @Inject(MAILER) private readonly mailer: Mailer,
    config: ConfigService,
  ) {
    this.salt = config.getOrThrow<string>('DATABASE_URL');
  }

  async submit(dto: CreateContactDto, ip: string): Promise<void> {
    // Honeypot: pretend success, keep nothing.
    if (dto.website) return;

    let saved: ContactMessage;
    try {
      saved = await this.repo.save(
        this.repo.create({
          name: dto.name,
          email: dto.email,
          message: dto.message,
          ipHash: createHash('sha256')
            .update(ip + this.salt)
            .digest('hex'),
        }),
      );
    } catch (err) {
      const code = pgCode(err);
      this.logger.error(
        `Failed to store contact message: ${errorName(err)}${code ? ` (code ${code})` : ''}`,
      );
      throw new ServiceUnavailableException('Service temporarily unavailable');
    }

    // Bounded wait: the client gives up after 2.5 s, and Cloud Run throttles
    // CPU once the response is sent, so the send cannot be fire-and-forget.
    const controller = new AbortController();
    let timer: NodeJS.Timeout | undefined;
    const timedOut = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error(`mail send timed out after ${MAIL_TIMEOUT_MS} ms`));
      }, MAIL_TIMEOUT_MS);
    });
    try {
      await Promise.race([
        this.mailer.sendContactNotification(
          { name: dto.name, email: dto.email, message: dto.message },
          { signal: controller.signal, idempotencyKey: saved.id },
        ),
        timedOut,
      ]);
    } catch (err) {
      this.logger.error(
        `Failed to send notification for message ${saved.id}: ${errorName(err)}: ${safeMessage(err)}`,
      );
    } finally {
      clearTimeout(timer);
    }
  }
}

/** Short, single-line error message. Mailer errors never embed user input. */
function safeMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : 'unknown';
  return msg.replace(/\s+/g, ' ').slice(0, 200);
}

function pgCode(err: unknown): string | undefined {
  const own = (err as { code?: unknown } | null)?.code;
  const driver = (err as { driverError?: { code?: unknown } } | null)
    ?.driverError?.code;
  const code = own ?? driver;
  return typeof code === 'string' ? code : undefined;
}

function errorName(err: unknown): string {
  return err instanceof Error ? err.name : 'UnknownError';
}
