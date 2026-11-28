import { Controller, Get } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../common/dto/error-response.dto.js';
import { SystemStatusDto } from './dto/system-status.dto.js';
import { StatusService } from './status.service.js';

@ApiTags('status')
@Controller('status')
export class StatusController {
  constructor(private readonly status: StatusService) {}

  @Get()
  @ApiOperation({
    summary: 'Service health',
    description:
      'Always 200 while the process is up. `DEGRADED` signals a failing dependency.',
  })
  @ApiOkResponse({ type: SystemStatusDto })
  @ApiTooManyRequestsResponse({
    type: ErrorResponseDto,
    description: 'Global rate limit exceeded (60 requests / 60 s per IP).',
  })
  getStatus(): Promise<SystemStatusDto> {
    return this.status.getStatus();
  }
}
