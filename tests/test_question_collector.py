import contextlib
import io
import json
import runpy
import tempfile
import unittest
import urllib.error
from pathlib import Path
from unittest.mock import patch

class CollectorTest(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name)
        self.main=runpy.run_path("scripts/collect-question-sources.py")["main"]
        self.env=self.main.__globals__
        self.seeds=json.loads(self.env["CONFIG"].read_text())["sources"]
    def test_origins(self):
        section=self.env["section"]
        seed=next(s for s in self.seeds if s["id"]=="pravmir-qa")
        path="/vopros-otvet/category/uchenie-cerkvi/"
        self.assertEqual(section(seed,path),"https://www.pravmir.ru"+path)
        for url in ["//other.invalid"+path,"http://www.pravmir.ru"+path,path+"?user=1","/profile/","/vopros-otvet/topic/"]:
            self.assertIsNone(section(seed,url))
        self.assertEqual(self.env["page_url"](seed["url"],2),seed["url"]+"page/2/")
    def test_rotation_dedup_privacy_and_missing_pages(self):
        calls=[]
        seed=next(s for s in self.seeds if s["id"]=="foma-qa")
        section="/prostyie-voprosyi/voprosy-svyaschenniku-o-kreshhenii"
        config=self.root/"config.json"
        config.write_text(json.dumps({"sources":[seed]}))
        (self.root/"source-cursors.json").write_text('{"foma-qa":2}')
        def fetch(url,cap):
            calls.append(url)
            if url.endswith("/robots.txt"):return "User-agent: *\nDisallow: /blocked"
            if url.endswith("/page/2"):raise urllib.error.HTTPError(url,404,"missing",{},None)
            return f"""<a href="{section}">Раздел</a><a href="/prostyie-voprosyi/page/2">2</a>
            <a href="/example.html">В чём смысл церковного благословения?</a>
            <a href="/blocked.html">В чём смысл церковного пения?</a>
            <a href="/personal.html">Как мне молиться о сыне?</a>"""
        with patch.dict(self.env,ROOT=self.root,CONFIG=config,fetch=fetch),patch("time.sleep"),contextlib.redirect_stdout(io.StringIO()):
            self.main()
            self.main()
        rows=json.loads((self.root/"questions.json").read_text())["items"]
        self.assertEqual(len(rows),1)
        self.assertEqual(rows[0]["status"],"PENDING")
        self.assertEqual(calls.count(seed["url"]+"/page/2"),1)
        self.assertIn("https://foma.ru"+section,calls)
        self.assertFalse(any(url.endswith(".html") for url in calls))
if __name__=="__main__":unittest.main()
