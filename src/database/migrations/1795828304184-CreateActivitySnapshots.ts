import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateActivitySnapshots1795828304184 implements MigrationInterface {
  name = 'CreateActivitySnapshots1795828304184';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            CREATE TABLE "activity_snapshots" (
                "id" character varying(32) NOT NULL,
                "payload" jsonb NOT NULL,
                "fetched_at" TIMESTAMP WITH TIME ZONE NOT NULL,
                CONSTRAINT "PK_9f5e35049dc78248d5482836044" PRIMARY KEY ("id")
            )
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            DROP TABLE "activity_snapshots"
        `);
  }
}
