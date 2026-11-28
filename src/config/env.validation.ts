import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
  validateSync,
} from 'class-validator';

export class Env {
  @IsIn(['development', 'test', 'production'])
  NODE_ENV: 'development' | 'test' | 'production' = 'development';

  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 3001;

  @IsString()
  @IsNotEmpty()
  DATABASE_URL: string;

  @IsString()
  @IsNotEmpty()
  CORS_ORIGIN: string;

  @IsString()
  @IsNotEmpty()
  RESEND_API_KEY: string;

  @IsEmail()
  CONTACT_TO_EMAIL: string;

  @IsEmail()
  CONTACT_FROM_EMAIL: string;

  @IsString()
  @IsNotEmpty()
  GITHUB_USERNAME: string;

  @IsString()
  @IsNotEmpty()
  GITHUB_TOKEN: string;

  @IsOptional()
  @IsString()
  APP_VERSION?: string;
}

export function validateEnv(raw: Record<string, unknown>): Env {
  const env = plainToInstance(Env, raw, { enableImplicitConversion: true });
  const errors = validateSync(env, { skipMissingProperties: false });
  if (errors.length > 0) {
    const keys = errors.map((e) => e.property).join(', ');
    throw new Error(`Invalid environment variables: ${keys}`);
  }
  return env;
}
