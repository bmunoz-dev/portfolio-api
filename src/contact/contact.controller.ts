import { Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBadRequestResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { ErrorResponseDto } from '../common/dto/error-response.dto.js';
import { ContactService } from './contact.service.js';
import { ContactReceivedDto } from './dto/contact-received.dto.js';
import { CreateContactDto } from './dto/create-contact.dto.js';

@ApiTags('contact')
@Controller('contact')
export class ContactController {
  constructor(private readonly contact: ContactService) {}

  @Post()
  @ApiOperation({
    summary: 'Send a contact message',
    description:
      'Stores the message and notifies the owner by email. Limited to 3 requests per 600 s per IP.',
  })
  @ApiAcceptedResponse({ type: ContactReceivedDto })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'Validation failed; `message` lists every failed rule.',
  })
  @ApiTooManyRequestsResponse({
    type: ErrorResponseDto,
    description: 'Rate limit exceeded (3 requests / 600 s per IP).',
  })
  @ApiServiceUnavailableResponse({
    type: ErrorResponseDto,
    description: 'Database unavailable.',
  })
  @HttpCode(202)
  @Throttle({ default: { limit: 3, ttl: 600_000 } })
  async create(
    @Body() dto: CreateContactDto,
    @Req() req: Request,
  ): Promise<ContactReceivedDto> {
    await this.contact.submit(dto, req.ip ?? 'unknown');
    return { received: true };
  }
}
