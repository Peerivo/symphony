import sys,unittest,struct,tempfile,zipfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from validate_patristic_bundle import vectors,sha,validate
class BundleTest(unittest.TestCase):
 def test_norm_and_checksum(self):
    raw=struct.pack("<768f",1,*([0]*767))
    self.assertEqual(len(vectors(raw,1,sha(raw))),1)
    with self.assertRaises(ValueError):vectors(raw,1,"bad")
    zero=bytes(3072)
    with self.assertRaises(ValueError):vectors(zero,1,sha(zero))
 def test_unexpected_archive(self):
    with tempfile.TemporaryDirectory() as t:
        p=Path(t)/"a.zip"
        with zipfile.ZipFile(p,"w") as z:z.writestr("../outside","bad")
        with self.assertRaises(ValueError):validate(p)
if __name__=="__main__":unittest.main()
