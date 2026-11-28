import { ApiProperty } from '@nestjs/swagger';

/** Shape of every error response produced by AllExceptionsFilter. */
export class ErrorResponseDto {
  @ApiProperty({ example: 400 })
  statusCode!: number;

  @ApiProperty({ example: 'Bad Request', description: 'HTTP status text.' })
  error!: string;

  @ApiProperty({
    oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
    description:
      'Human-readable message. Validation errors return one string per failed rule.',
    example: ['email must be an email'],
  })
  message!: string | string[];

  @ApiProperty({ example: '/contact', description: 'Request path.' })
  path!: string;

  @ApiProperty({ example: '2026-11-27T12:00:00.000Z', format: 'date-time' })
  timestamp!: string;
}
