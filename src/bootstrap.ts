import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { resolveAppVersion } from './config/app-version.js';
import { parseCorsOrigins } from './config/configuration.js';

export function configureApp(app: INestApplication): INestApplication {
  const config = app.get(ConfigService);

  // Behind a reverse proxy, trust N hops so req.ip (rate limiting) is the
  // real client IP. Unset = no trust: X-Forwarded-For is ignored.
  // ConfigService returns the raw env string; Express would read "1" as an
  // IP/subnet, so it must be converted to a hop count.
  const trustProxy = config.get<string | number>('TRUST_PROXY');
  if (trustProxy !== undefined && trustProxy !== '') {
    app.getHttpAdapter().getInstance().set('trust proxy', Number(trustProxy));
  }

  app.use(helmet());
  app.enableCors({
    origin: parseCorsOrigins(config.getOrThrow<string>('CORS_ORIGIN')),
  });
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const repoUrl = config.get<string>('REPO_URL');
  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Portfolio API')
      .setVersion(resolveAppVersion(config.get<string>('APP_VERSION')))
      .setDescription(
        `Public API behind the portfolio.${repoUrl ? ` Source: ${repoUrl}` : ''}`,
      )
      .build(),
  );
  SwaggerModule.setup('docs', app, document, { jsonDocumentUrl: 'docs-json' });
  return app;
}

export async function createApp(): Promise<INestApplication> {
  return configureApp(await NestFactory.create(AppModule));
}
