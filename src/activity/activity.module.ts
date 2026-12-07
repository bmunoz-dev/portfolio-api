import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ActivityController } from './activity.controller.js';
import { ActivityService } from './activity.service.js';
import { ActivitySnapshot } from './entities/activity-snapshot.entity.js';
import { GITHUB_CLIENT } from './github/github-client.port.js';
import { GithubGraphqlClient } from './github/github-graphql.client.js';
import { GithubHealth } from './github/github.health.js';
import { GITHUB_REPO_CLIENT } from './projects/github-repo-client.port.js';
import { GithubRepoHttpClient } from './projects/github-repo.client.js';
import { ProjectActivityController } from './projects/project-activity.controller.js';
import { ProjectActivityService } from './projects/project-activity.service.js';
import { ProjectSnapshot } from './projects/project-snapshot.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([ActivitySnapshot, ProjectSnapshot])],
  controllers: [ActivityController, ProjectActivityController],
  providers: [
    ActivityService,
    GithubHealth,
    { provide: GITHUB_CLIENT, useClass: GithubGraphqlClient },
    ProjectActivityService,
    { provide: GITHUB_REPO_CLIENT, useClass: GithubRepoHttpClient },
  ],
  exports: [GithubHealth],
})
export class ActivityModule {}
