import unittest
from src.detection.object_detector import ObjectCache, object_features, parse_boxes

class ObjectTests(unittest.TestCase):
    def test_box_clipping(self):
        b=parse_boxes([[-10,10,50,60]],[.8],[0],(100,100,3))[0]
        self.assertEqual(b['bbox'],(0,10,50,60)); self.assertAlmostEqual(b['area_ratio'],.25)
    def test_invalid_boxes(self):
        self.assertEqual(parse_boxes([[10,10,0,0],[0,0,2,2],[0,0,2,2]],[.8,.8,float('nan')],[0,1,0],(100,100,3)),[])
    def test_missing_vs_negative(self):
        self.assertIsNone(object_features(None)['person_detected'])
        self.assertEqual(object_features([])['person_detected'],0)
    def test_summary(self):
        b=parse_boxes([[0,0,10,10],[0,0,20,20]],[.8,.6],[73,73],(100,100,3))
        f=object_features(b); self.assertEqual(f['book_count'],2); self.assertEqual(f['book_confidence'],.8); self.assertAlmostEqual(f['book_area_ratio'],.04)
    def test_cache(self):
        c=ObjectCache(.75); self.assertEqual(c.get(0),('STALE',None,None)); c.update(1,[])
        self.assertEqual(c.get(1)[0],'FRESH'); self.assertEqual(c.get(1.5)[0],'CACHED'); self.assertIsNone(c.get(2)[2]); self.assertIsNone(c.get(.5)[2]); c.clear(); self.assertIsNone(c.get(1)[2])
