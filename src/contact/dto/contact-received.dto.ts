import { ApiProperty } from '@nestjs/swagger';

export class ContactReceivedDto {
  @ApiProperty({ example: true })
  received!: true;
}
