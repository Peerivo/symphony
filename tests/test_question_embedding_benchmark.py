import sys,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"scripts"))
from question_embedding_benchmark import load,calibrate,evaluate
class QuestionBenchmark(unittest.TestCase):
    def test_fixture(self):
        docs,cal,test,hashes=load(ROOT)
        self.assertEqual((len(docs),len(cal),len(test)),(114,31,50))
        self.assertEqual(sum(r["expected"] is not None for r in test),30)
        self.assertEqual(len(hashes),5)
    def test_rejection(self):
        rows=[dict(expected="AP01",top=["AP01","AP02"],score=.95,margin=.1),dict(expected=None,top=["AP01","AP02"],score=.8,margin=.02)]
        t,m=calibrate(rows)
        result=evaluate(rows,t,m)
        self.assertEqual(result["correct"],1)
        self.assertEqual(result["wrongAccepted"],0)
        self.assertEqual(result["negativeAccepted"],0)
if __name__=="__main__":unittest.main()
