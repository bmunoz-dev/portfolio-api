import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateProjectSnapshots1796688000000 implements MigrationInterface {
  name = 'CreateProjectSnapshots1796688000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            CREATE TABLE "project_snapshots" (
                "id" character varying(64) NOT NULL,
                "payload" jsonb NOT NULL,
                "fetched_at" TIMESTAMP WITH TIME ZONE NOT NULL,
                CONSTRAINT "PK_project_snapshots" PRIMARY KEY ("id")
            )
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            DROP TABLE "project_snapshots"
        `);
  }
}
