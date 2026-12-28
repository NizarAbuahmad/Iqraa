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

class GateHardening(unittest.TestCase):
    def test_needs_an_arabic_letter(self):
        with self.assertRaises(x.Drop) as c: x.clean_value_line('. : -')
        self.assertEqual(str(c.exception), 'no_arabic')
    def test_split_letters_are_dropped(self):
        with self.assertRaises(x.Drop) as c: x.clean_value_line('ا لتعاون')
        self.assertEqual(str(c.exception), 'split_letters')
    def test_five_words_is_a_sentence(self):
        with self.assertRaises(x.Drop) as c: x.clean_value_line('احترام الوقت في كل مكان')
        self.assertEqual(str(c.exception), 'too_long')
        self.assertEqual(x.clean_value_line('احترام الوقت والنظام'), 'احترام الوقت والنظام')
    def test_vowelled_clean_value_passes(self):
        self.assertEqual(x.clean_value_line('الصدقُ'), 'الصدقُ')
        self.assertEqual(x.clean_value_line('الأمانةُ والصدقُ'), 'الأمانةُ والصدقُ')
    def test_fully_vowelled_values_pass(self):
        for v in ['التَّعاوُنُ', 'مُحَمَّدٌ', 'حُبُّ الوطنِ', 'التَّعاوُنُ والاحترامُ']:
            self.assertEqual(x.clean_value_line(v), v)
    def test_soup_still_fails(self):
        with self.assertRaises(x.Drop) as c: x.clean_value_line('قيمِ.َّتَُر اتِ الِموَعالُةًّ')
        self.assertEqual(str(c.exception), 'garbled')
    def test_standalone_conjunction_is_not_a_split_letter(self):
        self.assertEqual(x.clean_value_line('التعاون و الاحترام'), 'التعاون و الاحترام')
    def test_standalone_prefix_letters_are_split_letters(self):
        for raw in ['ك تاب', 'حب ل الوطن', 'تعاون ب ل ك', 'م ن', 'كـ تاب']:
            with self.subTest(raw), self.assertRaises(x.Drop) as c: x.clean_value_line(raw)
            self.assertEqual(str(c.exception), 'split_letters', raw)
    def test_tatweel_alone_is_not_a_letter(self):
        for raw in ['ـــ', 'ـ', 'ــ ــ']:
            with self.subTest(raw), self.assertRaises(x.Drop) as c: x.clean_value_line(raw)
            self.assertEqual(str(c.exception), 'no_arabic', raw)
    def test_mark_on_a_tatweel_is_garbled(self):
        with self.assertRaises(x.Drop) as c: x.clean_value_line('التعاون ـُ')
        self.assertEqual(str(c.exception), 'garbled')
    def test_tatweel_inside_a_real_word_passes(self):
        for v in ['التعاونـ', 'التعـــاون']:
            self.assertEqual(x.clean_value_line(v), v)
    def test_exactly_four_words_passes(self):
        self.assertEqual(x.clean_value_line('احترام الوقت والنظام والترتيب'), 'احترام الوقت والنظام والترتيب')

class BuildFrom(unittest.TestCase):
    SRC = {'s': {'pages': 2, 'text': [
        {'page': 1, 'text': 'عنوان\n' + x.HEADING + '\nالأمانة\nالصدق\nقيمِ.َّتَُر اتِ\nQR Code\n'},
        {'page': 2, 'text': x.HEADING + '\nقيمِ.َّتَُر اتِ الِموَعالُةًّ\n'},
    ]}}
    PROMPTS = {'الأمانة': 'سأطلب من كل طالب شيئًا.'}
    def test_kept_entries_and_how(self):
        v, rep = x.build_from(self.SRC, {('s', 1): ['id-a']}, {'id-a'}, self.PROMPTS)
        self.assertEqual(v['id-a'], [
            {'value': 'الأمانة', 'how': 'سأطلب من كل طالب شيئًا.', 'page': 1, 'source': 's'},
            {'value': 'الصدق', 'how': x.FALLBACK_HOW, 'page': 1, 'source': 's'}])
        reasons = {d['reason'] for d in rep['s']['dropped'] if d['page'] == 1}
        self.assertEqual(reasons, {'garbled', 'latin_or_digit'})
    def test_garbled_page_without_join_is_dropped(self):
        v, rep = x.build_from(self.SRC, {}, set(), {})
        self.assertEqual(v, {})
        self.assertEqual([d['page'] for d in rep['s']['dropped']], [1, 2])
    def test_garbled_page_with_join_keeps_nothing(self):
        v, rep = x.build_from(self.SRC, {('s', 2): ['id-a']}, {'id-a'}, {})
        self.assertEqual(v, {})
        self.assertIn({'page': 2, 'reason': 'garbled'}, rep['s']['dropped'])
    def test_unknown_id_raises(self):
        with self.assertRaises(ValueError):
            x.build_from(self.SRC, {('s', 1): ['nope']}, {'id-a'}, {})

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
    def test_exact_heading_pages_are_exactly_the_two_examined(self):
        pages = set()
        for sid, src in x.load_sources().items():
            for p in src['text']:
                if x.HEADING in p['text']:
                    pages.add((sid, p['page']))
        self.assertEqual(pages, {('g5-islamic-s2-teacher-guide', 151), ('g9-islamic-s2-student-book', 12)})
    def test_known_ids_is_real(self):
        known = x.known_ids()
        self.assertGreater(len(known), 1000)
        self.assertIn('kbl-eng-s1-nccd-u1_l1', known)
    def test_report_shape(self):
        r = x.build()['report']
        self.assertEqual(set(r), {'bySource', 'lessonsWithValues', 'lessonsWithoutValuesCount', 'examinedVariants'})
        self.assertEqual({v['reason'] for v in r['examinedVariants']}, {'names_no_value'})

if __name__ == '__main__':
    unittest.main()
