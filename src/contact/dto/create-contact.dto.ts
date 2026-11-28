import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsOptional,
  IsString,
  Length,
  MaxLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateContactDto {
  @Transform(trim)
  @IsString()
  @Length(2, 100)
  name!: string;

  @IsEmail()
  @MaxLength(254)
  email!: string;

  @Transform(trim)
  @IsString()
  @Length(10, 2000)
  message!: string;

  /** Honeypot: real users never see or fill this field. */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  website?: string;
}
