import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ContactController } from './contact.controller.js';
import { ContactService } from './contact.service.js';
import { ContactMessage } from './entities/contact-message.entity.js';
import { MAILER } from './mailer/mailer.port.js';
import { ResendMailer } from './mailer/resend.mailer.js';

@Module({
  imports: [TypeOrmModule.forFeature([ContactMessage])],
  controllers: [ContactController],
  providers: [ContactService, { provide: MAILER, useClass: ResendMailer }],
})
export class ContactModule {}
