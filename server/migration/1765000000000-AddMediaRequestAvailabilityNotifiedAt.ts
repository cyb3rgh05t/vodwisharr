import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddMediaRequestAvailabilityNotifiedAt1765000000000
  implements MigrationInterface
{
  name = 'AddMediaRequestAvailabilityNotifiedAt1765000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "media_request" ADD "availabilityNotifiedAt" datetime`
    );

    // Requests that are already available were notified in the past. Mark them so
    // they are not announced again the next time their media becomes available.
    await queryRunner.query(
      `UPDATE "media_request" SET "availabilityNotifiedAt" = datetime('now')
       WHERE "status" != 3 AND (
         ("type" = 'movie' AND EXISTS (
           SELECT 1 FROM "media" m
           WHERE m."id" = "media_request"."mediaId"
             AND (("media_request"."is4k" = 0 AND m."status" = 5)
               OR ("media_request"."is4k" = 1 AND m."status4k" = 5))
         ))
         OR ("type" = 'tv'
           AND EXISTS (
             SELECT 1 FROM "season_request" sr
             WHERE sr."requestId" = "media_request"."id"
           )
           AND NOT EXISTS (
             SELECT 1 FROM "season_request" sr
             WHERE sr."requestId" = "media_request"."id"
               AND NOT EXISTS (
                 SELECT 1 FROM "season" s
                 WHERE s."mediaId" = "media_request"."mediaId"
                   AND s."seasonNumber" = sr."seasonNumber"
                   AND (("media_request"."is4k" = 0 AND s."status" = 5)
                     OR ("media_request"."is4k" = 1 AND s."status4k" = 5))
               )
           )
         )
       )`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "media_request" DROP COLUMN "availabilityNotifiedAt"`
    );
  }
}
