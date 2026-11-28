import { Controller, Get } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../common/dto/error-response.dto.js';
import { ActivityService } from './activity.service.js';
import { ActivityDto } from './dto/activity.dto.js';

@ApiTags('activity')
@Controller('activity')
export class ActivityController {
  constructor(private readonly activity: ActivityService) {}

  @Get()
  @ApiOperation({
    summary: 'GitHub contribution activity',
    description:
      'Last 112 days of contributions, cached for 6 hours. Serves the previous snapshot with `stale: true` if a refresh fails.',
  })
  @ApiOkResponse({ type: ActivityDto })
  @ApiTooManyRequestsResponse({
    type: ErrorResponseDto,
    description: 'Global rate limit exceeded (60 requests / 60 s per IP).',
  })
  @ApiServiceUnavailableResponse({
    type: ErrorResponseDto,
    description: 'No snapshot stored and the GitHub fetch failed.',
  })
  getActivity(): Promise<ActivityDto> {
    return this.activity.getActivity();
  }
}
