import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
const sha=x=>createHash("sha256").update(x).digest("hex");
export const apologeticCorpus=JSON.parse(readFileSync(new URL("../fixtures/apologetics/disputed-passages-v1.json",import.meta.url),"utf8"));
export async function seedApologeticDrafts(tx,Prisma,editionId,expected){
 if(apologeticCorpus.status!=="DRAFT_REVIEW_REQUIRED")throw Error("draft-only");
 let references=0;
 const ids=new Set();
 for(const c of apologeticCorpus.cases){
  if(ids.has(c.id)||c.reviewStatus!=="DRAFT"||!["DOCUMENTED_POSITION","QUESTION_SOURCE","GENERAL_QUESTION"].includes(c.sourceRole))throw Error("invalid draft");
  ids.add(c.id);
  for(const u of [c.claimSource,c.orthodoxSource]){const x=new URL(u);if(x.protocol!=="https:"||x.username||x.password)throw Error("invalid source");}
  const body=JSON.stringify(c),checksum=sha(body),revision=checksum;
  await tx.$executeRaw`INSERT INTO "ApologeticDraft" ("id","revision","content","checksum") VALUES (${c.id},${revision},${body}::jsonb,${checksum}) ON CONFLICT ("id","revision") DO NOTHING`;
  const [stored]=await tx.$queryRaw`SELECT "content" = ${body}::jsonb AND "checksum" = ${checksum} AS same FROM "ApologeticDraft" WHERE "id"=${c.id} AND "revision"=${revision}`;
  if(!stored?.same)throw Error("immutable draft mismatch");
  for(const [role,refs] of [["DISPUTED",c.disputedReferences],["CONTEXT",c.contextReferences]]){
   for(const osis of new Set(refs)){
    if(!expected.has(osis))throw Error("unknown draft address "+osis);
    await tx.$executeRaw`INSERT INTO "ApologeticDraftReference" ("caseId","revision","editionId","osis","role") VALUES (${c.id},${revision},${editionId},${osis},${role}) ON CONFLICT DO NOTHING`;references++;
   }
  }
  const [count]=await tx.$queryRaw`SELECT count(*)::int AS n FROM "ApologeticDraftReference" WHERE "caseId"=${c.id} AND "revision"=${revision} AND "editionId"=${editionId}`;
  if(count.n!==new Set(c.disputedReferences).size+new Set(c.contextReferences).size)throw Error("draft link mismatch");
 }
 return {apologeticDrafts:ids.size,apologeticReferences:references};
}
