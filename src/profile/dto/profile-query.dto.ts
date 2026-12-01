import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { PROFILE_LANGS, type ProfileLang } from '../profile.types.js';

export class ProfileQueryDto {
  @ApiPropertyOptional({ enum: PROFILE_LANGS, default: 'en' })
  @IsOptional()
  @IsIn(PROFILE_LANGS)
  lang: ProfileLang = 'en';
}
