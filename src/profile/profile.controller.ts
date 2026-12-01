import { Controller, Get, Header, Param, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../common/dto/error-response.dto.js';
import { ProfileQueryDto } from './dto/profile-query.dto.js';
import { ProfileSectionDto } from './dto/profile-section.dto.js';
import { PROFILE_SECTIONS } from './profile.types.js';
import { ProfileService } from './profile.service.js';

@ApiTags('profile')
@Controller('profile')
export class ProfileController {
  constructor(private readonly profile: ProfileService) {}

  @Get(':section')
  @Header('Cache-Control', 'public, max-age=300')
  @Header('Timing-Allow-Origin', '*')
  @ApiOperation({
    summary: 'Hero content for one profile section',
    description:
      'Static content in the requested language (`lang`, default `en`), cacheable for 5 minutes.',
  })
  @ApiParam({ name: 'section', enum: PROFILE_SECTIONS })
  @ApiOkResponse({ type: ProfileSectionDto })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'Invalid `lang`.',
  })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'Unknown section.',
  })
  @ApiTooManyRequestsResponse({
    type: ErrorResponseDto,
    description: 'Global rate limit exceeded (60 requests / 60 s per IP).',
  })
  getSection(
    @Param('section') section: string,
    @Query() query: ProfileQueryDto,
  ): ProfileSectionDto {
    return this.profile.getSection(section, query.lang);
  }
}
