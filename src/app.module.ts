import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ActivityModule } from './activity/activity.module.js';
import { GithubHealth } from './activity/github/github.health.js';
import { ContactModule } from './contact/contact.module.js';
import { validateEnv } from './config/env.validation.js';
import { DatabaseHealth } from './database/database.health.js';
import { DatabaseModule } from './database/database.module.js';
import { ProfileModule } from './profile/profile.module.js';
import { StatusModule } from './status/status.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
      envFilePath: process.env.NODE_ENV === 'test' ? '.env.test' : '.env',
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }]),
    DatabaseModule,
    ContactModule,
    ActivityModule,
    ProfileModule,
    StatusModule.forRoot([DatabaseHealth, GithubHealth]),
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
