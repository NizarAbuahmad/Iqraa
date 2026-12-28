import json, sys, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import extract_book_values as x

class Gate(unittest.TestCase):
    def test_clean_line_passes(self):
        self.assertEqual(x.clean_value_line('التعاون'), 'التعاون')
    def test_garbled_diacritic_soup_is_dropped_with_reason(self):
        with self.assertRaises(x.Drop) as c: x.clean_value_line('قيمِ.َّتَُر اتِ الِموَعالُةًّ')
        self.assertEqual(str(c.exception), 'garbled')
    def test_latin_or_digit_debris_is_dropped(self):
        for raw in ['QR Code هاتف', '12 3 45']:
            with self.assertRaises(x.Drop): x.clean_value_line(raw)
    def test_too_long_is_dropped(self):
        with self.assertRaises(x.Drop) as c: x.clean_value_line('كلمة ' * 30)
        self.assertEqual(str(c.exception), 'too_long')

class RealData(unittest.TestCase):
    def test_every_kept_entry_cites_a_real_page_of_a_real_book(self):
        data = x.build()
        for lesson_id, lines in data['values'].items():
            for l in lines:
                src = json.load(open(x.EXTRACTED / f"{l['source']}.json", encoding='utf-8'))
                self.assertTrue(1 <= l['page'] <= src['pages'], (lesson_id, l))
                page_text = next(p['text'] for p in src['text'] if p['page'] == l['page'])
                self.assertIn(x.HEADING, page_text)
    def test_every_key_is_a_known_lesson_or_unit_id(self):
        data = x.build()
        known = x.known_ids()
        for key in data['values']:
            self.assertIn(key, known, key)
    def test_every_exact_heading_page_is_accounted_for(self):
        data = x.build()
        for sid, rec in data['report']['bySource'].items():
            self.assertGreaterEqual(rec['pagesWithHeading'], 1, sid)
            self.assertEqual(rec['kept'] > 0 or len(rec['dropped']) > 0, True, sid)

if __name__ == '__main__':
    unittest.main()
