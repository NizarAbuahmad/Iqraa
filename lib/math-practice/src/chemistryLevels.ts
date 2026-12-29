/**
 * Extra easy and hard chemistry items (2026-12-27).
 *
 * Each family held about five easy and four hard questions, so a ten-question
 * quiz filled the rest from the same medium ones and «عادي» and «صعب» came out
 * mostly alike. Floors are now eight of each (`chemistryBankDepth.test.ts`).
 * Grade 9 families keep to the Grade 9 book: no mole, no subshells.
 */
import type { ConcreteItem } from './index.ts';

type Row = [
  id: string, diff: 'easy' | 'hard', eq: string, answer: string, wrongs: string[], ar: string, en: string,
];

const of = (family: ConcreteItem['family'], rows: Row[]): ConcreteItem[] =>
  rows.map(([id, diff, eq, answer, wrongs, promptAr, promptEn]) => (
    { id: `ch-${id}`, family, diff, eq, answer, wrongs, promptAr, promptEn }
  ));

export const CHEM_LEVEL_ITEMS: ConcreteItem[] = [
  // ── مكونات الذرة (grade 9) ──
  ...of('atom_basics', [
    ['ab-x1', 'easy', 'شحنة النيوترون', 'متعادل (لا شحنة له)', ['موجبة', 'سالبة', 'موجبة أو سالبة بحسب العنصر'],
      'ما شحنة النيوترون؟', 'What is the charge of a neutron?'],
    ['ab-x2', 'hard', 'X²⁺: e = 18, n = 20', 'العدد الذري 20 والعدد الكتلي 40', ['العدد الذري 18 والعدد الكتلي 38', 'العدد الذري 16 والعدد الكتلي 36', 'العدد الذري 20 والعدد الكتلي 38'],
      'أيون X²⁺ فيه 18 إلكترونًا و20 نيوترونًا. ما العدد الذري والعدد الكتلي للعنصر X؟', 'The ion X²⁺ has 18 electrons and 20 neutrons. What are the atomic number and mass number of X?'],
    ['ab-x3', 'hard', 'Mg²⁺ و O²⁻', 'لهما عدد الإلكترونات نفسه', ['لهما عدد البروتونات نفسه', 'لهما الشحنة نفسها', 'هما نظيران للعنصر نفسه'],
      'ما الذي يشترك فيه الأيونان Mg²⁺ (العدد الذري 12) وO²⁻ (العدد الذري 8)؟', 'What do the ions Mg²⁺ (atomic number 12) and O²⁻ (atomic number 8) have in common?'],
    ['ab-x4', 'hard', 'X: A = 35, Z = 17 / Y: A = 37, Z = 17', 'نظيران لأن عدد البروتونات نفسه وعدد النيوترونات مختلف', ['عنصران مختلفان لأن العدد الكتلي مختلف', 'أيونان لأن شحنتهما مختلفة', 'نظيران لأن عدد النيوترونات نفسه'],
      'ذرتان X وY عدد بروتونات كل منهما 17، والعدد الكتلي للأولى 35 وللثانية 37. ما العلاقة بينهما؟ ولماذا؟', 'Atoms X and Y each have 17 protons; their mass numbers are 35 and 37. How are they related, and why?'],
    ['ab-x5', 'hard', 'ذرة متعادلة: n = p + 2, A = 40', 'العدد الذري 19', ['العدد الذري 21', 'العدد الذري 20', 'العدد الذري 38'],
      'ذرة عددها الكتلي 40، ويزيد عدد نيوتروناتها على عدد بروتوناتها بمقدار 2. ما عددها الذري؟', 'An atom of mass number 40 has 2 more neutrons than protons. What is its atomic number?'],
  ]),

  // ── بنية الذرة (grade 10) ──
  ...of('atomic_structure', [
    ['as-x1', 'hard', 'E₃ → E₁', '1.94 × 10⁻¹⁸ J', ['2.42 × 10⁻¹⁹ J', '2.18 × 10⁻¹⁸ J', '1.64 × 10⁻¹⁸ J'],
      'طاقة المستوى في ذرة الهيدروجين Eₙ = −R_H/n²، حيث R_H = 2.18 × 10⁻¹⁸ J. ما طاقة الفوتون المنبعث عند انتقال الإلكترون من n = 3 إلى n = 1؟', 'Hydrogen level energies are Eₙ = −R_H/n², R_H = 2.18 × 10⁻¹⁸ J. What is the energy of the photon emitted from n = 3 to n = 1?'],
    ['as-x2', 'hard', 'امتصاص n = 1 → n = 2', '1.64 × 10⁻¹⁸ J', ['5.45 × 10⁻¹⁹ J', '1.09 × 10⁻¹⁸ J', '2.18 × 10⁻¹⁸ J'],
      'طاقة المستوى في ذرة الهيدروجين Eₙ = −R_H/n²، حيث R_H = 2.18 × 10⁻¹⁸ J. ما الطاقة التي يمتصها الإلكترون لينتقل من n = 1 إلى n = 2؟', 'With Eₙ = −R_H/n² and R_H = 2.18 × 10⁻¹⁸ J, what energy must the electron absorb to go from n = 1 to n = 2?'],
    ['as-x3', 'hard', 'عدد خطوط الانبعاث من n = 3', '3 خطوط', ['خطان', 'خط واحد', '6 خطوط'],
      'أُثيرت مجموعة من ذرات الهيدروجين إلى المستوى n = 3. كم خطًّا مختلفًا يمكن أن يظهر في طيف انبعاثها عند عودتها إلى المستوى الأرضي؟', 'A sample of hydrogen atoms is excited to n = 3. How many different emission lines can appear as they return to the ground state?'],
    ['as-x4', 'hard', 'المستوى الرئيس n = 4', '32 إلكترونًا', ['18 إلكترونًا', '16 إلكترونًا', '8 إلكترونات'],
      'يضم المستوى الرئيس n = 4 المستويات الفرعية s وp وd وf. ما أكبر عدد من الإلكترونات يتسع له؟', 'The level n = 4 holds the s, p, d and f subshells. What is the most electrons it can hold?'],
  ]),

  // ── التوزيع الإلكتروني (grade 10) ──
  ...of('electron_config', [
    ['ec-x1', 'easy', 'He: Z = 2', '1s²', ['1s¹ 2s¹', '2s²', '1p²'],
      'اكتب التوزيع الإلكتروني لذرة الهيليوم (Z = 2).', 'Write the electron configuration of helium (Z = 2).'],
    ['ec-x2', 'easy', 'سعة المستوى الفرعي s', 'إلكترونان', ['إلكترون واحد', '6 إلكترونات', '10 إلكترونات'],
      'ما أكبر عدد من الإلكترونات يتسع له المستوى الفرعي s؟', 'What is the most electrons an s subshell can hold?'],
    ['ec-x3', 'easy', 'Li: Z = 3', '1s² 2s¹', ['1s³', '1s² 2p¹', '1s¹ 2s²'],
      'اكتب التوزيع الإلكتروني لذرة الليثيوم (Z = 3).', 'Write the electron configuration of lithium (Z = 3).'],
    ['ec-x4', 'hard', 'Cr: Z = 24', '1s² 2s² 2p⁶ 3s² 3p⁶ 4s¹ 3d⁵', ['1s² 2s² 2p⁶ 3s² 3p⁶ 4s² 3d⁴', '1s² 2s² 2p⁶ 3s² 3p⁶ 3d⁶', '1s² 2s² 2p⁶ 3s² 3p⁶ 4s² 4p⁴'],
      'اكتب التوزيع الإلكتروني لذرة الكروم (Z = 24).', 'Write the electron configuration of chromium (Z = 24).'],
    ['ec-x5', 'hard', 'Cu: Z = 29', '1s² 2s² 2p⁶ 3s² 3p⁶ 4s¹ 3d¹⁰', ['1s² 2s² 2p⁶ 3s² 3p⁶ 4s² 3d⁹', '1s² 2s² 2p⁶ 3s² 3p⁶ 3d¹⁰', '1s² 2s² 2p⁶ 3s² 3p⁶ 4s² 4p⁶ 3d³'],
      'اكتب التوزيع الإلكتروني لذرة النحاس (Z = 29).', 'Write the electron configuration of copper (Z = 29).'],
    ['ec-x6', 'hard', 'Fe³⁺: Z = 26', '1s² 2s² 2p⁶ 3s² 3p⁶ 3d⁵', ['1s² 2s² 2p⁶ 3s² 3p⁶ 4s² 3d³', '1s² 2s² 2p⁶ 3s² 3p⁶ 4s¹ 3d⁴', '1s² 2s² 2p⁶ 3s² 3p⁶ 3d⁶'],
      'اكتب التوزيع الإلكتروني لأيون الحديد Fe³⁺ (Z = 26).', 'Write the electron configuration of Fe³⁺ (Z = 26).'],
    ['ec-x7', 'hard', 'إلكترونات منفردة في O', 'إلكترونان', ['لا يوجد', '4 إلكترونات', '6 إلكترونات'],
      'كم إلكترونًا منفردًا (غير مزدوج) في ذرة الأكسجين (Z = 8)؟', 'How many unpaired electrons does an oxygen atom (Z = 8) have?'],
  ]),

  // ── الخصائص الدورية (grade 10) ──
  ...of('periodic_trends', [
    ['pt-x1', 'easy', 'اسم المجموعة 17', 'الهالوجينات', ['الغازات النبيلة', 'الفلزات القلوية', 'الفلزات القلوية الأرضية'],
      'ما اسم عناصر المجموعة السابعة عشرة في الجدول الدوري؟', 'What are the elements of group 17 called?'],
    ['pt-x2', 'easy', 'تغير نصف القطر في المجموعة', 'يزداد نصف القطر الذري', ['يقل نصف القطر الذري', 'يبقى ثابتًا', 'يقل ثم يزداد'],
      'كيف يتغير نصف القطر الذري عند النزول في المجموعة الواحدة؟', 'How does atomic radius change going down a group?'],
    ['pt-x3', 'easy', 'Na: فلز أم لافلز', 'فلز', ['لافلز', 'شبه فلز', 'غاز نبيل'],
      'هل عنصر الصوديوم Na فلز أم لافلز أم شبه فلز؟', 'Is sodium, Na, a metal, a non-metal or a metalloid?'],
    ['pt-x4', 'hard', 'طاقة تأين Mg و Al', 'Mg، لأن إلكترون Al الخارجي في المستوى الفرعي p فيسهل نزعه', ['Al، لأن شحنة نواته أكبر', 'متساويتان لأنهما في الدورة نفسها', 'Al، لأن نصف قطره أكبر'],
      'أيّهما أعلى طاقة تأين أولى: Mg (Z = 12) أم Al (Z = 13)؟ فسّر إجابتك.', 'Which has the higher first ionisation energy, Mg (Z = 12) or Al (Z = 13)? Explain.'],
    ['pt-x5', 'hard', 'طاقة التأين الثانية لـ Na', 'Na، لأن الإلكترون الثاني يُنزع من مستوى ممتلئ أقرب إلى النواة', ['Mg، لأن شحنة نواته أكبر', 'متساويتان لأن العنصرين متجاوران', 'Mg، لأنه يفقد إلكترونين'],
      'أيّهما أكبر في طاقة التأين الثانية: Na أم Mg؟ ولماذا؟', 'Which has the larger second ionisation energy, Na or Mg, and why?'],
    ['pt-x6', 'hard', 'ترتيب K, Na, Mg بنصف القطر', 'K ثم Na ثم Mg', ['Mg ثم Na ثم K', 'Na ثم K ثم Mg', 'K ثم Mg ثم Na'],
      'رتّب الذرات Na وMg وK من الأكبر نصف قطر إلى الأصغر.', 'Order Na, Mg and K from largest to smallest atomic radius.'],
    ['pt-x7', 'hard', 'S²⁻ و Cl⁻ و K⁺', 'S²⁻', ['Cl⁻', 'K⁺', 'جميعها متساوية'],
      'الأيونات S²⁻ (Z = 16) وCl⁻ (Z = 17) وK⁺ (Z = 19) لها عدد الإلكترونات نفسه. أيّها أكبر نصف قطر؟', 'S²⁻ (Z = 16), Cl⁻ (Z = 17) and K⁺ (Z = 19) have the same number of electrons. Which is largest?'],
  ]),

  // ── الروابط (grade 10) ──
  ...of('bonding', [
    ['bd-x1', 'easy', 'O₂: نوع الرابطة', 'رابطة تساهمية ثنائية', ['رابطة أيونية', 'رابطة تساهمية أحادية', 'رابطة فلزية'],
      'ما نوع الرابطة بين ذرتي الأكسجين في جزيء O₂؟', 'What kind of bond joins the two atoms in O₂?'],
    ['bd-x2', 'easy', 'تعريف الأيون الموجب', 'ذرة فقدت إلكترونًا أو أكثر', ['ذرة اكتسبت إلكترونًا أو أكثر', 'ذرة فقدت بروتونًا', 'ذرة اكتسبت نيوترونًا'],
      'ما الأيون الموجب؟', 'What is a positive ion?'],
    ['bd-x3', 'easy', 'CH₄: نوع الرابطة', 'تساهمية', ['أيونية', 'فلزية', 'لا توجد روابط'],
      'ما نوع الروابط بين الكربون والهيدروجين في الميثان CH₄؟', 'What type of bonds join carbon and hydrogen in methane, CH₄?'],
    ['bd-x4', 'hard', 'CO₂: روابط قطبية وجزيء غير قطبي', 'غير قطبي، لأن شكله خطي فتلغي قطبية الرابطتين إحداهما الأخرى', ['قطبي، لأن رابطتيه قطبيتان', 'غير قطبي، لأن رابطتيه غير قطبيتين', 'أيوني، لأن الأكسجين أعلى كهروسالبية'],
      'روابط C=O قطبية. هل جزيء CO₂ قطبي؟ فسّر إجابتك.', 'The C=O bonds are polar. Is the CO₂ molecule polar? Explain.'],
    ['bd-x5', 'hard', 'MgO و NaCl: الانصهار', 'MgO، لأن شحنة أيونيه أكبر فالتجاذب بينهما أقوى', ['NaCl، لأن أيوناته أصغر شحنة فتتحرك أسرع', 'متساويان لأن كليهما أيوني', 'NaCl، لأن كتلته المولية أكبر'],
      'أيّهما أعلى درجة انصهار: MgO أم NaCl؟ ولماذا؟', 'Which melts at the higher temperature, MgO or NaCl, and why?'],
    ['bd-x6', 'hard', 'توصيل NaCl المصهور', 'يوصل، لأن أيوناته أصبحت حرة الحركة', ['لا يوصل، لأنه مركب أيوني', 'يوصل، لأن فيه إلكترونات حرة', 'لا يوصل، لأن الرابطة تنكسر تمامًا'],
      'هل يوصل كلوريد الصوديوم المصهور الكهرباء؟ فسّر إجابتك.', 'Does molten sodium chloride conduct electricity? Explain.'],
    ['bd-x7', 'hard', 'N₂ قليل النشاط', 'لأن الرابطة الثلاثية بين ذرتيه قوية جدًا', ['لأنه مركب أيوني', 'لأن رابطته قطبية', 'لأن مستواه الخارجي فارغ'],
      'لماذا يكون غاز النيتروجين N₂ قليل النشاط الكيميائي؟', 'Why is nitrogen gas, N₂, so unreactive?'],
  ]),

  // ── الصيغ (grade 10) ──
  ...of('formulas', [
    ['fm-x1', 'easy', 'اسم KBr', 'بروميد البوتاسيوم', ['برومات البوتاسيوم', 'كلوريد البوتاسيوم', 'بروميد الكالسيوم'],
      'ما اسم المركب KBr؟', 'What is the name of KBr?'],
    ['fm-x2', 'easy', 'Mg²⁺ مع O²⁻', 'MgO', ['Mg₂O', 'MgO₂', 'Mg₂O₃'],
      'اكتب الصيغة الكيميائية للمركب المتكوّن من Mg²⁺ وO²⁻.', 'Write the formula of the compound of Mg²⁺ and O²⁻.'],
    ['fm-x3', 'easy', 'صيغة الأمونيا', 'NH₃', ['NH₄', 'N₃H', 'NO₃'],
      'ما الصيغة الكيميائية للأمونيا؟', 'What is the formula of ammonia?'],
    ['fm-x4', 'hard', 'كبريتات الألمنيوم', 'Al₂(SO₄)₃', ['Al₃(SO₄)₂', 'AlSO₄', 'Al₂SO₄'],
      'اكتب الصيغة الكيميائية لكبريتات الألمنيوم المتكوّنة من Al³⁺ وSO₄²⁻.', 'Write the formula of aluminium sulfate, from Al³⁺ and SO₄²⁻.'],
    ['fm-x5', 'hard', 'أكسيد الحديد (III) و (II)', 'Fe₂O₃', ['FeO', 'Fe₃O₂', 'Fe₃O'],
      'ما صيغة أكسيد الحديد (III)؟', 'What is the formula of iron(III) oxide?'],
    ['fm-x6', 'hard', 'شحنة Fe في Fe₂(SO₄)₃', '3+', ['2+', '6+', '2−'],
      'في المركب Fe₂(SO₄)₃، ما شحنة أيون الحديد الواحد إذا كانت شحنة أيون الكبريتات 2−؟', 'In Fe₂(SO₄)₃, what is the charge of each iron ion if sulfate is 2−?'],
    ['fm-x7', 'hard', 'X₂O₃', 'XCl₃', ['X₂Cl₃', 'XCl₂', 'X₃Cl'],
      'صيغة أكسيد فلز X هي X₂O₃. ما صيغة كلوريده؟', 'The oxide of a metal X is X₂O₃. What is the formula of its chloride?'],
  ]),

  // ── المعادلات (grade 10) ──
  ...of('equations', [
    ['eq-x1', 'easy', 'المتفاعلات في C + O₂ → CO₂', 'C وO₂', ['CO₂ فقط', 'C وCO₂', 'O₂ وCO₂'],
      'ما المواد المتفاعلة في المعادلة C + O₂ → CO₂؟', 'What are the reactants in C + O₂ → CO₂?'],
    ['eq-x2', 'easy', 'رمز الحالة (aq)', 'مذاب في الماء', ['سائل', 'صلب', 'غاز'],
      'ماذا يعني الرمز (aq) في المعادلة الكيميائية؟', 'What does the symbol (aq) mean in a chemical equation?'],
    ['eq-x3', 'easy', 'K + Cl₂ → KCl', '2K + Cl₂ → 2KCl', ['K + Cl₂ → K₂Cl', '2K + Cl₂ → KCl', 'K + Cl₂ → 2KCl'],
      'وازن المعادلة الآتية: K + Cl₂ → KCl', 'Balance: K + Cl₂ → KCl'],
    ['eq-x4', 'hard', 'NH₃ + O₂ → NO + H₂O', '4NH₃ + 5O₂ → 4NO + 6H₂O', ['2NH₃ + 2O₂ → 2NO + 3H₂O', '4NH₃ + 3O₂ → 4NO + 6H₂O', '4NH₃ + 5O₂ → 4NO + 3H₂O'],
      'وازن المعادلة الآتية: NH₃ + O₂ → NO + H₂O', 'Balance: NH₃ + O₂ → NO + H₂O'],
    ['eq-x5', 'hard', 'Al + HCl → AlCl₃ + H₂', '2Al + 6HCl → 2AlCl₃ + 3H₂', ['Al + 3HCl → AlCl₃ + H₂', '2Al + 6HCl → 2AlCl₃ + 6H₂', 'Al + 3HCl → AlCl₃ + 3H₂'],
      'وازن المعادلة الآتية: Al + HCl → AlCl₃ + H₂', 'Balance: Al + HCl → AlCl₃ + H₂'],
    ['eq-x6', 'hard', 'C₂H₆ + O₂ → CO₂ + H₂O', '2C₂H₆ + 7O₂ → 4CO₂ + 6H₂O', ['C₂H₆ + 3O₂ → 2CO₂ + 3H₂O', 'C₂H₆ + 5O₂ → 2CO₂ + 3H₂O', '2C₂H₆ + 7O₂ → 2CO₂ + 6H₂O'],
      'وازن معادلة احتراق الإيثان: C₂H₆ + O₂ → CO₂ + H₂O', 'Balance the combustion of ethane: C₂H₆ + O₂ → CO₂ + H₂O'],
    ['eq-x7', 'hard', 'Pb(NO₃)₂ + KI → PbI₂ + KNO₃', 'Pb(NO₃)₂ + 2KI → PbI₂ + 2KNO₃', ['Pb(NO₃)₂ + KI → PbI₂ + KNO₃', 'Pb(NO₃)₂ + 2KI → PbI₂ + KNO₃', '2Pb(NO₃)₂ + KI → PbI₂ + 2KNO₃'],
      'وازن المعادلة الآتية: Pb(NO₃)₂ + KI → PbI₂ + KNO₃', 'Balance: Pb(NO₃)₂ + KI → PbI₂ + KNO₃'],
  ]),

  // ── المول (grade 10) ──
  ...of('mole', [
    ['ml-x1', 'easy', 'M(CH₄)', '16 g/mol', ['13 g/mol', '28 g/mol', '12 g/mol'],
      'أوجد الكتلة المولية للميثان CH₄. (C = 12، H = 1)', 'Find the molar mass of methane, CH₄. (C = 12, H = 1)'],
    ['ml-x2', 'easy', 'وحدة الكتلة المولية', 'g/mol', ['mol/g', 'g/cm³', 'mol/L'],
      'ما وحدة قياس الكتلة المولية للماء H₂O؟', 'What is the unit of the molar mass of water, H₂O?'],
    ['ml-x3', 'easy', 'M(MgO)', '40 g/mol', ['28 g/mol', '56 g/mol', '20 g/mol'],
      'أوجد الكتلة المولية لأكسيد المغنيسيوم MgO. (Mg = 24، O = 16)', 'Find the molar mass of MgO. (Mg = 24, O = 16)'],
    ['ml-x4', 'hard', 'أكبر عدد ذرات: 1 mol لكل من He و O₂ و CH₄', '1 mol من CH₄', ['1 mol من He', '1 mol من O₂', 'متساوية جميعًا'],
      'أيّ العينات الآتية تحتوي على أكبر عدد من الذرات: 1 mol من He، أم 1 mol من O₂، أم 1 mol من CH₄؟', 'Which sample holds the most atoms: 1 mol of He, of O₂, or of CH₄?'],
    ['ml-x5', 'hard', 'كتلة H في 36 g ماء', '4 g', ['2 g', '18 g', '32 g'],
      'ما كتلة الهيدروجين الموجودة في 36 g من الماء H₂O؟ (الكتلة المولية 18 g/mol، H = 1)', 'What mass of hydrogen is in 36 g of water? (molar mass 18 g/mol, H = 1)'],
    ['ml-x6', 'hard', 'M: 0.25 mol = 11 g', '44 g/mol', ['2.75 g/mol', '22 g/mol', '88 g/mol'],
      'كتلة 0.25 mol من غاز تساوي 11 g. ما كتلته المولية؟', '0.25 mol of a gas has a mass of 11 g. What is its molar mass?'],
    ['ml-x7', 'hard', 'أكبر كتلة: 2 mol H₂O أم 1 mol CO₂', '1 mol من CO₂', ['2 mol من H₂O', 'متساويتان', '2 mol من H₂'],
      'أيّ العينات الآتية أكبر كتلة: 2 mol من H₂O، أم 1 mol من CO₂، أم 2 mol من H₂؟ (H = 1، C = 12، O = 16)', 'Which has the greatest mass: 2 mol of H₂O, 1 mol of CO₂, or 2 mol of H₂? (H = 1, C = 12, O = 16)'],
  ]),

  // ── الحسابات الكيميائية (grade 10) ──
  ...of('stoichiometry', [
    ['st-x1', 'easy', 'C + O₂ → CO₂: 3 mol C', '3 mol', ['1 mol', '6 mol', '1.5 mol'],
      'في التفاعل C + O₂ → CO₂، كم مولًا من CO₂ ينتج من 3 mol من C؟', 'In C + O₂ → CO₂, how many moles of CO₂ come from 3 mol of C?'],
    ['st-x2', 'easy', 'النسبة المولية O₂ : H₂O في 2H₂ + O₂', '1 من O₂ لكل 2 من H₂O', ['2 من O₂ لكل 1 من H₂O', '1 من O₂ لكل 1 من H₂O', '2 من O₂ لكل 3 من H₂O'],
      'في التفاعل 2H₂ + O₂ → 2H₂O، ما النسبة المولية بين O₂ وH₂O؟', 'In 2H₂ + O₂ → 2H₂O, what is the mole ratio of O₂ to H₂O?'],
    ['st-x3', 'easy', '2Na + Cl₂ → 2NaCl: 1 mol Cl₂', '2 mol', ['1 mol', '0.5 mol', '4 mol'],
      'في التفاعل 2Na + Cl₂ → 2NaCl، كم مولًا من NaCl ينتج من 1 mol من Cl₂؟', 'In 2Na + Cl₂ → 2NaCl, how many moles of NaCl come from 1 mol of Cl₂?'],
    ['st-x4', 'hard', '4 g H₂ → ? g H₂O', '36 g', ['18 g', '8 g', '72 g'],
      'ما كتلة الماء الناتجة من احتراق 4 g من الهيدروجين حسب المعادلة 2H₂ + O₂ → 2H₂O؟ (H = 1، O = 16)', 'What mass of water comes from burning 4 g of hydrogen in 2H₂ + O₂ → 2H₂O? (H = 1, O = 16)'],
    ['st-x5', 'hard', 'CH₄ 8 g → ? g CO₂', '22 g', ['44 g', '8 g', '11 g'],
      'يحترق 8 g من الميثان حسب المعادلة CH₄ + 2O₂ → CO₂ + 2H₂O. ما كتلة CO₂ الناتجة؟ (C = 12، H = 1، O = 16)', '8 g of methane burns: CH₄ + 2O₂ → CO₂ + 2H₂O. What mass of CO₂ forms? (C = 12, H = 1, O = 16)'],
    ['st-x6', 'hard', 'مردود CaO من 50 g CaCO₃', '75%', ['42%', '56%', '133%'],
      'تحلّل 50 g من CaCO₃ حسب المعادلة CaCO₃ → CaO + CO₂ فنتج 21 g من CaO. ما المردود المئوي؟ (CaCO₃ = 100 g/mol، CaO = 56 g/mol)', '50 g of CaCO₃ decomposes (CaCO₃ → CaO + CO₂) and gives 21 g of CaO. What is the percent yield? (CaCO₃ = 100, CaO = 56 g/mol)'],
    ['st-x7', 'hard', '3 mol H₂ و 3 mol N₂', '2 mol', ['3 mol', '6 mol', '1 mol'],
      'خُلط 3 mol من N₂ مع 3 mol من H₂ حسب المعادلة N₂ + 3H₂ → 2NH₃. كم مولًا من NH₃ ينتج على الأكثر؟', '3 mol of N₂ is mixed with 3 mol of H₂: N₂ + 3H₂ → 2NH₃. What is the most NH₃, in moles, that can form?'],
  ]),

  // ── الكيمياء الحرارية (grade 10) ──
  ...of('thermochem', [
    ['th-x1', 'easy', 'إشارة ΔH للماص', 'موجبة', ['سالبة', 'صفر', 'لا إشارة لها'],
      'ما إشارة ΔH للتفاعل الماص للطاقة؟', 'What is the sign of ΔH for an endothermic reaction?'],
    ['th-x2', 'easy', 'رمز التغير في المحتوى الحراري', 'ΔH', ['q', 'c', 'ΔT'],
      'ما الرمز الذي يدل على التغير في المحتوى الحراري للتفاعل؟', 'Which symbol stands for the enthalpy change of a reaction?'],
    ['th-x3', 'easy', 'انصهار الجليد', 'ماص للطاقة', ['طارد للطاقة', 'لا يصاحبه تغير في الطاقة', 'طارد ثم ماص'],
      'هل انصهار الجليد ماص للطاقة أم طارد لها؟', 'Is the melting of ice endothermic or exothermic?'],
    ['th-x4', 'hard', 'N₂ + O₂ → 2NO روابط', 'ΔH = +180 kJ', ['ΔH = −180 kJ', 'ΔH = +810 kJ', 'ΔH = −450 kJ'],
      'في التفاعل N₂ + O₂ → 2NO طاقة كسر الروابط 1440 kJ، وطاقة تكوين الروابط 1260 kJ. ما قيمة ΔH؟', 'For N₂ + O₂ → 2NO, breaking the bonds takes 1440 kJ and forming them releases 1260 kJ. What is ΔH?'],
    ['th-x5', 'hard', 'طاقة 4 g H₂، ΔH = −572 kJ لكل 2 mol', '572 kJ', ['286 kJ', '1144 kJ', '2288 kJ'],
      'للتفاعل 2H₂ + O₂ → 2H₂O قيمة ΔH = −572 kJ. كم طاقة تنبعث من احتراق 4 g من الهيدروجين؟ (H₂ = 2 g/mol)', 'For 2H₂ + O₂ → 2H₂O, ΔH = −572 kJ. How much energy is released by burning 4 g of hydrogen? (H₂ = 2 g/mol)'],
    ['th-x6', 'hard', 'هيس: A→B = +30، C→B = +80', 'ΔH = −50 kJ', ['ΔH = +110 kJ', 'ΔH = +50 kJ', 'ΔH = −110 kJ'],
      'ΔH للتفاعل A → B تساوي +30 kJ، وللتفاعل C → B تساوي +80 kJ. ما ΔH للتفاعل A → C؟', 'ΔH for A → B is +30 kJ and for C → B is +80 kJ. What is ΔH for A → C?'],
    ['th-x7', 'hard', 'طاقة 445 kJ من CH₄', '8 g', ['16 g', '4 g', '32 g'],
      'ينبعث من احتراق 1 mol من الميثان (16 g) طاقة 890 kJ. ما كتلة الميثان اللازمة لإنتاج 445 kJ؟', 'Burning 1 mol (16 g) of methane releases 890 kJ. What mass of methane gives 445 kJ?'],
  ]),

  // ── السعة الحرارية والمسعر (grade 10) ──
  ...of('calorimetry', [
    ['ca-x1', 'easy', 'رمز التغير في درجة الحرارة', 'ΔT', ['q', 'c', 'm'],
      'في العلاقة q = m·c·ΔT، أيّ رمز يدل على التغير في درجة الحرارة؟', 'In q = m·c·ΔT, which symbol is the temperature change?'],
    ['ca-x2', 'easy', 'T₁ = 20 °C، T₂ = 50 °C', '30 °C', ['70 °C', '20 °C', '50 °C'],
      'ارتفعت درجة حرارة ماء من 20 °C إلى 50 °C. ما مقدار ΔT؟', 'Water warms from 20 °C to 50 °C. What is ΔT?'],
    ['ca-x3', 'hard', 'q لتسخين 100 g Al من 20 إلى 70', '4500 J', ['6300 J', '1800 J', '450 J'],
      'سُخّنت 100 g من الألمنيوم من 20 °C إلى 70 °C. ما الطاقة الممتصة؟ (c = 0.9 J/g·°C)', '100 g of aluminium is heated from 20 °C to 70 °C. How much energy does it absorb? (c = 0.9 J/g·°C)'],
    ['ca-x4', 'hard', 'خلط 100 g عند 80 مع 300 g عند 20', '35 °C', ['50 °C', '65 °C', '40 °C'],
      'خُلط 100 g من الماء عند 80 °C مع 300 g من الماء عند 20 °C في وعاء معزول. ما درجة حرارة المزيج؟', '100 g of water at 80 °C is mixed with 300 g at 20 °C in an insulated cup. What is the final temperature?'],
    ['ca-x5', 'hard', 'برودة 50 g نحاس: c = 0.385', '1155 J', ['1925 J', '770 J', '8360 J'],
      'بردت قطعة نحاس كتلتها 50 g من 90 °C إلى 30 °C. ما الطاقة التي فقدتها؟ (c = 0.385 J/g·°C)', 'A 50 g piece of copper cools from 90 °C to 30 °C. How much energy does it lose? (c = 0.385 J/g·°C)'],
    ['ca-x6', 'hard', '100 g و 200 g ماء بالطاقة نفسها', 'ΔT للأولى ضعف ΔT للثانية', ['ΔT للثانية ضعف ΔT للأولى', 'ΔT متساوية فيهما', 'ΔT للأولى أربعة أضعاف ΔT للثانية'],
      'امتصت 100 g من الماء و200 g من الماء المقدار نفسه من الطاقة. ما العلاقة بين ارتفاعي درجة حرارتهما؟', '100 g and 200 g of water absorb the same energy. How do their temperature rises compare?'],
  ]),

  // ── متنوعة ──
  ...of('general_chem', [
    ['gn-x1', 'hard', 'm = 45 g، V = 50 cm³ في الماء', 'تطفو، لأن كثافتها أقل من كثافة الماء', ['تنغمر، لأن كتلتها أكبر من 1 g', 'تنغمر، لأن كثافتها أكبر من كثافة الماء', 'تبقى معلقة، لأن كثافتها تساوي كثافة الماء'],
      'قطعة كتلتها 45 g وحجمها 50 cm³ وُضعت في الماء. هل تطفو أم تنغمر؟ فسّر إجابتك.', 'A 45 g object of volume 50 cm³ is put in water. Does it float or sink? Explain.'],
    ['gn-x2', 'hard', 'فصل حديد ورمل وملح', 'المغناطيس ثم الإذابة في الماء ثم الترشيح ثم التبخير', ['التبخير ثم الترشيح ثم المغناطيس', 'الإذابة في الماء ثم التبخير فقط', 'الترشيح دون ماء ثم المغناطيس'],
      'لديك خليط من برادة الحديد والرمل وملح الطعام. ما الخطوات المناسبة بالترتيب للحصول على كل منها؟', 'A mixture holds iron filings, sand and salt. Which steps, in order, give each one back?'],
    ['gn-x3', 'hard', 'صدأ مسمار: الكتلة', 'تزداد، لأن الحديد يتحد بأكسجين الهواء', ['تقل، لأن جزءًا من الحديد يفنى', 'تبقى كما هي، لأن الكتلة محفوظة داخل المسمار وحده', 'تقل، لأن الصدأ أخف من الحديد دائمًا'],
      'وُزن مسمار حديد ثم تُرك حتى صدئ ووُزن مع صدئه. ماذا يحدث للكتلة؟ ولماذا؟', 'An iron nail is weighed, left to rust, and weighed again with its rust. What happens to the mass, and why?'],
    ['gn-x4', 'hard', 'تسخين برادة الحديد مع الكبريت', 'تغير كيميائي، لأن مادة جديدة تكوّنت بخصائص مختلفة', ['تغير فيزيائي، لأن المادتين اختلطتا فقط', 'تغير فيزيائي، لأنه يمكن فصلهما بالمغناطيس', 'تغير كيميائي، لأن الكتلة تضاعفت'],
      'سُخّن خليط من برادة الحديد والكبريت فنتجت مادة سوداء لا يجذبها المغناطيس. ما نوع التغير؟ وما دليلك؟', 'A mixture of iron filings and sulfur is heated and gives a black solid a magnet does not pick up. What kind of change is it, and what shows it?'],
  ]),

  // ── الحموض والقواعد (grade 9) ──
  ...of('acids_bases', [
    ['ac-x1', 'easy', 'طعم الحموض', 'حامض', ['مر', 'حلو', 'مالح'],
      'ما الطعم المميّز للحموض الموجودة في الأغذية؟', 'What taste is typical of the acids in food?'],
    ['ac-x2', 'easy', 'pH = 11', 'محلول قاعدي', ['محلول حمضي', 'محلول متعادل', 'ماء نقي'],
      'محلول رقمه الهيدروجيني pH = 11. ما نوعه؟', 'A solution has pH 11. What kind is it?'],
    ['ac-x3', 'hard', 'ترتيب pH: 2, 9, 7, 5 حسب قوة الحمضية', '2 ثم 5 ثم 7 ثم 9', ['9 ثم 7 ثم 5 ثم 2', '7 ثم 5 ثم 2 ثم 9', '2 ثم 9 ثم 5 ثم 7'],
      'لديك محاليل أرقامها الهيدروجينية 9 و2 و7 و5. رتّبها من الأكثر حمضية إلى الأقل.', 'Solutions have pH 9, 2, 7 and 5. Order them from most to least acidic.'],
    ['ac-x4', 'hard', 'ملح من KOH و HNO₃', 'KNO₃ والماء', ['KCl والماء', 'K₂SO₄ والماء', 'KNO₃ وغاز الهيدروجين'],
      'ما نواتج تعادل حمض النيتريك HNO₃ مع هيدروكسيد البوتاسيوم KOH؟', 'What forms when nitric acid, HNO₃, neutralises potassium hydroxide, KOH?'],
    ['ac-x5', 'hard', 'حمض مع كربونات الكالسيوم', 'يتصاعد غاز ثاني أكسيد الكربون', ['يتصاعد غاز الهيدروجين', 'يتصاعد غاز الأكسجين', 'لا يحدث تفاعل'],
      'ماذا يُشاهَد عند إضافة حمض الهيدروكلوريك إلى قطعة من كربونات الكالسيوم؟', 'What happens when hydrochloric acid is added to calcium carbonate?'],
    ['ac-x6', 'hard', 'حمض الكبريتيك مع NaOH: نسبة', 'وحدتان من NaOH', ['وحدة واحدة من NaOH', '3 وحدات من NaOH', 'نصف وحدة من NaOH'],
      'كم وحدة من NaOH تلزم لمعادلة وحدة واحدة من H₂SO₄ تمامًا؟', 'How many units of NaOH exactly neutralise one unit of H₂SO₄?'],
  ]),

  // ── نشاط الفلزات (grade 9) ──
  ...of('metal_activity', [
    ['ma-x1', 'easy', 'اسم تآكل الحديد', 'الصدأ', ['الانصهار', 'التبخر', 'الترسيب'],
      'ماذا يسمى تآكل الحديد بفعل الهواء الرطب؟', 'What is the corrosion of iron in moist air called?'],
    ['ma-x2', 'easy', 'فلز لا يتآكل: الذهب', 'الذهب Au', ['الحديد Fe', 'الصوديوم Na', 'المغنيسيوم Mg'],
      'أيّ الفلزات الآتية لا يتآكل بسهولة: الحديد، الصوديوم، الذهب، المغنيسيوم؟', 'Which metal does not corrode easily: iron, sodium, gold or magnesium?'],
    ['ma-x3', 'easy', 'حماية بالطلاء', 'لأنه يعزل الحديد عن الهواء والماء', ['لأنه يزيد نشاط الحديد', 'لأنه يغير العدد الذري للحديد', 'لأنه يذيب الصدأ'],
      'لماذا يحمي الطلاء الحديد من الصدأ؟', 'Why does paint protect iron from rusting?'],
    ['ma-x4', 'hard', 'X تحل محل Y و Y تحل محل Z', 'X ثم Y ثم Z', ['Z ثم Y ثم X', 'Y ثم X ثم Z', 'X ثم Z ثم Y'],
      'الفلز X يحل محل Y في محلول أملاحه، وY يحل محل Z. رتّب الفلزات من الأنشط إلى الأقل نشاطًا.', 'Metal X displaces Y from its salt solution, and Y displaces Z. Order them from most to least reactive.'],
    ['ma-x5', 'hard', 'مسمار حديد في CuSO₄', 'تترسب طبقة نحاس على المسمار ويبهت لون المحلول الأزرق', ['يزداد لون المحلول زرقة', 'يتصاعد غاز الهيدروجين', 'لا يحدث أي تغير'],
      'ماذا يُشاهَد عند وضع مسمار حديد في محلول كبريتات النحاس الأزرق؟', 'What is seen when an iron nail is put into blue copper sulfate solution?'],
    ['ma-x6', 'hard', 'وعاء نحاس لحفظ ZnSO₄', 'يمكن، لأن النحاس أقل نشاطًا من الخارصين فلا يتفاعل معه', ['لا يمكن، لأن النحاس يحل محل الخارصين', 'لا يمكن، لأن المحلول يذيب كل الفلزات', 'يمكن، لأن النحاس أنشط من الخارصين'],
      'هل يمكن حفظ محلول كبريتات الخارصين في وعاء من النحاس؟ فسّر إجابتك.', 'Can zinc sulfate solution be stored in a copper container? Explain.'],
    ['ma-x7', 'hard', 'خدش حديد مطلي بالخارصين', 'لا يصدأ الحديد، لأن الخارصين أنشط منه فيتأكسد بدلًا منه', ['يصدأ فورًا، لأن الطلاء انخدش', 'يصدأ، لأن الخارصين يسرّع الصدأ', 'لا يصدأ، لأن الحديد المطلي يصبح خاملًا'],
      'خُدش سطح قطعة حديد مطلية بالخارصين حتى ظهر الحديد. هل يصدأ؟ فسّر.', 'A zinc-coated iron sheet is scratched down to the iron. Will it rust? Explain.'],
  ]),

  // ── التأكسد والاختزال (grade 9) ──
  ...of('redox', [
    ['rx-x1', 'easy', 'قطب التأكسد: اسمه', 'المصعد', ['المهبط', 'القنطرة الملحية', 'المحلول'],
      'ماذا يسمى القطب الذي يحدث عنده التأكسد؟', 'What is the electrode where oxidation happens called?'],
    ['rx-x2', 'easy', 'قطب الاختزال: اسمه', 'المهبط', ['المصعد', 'القنطرة الملحية', 'السلك'],
      'ماذا يسمى القطب الذي يحدث عنده الاختزال؟', 'What is the electrode where reduction happens called?'],
    ['rx-x3', 'easy', 'Na → Na⁺ + e⁻', 'تأكسد', ['اختزال', 'تعادل', 'ترسيب'],
      'هل التغير Na → Na⁺ + e⁻ تأكسد أم اختزال؟', 'Is Na → Na⁺ + e⁻ oxidation or reduction?'],
    ['rx-x4', 'hard', 'Mg + Cu²⁺ → Mg²⁺ + Cu: المؤكسد', 'Cu²⁺', ['Mg', 'Mg²⁺', 'Cu'],
      'في التفاعل Mg + Cu²⁺ → Mg²⁺ + Cu، ما العامل المؤكسد؟', 'In Mg + Cu²⁺ → Mg²⁺ + Cu, which is the oxidising agent?'],
    ['rx-x5', 'hard', 'إلكترونات Al + 3Ag⁺', '6 إلكترونات', ['3 إلكترونات', 'إلكترونان', 'إلكترون واحد'],
      'في التفاعل Al + 3Ag⁺ → Al³⁺ + 3Ag، كم إلكترونًا تكتسب أيونات الفضة كلها عند تفاعل ذرتين من الألمنيوم؟', 'In Al + 3Ag⁺ → Al³⁺ + 3Ag, how many electrons do the silver ions gain in all when two aluminium atoms react?'],
    ['rx-x6', 'hard', 'كتلة الأقطاب في خلية Zn–Cu', 'تقل كتلة الخارصين وتزداد كتلة النحاس', ['تزداد كتلة الخارصين وتقل كتلة النحاس', 'تقل كتلتا القطبين', 'تبقى الكتلتان ثابتتين'],
      'في خلية جلفانية قطباها الخارصين والنحاس، ماذا يحدث لكتلة كل قطب مع الزمن؟', 'In a zinc–copper galvanic cell, what happens to the mass of each electrode over time?'],
    ['rx-x7', 'hard', 'طلاء ملعقة بالفضة', 'الملعقة عند المهبط والفضة عند المصعد', ['الملعقة عند المصعد والفضة عند المهبط', 'كلاهما عند المهبط', 'الملعقة في المحلول دون توصيل'],
      'لطلاء ملعقة حديدية بالفضة كهربائيًا، أين توضع الملعقة وأين يوضع قطب الفضة؟', 'To silver-plate an iron spoon by electrolysis, where do the spoon and the silver go?'],
  ]),

  // ── التوزيع الإلكتروني والجدول الدوري (grade 9) ──
  ...of('electron_shells', [
    ['es-x1', 'easy', 'He: توزيع المستويات', '2', ['1, 1', '0, 2', '8'],
      'ما التوزيع الإلكتروني لذرة الهيليوم He على مستويات الطاقة (Z = 2)؟', 'What is the electron arrangement of helium (Z = 2)?'],
    ['es-x2', 'easy', 'C: توزيع المستويات', '2, 4', ['2, 6', '2, 2, 2', '6'],
      'ما التوزيع الإلكتروني لذرة الكربون C على مستويات الطاقة (Z = 6)؟', 'What is the electron arrangement of carbon (Z = 6)?'],
    ['es-x3', 'easy', 'اسم المجموعة 8A', 'الغازات النبيلة', ['الهالوجينات', 'الفلزات القلوية', 'الفلزات الانتقالية'],
      'ما الاسم الذي تُعرف به عناصر المجموعة 8A؟', 'What are the elements of group 8A called?'],
    ['es-x4', 'hard', 'عنصر في الدورة 3 المجموعة 2A', 'عدده الذري 12', ['عدده الذري 20', 'عدده الذري 4', 'عدده الذري 13'],
      'ما العدد الذري لعنصر يقع في الدورة الثالثة والمجموعة 2A؟', 'What is the atomic number of the element in period 3, group 2A?'],
    ['es-x5', 'hard', 'X²⁻ توزيعه 2, 8, 8', 'المجموعة 6A والدورة الثالثة', ['المجموعة 8A والدورة الثالثة', 'المجموعة 2A والدورة الرابعة', 'المجموعة 6A والدورة الرابعة'],
      'أيون X²⁻ توزيعه الإلكتروني 2, 8, 8. في أيّ مجموعة ودورة يقع العنصر X؟', 'The ion X²⁻ has the arrangement 2, 8, 8. In which group and period is X?'],
    ['es-x6', 'hard', 'مركب عنصر 2,8,2 مع 2,8,7', 'XY₂', ['X₂Y', 'XY', 'X₂Y₇'],
      'العنصر X توزيعه 2, 8, 2 والعنصر Y توزيعه 2, 8, 7. ما صيغة المركب المتكوّن منهما؟', 'X is 2, 8, 2 and Y is 2, 8, 7. What is the formula of their compound?'],
    ['es-x7', 'hard', 'أنشط: Mg أم Ca', 'Ca، لأن ذرته أكبر حجمًا فيسهل فقد إلكترونيه الخارجيين', ['Mg، لأن ذرته أصغر حجمًا', 'متساويان لأنهما في المجموعة نفسها', 'Mg، لأن عدده الذري أقل'],
      'أيّ الفلزين أنشط كيميائيًا: المغنيسيوم Mg أم الكالسيوم Ca؟ فسّر إجابتك.', 'Which metal is more reactive, Mg or Ca? Explain.'],
  ]),
];
