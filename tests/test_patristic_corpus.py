import sys,unittest,re,json,tempfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from prepare_patristic_corpus import sha,authorized,chunk,prepare,MODEL,REV
from patristic_vector_index import read_prepared,file_sha
class FakeTokenizer:
    def __call__(self,text,add_special_tokens=False,**kw):
        offsets=[m.span() for m in re.finditer(r"[^\s]+",text)]
        return {"offset_mapping":offsets,"input_ids":list(range(len(offsets)+(2 if add_special_tokens else 0)))}
class CorpusTest(unittest.TestCase):
    def setUp(self):
        self.text="\n\n".join(" ".join("Слово"+str(j) for j in range(220)) for i in range(5))
        self.section=dict(id="test-section",author="Test",work="Test",edition="Synthetic fixture",url="https://example.test/work",locator="1",text=self.text,sha256=sha(self.text),references=["Gen.1.4"])
        self.grant={k:self.section[k] for k in ["author","work","edition","url","sha256"]}|dict(sectionId=self.section["id"],status="PERMISSION_GRANTED",store=True,index=True,display=False,model=False,evidenceUrl="https://example.test/grant",reviewNote="Synthetic test only")
    def test_rights_gate(self):
        self.assertFalse(authorized(self.section,[]))
        self.assertTrue(authorized(self.section,[self.grant]))
        self.assertFalse(authorized({**self.section,"edition":"other"},[self.grant]))
        self.assertFalse(authorized({**self.section,"text":"changed"},[self.grant]))
        self.assertFalse(authorized(self.section,[{**self.grant,"index":False}]))
        self.assertEqual(prepare([self.section],[],FakeTokenizer()),([],["test-section"]))
    def test_full_source_recoverable_and_token_budget(self):
        rows,blocked=prepare([self.section],[self.grant],FakeTokenizer())
        self.assertFalse(blocked);self.assertGreater(len(rows),1)
        self.assertEqual(rows[0]["start"],0);self.assertEqual(rows[-1]["end"],len(self.text))
        for r in rows:
            self.assertEqual(r["text"],self.text[r["start"]:r["end"]])
            self.assertLessEqual(r["tokens"],384)
            self.assertFalse(r["displayAllowed"]);self.assertFalse(r["modelAllowed"])
        self.assertTrue(all(a["end"]>=b["start"] for a,b in zip(rows,rows[1:])))
    def test_manifest_validation_and_tamper(self):
        rows,_=prepare([self.section],[self.grant],FakeTokenizer())
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);raw=json.dumps(rows,ensure_ascii=False);parents=json.dumps([self.section],ensure_ascii=False)
            m=dict(modelId=MODEL,revision=REV,dimensions=768,count=len(rows),sections=1,rowsSha256=sha(raw),parentsSha256=sha(parents))
            (p/"fragments.json").write_text(raw);(p/"sections.json").write_text(parents);(p/"manifest.json").write_text(json.dumps(m))
            self.assertEqual(read_prepared(p,[self.grant])[1],rows)
            self.assertEqual(file_sha(p/"fragments.json"),sha(raw))
            with self.assertRaises(ValueError):read_prepared(p,[])
            rows[0]["displayAllowed"]=True
            raw=json.dumps(rows,ensure_ascii=False);m["rowsSha256"]=sha(raw)
            (p/"fragments.json").write_text(raw);(p/"manifest.json").write_text(json.dumps(m))
            with self.assertRaises(ValueError):read_prepared(p,[self.grant])
if __name__=="__main__":unittest.main()
