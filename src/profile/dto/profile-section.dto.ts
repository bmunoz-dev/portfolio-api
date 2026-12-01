import { ApiProperty } from '@nestjs/swagger';
import {
  PROFILE_LANGS,
  PROFILE_SECTIONS,
  type ProfileLang,
  type ProfileSection,
} from '../profile.types.js';

export class ProfileSectionDto {
  @ApiProperty({ enum: PROFILE_SECTIONS })
  section!: ProfileSection;

  @ApiProperty({ enum: PROFILE_LANGS })
  lang!: ProfileLang;

  @ApiProperty({
    type: [String],
    minItems: 2,
    maxItems: 2,
    example: ['Medellín', 'Hybrid.'],
    description: 'Two-line headline shown in the hero.',
  })
  headline!: string[];

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description: 'Section-specific content.',
  })
  data!: Record<string, unknown>;

  @ApiProperty({ format: 'date-time' })
  updatedAt!: string;
}
