"""Offline regression tests, no network or private queue needed."""
import tempfile,unittest
from unittest.mock import patch
from pathlib import Path
import encoder
import questions
import service
import numpy as np
import json

class VectorTests(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name)
        for obj in [encoder,questions,service]:
            p=patch.object(obj,"ROOT",self.root)
            p.start()
            self.addCleanup(p.stop)
    def test_artifact(self):
        m=np.eye(2,encoder.DIM,dtype='f')
        encoder.save("questions",[1,2],m)
        rows,v=encoder.load("questions")
        self.assertEqual(rows,[1,2])
        np.testing.assert_array_equal(v,m)
        with self.assertRaises(ValueError):encoder.save("questions",[1],m[:1]*2)
        with np.load(self.root/"questions.npz") as f:header=str(f["data"])
        np.savez(self.root/"questions.npz",data=header,v=m[::-1])
        with self.assertRaises(ValueError):encoder.load("questions")
    def test_catalogue(self):
        source={"question":"Данные закрытой очереди","status":"DRAFT","answer":"Личное содержание","plan":{"references":["John.1.1"]},
                "citations":[{"id":"synodal:John.1.1"},{"id":"synodal:Mark.1.1"},{"id":"patristic:test"}]}
        items=[source,dict(source,status="REVIEW_REQUIRED",question="Проверка"),dict(source,status="PENDING")]
        (self.root/"questions.json").write_text(json.dumps({"items":items}))
        with patch.dict(questions.os.environ,SYMPHONY_WORKER_STATE=str(self.root)):
            rows=[r for q,r in questions.catalogue() if "refs" in r]
        self.assertEqual(rows,[{"key":questions.key(source["question"]),"refs":["John.1.1"]}])
    def test_incremental(self):
        vec=np.eye(1,encoder.DIM,dtype="f")
        encoder.save("questions",[{"key":"a"}],vec)
        with patch.object(questions,"catalogue",return_value=[("x",{"key":"a","refs":["Ps.1.1"]})]),patch.object(questions,"Encoder") as factory:
            questions.refresh()
            factory.assert_not_called()
        rows,v=encoder.load("questions")
        self.assertEqual(rows[0]["refs"],["Ps.1.1"])
        np.testing.assert_array_equal(vec,v)
    def test_contextual(self):
        index=service.Search.__new__(service.Search)
        index.ids=["John.1.1","Matt.1.1"]
        index.modified=None
        index.extra=None
        encoder.save("questions",[{}],np.eye(1,encoder.DIM,dtype="f"))
        index.refresh()
        self.assertIsNone(index.extra)
        encoder.save("scripture",list(reversed(index.ids)),np.eye(2,encoder.DIM,dtype="f"))
        with self.assertRaises(ValueError):index.refresh()
        encoder.save("scripture",index.ids,np.eye(2,encoder.DIM,dtype="f"))
        index.refresh()
        self.assertEqual(index.extra.shape,(2,384))
if __name__=="__main__":unittest.main()
