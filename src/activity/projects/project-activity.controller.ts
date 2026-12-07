import { Controller, Get } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../../common/dto/error-response.dto.js';
import { ProjectActivityDto } from './dto/project-activity.dto.js';
import { ProjectActivityService } from './project-activity.service.js';

@ApiTags('activity')
@Controller('activity/projects')
export class ProjectActivityController {
  constructor(private readonly projects: ProjectActivityService) {}

  @Get()
  @ApiOperation({
    summary: 'Commit activity per project',
    description:
      'My commits on each project over the last 112 days: per day, by type, and the lines they added by area and language. Commit messages are never returned. Cached for 6 hours; serves the previous copy with `stale: true` if a refresh fails.',
  })
  @ApiOkResponse({ type: ProjectActivityDto })
  @ApiTooManyRequestsResponse({
    type: ErrorResponseDto,
    description: 'Global rate limit exceeded (60 requests / 60 s per IP).',
  })
  @ApiServiceUnavailableResponse({
    type: ErrorResponseDto,
    description: 'Nothing stored yet and the GitHub fetch failed.',
  })
  getProjects(): Promise<ProjectActivityDto> {
    return this.projects.getProjects();
  }
}
