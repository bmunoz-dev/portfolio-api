import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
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

  /** Comma-separated author emails whose commits count as mine in /activity/projects. */
  @IsOptional()
  @IsString()
  COMMIT_AUTHOR_EMAILS?: string;

  /** Comma-separated GitHub logins whose commits count as mine, on top of GITHUB_USERNAME. */
  @IsOptional()
  @IsString()
  COMMIT_AUTHOR_LOGINS?: string;

  @IsOptional()
  @IsString()
  APP_VERSION?: string;

  /** Public repository URL, shown in the OpenAPI description. */
  @IsOptional()
  @IsUrl()
  REPO_URL?: string;

  /** Number of reverse-proxy hops to trust for client IPs; unset = none. */
  @IsOptional()
  @IsInt()
  @Min(0)
  TRUST_PROXY?: number;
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
