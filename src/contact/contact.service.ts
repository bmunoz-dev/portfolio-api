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
      this.logger.error(`Failed to store contact message: ${errorName(err)}`);
      throw new ServiceUnavailableException('Service temporarily unavailable');
    }

    try {
      await this.mailer.sendContactNotification({
        name: dto.name,
        email: dto.email,
        message: dto.message,
      });
    } catch (err) {
      this.logger.error(
        `Failed to send notification for message ${saved.id}: ${errorName(err)}`,
      );
    }
  }
}

function errorName(err: unknown): string {
  return err instanceof Error ? err.name : 'UnknownError';
}
