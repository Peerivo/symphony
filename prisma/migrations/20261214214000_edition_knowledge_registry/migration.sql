BEGIN;
-- CreateTable
CREATE TABLE "ScriptureEdition" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "sourceId" TEXT,
    "revision" TEXT NOT NULL,
    "reviewStatus" "ReviewStatus" NOT NULL DEFAULT 'DRAFT',

    CONSTRAINT "ScriptureEdition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EditionVerseAddress" (
    "editionId" TEXT NOT NULL,
    "osis" TEXT NOT NULL,
    "passageId" TEXT NOT NULL,

    CONSTRAINT "EditionVerseAddress_pkey" PRIMARY KEY ("editionId","osis")
);

-- CreateTable
CREATE TABLE "KnowledgeConcept" (
    "id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "reviewStatus" "ReviewStatus" NOT NULL DEFAULT 'DRAFT',

    CONSTRAINT "KnowledgeConcept_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KnowledgeConceptAlias" (
    "conceptId" TEXT NOT NULL,
    "phrase" TEXT NOT NULL,

    CONSTRAINT "KnowledgeConceptAlias_pkey" PRIMARY KEY ("conceptId","phrase")
);

-- CreateTable
CREATE TABLE "KnowledgeConceptAddress" (
    "conceptId" TEXT NOT NULL,
    "editionId" TEXT NOT NULL,
    "osis" TEXT NOT NULL,

    CONSTRAINT "KnowledgeConceptAddress_pkey" PRIMARY KEY ("conceptId","editionId","osis")
);

-- CreateTable
CREATE TABLE "KnowledgeConceptRelation" (
    "fromId" TEXT NOT NULL,
    "toId" TEXT NOT NULL,

    CONSTRAINT "KnowledgeConceptRelation_pkey" PRIMARY KEY ("fromId","toId")
);

-- CreateTable
CREATE TABLE "ExternalSourceReference" (
    "sourceId" TEXT NOT NULL,
    "editionId" TEXT NOT NULL,
    "osis" TEXT NOT NULL,
    "locator" TEXT NOT NULL,
    "verifiedAt" TIMESTAMP(3) NOT NULL,
    "reviewStatus" "ReviewStatus" NOT NULL DEFAULT 'DRAFT',

    CONSTRAINT "ExternalSourceReference_pkey" PRIMARY KEY ("sourceId","editionId","osis","locator")
);

-- CreateIndex
CREATE INDEX "EditionVerseAddress_osis_idx" ON "EditionVerseAddress"("osis");

-- CreateIndex
CREATE UNIQUE INDEX "EditionVerseAddress_editionId_passageId_key" ON "EditionVerseAddress"("editionId", "passageId");

-- CreateIndex
CREATE INDEX "KnowledgeConceptAddress_editionId_osis_idx" ON "KnowledgeConceptAddress"("editionId", "osis");

-- CreateIndex
CREATE INDEX "ExternalSourceReference_editionId_osis_idx" ON "ExternalSourceReference"("editionId", "osis");

-- AddForeignKey
ALTER TABLE "ScriptureEdition" ADD CONSTRAINT "ScriptureEdition_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "Source"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EditionVerseAddress" ADD CONSTRAINT "EditionVerseAddress_editionId_fkey" FOREIGN KEY ("editionId") REFERENCES "ScriptureEdition"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EditionVerseAddress" ADD CONSTRAINT "EditionVerseAddress_passageId_fkey" FOREIGN KEY ("passageId") REFERENCES "Passage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnowledgeConceptAlias" ADD CONSTRAINT "KnowledgeConceptAlias_conceptId_fkey" FOREIGN KEY ("conceptId") REFERENCES "KnowledgeConcept"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnowledgeConceptAddress" ADD CONSTRAINT "KnowledgeConceptAddress_conceptId_fkey" FOREIGN KEY ("conceptId") REFERENCES "KnowledgeConcept"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnowledgeConceptAddress" ADD CONSTRAINT "KnowledgeConceptAddress_editionId_osis_fkey" FOREIGN KEY ("editionId", "osis") REFERENCES "EditionVerseAddress"("editionId", "osis") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnowledgeConceptRelation" ADD CONSTRAINT "KnowledgeConceptRelation_fromId_fkey" FOREIGN KEY ("fromId") REFERENCES "KnowledgeConcept"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnowledgeConceptRelation" ADD CONSTRAINT "KnowledgeConceptRelation_toId_fkey" FOREIGN KEY ("toId") REFERENCES "KnowledgeConcept"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExternalSourceReference" ADD CONSTRAINT "ExternalSourceReference_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "Source"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExternalSourceReference" ADD CONSTRAINT "ExternalSourceReference_editionId_osis_fkey" FOREIGN KEY ("editionId", "osis") REFERENCES "EditionVerseAddress"("editionId", "osis") ON DELETE RESTRICT ON UPDATE CASCADE;



-- Preserve the exact identity of legacy verses, without guessing edition equivalence.
-- Legacy work-scoped containers remain DRAFT until editorial reconciliation.
INSERT INTO "ScriptureEdition" ("id","title","sourceId","revision","reviewStatus")
SELECT 'legacy-work:'||w.id, COALESCE(w.edition,w.title), w."sourceId", 'legacy-work-v1', 'DRAFT'
FROM "Work" w
WHERE EXISTS (SELECT 1 FROM "Verse" v JOIN "Passage" p ON p.id=v."passageId" WHERE p."workId"=w.id);
INSERT INTO "EditionVerseAddress" ("editionId","osis","passageId")
SELECT 'legacy-work:'||p."workId",v.osis,v."passageId"
FROM "Verse" v JOIN "Passage" p ON p.id=v."passageId";

ALTER TABLE "ScriptureEdition" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "ScriptureEdition" FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON TABLE "ScriptureEdition" FROM anon; END IF;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN REVOKE ALL ON TABLE "ScriptureEdition" FROM authenticated; END IF;
END $$;
ALTER TABLE "EditionVerseAddress" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "EditionVerseAddress" FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON TABLE "EditionVerseAddress" FROM anon; END IF;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN REVOKE ALL ON TABLE "EditionVerseAddress" FROM authenticated; END IF;
END $$;
ALTER TABLE "KnowledgeConcept" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "KnowledgeConcept" FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON TABLE "KnowledgeConcept" FROM anon; END IF;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN REVOKE ALL ON TABLE "KnowledgeConcept" FROM authenticated; END IF;
END $$;
ALTER TABLE "KnowledgeConceptAlias" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "KnowledgeConceptAlias" FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON TABLE "KnowledgeConceptAlias" FROM anon; END IF;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN REVOKE ALL ON TABLE "KnowledgeConceptAlias" FROM authenticated; END IF;
END $$;
ALTER TABLE "KnowledgeConceptAddress" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "KnowledgeConceptAddress" FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON TABLE "KnowledgeConceptAddress" FROM anon; END IF;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN REVOKE ALL ON TABLE "KnowledgeConceptAddress" FROM authenticated; END IF;
END $$;
ALTER TABLE "KnowledgeConceptRelation" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "KnowledgeConceptRelation" FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON TABLE "KnowledgeConceptRelation" FROM anon; END IF;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN REVOKE ALL ON TABLE "KnowledgeConceptRelation" FROM authenticated; END IF;
END $$;
ALTER TABLE "ExternalSourceReference" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "ExternalSourceReference" FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON TABLE "ExternalSourceReference" FROM anon; END IF;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN REVOKE ALL ON TABLE "ExternalSourceReference" FROM authenticated; END IF;
END $$;

COMMIT;
