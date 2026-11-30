import test from "node:test";
import assert from "node:assert/strict";
import { researchLinks } from "../lib/research-links";
import { research, buildEvidence } from "../lib/research";
import { transformationTopics } from "../lib/transform-thinking";
import { parseReference } from "../lib/search-query";

const empty = { verses: [], fragments: [], claims: [], questions: [] };
type Result = Parameters<typeof buildEvidence>[0];
const source = { name: "Synthetic approved source", canonicalUrl: "https://example.invalid/source" };
const fixture = (overrides = {}) => ({ id: "v1", osis: "John.3.16", passage: { text: "Synthetic text", locator: "John.3.16", source, ...overrides } });
const fragment = { id: "f1", quotedText: "Synthetic source excerpt", locator: "p. 1", source };
const result = (x: unknown) => x as Result;

test("reference links are bounded, deduplicated and never presented as retrieved evidence", () => {
  const links = researchLinks("Ин 3:1–30", []);
  assert.equal(links.length, 12);
  assert.equal(links[0].url, "https://azbyka.ru/biblia/in/?Jn.3:1=");
  assert.ok(links.every(link => link.mode === "LINK_ONLY" && link.verification === "PATTERN_ONLY"));
  assert.equal(researchLinks("слово", ["John.3.16", "John.3.16", "John.1.1?x=y"]).length, 1);
  assert.deepEqual(researchLinks("неизвестный вопрос", []), []);
});
test("local outage yields exact-reference link only; no invented answer", async () => {
  const pack = await research("Ин 3:16", async () => { throw Error("synthetic outage"); });
  assert.equal(pack?.localStatus, "UNAVAILABLE");
  assert.equal(pack?.evidenceStatus, "INSUFFICIENT_EVIDENCE");
  assert.equal(pack?.externalLinks.length, 1);
  assert.equal(pack?.answerStatus, "NOT_GENERATED");
  assert.deepEqual(pack?.evidence, []);
  assert.equal(await research("x".repeat(301), async () => { throw Error("must not call"); }), null);
});
test("local evidence preserves attribution and required supporting fragment", async () => {
  const local = result({ ...empty, verses: [fixture()], fragments: [fragment], claims: [{ id: "c1", text: "Attributed claim", person: { name: "Synthetic author" }, sourceFragment: fragment }] });
  const pack = await research("Ин 3:16", async () => local);
  assert.equal(pack?.evidenceStatus, "EVIDENCE_FOUND");
  assert.deepEqual(pack?.evidence.map(e => e.id), ["verse:v1", "fragment:f1", "claim:c1"]);
  assert.equal(pack?.evidence[2].supportingFragmentId, "fragment:f1");
  assert.equal(pack?.evidence[2].attribution, "Synthetic author");
  assert.equal(pack?.externalLinks[0].mode, "LINK_ONLY");
  assert.equal(pack?.answerStatus, "NOT_GENERATED");
});
test("unsafe URLs and missing locators do not become evidence; caps are enforced", () => {
  const bad = result({ ...empty, verses: [fixture({ source: { ...source, canonicalUrl: "javascript:alert(1)" } }), fixture({ locator: null })], claims: [{ id: "c1", text: "unsupported", sourceFragment: { ...fragment, quotedText: null } }] });
  assert.deepEqual(buildEvidence(bad), []);
  const long = result({ ...empty, verses: Array.from({length: 40}, (_, i) => ({ ...fixture({ text: "x".repeat(4000) }), id: "v" + i })) });
  const evidence = buildEvidence(long);
  assert.equal(evidence.length, 10);
  assert.equal(evidence.reduce((n,e) => n + e.text.length, 0), 16000);
  assert.ok(evidence.every(e => e.truncated));
});
test("editorial research route covers all nine approved passages, with valid search syntax", () => {
  const refs = transformationTopics.flatMap(t => [...t.references]);
  assert.equal(refs.length, 9);
  assert.equal(new Set(refs).size, 9);
  assert.ok(refs.every(ref => parseReference(ref)));
});
