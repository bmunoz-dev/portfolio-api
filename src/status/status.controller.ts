import { Controller, Get } from '@nestjs/common';
import type { SystemStatusDto } from './dto/system-status.dto.js';
import { StatusService } from './status.service.js';

@Controller('status')
export class StatusController {
  constructor(private readonly status: StatusService) {}

  @Get()
  getStatus(): Promise<SystemStatusDto> {
    return this.status.getStatus();
  }
}
