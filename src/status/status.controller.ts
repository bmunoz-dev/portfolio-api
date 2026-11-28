import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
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
  getStatus(): Promise<SystemStatusDto> {
    return this.status.getStatus();
  }
}
