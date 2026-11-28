import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateContactMessages1795828113046 implements MigrationInterface {
  name = 'CreateContactMessages1795828113046';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            CREATE TABLE "contact_messages" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "name" character varying(100) NOT NULL,
                "email" character varying(254) NOT NULL,
                "message" text NOT NULL,
                "ip_hash" character(64),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "PK_b74f96eb2edd977ccfba6533293" PRIMARY KEY ("id")
            )
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            DROP TABLE "contact_messages"
        `);
  }
}
