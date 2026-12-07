import { ApiProperty } from '@nestjs/swagger';

export class ProjectDayDto {
  @ApiProperty({
    example: '2026-12-07',
    description: 'Calendar day in America/Bogota.',
  })
  date!: string;

  @ApiProperty({ minimum: 0 })
  count!: number;

  @ApiProperty({
    enum: [0, 1, 2, 3, 4],
    description: '0 = none, 1 = 1-2, 2 = 3-5, 3 = 6-9, 4 = 10 or more.',
  })
  level!: 0 | 1 | 2 | 3 | 4;
}

export class CommitTypesDto {
  @ApiProperty() feat!: number;
  @ApiProperty() fix!: number;
  @ApiProperty() docs!: number;
  @ApiProperty() test!: number;
  @ApiProperty({
    description:
      'chore, refactor, ci and anything without a conventional prefix.',
  })
  other!: number;
}

export class AreasDto {
  @ApiProperty() code!: number;
  @ApiProperty() tests!: number;
  @ApiProperty() docs!: number;
  @ApiProperty() styles!: number;
  @ApiProperty() config!: number;
}

export class LanguageDto {
  @ApiProperty({ example: 'ts' })
  ext!: string;

  @ApiProperty({ description: 'Lines added in files with this extension.' })
  lines!: number;
}

export class ProjectActivityItemDto {
  @ApiProperty({ example: 'nexus-soft' })
  id!: string;

  @ApiProperty({ example: 'dbnexus69/nexus_soft' })
  repo!: string;

  @ApiProperty({
    description: 'My commits on the default branch in the window.',
  })
  commits!: number;

  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  lastCommitAt!: string | null;

  @ApiProperty()
  additions!: number;

  @ApiProperty()
  deletions!: number;

  @ApiProperty({
    type: [ProjectDayDto],
    description: 'Exactly 112 days, oldest first.',
  })
  days!: ProjectDayDto[];

  @ApiProperty({ type: CommitTypesDto })
  types!: CommitTypesDto;

  @ApiProperty({ type: AreasDto, description: 'Lines added by area.' })
  areas!: AreasDto;

  @ApiProperty({
    type: [LanguageDto],
    description: 'Up to six extensions, most lines first.',
  })
  languages!: LanguageDto[];

  @ApiProperty({
    description:
      'Commits whose files are already counted in areas and languages.',
  })
  detailedCommits!: number;
}

export class ProjectActivityDto {
  @ApiProperty({ example: 112 })
  windowDays!: number;

  @ApiProperty({ type: [ProjectActivityItemDto] })
  projects!: ProjectActivityItemDto[];

  @ApiProperty({
    format: 'date-time',
    description: 'Time of the oldest project fetch in the response.',
  })
  fetchedAt!: string;

  @ApiProperty({
    description:
      'True if a project could not be refreshed and an older copy is served.',
  })
  stale!: boolean;
}
