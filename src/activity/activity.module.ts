import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ActivityController } from './activity.controller.js';
import { ActivityService } from './activity.service.js';
import { ActivitySnapshot } from './entities/activity-snapshot.entity.js';
import { GITHUB_CLIENT } from './github/github-client.port.js';
import { GithubGraphqlClient } from './github/github-graphql.client.js';
import { GithubHealth } from './github/github.health.js';

@Module({
  imports: [TypeOrmModule.forFeature([ActivitySnapshot])],
  controllers: [ActivityController],
  providers: [
    ActivityService,
    GithubHealth,
    { provide: GITHUB_CLIENT, useClass: GithubGraphqlClient },
  ],
  exports: [GithubHealth],
})
export class ActivityModule {}
