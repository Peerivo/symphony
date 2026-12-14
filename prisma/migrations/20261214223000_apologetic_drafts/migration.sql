BEGIN;
CREATE TABLE "ApologeticDraft" (
 "id" TEXT NOT NULL, "revision" TEXT NOT NULL, "content" JSONB NOT NULL, "checksum" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "ApologeticDraft_pkey" PRIMARY KEY ("id","revision"),
 CONSTRAINT "ApologeticDraft_only_draft" CHECK (("content"->>'reviewStatus') IS NOT DISTINCT FROM 'DRAFT')
);
CREATE TABLE "ApologeticDraftReference" (
 "caseId" TEXT NOT NULL, "revision" TEXT NOT NULL, "editionId" TEXT NOT NULL, "osis" TEXT NOT NULL, "role" TEXT NOT NULL,
 CONSTRAINT "ApologeticDraftReference_pkey" PRIMARY KEY ("caseId","revision","editionId","osis","role"),
 CONSTRAINT "ApologeticDraftReference_role_check" CHECK ("role" IN ('DISPUTED','CONTEXT')),
 CONSTRAINT "ApologeticDraftReference_draft_fkey" FOREIGN KEY ("caseId","revision") REFERENCES "ApologeticDraft"("id","revision") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "ApologeticDraftReference_address_fkey" FOREIGN KEY ("editionId","osis") REFERENCES "EditionVerseAddress"("editionId","osis") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "ApologeticDraftReference_editionId_osis_idx" ON "ApologeticDraftReference"("editionId","osis");
ALTER TABLE "ApologeticDraft" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ApologeticDraftReference" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "ApologeticDraft", "ApologeticDraftReference" FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON TABLE "ApologeticDraft", "ApologeticDraftReference" FROM anon; END IF;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN REVOKE ALL ON TABLE "ApologeticDraft", "ApologeticDraftReference" FROM authenticated; END IF;
END $$;
COMMIT;
