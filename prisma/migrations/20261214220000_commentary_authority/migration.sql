BEGIN;
ALTER TABLE "ExternalSourceReference" ADD COLUMN "authority" TEXT NOT NULL DEFAULT 'UNCLASSIFIED';
ALTER TABLE "ExternalSourceReference" ADD CONSTRAINT "ExternalSourceReference_authority_check" CHECK ("authority" IN ('UNCLASSIFIED','PATRISTIC','AUTHOR_COMMENTARY'));
COMMIT;
