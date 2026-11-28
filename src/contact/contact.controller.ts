import { Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { ContactService } from './contact.service.js';
import { CreateContactDto } from './dto/create-contact.dto.js';

@Controller('contact')
export class ContactController {
  constructor(private readonly contact: ContactService) {}

  @Post()
  @HttpCode(202)
  @Throttle({ default: { limit: 3, ttl: 600_000 } })
  async create(
    @Body() dto: CreateContactDto,
    @Req() req: Request,
  ): Promise<{ received: true }> {
    await this.contact.submit(dto, req.ip ?? 'unknown');
    return { received: true };
  }
}
