/**
 * Knowledge Base — sourced from uploaded textbooks:
 *  • Chemistry Grade 10, Semester 1 (الكيمياء - الصف العاشر - الفصل الأول)
 *  • Mathematics Grade 10, Semester 1 (الرياضيات - الصف العاشر - الفصل الأول)
 *  • Mathematics Grade 10, Semester 2 (الرياضيات - الصف العاشر - الفصل الثاني)
 *  • Mathematics Grade 9, Semester 1 (الرياضيات - الصف التاسع - الفصل الأول)
 *  • Mathematics Grade 9, Semester 2 (الرياضيات - الصف التاسع - الفصل الثاني)
 *
 * Grade 10 Math Semester 1/2 and Grade 9 Math Semester 1/2 units/lessons are
 * seeded from data/iqra_curriculum_{g10,g9}_math_sem{1,2}.json (NCCD). Legacy
 * hardcoded Math S1/S2 rows remain below but are excluded from the exported
 * catalog.
 *
 * MVP grade/subject visibility (which books actually reach the UI) is
 * `isKbBookVisible`, driven by `MVP_GRADE_IDS`/`MVP_SUBJECT_IDS` in
 * `@workspace/curriculum` — check those, not this comment, for current state.
 */
// Value import, not just the re-export below: `export ... from` creates no local
// binding, and resolveGroundedKbLesson calls this directly.
import { isConfidentKbHit } from './kbSuggestion.ts';
import {
  INVESTOR_MVP_CURRICULUM,
  isPickerCurriculumVisible,
} from './curriculumData.ts';
import {
  NCCD_S1_BOOK_ID,
  buildNccdSem1Catalog,
} from './curriculumG10MathSem1.ts';
import {
  NCCD_S2_BOOK_ID,
  buildNccdSem2Catalog,
} from './curriculumG10MathSem2.ts';
import {
  G9_MATH_S1_KB_BOOK_ID,
  buildG9MathSem1Catalog,
} from './curriculumG9MathSem1.ts';
import {
  G9_MATH_S2_KB_BOOK_ID,
  buildG9MathSem2Catalog,
} from './curriculumG9MathSem2.ts';
import {
  G9_CHEM_S1_BOOK_ID,
  buildG9ChemSem1Catalog,
} from './curriculumG9ChemSem1.ts';
import {
  G9_CHEM_S2_BOOK_ID,
  buildG9ChemSem2Catalog,
} from './curriculumG9ChemSem2.ts';
import {
  G9_PHYS_S1_BOOK_ID,
  buildG9PhysSem1Catalog,
} from './curriculumG9PhysSem1.ts';
import {
  G9_PHYS_S2_BOOK_ID,
  buildG9PhysSem2Catalog,
} from './curriculumG9PhysSem2.ts';
import {
  G9_BIOLOGY_S1_BOOK_ID,
  buildG9BiologySem1Catalog,
} from './curriculumG9BiologySem1.ts';
import {
  G9_BIOLOGY_S2_BOOK_ID,
  buildG9BiologySem2Catalog,
} from './curriculumG9BiologySem2.ts';
import {
  G9_EARTHSCIENCE_S1_BOOK_ID,
  buildG9EarthScienceSem1Catalog,
} from './curriculumG9EarthScienceSem1.ts';
import {
  G9_EARTHSCIENCE_S2_BOOK_ID,
  buildG9EarthScienceSem2Catalog,
} from './curriculumG9EarthScienceSem2.ts';
import {
  G9_DIGITAL_S1_BOOK_ID,
  buildG9DigitalSem1Catalog,
} from './curriculumG9DigitalSem1.ts';
import {
  G9_DIGITAL_S2_BOOK_ID,
  buildG9DigitalSem2Catalog,
} from './curriculumG9DigitalSem2.ts';
import {
  G9_ENG_S1_BOOK_ID,
  buildG9EngSem1Catalog,
} from './curriculumG9EngSem1.ts';
import {
  G9_ENG_S2_BOOK_ID,
  buildG9EngSem2Catalog,
} from './curriculumG9EngSem2.ts';
import {
  G9_ARABIC_S1_BOOK_ID,
  buildG9ArabicSem1Catalog,
} from './curriculumG9ArabicSem1.ts';
import {
  G9_ARABIC_S2_BOOK_ID,
  buildG9ArabicSem2Catalog,
} from './curriculumG9ArabicSem2.ts';
import {
  G9_ISLAMIC_S1_BOOK_ID,
  buildG9IslamicSem1Catalog,
} from './curriculumG9IslamicSem1.ts';
import {
  G9_ISLAMIC_S2_BOOK_ID,
  buildG9IslamicSem2Catalog,
} from './curriculumG9IslamicSem2.ts';
import {
  G9_FINLIT_S1_BOOK_ID,
  buildG9FinlitSem1Catalog,
} from './curriculumG9FinlitSem1.ts';
import {
  G9_FINLIT_S2_BOOK_ID,
  buildG9FinlitSem2Catalog,
} from './curriculumG9FinlitSem2.ts';
import {
  G9_GEO_S1_BOOK_ID,
  buildG9GeoSem1Catalog,
} from './curriculumG9GeoSem1.ts';
import {
  G9_GEO_S2_BOOK_ID,
  buildG9GeoSem2Catalog,
} from './curriculumG9GeoSem2.ts';
import {
  GEO_S1_BOOK_ID,
  buildGeoSem1Catalog,
} from './curriculumG10GeoSem1.ts';
import {
  GEO_S2_BOOK_ID,
  buildGeoSem2Catalog,
} from './curriculumG10GeoSem2.ts';
import {
  G9_HIST_S1_BOOK_ID,
  buildG9HistSem1Catalog,
} from './curriculumG9HistSem1.ts';
import {
  G9_HIST_S2_BOOK_ID,
  buildG9HistSem2Catalog,
} from './curriculumG9HistSem2.ts';
import {
  HIST_S1_BOOK_ID,
  buildHistSem1Catalog,
} from './curriculumG10HistSem1.ts';
import {
  HIST_S2_BOOK_ID,
  buildHistSem2Catalog,
} from './curriculumG10HistSem2.ts';
import {
  G8_FINLIT_S1_BOOK_ID,
  buildG8FinlitSem1Catalog,
} from './curriculumG8FinlitSem1.ts';
import {
  G8_DIGITAL_S1_BOOK_ID,
  buildG8DigitalSem1Catalog,
} from './curriculumG8DigitalSem1.ts';
import {
  G8_DIGITAL_S2_BOOK_ID,
  buildG8DigitalSem2Catalog,
} from './curriculumG8DigitalSem2.ts';
import {
  G8_CREATIVE_ARTS_BOOK_ID,
  buildG8CreativeArtsCatalog,
} from './curriculumG8CreativeArts.ts';
import {
  G10_CREATIVE_ARTS_BOOK_ID,
  buildG10CreativeArtsCatalog,
} from './curriculumG10CreativeArts.ts';
import {
  G8_VOC_S1_BOOK_ID,
  buildG8VocSem1Catalog,
} from './curriculumG8VocationalSem1.ts';
import {
  G8_VOC_S2_BOOK_ID,
  buildG8VocSem2Catalog,
} from './curriculumG8VocationalSem2.ts';
import {
  G9_VOC_S1_BOOK_ID,
  buildG9VocSem1Catalog,
} from './curriculumG9VocationalSem1.ts';
import {
  G9_VOC_S2_BOOK_ID,
  buildG9VocSem2Catalog,
} from './curriculumG9VocationalSem2.ts';
import {
  G8_SOCIAL_S1_BOOK_ID,
  buildG8SocialSem1Catalog,
} from './curriculumG8SocialSem1.ts';
import {
  G8_SOCIAL_S2_BOOK_ID,
  buildG8SocialSem2Catalog,
} from './curriculumG8SocialSem2.ts';
import {
  G8_MATH_S2_KB_BOOK_ID,
  buildG8MathSem2Catalog,
} from './curriculumG8MathSem2.ts';
import {
  G8_MATH_S1_KB_BOOK_ID,
  buildG8MathSem1Catalog,
} from './curriculumG8MathSem1.ts';
import {
  G7_MATH_S2_KB_BOOK_ID,
  buildG7MathSem2Catalog,
} from './curriculumG7MathSem2.ts';
import {
  G7_MATH_S1_KB_BOOK_ID,
  buildG7MathSem1Catalog,
} from './curriculumG7MathSem1.ts';
import {
  G7_ISLAMIC_S1_BOOK_ID,
  buildG7IslamicSem1Catalog,
} from './curriculumG7IslamicSem1.ts';
import {
  G7_ISLAMIC_S2_BOOK_ID,
  buildG7IslamicSem2Catalog,
} from './curriculumG7IslamicSem2.ts';
import {
  G7_SCIENCE_S1_BOOK_ID,
  buildG7ScienceSem1Catalog,
} from './curriculumG7ScienceSem1.ts';
import {
  G5_MATH_S1_BOOK_ID,
  buildG5MathSem1Catalog,
} from './curriculumG5MathSem1.ts';
import {
  G5_MATH_S2_BOOK_ID,
  buildG5MathSem2Catalog,
} from './curriculumG5MathSem2.ts';
import {
  G5_SCIENCE_S1_BOOK_ID,
  buildG5ScienceSem1Catalog,
} from './curriculumG5ScienceSem1.ts';
import {
  G5_SCIENCE_S2_BOOK_ID,
  buildG5ScienceSem2Catalog,
} from './curriculumG5ScienceSem2.ts';
import {
  G5_ISLAMIC_S1_BOOK_ID,
  buildG5IslamicSem1Catalog,
} from './curriculumG5IslamicSem1.ts';
import {
  G5_ISLAMIC_S2_BOOK_ID,
  buildG5IslamicSem2Catalog,
} from './curriculumG5IslamicSem2.ts';
import {
  G5_ENGLISH_S1_BOOK_ID,
  buildG5EnglishSem1Catalog,
} from './curriculumG5EnglishSem1.ts';
import {
  G5_ENGLISH_S2_BOOK_ID,
  buildG5EnglishSem2Catalog,
} from './curriculumG5EnglishSem2.ts';
import {
  G5_ARABIC_S1_BOOK_ID,
  buildG5ArabicSem1Catalog,
} from './curriculumG5ArabicSem1.ts';
import {
  G5_ARABIC_S2_BOOK_ID,
  buildG5ArabicSem2Catalog,
} from './curriculumG5ArabicSem2.ts';
import {
  G5_SOCIAL_S1_BOOK_ID,
  buildG5SocialSem1Catalog,
} from './curriculumG5SocialSem1.ts';
import {
  G5_SOCIAL_S2_BOOK_ID,
  buildG5SocialSem2Catalog,
} from './curriculumG5SocialSem2.ts';
import {
  G5_DIGITAL_S1_BOOK_ID,
  buildG5DigitalSem1Catalog,
} from './curriculumG5DigitalSem1.ts';
import {
  G5_CREATIVE_ARTS_BOOK_ID,
  buildG5CreativeArtsCatalog,
} from './curriculumG5CreativeArts.ts';
import {
  G9_CREATIVE_ARTS_BOOK_ID,
  buildG9CreativeArtsCatalog,
} from './curriculumG9CreativeArts.ts';
import {
  G5_VOC_S1_BOOK_ID,
  buildG5VocSem1Catalog,
} from './curriculumG5VocationalSem1.ts';
import {
  G5_VOC_S2_BOOK_ID,
  buildG5VocSem2Catalog,
} from './curriculumG5VocationalSem2.ts';
import {
  G4_MATH_S1_BOOK_ID,
  buildG4MathSem1Catalog,
} from './curriculumG4MathSem1.ts';
import {
  G4_MATH_S2_BOOK_ID,
  buildG4MathSem2Catalog,
} from './curriculumG4MathSem2.ts';
import {
  G4_SCIENCE_S1_BOOK_ID,
  buildG4ScienceSem1Catalog,
} from './curriculumG4ScienceSem1.ts';
import {
  G4_SCIENCE_S2_BOOK_ID,
  buildG4ScienceSem2Catalog,
} from './curriculumG4ScienceSem2.ts';
import {
  G4_DIGITAL_S1_BOOK_ID,
  buildG4DigitalSem1Catalog,
} from './curriculumG4DigitalSem1.ts';
import {
  G4_DIGITAL_S2_BOOK_ID,
  buildG4DigitalSem2Catalog,
} from './curriculumG4DigitalSem2.ts';
import {
  G4_ISLAMIC_S1_BOOK_ID,
  buildG4IslamicSem1Catalog,
} from './curriculumG4IslamicSem1.ts';
import {
  G4_ISLAMIC_S2_BOOK_ID,
  buildG4IslamicSem2Catalog,
} from './curriculumG4IslamicSem2.ts';
import {
  G4_SOCIAL_S1_BOOK_ID,
  buildG4SocialSem1Catalog,
} from './curriculumG4SocialSem1.ts';
import {
  G4_SOCIAL_S2_BOOK_ID,
  buildG4SocialSem2Catalog,
} from './curriculumG4SocialSem2.ts';
import {
  G4_ARABIC_S1_BOOK_ID,
  buildG4ArabicSem1Catalog,
} from './curriculumG4ArabicSem1.ts';
import {
  G4_ARABIC_S2_BOOK_ID,
  buildG4ArabicSem2Catalog,
} from './curriculumG4ArabicSem2.ts';
import {
  G4_ENGLISH_S1_BOOK_ID,
  buildG4EnglishSem1Catalog,
} from './curriculumG4EnglishSem1.ts';
import {
  G4_ENGLISH_S2_BOOK_ID,
  buildG4EnglishSem2Catalog,
} from './curriculumG4EnglishSem2.ts';
import {
  G4_CREATIVE_ARTS_BOOK_ID,
  buildG4CreativeArtsCatalog,
} from './curriculumG4CreativeArts.ts';
import {
  G4_VOC_S1_BOOK_ID,
  buildG4VocSem1Catalog,
} from './curriculumG4VocationalSem1.ts';
import {
  G4_VOC_S2_BOOK_ID,
  buildG4VocSem2Catalog,
} from './curriculumG4VocationalSem2.ts';
import {
  G3_MATH_S1_BOOK_ID,
  buildG3MathSem1Catalog,
} from './curriculumG3MathSem1.ts';
import {
  G3_MATH_S2_BOOK_ID,
  buildG3MathSem2Catalog,
} from './curriculumG3MathSem2.ts';
import {
  G3_SCIENCE_S1_BOOK_ID,
  buildG3ScienceSem1Catalog,
} from './curriculumG3ScienceSem1.ts';
import {
  G3_SCIENCE_S2_BOOK_ID,
  buildG3ScienceSem2Catalog,
} from './curriculumG3ScienceSem2.ts';
import {
  G3_ISLAMIC_S1_BOOK_ID,
  buildG3IslamicSem1Catalog,
} from './curriculumG3IslamicSem1.ts';
import {
  G3_ISLAMIC_S2_BOOK_ID,
  buildG3IslamicSem2Catalog,
} from './curriculumG3IslamicSem2.ts';
import {
  G3_ARABIC_S1_BOOK_ID,
  buildG3ArabicSem1Catalog,
} from './curriculumG3ArabicSem1.ts';
import {
  G3_ARABIC_S2_BOOK_ID,
  buildG3ArabicSem2Catalog,
} from './curriculumG3ArabicSem2.ts';
import {
  G3_SOCIAL_S1_BOOK_ID,
  buildG3SocialSem1Catalog,
} from './curriculumG3SocialSem1.ts';
import {
  G3_SOCIAL_S2_BOOK_ID,
  buildG3SocialSem2Catalog,
} from './curriculumG3SocialSem2.ts';
import {
  G3_ENGLISH_S1_BOOK_ID,
  buildG3EnglishSem1Catalog,
} from './curriculumG3EnglishSem1.ts';
import {
  G3_ENGLISH_S2_BOOK_ID,
  buildG3EnglishSem2Catalog,
} from './curriculumG3EnglishSem2.ts';
import {
  G3_CREATIVE_ARTS_BOOK_ID,
  buildG3CreativeArtsCatalog,
} from './curriculumG3CreativeArts.ts';
import {
  G3_PE_S1_BOOK_ID,
  buildG3PhysicalEducationSem1Catalog,
} from './curriculumG3PhysicalEducationSem1.ts';
import {
  G3_PE_S2_BOOK_ID,
  buildG3PhysicalEducationSem2Catalog,
} from './curriculumG3PhysicalEducationSem2.ts';
import {
  G1_MATH_S1_BOOK_ID,
  buildG1MathSem1Catalog,
} from './curriculumG1MathSem1.ts';
import {
  G1_MATH_S2_BOOK_ID,
  buildG1MathSem2Catalog,
} from './curriculumG1MathSem2.ts';
import {
  G1_SCIENCE_S1_BOOK_ID,
  buildG1ScienceSem1Catalog,
} from './curriculumG1ScienceSem1.ts';
import {
  G1_SCIENCE_S2_BOOK_ID,
  buildG1ScienceSem2Catalog,
} from './curriculumG1ScienceSem2.ts';
import {
  G1_ISLAMIC_S1_BOOK_ID,
  buildG1IslamicSem1Catalog,
} from './curriculumG1IslamicSem1.ts';
import {
  G1_ISLAMIC_S2_BOOK_ID,
  buildG1IslamicSem2Catalog,
} from './curriculumG1IslamicSem2.ts';
import {
  G1_ENGLISH_S1_BOOK_ID,
  buildG1EnglishSem1Catalog,
} from './curriculumG1EnglishSem1.ts';
import {
  G1_ENGLISH_S2_BOOK_ID,
  buildG1EnglishSem2Catalog,
} from './curriculumG1EnglishSem2.ts';
import {
  G1_ARABIC_S1_BOOK_ID,
  buildG1ArabicSem1Catalog,
} from './curriculumG1ArabicSem1.ts';
import {
  G1_ARABIC_S2_BOOK_ID,
  buildG1ArabicSem2Catalog,
} from './curriculumG1ArabicSem2.ts';
import {
  G1_SOCIAL_S1_BOOK_ID,
  buildG1SocialSem1Catalog,
} from './curriculumG1SocialSem1.ts';
import {
  G1_SOCIAL_S2_BOOK_ID,
  buildG1SocialSem2Catalog,
} from './curriculumG1SocialSem2.ts';
import {
  G1_CREATIVE_ARTS_BOOK_ID,
  buildG1CreativeArtsCatalog,
} from './curriculumG1CreativeArts.ts';
import {
  G1_PE_S1_BOOK_ID,
  buildG1PhysicalEducationSem1Catalog,
} from './curriculumG1PhysicalEducationSem1.ts';
import {
  G1_PE_S2_BOOK_ID,
  buildG1PhysicalEducationSem2Catalog,
} from './curriculumG1PhysicalEducationSem2.ts';
import {
  G6_MATH_S1_BOOK_ID,
  buildG6MathSem1Catalog,
} from './curriculumG6MathSem1.ts';
import {
  G6_MATH_S2_BOOK_ID,
  buildG6MathSem2Catalog,
} from './curriculumG6MathSem2.ts';
import {
  G6_ISLAMIC_S1_BOOK_ID,
  buildG6IslamicSem1Catalog,
} from './curriculumG6IslamicSem1.ts';
import {
  G6_ISLAMIC_S2_BOOK_ID,
  buildG6IslamicSem2Catalog,
} from './curriculumG6IslamicSem2.ts';
import {
  G6_SOCIAL_S1_BOOK_ID,
  buildG6SocialSem1Catalog,
} from './curriculumG6SocialSem1.ts';
import {
  G6_SOCIAL_S2_BOOK_ID,
  buildG6SocialSem2Catalog,
} from './curriculumG6SocialSem2.ts';
import {
  G6_VOCATIONAL_S1_BOOK_ID,
  buildG6VocationalSem1Catalog,
} from './curriculumG6VocationalSem1.ts';
import {
  G6_VOCATIONAL_S2_BOOK_ID,
  buildG6VocationalSem2Catalog,
} from './curriculumG6VocationalSem2.ts';
import {
  G6_PE_S1_BOOK_ID,
  buildG6PhysicalEducationSem1Catalog,
} from './curriculumG6PhysicalEducationSem1.ts';
import {
  G6_ART_S1_BOOK_ID,
  buildG6ArtSem1Catalog,
} from './curriculumG6ArtSem1.ts';
import {
  G6_ENGLISH_S1_BOOK_ID,
  buildG6EnglishSem1Catalog,
} from './curriculumG6EnglishSem1.ts';
import {
  G6_ENGLISH_S2_BOOK_ID,
  buildG6EnglishSem2Catalog,
} from './curriculumG6EnglishSem2.ts';
import {
  G6_DIGITAL_S1_BOOK_ID,
  buildG6DigitalSem1Catalog,
} from './curriculumG6DigitalSem1.ts';
import {
  G6_ARABIC_S1_BOOK_ID,
  buildG6ArabicSem1Catalog,
} from './curriculumG6ArabicSem1.ts';
import {
  G6_ARABIC_S2_BOOK_ID,
  buildG6ArabicSem2Catalog,
} from './curriculumG6ArabicSem2.ts';
import {
  G6_SCIENCE_S1_BOOK_ID,
  buildG6ScienceSem1Catalog,
} from './curriculumG6ScienceSem1.ts';
import {
  G6_SCIENCE_S2_BOOK_ID,
  buildG6ScienceSem2Catalog,
} from './curriculumG6ScienceSem2.ts';
import {
  G7_SCIENCE_S2_BOOK_ID,
  buildG7ScienceSem2Catalog,
} from './curriculumG7ScienceSem2.ts';
import {
  G7_DIGITAL_S1_BOOK_ID,
  buildG7DigitalSem1Catalog,
} from './curriculumG7DigitalSem1.ts';
import {
  G7_DIGITAL_S2_BOOK_ID,
  buildG7DigitalSem2Catalog,
} from './curriculumG7DigitalSem2.ts';
import {
  G7_SOCIAL_S1_BOOK_ID,
  buildG7SocialSem1Catalog,
} from './curriculumG7SocialSem1.ts';
import {
  G7_SOCIAL_S2_BOOK_ID,
  buildG7SocialSem2Catalog,
} from './curriculumG7SocialSem2.ts';
import {
  G7_FINLIT_S1_BOOK_ID,
  buildG7FinlitSem1Catalog,
} from './curriculumG7FinlitSem1.ts';
import {
  G7_FINLIT_S2_BOOK_ID,
  buildG7FinlitSem2Catalog,
} from './curriculumG7FinlitSem2.ts';
import {
  G7_VOC_S1_BOOK_ID,
  buildG7VocSem1Catalog,
} from './curriculumG7VocationalSem1.ts';
import {
  G7_VOC_S2_BOOK_ID,
  buildG7VocSem2Catalog,
} from './curriculumG7VocationalSem2.ts';
import {
  G7_CREATIVE_ARTS_BOOK_ID,
  buildG7CreativeArtsCatalog,
} from './curriculumG7CreativeArts.ts';
import {
  G7_PE_S1_BOOK_ID,
  buildG7PeSem1Catalog,
} from './curriculumG7PeSem1.ts';
import {
  G7_PE_S2_BOOK_ID,
  buildG7PeSem2Catalog,
} from './curriculumG7PeSem2.ts';
import {
  G7_ARABIC_S1_BOOK_ID,
  buildG7ArabicSem1Catalog,
} from './curriculumG7ArabicSem1.ts';
import {
  G7_ARABIC_S2_BOOK_ID,
  buildG7ArabicSem2Catalog,
} from './curriculumG7ArabicSem2.ts';
import {
  G7_ENG_S1_BOOK_ID,
  buildG7EngSem1Catalog,
} from './curriculumG7EngSem1.ts';
import {
  G7_ENG_S2_BOOK_ID,
  buildG7EngSem2Catalog,
} from './curriculumG7EngSem2.ts';
import {
  G8_ARABIC_S1_BOOK_ID,
  buildG8ArabicSem1Catalog,
} from './curriculumG8ArabicSem1.ts';
import {
  G8_ARABIC_S2_BOOK_ID,
  buildG8ArabicSem2Catalog,
} from './curriculumG8ArabicSem2.ts';
import {
  G8_ISLAMIC_S1_BOOK_ID,
  buildG8IslamicSem1Catalog,
} from './curriculumG8IslamicSem1.ts';
import {
  G8_ISLAMIC_S2_BOOK_ID,
  buildG8IslamicSem2Catalog,
} from './curriculumG8IslamicSem2.ts';
import {
  G8_ENG_S1_BOOK_ID,
  buildG8EngSem1Catalog,
} from './curriculumG8EngSem1.ts';
import {
  G8_ENG_S2_BOOK_ID,
  buildG8EngSem2Catalog,
} from './curriculumG8EngSem2.ts';
import {
  G8_SCIENCE_S1_BOOK_ID,
  buildG8ScienceSem1Catalog,
} from './curriculumG8ScienceSem1.ts';
import {
  G8_SCIENCE_S2_BOOK_ID,
  buildG8ScienceSem2Catalog,
} from './curriculumG8ScienceSem2.ts';
import {
  G9_CIV_S1_BOOK_ID,
  buildG9CivSem1Catalog,
} from './curriculumG9CivSem1.ts';
import {
  G9_CIV_S2_BOOK_ID,
  buildG9CivSem2Catalog,
} from './curriculumG9CivSem2.ts';
import {
  CIV_S1_BOOK_ID,
  buildCivSem1Catalog,
} from './curriculumG10CivSem1.ts';
import {
  CIV_S2_BOOK_ID,
  buildCivSem2Catalog,
} from './curriculumG10CivSem2.ts';
import {
  G9_PE_S1_BOOK_ID,
  buildG9PeSem1Catalog,
} from './curriculumG9PeSem1.ts';
import {
  G9_PE_S2_BOOK_ID,
  buildG9PeSem2Catalog,
} from './curriculumG9PeSem2.ts';
import {
  CHEM_S1_BOOK_ID,
  buildChemSem1Catalog,
} from './curriculumG10ChemSem1.ts';
import {
  PHYS_S1_BOOK_ID,
  buildPhysSem1Catalog,
} from './curriculumG10PhysSem1.ts';
import { buildEngSem1Catalog } from './curriculumG10EnglishSem1.ts';
import { buildEngSem2Catalog } from './curriculumG10EnglishSem2.ts';
import {
  buildPhysSem2Catalog,
} from './curriculumG10PhysSem2.ts';
import {
  buildEarthSem1Catalog,
} from './curriculumG10EarthSem1.ts';
import {
  buildEarthSem2Catalog,
} from './curriculumG10EarthSem2.ts';
import { buildBioSem1Catalog } from './curriculumG10BioSem1.ts';
import { buildDigitalSem1Catalog } from './curriculumG10DigitalSem1.ts';
import { buildDigitalSem2Catalog } from './curriculumG10DigitalSem2.ts';
import { buildBioSem2Catalog } from './curriculumG10BioSem2.ts';
import {
  CHEM_S2_BOOK_ID,
  buildChemSem2Catalog,
} from './curriculumG10ChemSem2.ts';
import {
  FINLIT_S1_BOOK_ID,
  buildFinlitSem1Catalog,
} from './curriculumG10FinlitSem1.ts';
import {
  ARABIC_S1_BOOK_ID,
  buildArabicSem1Catalog,
} from './curriculumG10ArabicSem1.ts';
import {
  ARABIC_S2_BOOK_ID,
  buildArabicSem2Catalog,
} from './curriculumG10ArabicSem2.ts';
import {
  ISLAMIC_S1_BOOK_ID,
  buildIslamicSem1Catalog,
} from './curriculumG10IslamicSem1.ts';
import {
  ISLAMIC_S2_BOOK_ID,
  buildIslamicSem2Catalog,
} from './curriculumG10IslamicSem2.ts';
import {
  ENGLISH_COMMERCE_S1_KB_BOOK_ID,
  ENGLISH_AGRICULTURE_S1_KB_BOOK_ID,
  ENGLISH_HOSPITALITY_S1_KB_BOOK_ID,
  ENGLISH_INDUSTRY_S1_KB_BOOK_ID,
  buildEnglishCommerceKbCatalog,
  buildEnglishAgricultureKbCatalog,
  buildEnglishHospitalityKbCatalog,
  buildEnglishIndustryKbCatalog,
} from './curriculumG10EnglishVocational.ts';
import {
  G2_MATH_S1_BOOK_ID,
  buildG2MathSem1Catalog,
} from './curriculumG2MathSem1.ts';
import {
  G2_MATH_S2_BOOK_ID,
  buildG2MathSem2Catalog,
} from './curriculumG2MathSem2.ts';
import {
  G2_SCIENCE_S1_BOOK_ID,
  buildG2ScienceSem1Catalog,
} from './curriculumG2ScienceSem1.ts';
import {
  G2_SCIENCE_S2_BOOK_ID,
  buildG2ScienceSem2Catalog,
} from './curriculumG2ScienceSem2.ts';
import {
  G2_ISLAMIC_S1_BOOK_ID,
  buildG2IslamicSem1Catalog,
} from './curriculumG2IslamicSem1.ts';
import {
  G2_ISLAMIC_S2_BOOK_ID,
  buildG2IslamicSem2Catalog,
} from './curriculumG2IslamicSem2.ts';
import {
  G2_ENGLISH_S1_BOOK_ID,
  buildG2EnglishSem1Catalog,
} from './curriculumG2EnglishSem1.ts';
import {
  G2_ENGLISH_S2_BOOK_ID,
  buildG2EnglishSem2Catalog,
} from './curriculumG2EnglishSem2.ts';
import {
  G2_ARABIC_S1_BOOK_ID,
  buildG2ArabicSem1Catalog,
} from './curriculumG2ArabicSem1.ts';
import {
  G2_ARABIC_S2_BOOK_ID,
  buildG2ArabicSem2Catalog,
} from './curriculumG2ArabicSem2.ts';
import {
  G2_SOCIAL_S1_BOOK_ID,
  buildG2SocialSem1Catalog,
} from './curriculumG2SocialSem1.ts';
import {
  G2_SOCIAL_S2_BOOK_ID,
  buildG2SocialSem2Catalog,
} from './curriculumG2SocialSem2.ts';
import {
  G2_CREATIVE_ARTS_BOOK_ID,
  buildG2CreativeArtsCatalog,
} from './curriculumG2CreativeArts.ts';
import {
  G2_PE_S1_BOOK_ID,
  buildG2PhysicalEducationSem1Catalog,
} from './curriculumG2PhysicalEducationSem1.ts';
import {
  G5_PE_S1_BOOK_ID,
  buildG5PhysicalEducationSem1Catalog,
} from './curriculumG5PhysicalEducationSem1.ts';
import {
  G5_PE_S2_BOOK_ID,
  buildG5PhysicalEducationSem2Catalog,
} from './curriculumG5PhysicalEducationSem2.ts';
import {
  G10_PE_S1_BOOK_ID,
  buildG10PeSem1Catalog,
} from './curriculumG10PeSem1.ts';
import {
  G10_VOC_S1_BOOK_ID,
  buildG10VocSem1Catalog,
} from './curriculumG10VocationalSem1.ts';
import {
  G4_PE_S1_BOOK_ID,
  buildG4PhysicalEducationSem1Catalog,
} from './curriculumG4PhysicalEducationSem1.ts';
import {
  G8_PE_S1_BOOK_ID,
  buildG8PeSem1Catalog,
} from './curriculumG8PeSem1.ts';

export interface KBBook {
  id: string;
  gradeId: string;
  subjectId: string;
  titleAr: string;
  titleEn: string;
  semester: 1 | 2;
  source: string;
  /**
   * Set on a book that is an alternative track of its subject rather than the
   * subject's own book — Grade 10's four vocational-English coursebooks, which
   * share `subjectId: 'english'`, grade 10 and semester 1 with the main book.
   * A track's units are offered under their own labelled heading and are never
   * part of a «الفصل كاملًا» / «الكتاب كاملًا» scope or a term's auto-schedule
   * (`getMainUnitsForSubjectGrade`), which mean the subject's own book.
   */
  track?: { titleAr: string; titleEn: string };
}

export interface KBUnit {
  id: string;
  bookId: string;
  order: number;
  titleAr: string;
  titleEn: string;
  /** The unit's printed theme, when the book has one — see `NccdKbUnit.generalIdea`. */
  generalIdea?: string;
}

export interface KBLesson {
  id: string;
  unitId: string;
  order: number;
  titleAr: string;
  titleEn: string;
  summaryAr: string;
  summaryEn: string;
  keyConceptsAr: string[];
  keyConceptsEn: string[];
  keyTerms: Array<{ ar: string; en: string; definitionAr: string; definitionEn: string }>;
  /** Official curriculum outcomes (النتاجات). Empty when not available. */
  objectives: string[];
  /** Period count from the teacher guide, or null if unknown. */
  periods: number | null;
  /**
   * The book's self-assessment statements for this lesson / its unit, where
   * the book prints those instead of an outcomes list. Never merged into
   * `objectives`, which the prompt labels as official outcomes.
   */
  selfAssessmentAr?: string[];
  unitSelfAssessmentAr?: string[];
  examplesAr?: string[];
  examplesEn?: string[];
  rulesAr?: string[];
  rulesEn?: string[];
}

/** Legacy hardcoded lessons may omit objectives/periods — normalized on export. */
type HardcodedKBLesson = Omit<KBLesson, 'objectives' | 'periods'> & {
  objectives?: string[];
  periods?: number | null;
};

// ─────────────────────────────────────────────────────
// BOOKS
// ─────────────────────────────────────────────────────
export const KB_BOOKS: KBBook[] = [
  {
    id: 'kb-eng-10-s1',
    gradeId: 'grade-10',
    subjectId: 'english',
    titleAr: 'اللغة الإنجليزية – الصف العاشر – الفصل الأول',
    titleEn: 'English – Grade 10 – Semester 1',
    semester: 1,
    source: 'كتاب الطالب لمادة اللغة الإنجليزية الصف العاشر الفصل الأول.pdf',
  },
  {
    id: 'kb-eng-10-s2',
    gradeId: 'grade-10',
    subjectId: 'english',
    titleAr: 'اللغة الإنجليزية – الصف العاشر – الفصل الثاني',
    titleEn: 'English – Grade 10 – Semester 2',
    semester: 2,
    source: 'كتاب الطالب لمادة اللغة الإنجليزية الصف العاشر الفصل الثاني.pdf (نسخة قيد الإعداد والتجهيز)',
  },
  {
    id: 'kb-phys-10-s1',
    gradeId: 'grade-10',
    subjectId: 'physics',
    titleAr: 'الفيزياء – الصف العاشر – الفصل الأول',
    titleEn: 'Physics – Grade 10 – Semester 1',
    semester: 1,
    source: 'كتاب الطالب لمادة الفيزياء للصف العاشر الفصل الأول.pdf',
  },
  {
    id: 'kb-phys-10-s2',
    gradeId: 'grade-10',
    subjectId: 'physics',
    titleAr: 'الفيزياء – الصف العاشر – الفصل الثاني',
    titleEn: 'Physics – Grade 10 – Semester 2',
    semester: 2,
    source: 'كتاب الطالب لمادة الفيزياء للصف العاشر الفصل الثاني.pdf',
  },
  {
    id: 'kb-earth-10-s1',
    gradeId: 'grade-10',
    subjectId: 'earth-science',
    titleAr: 'علوم الأرض والبيئة – الصف العاشر – الفصل الأول',
    titleEn: 'Earth and Environmental Science – Grade 10 – Semester 1',
    semester: 1,
    source: 'كتاب الطالب لمادة علوم الأرض والبيئة الصف العاشر الفصل الأول.pdf',
  },
  {
    id: 'kb-earth-10-s2',
    gradeId: 'grade-10',
    subjectId: 'earth-science',
    titleAr: 'علوم الأرض والبيئة – الصف العاشر – الفصل الثاني',
    titleEn: 'Earth and Environmental Science – Grade 10 – Semester 2',
    semester: 2,
    source: 'كتاب الطالب لمادة علوم الأرض والبيئة الصف العاشر الفصل الثاني.pdf',
  },
  {
    id: 'kb-bio-10-s1',
    gradeId: 'grade-10',
    subjectId: 'biology',
    titleAr: 'العلوم الحياتية – الصف العاشر – الفصل الأول',
    titleEn: 'Biology – Grade 10 – Semester 1',
    semester: 1,
    source: 'كتاب الطالب لمادة العلوم الحياتية للصف العاشر الفصل الأول.pdf',
  },
  {
    id: 'kb-digital-10-s1',
    gradeId: 'grade-10',
    subjectId: 'digital-literacy',
    titleAr: 'المهارات الرقمية – الصف العاشر – الفصل الأول',
    titleEn: 'Digital Skills – Grade 10 – Semester 1',
    semester: 1,
    source: 'كتاب الطالب لمادة المهارات الرقمية الصف العاشر الفصل الأول.pdf',
  },
  {
    id: 'kb-digital-10-s2',
    gradeId: 'grade-10',
    subjectId: 'digital-literacy',
    titleAr: 'المهارات الرقمية – الصف العاشر – الفصل الثاني',
    titleEn: 'Digital Skills – Grade 10 – Semester 2',
    semester: 2,
    source: 'كتاب الطالب لمادة المهارات الرقمية الصف العاشر الفصل الثاني.pdf',
  },
  {
    id: 'kb-bio-10-s2',
    gradeId: 'grade-10',
    subjectId: 'biology',
    titleAr: 'العلوم الحياتية – الصف العاشر – الفصل الثاني',
    titleEn: 'Biology – Grade 10 – Semester 2',
    semester: 2,
    source: 'كتاب الطالب لمادة العلوم الحياتية للصف العاشر الفصل الثاني.pdf',
  },
  {
    id: 'kb-chem-10-s1',
    gradeId: 'grade-10',
    subjectId: 'chemistry',
    titleAr: 'الكيمياء – الصف العاشر – الفصل الأول',
    titleEn: 'Chemistry – Grade 10 – Semester 1',
    semester: 1,
    source: 'كتاب الطالب لمادة الكيمياء الصف العاشر الفصل الأول.pdf',
  },
  {
    id: 'kb-chem-10-s2',
    gradeId: 'grade-10',
    subjectId: 'chemistry',
    titleAr: 'الكيمياء – الصف العاشر – الفصل الثاني',
    titleEn: 'Chemistry – Grade 10 – Semester 2',
    semester: 2,
    source: 'كتاب الطالب لمادة الكيمياء الصف العاشر الفصل الثاني.pdf',
  },
  {
    id: FINLIT_S1_BOOK_ID,
    gradeId: 'grade-10',
    subjectId: 'financial-literacy',
    titleAr: 'الثقافة المالية – الصف العاشر – الفصل الأول',
    titleEn: 'Financial Literacy – Grade 10 – Semester 1',
    semester: 1,
    source: 'knowledge-base/grade-10-finlit/الثقافة المالية 10 ف1.pdf',
  },
  {
    id: ARABIC_S1_BOOK_ID,
    gradeId: 'grade-10',
    subjectId: 'arabic',
    titleAr: 'اللغة العربية (العربية لغتي) – الصف العاشر – الفصل الأول',
    titleEn: 'Arabic – Grade 10 – Semester 1',
    semester: 1,
    source: 'knowledge-base/grade-10-arabic/support-pdfs/كتاب الطالب لمادة العربية لغتي للصف العاشر الفصل الأول.pdf',
  },
  {
    id: ARABIC_S2_BOOK_ID,
    gradeId: 'grade-10',
    subjectId: 'arabic',
    titleAr: 'اللغة العربية (العربية لغتي) – الصف العاشر – الفصل الثاني',
    titleEn: 'Arabic – Grade 10 – Semester 2',
    semester: 2,
    source: 'knowledge-base/grade-10-arabic/support-pdfs/كتاب الطالب لمادة اللغة العربية للصف العاشر الفصل الثاني.pdf',
  },
  {
    id: ISLAMIC_S1_BOOK_ID,
    gradeId: 'grade-10',
    subjectId: 'islamic',
    titleAr: 'التربية الإسلامية – الصف العاشر – الفصل الأول',
    titleEn: 'Islamic Education – Grade 10 – Semester 1',
    semester: 1,
    source: 'دليل المعلم لمادة التربية الإسلامية الصف العاشر الفصل الأول.pdf',
  },
  {
    id: ISLAMIC_S2_BOOK_ID,
    gradeId: 'grade-10',
    subjectId: 'islamic',
    titleAr: 'التربية الإسلامية – الصف العاشر – الفصل الثاني',
    titleEn: 'Islamic Education – Grade 10 – Semester 2',
    semester: 2,
    source: 'دليل المعلم لمادة التربية الإسلامية الصف العاشر الفصل الثاني.pdf',
  },
  {
    id: ENGLISH_COMMERCE_S1_KB_BOOK_ID,
    gradeId: 'grade-10',
    subjectId: 'english',
    titleAr: 'اللغة الإنجليزية – القطاع التجاري – الصف العاشر – الفصل الأول',
    titleEn: 'English – Commerce Track – Grade 10 – Semester 1',
    semester: 1,
    source: "Techer's book commerce english 2.pdf (Vocational English, Level 2)",
    track: { titleAr: 'القطاع التجاري', titleEn: 'Commerce track' },
  },
  {
    id: ENGLISH_AGRICULTURE_S1_KB_BOOK_ID,
    gradeId: 'grade-10',
    subjectId: 'english',
    titleAr: 'اللغة الإنجليزية – القطاع الزراعي – الصف العاشر – الفصل الأول',
    titleEn: 'English – Agriculture Track – Grade 10 – Semester 1',
    semester: 1,
    source: "Techer's book agriculture english 2.pdf (Vocational English, Level 2)",
    track: { titleAr: 'القطاع الزراعي', titleEn: 'Agriculture track' },
  },
  {
    id: ENGLISH_HOSPITALITY_S1_KB_BOOK_ID,
    gradeId: 'grade-10',
    subjectId: 'english',
    titleAr: 'اللغة الإنجليزية – قطاع الضيافة والسياحة – الصف العاشر – الفصل الأول',
    titleEn: 'English – Hospitality and Tourism Track – Grade 10 – Semester 1',
    semester: 1,
    source: "Techer's book hospitality english 2.pdf (Vocational English, Level 2)",
    track: { titleAr: 'قطاع الضيافة والسياحة', titleEn: 'Hospitality and Tourism track' },
  },
  {
    id: ENGLISH_INDUSTRY_S1_KB_BOOK_ID,
    gradeId: 'grade-10',
    subjectId: 'english',
    titleAr: 'اللغة الإنجليزية – القطاع الصناعي والتقني – الصف العاشر – الفصل الأول',
    titleEn: 'English – Industrial/Technical Track – Grade 10 – Semester 1',
    semester: 1,
    source: "Techer's book technical english.pdf (Technical English, Level 1)",
    track: { titleAr: 'القطاع الصناعي والتقني', titleEn: 'Industrial/Technical track' },
  },
  {
    id: 'kb-math-10-s1',
    gradeId: 'grade-10',
    subjectId: 'mathematics',
    titleAr: 'الرياضيات – الصف العاشر – الفصل الأول',
    titleEn: 'Mathematics – Grade 10 – Semester 1',
    semester: 1,
    source: '10th_grade,_math,_1st_semester_1785071530816.pdf',
  },
  {
    id: 'kb-math-10-s2',
    gradeId: 'grade-10',
    subjectId: 'mathematics',
    titleAr: 'الرياضيات – الصف العاشر – الفصل الثاني',
    titleEn: 'Mathematics – Grade 10 – Semester 2',
    semester: 2,
    source: '10th_grade,_math,_2nd_semester_1785147978008.pdf',
  },
  {
    id: G9_MATH_S1_KB_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'mathematics',
    titleAr: 'الرياضيات – الصف التاسع – الفصل الأول',
    titleEn: 'Mathematics – Grade 9 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g9_math_sem1.json (NCCD)',
  },
  {
    id: G9_MATH_S2_KB_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'mathematics',
    titleAr: 'الرياضيات – الصف التاسع – الفصل الثاني',
    titleEn: 'Mathematics – Grade 9 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g9_math_sem2.json (NCCD)',
  },
  {
    id: G9_CHEM_S1_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'chemistry',
    titleAr: 'الكيمياء – الصف التاسع – الفصل الأول',
    titleEn: 'Chemistry – Grade 9 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g9_chem_sem1.json (NCCD)',
  },
  {
    id: G9_CHEM_S2_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'chemistry',
    titleAr: 'الكيمياء – الصف التاسع – الفصل الثاني',
    titleEn: 'Chemistry – Grade 9 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g9_chem_sem2.json (NCCD)',
  },
  {
    id: G9_PHYS_S1_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'physics',
    titleAr: 'الفيزياء – الصف التاسع – الفصل الأول',
    titleEn: 'Physics – Grade 9 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g9_phys_sem1.json (NCCD)',
  },
  {
    id: G9_PHYS_S2_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'physics',
    titleAr: 'الفيزياء – الصف التاسع – الفصل الثاني',
    titleEn: 'Physics – Grade 9 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g9_phys_sem2.json (NCCD)',
  },
  {
    id: G9_BIOLOGY_S1_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'biology',
    titleAr: 'العلوم الحياتية – الصف التاسع – الفصل الأول',
    titleEn: 'Biology – Grade 9 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g9_biology_sem1.json (NCCD)',
  },
  {
    id: G9_BIOLOGY_S2_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'biology',
    titleAr: 'العلوم الحياتية – الصف التاسع – الفصل الثاني',
    titleEn: 'Biology – Grade 9 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g9_biology_sem2.json (NCCD)',
  },
  {
    id: G9_EARTHSCIENCE_S1_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'earth-science',
    titleAr: 'علوم الأرض والبيئة – الصف التاسع – الفصل الأول',
    titleEn: 'Earth Science – Grade 9 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g9_earth_science_sem1.json (NCCD)',
  },
  {
    id: G9_EARTHSCIENCE_S2_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'earth-science',
    titleAr: 'علوم الأرض والبيئة – الصف التاسع – الفصل الثاني',
    titleEn: 'Earth Science – Grade 9 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g9_earth_science_sem2.json (NCCD)',
  },
  {
    id: G9_DIGITAL_S1_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'digital-literacy',
    titleAr: 'المهارات الرقمية – الصف التاسع – الفصل الأول',
    titleEn: 'Digital Skills – Grade 9 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g9_digital_sem1.json (NCCD)',
  },
  {
    id: G9_DIGITAL_S2_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'digital-literacy',
    titleAr: 'المهارات الرقمية – الصف التاسع – الفصل الثاني',
    titleEn: 'Digital Skills – Grade 9 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g9_digital_sem2.json (NCCD)',
  },
  {
    id: G9_ENG_S1_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'english',
    titleAr: 'اللغة الإنجليزية – الصف التاسع – الفصل الأول',
    titleEn: 'English – Grade 9 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g9_eng_sem1.json (NCCD)',
  },
  {
    id: G9_ENG_S2_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'english',
    titleAr: 'اللغة الإنجليزية – الصف التاسع – الفصل الثاني',
    titleEn: 'English – Grade 9 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g9_eng_sem2.json (NCCD)',
  },
  {
    id: G9_ARABIC_S1_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'arabic',
    titleAr: 'اللغة العربية – الصف التاسع – الفصل الأول',
    titleEn: 'Arabic – Grade 9 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g9_arabic_sem1.json (NCCD)',
  },
  {
    id: G9_ARABIC_S2_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'arabic',
    titleAr: 'اللغة العربية – الصف التاسع – الفصل الثاني',
    titleEn: 'Arabic – Grade 9 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g9_arabic_sem2.json (NCCD)',
  },
  {
    id: G9_ISLAMIC_S1_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'islamic',
    titleAr: 'التربية الإسلامية – الصف التاسع – الفصل الأول',
    titleEn: 'Islamic Education – Grade 9 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g9_islamic_sem1.json (NCCD)',
  },
  {
    id: G9_ISLAMIC_S2_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'islamic',
    titleAr: 'التربية الإسلامية – الصف التاسع – الفصل الثاني',
    titleEn: 'Islamic Education – Grade 9 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g9_islamic_sem2.json (NCCD)',
  },
  {
    id: G9_FINLIT_S1_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'financial-literacy',
    titleAr: 'الثقافة المالية – الصف التاسع – الفصل الأول',
    titleEn: 'Financial Literacy – Grade 9 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g9_financial_literacy_sem1.json (NCCD)',
  },
  {
    id: G9_FINLIT_S2_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'financial-literacy',
    titleAr: 'الثقافة المالية – الصف التاسع – الفصل الثاني',
    titleEn: 'Financial Literacy – Grade 9 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g9_financial_literacy_sem2.json (NCCD)',
  },
  {
    id: G9_GEO_S1_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'geography',
    titleAr: 'الجغرافيا – الصف التاسع – الفصل الأول',
    titleEn: 'Geography – Grade 9 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g9_geography_sem1.json (NCCD)',
  },
  {
    id: G9_GEO_S2_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'geography',
    titleAr: 'الجغرافيا – الصف التاسع – الفصل الثاني',
    titleEn: 'Geography – Grade 9 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g9_geography_sem2.json (NCCD)',
  },
  {
    id: GEO_S1_BOOK_ID,
    gradeId: 'grade-10',
    subjectId: 'geography',
    titleAr: 'الجغرافيا – الصف العاشر – الفصل الأول',
    titleEn: 'Geography – Grade 10 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g10_geography_sem1.json (NCCD)',
  },
  {
    id: GEO_S2_BOOK_ID,
    gradeId: 'grade-10',
    subjectId: 'geography',
    titleAr: 'الجغرافيا – الصف العاشر – الفصل الثاني',
    titleEn: 'Geography – Grade 10 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g10_geography_sem2.json (NCCD)',
  },
  {
    id: G9_HIST_S1_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'history',
    titleAr: 'التاريخ – الصف التاسع – الفصل الأول',
    titleEn: 'History – Grade 9 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g9_history_sem1.json (NCCD)',
  },
  {
    id: G9_HIST_S2_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'history',
    titleAr: 'التاريخ – الصف التاسع – الفصل الثاني',
    titleEn: 'History – Grade 9 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g9_history_sem2.json (NCCD)',
  },
  {
    id: HIST_S1_BOOK_ID,
    gradeId: 'grade-10',
    subjectId: 'history',
    titleAr: 'التاريخ – الصف العاشر – الفصل الأول',
    titleEn: 'History – Grade 10 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g10_history_sem1.json (NCCD)',
  },
  {
    id: HIST_S2_BOOK_ID,
    gradeId: 'grade-10',
    subjectId: 'history',
    titleAr: 'التاريخ – الصف العاشر – الفصل الثاني',
    titleEn: 'History – Grade 10 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g10_history_sem2.json (NCCD)',
  },
  {
    id: G8_FINLIT_S1_BOOK_ID,
    gradeId: 'grade-8',
    subjectId: 'financial-literacy',
    titleAr: 'الثقافة المالية – الصف الثامن – الفصل الأول',
    titleEn: 'Financial Literacy – Grade 8 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g8_financial_literacy_sem1.json (NCCD)',
  },
  {
    id: G8_DIGITAL_S1_BOOK_ID,
    gradeId: 'grade-8',
    subjectId: 'digital-literacy',
    titleAr: 'المهارات الرقمية – الصف الثامن – الفصل الأول',
    titleEn: 'Digital Skills – Grade 8 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g8_digital_sem1.json (NCCD)',
  },
  {
    id: G8_DIGITAL_S2_BOOK_ID,
    gradeId: 'grade-8',
    subjectId: 'digital-literacy',
    titleAr: 'المهارات الرقمية – الصف الثامن – الفصل الثاني',
    titleEn: 'Digital Skills – Grade 8 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g8_digital_sem2.json (NCCD)',
  },
  {
    id: G8_CREATIVE_ARTS_BOOK_ID,
    gradeId: 'grade-8',
    subjectId: 'creative-arts',
    titleAr: 'التربية الفنّيّة والموسيقيّة والمسرحيّة – الصف الثامن',
    titleEn: 'Art, Music and Drama Education – Grade 8',
    // Not actually Semester 1 — this book has no semester split at all.
    // `semester` is required on KBBook, so 1 is used as the same technical
    // placeholder the id-namespacing scope uses (see g8CreativeArts.ts).
    semester: 1,
    source: 'iqra_curriculum_g8_creative_arts.json (NCCD)',
  },
  {
    id: G10_CREATIVE_ARTS_BOOK_ID,
    gradeId: 'grade-10',
    subjectId: 'creative-arts',
    titleAr: 'التربية الفنّيّة والموسيقيّة والمسرحيّة – الصف العاشر',
    titleEn: 'Art, Music and Drama Education – Grade 10',
    // Not actually Semester 1 — this book has no semester split at all.
    // `semester` is required on KBBook, so 1 is used as the same technical
    // placeholder the id-namespacing scope uses (see g10CreativeArts.ts).
    semester: 1,
    source: 'iqra_curriculum_g10_creative_arts.json (NCCD)',
  },
  {
    id: G8_VOC_S1_BOOK_ID,
    gradeId: 'grade-8',
    subjectId: 'vocational-education',
    titleAr: 'التربية المهنية – الصف الثامن – الفصل الأول',
    titleEn: 'Vocational Education – Grade 8 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g8_vocational_sem1.json (NCCD)',
  },
  {
    id: G8_VOC_S2_BOOK_ID,
    gradeId: 'grade-8',
    subjectId: 'vocational-education',
    titleAr: 'التربية المهنية – الصف الثامن – الفصل الثاني',
    titleEn: 'Vocational Education – Grade 8 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g8_vocational_sem2.json (NCCD)',
  },
  {
    id: G9_VOC_S1_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'vocational-education',
    titleAr: 'التربية المهنية – الصف التاسع – الفصل الأول',
    titleEn: 'Vocational Education – Grade 9 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g9_vocational_sem1.json (NCCD)',
  },
  {
    id: G9_VOC_S2_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'vocational-education',
    titleAr: 'التربية المهنية – الصف التاسع – الفصل الثاني',
    titleEn: 'Vocational Education – Grade 9 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g9_vocational_sem2.json (NCCD)',
  },
  {
    id: G8_SOCIAL_S1_BOOK_ID,
    gradeId: 'grade-8',
    subjectId: 'social',
    titleAr: 'الدراسات الاجتماعية – الصف الثامن – الفصل الأول',
    titleEn: 'Social Studies – Grade 8 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g8_social_sem1.json (NCCD)',
  },
  {
    id: G8_SOCIAL_S2_BOOK_ID,
    gradeId: 'grade-8',
    subjectId: 'social',
    titleAr: 'الدراسات الاجتماعية – الصف الثامن – الفصل الثاني',
    titleEn: 'Social Studies – Grade 8 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g8_social_sem2.json (NCCD)',
  },
  {
    id: G8_MATH_S2_KB_BOOK_ID,
    gradeId: 'grade-8',
    subjectId: 'mathematics',
    titleAr: 'الرياضيات – الصف الثامن – الفصل الثاني',
    titleEn: 'Mathematics – Grade 8 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g8_math_sem2.json (NCCD)',
  },
  {
    id: G8_MATH_S1_KB_BOOK_ID,
    gradeId: 'grade-8',
    subjectId: 'mathematics',
    titleAr: 'الرياضيات – الصف الثامن – الفصل الأول',
    titleEn: 'Mathematics – Grade 8 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g8_math_sem1.json (NCCD)',
  },
  {
    id: G7_MATH_S2_KB_BOOK_ID,
    gradeId: 'grade-7',
    subjectId: 'mathematics',
    titleAr: 'الرياضيات – الصف السابع – الفصل الثاني',
    titleEn: 'Mathematics – Grade 7 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g7_math_sem2.json (NCCD)',
  },
  {
    id: G7_MATH_S1_KB_BOOK_ID,
    gradeId: 'grade-7',
    subjectId: 'mathematics',
    titleAr: 'الرياضيات – الصف السابع – الفصل الأول',
    titleEn: 'Mathematics – Grade 7 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g7_math_sem1.json (NCCD)',
  },
  {
    id: G7_ISLAMIC_S1_BOOK_ID,
    gradeId: 'grade-7',
    subjectId: 'islamic',
    titleAr: 'التربية الإسلامية – الصف السابع – الفصل الأول',
    titleEn: 'Islamic Education – Grade 7 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g7_islamic_sem1.json (NCCD)',
  },
  {
    id: G7_ISLAMIC_S2_BOOK_ID,
    gradeId: 'grade-7',
    subjectId: 'islamic',
    titleAr: 'التربية الإسلامية – الصف السابع – الفصل الثاني',
    titleEn: 'Islamic Education – Grade 7 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g7_islamic_sem2.json (NCCD)',
  },
  {
    id: G5_MATH_S1_BOOK_ID,
    gradeId: 'grade-5',
    subjectId: 'mathematics',
    titleAr: 'الرياضيات – الصف الخامس – الفصل الأول',
    titleEn: 'Mathematics – Grade 5 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g5_math_sem1.json (NCCD)',
  },
  {
    id: G5_MATH_S2_BOOK_ID,
    gradeId: 'grade-5',
    subjectId: 'mathematics',
    titleAr: 'الرياضيات – الصف الخامس – الفصل الثاني',
    titleEn: 'Mathematics – Grade 5 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g5_math_sem2.json (NCCD)',
  },
  {
    id: G5_SCIENCE_S1_BOOK_ID,
    gradeId: 'grade-5',
    subjectId: 'science',
    titleAr: 'العلوم – الصف الخامس – الفصل الأول',
    titleEn: 'Science – Grade 5 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g5_science_sem1.json (NCCD)',
  },
  {
    id: G5_SCIENCE_S2_BOOK_ID,
    gradeId: 'grade-5',
    subjectId: 'science',
    titleAr: 'العلوم – الصف الخامس – الفصل الثاني',
    titleEn: 'Science – Grade 5 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g5_science_sem2.json (NCCD)',
  },
  {
    id: G5_ISLAMIC_S1_BOOK_ID,
    gradeId: 'grade-5',
    subjectId: 'islamic',
    titleAr: 'التربية الإسلامية – الصف الخامس – الفصل الأول',
    titleEn: 'Islamic Education – Grade 5 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g5_islamic_sem1.json (NCCD)',
  },
  {
    id: G5_ISLAMIC_S2_BOOK_ID,
    gradeId: 'grade-5',
    subjectId: 'islamic',
    titleAr: 'التربية الإسلامية – الصف الخامس – الفصل الثاني',
    titleEn: 'Islamic Education – Grade 5 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g5_islamic_sem2.json (NCCD)',
  },
  {
    id: G5_ENGLISH_S1_BOOK_ID,
    gradeId: 'grade-5',
    subjectId: 'english',
    titleAr: 'اللغة الإنجليزية – الصف الخامس – الفصل الأول',
    titleEn: 'English – Grade 5 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g5_english_sem1.json (NCCD)',
  },
  {
    id: G5_ENGLISH_S2_BOOK_ID,
    gradeId: 'grade-5',
    subjectId: 'english',
    titleAr: 'اللغة الإنجليزية – الصف الخامس – الفصل الثاني',
    titleEn: 'English – Grade 5 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g5_english_sem2.json (NCCD)',
  },
  {
    id: G5_ARABIC_S1_BOOK_ID,
    gradeId: 'grade-5',
    subjectId: 'arabic',
    titleAr: 'اللغة العربية – الصف الخامس – الفصل الأول',
    titleEn: 'Arabic – Grade 5 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g5_arabic_sem1.json (NCCD)',
  },
  {
    id: G5_ARABIC_S2_BOOK_ID,
    gradeId: 'grade-5',
    subjectId: 'arabic',
    titleAr: 'اللغة العربية – الصف الخامس – الفصل الثاني',
    titleEn: 'Arabic – Grade 5 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g5_arabic_sem2.json (NCCD)',
  },
  {
    id: G5_SOCIAL_S1_BOOK_ID,
    gradeId: 'grade-5',
    subjectId: 'social',
    titleAr: 'الدراسات الاجتماعية – الصف الخامس – الفصل الأول',
    titleEn: 'Social Studies – Grade 5 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g5_social_sem1.json (NCCD)',
  },
  {
    id: G5_SOCIAL_S2_BOOK_ID,
    gradeId: 'grade-5',
    subjectId: 'social',
    titleAr: 'الدراسات الاجتماعية – الصف الخامس – الفصل الثاني',
    titleEn: 'Social Studies – Grade 5 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g5_social_sem2.json (NCCD)',
  },
  {
    id: G5_DIGITAL_S1_BOOK_ID,
    gradeId: 'grade-5',
    subjectId: 'digital-literacy',
    titleAr: 'المهارات الرقمية – الصف الخامس – الفصل الأول',
    titleEn: 'Digital Skills – Grade 5 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g5_digital_sem1.json (NCCD)',
  },
  {
    id: G5_PE_S1_BOOK_ID,
    gradeId: 'grade-5',
    subjectId: 'physical-education',
    titleAr: 'التربية الرياضية – الصف الخامس – الفصل الأول',
    titleEn: 'Physical Education – Grade 5 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g5_physical_education_sem1.json (NCCD)',
  },
  {
    id: G5_PE_S2_BOOK_ID,
    gradeId: 'grade-5',
    subjectId: 'physical-education',
    titleAr: 'التربية الرياضية – الصف الخامس – الفصل الثاني',
    titleEn: 'Physical Education – Grade 5 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g5_physical_education_sem2.json (NCCD)',
  },
  {
    id: G10_PE_S1_BOOK_ID,
    gradeId: 'grade-10',
    subjectId: 'physical-education',
    titleAr: 'التربية الرياضية – الصف العاشر – الفصل الأول',
    titleEn: 'Physical Education – Grade 10 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g10_physical_education_sem1.json (NCCD)',
  },
  {
    id: G10_VOC_S1_BOOK_ID,
    gradeId: 'grade-10',
    subjectId: 'vocational-education',
    titleAr: 'التربية المهنية – الصف العاشر – الفصل الأول',
    titleEn: 'Vocational Education – Grade 10 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g10_vocational_sem1.json (Ministry of Education, 2016 edition)',
  },
  {
    id: G4_PE_S1_BOOK_ID,
    gradeId: 'grade-4',
    subjectId: 'physical-education',
    titleAr: 'التربية الرياضية – الصف الرابع – الفصل الأول',
    titleEn: 'Physical Education – Grade 4 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g4_physical_education_sem1.json (NCCD)',
  },
  {
    id: G8_PE_S1_BOOK_ID,
    gradeId: 'grade-8',
    subjectId: 'physical-education',
    titleAr: 'التربية الرياضية – الصف الثامن – الفصل الأول',
    titleEn: 'Physical Education – Grade 8 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g8_physical_education_sem1.json (NCCD online flipbook, read on screen)',
  },
  {
    id: G5_CREATIVE_ARTS_BOOK_ID,
    gradeId: 'grade-5',
    subjectId: 'creative-arts',
    titleAr: 'التربية الفنّيّة والموسيقيّة والمسرحيّة – الصف الخامس',
    titleEn: 'Art, Music and Drama Education – Grade 5',
    // Not actually Semester 1 — this book has no semester split at all.
    // `semester` is required on KBBook, so 1 is used as the same technical
    // placeholder the id-namespacing scope uses (see g5CreativeArts.ts).
    semester: 1,
    source: 'iqra_curriculum_g5_creative_arts.json (NCCD)',
  },
  {
    id: G9_CREATIVE_ARTS_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'creative-arts',
    titleAr: 'التربية الفنّيّة والموسيقيّة والمسرحيّة – الصف التاسع',
    titleEn: 'Art, Music and Drama Education – Grade 9',
    // Not a Semester 1 book in print — it has no semester split. `semester` is
    // required on KBBook, so 1 is the same technical placeholder the
    // id-namespacing scope uses (see g9CreativeArts.ts).
    semester: 1,
    source: 'iqra_curriculum_g9_creative_arts.json (NCCD)',
  },
  {
    id: G5_VOC_S1_BOOK_ID,
    gradeId: 'grade-5',
    subjectId: 'vocational-education',
    titleAr: 'التربية المهنية – الصف الخامس – الفصل الأول',
    titleEn: 'Vocational Education – Grade 5 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g5_vocational_sem1.json (NCCD)',
  },
  {
    id: G5_VOC_S2_BOOK_ID,
    gradeId: 'grade-5',
    subjectId: 'vocational-education',
    titleAr: 'التربية المهنية – الصف الخامس – الفصل الثاني',
    titleEn: 'Vocational Education – Grade 5 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g5_vocational_sem2.json (NCCD)',
  },
  {
    id: G4_MATH_S1_BOOK_ID,
    gradeId: 'grade-4',
    subjectId: 'mathematics',
    titleAr: 'الرياضيات – الصف الرابع – الفصل الأول',
    titleEn: 'Mathematics – Grade 4 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g4_math_sem1.json (NCCD)',
  },
  {
    id: G4_MATH_S2_BOOK_ID,
    gradeId: 'grade-4',
    subjectId: 'mathematics',
    titleAr: 'الرياضيات – الصف الرابع – الفصل الثاني',
    titleEn: 'Mathematics – Grade 4 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g4_math_sem2.json (NCCD)',
  },
  {
    id: G4_SCIENCE_S1_BOOK_ID,
    gradeId: 'grade-4',
    subjectId: 'science',
    titleAr: 'العلوم – الصف الرابع – الفصل الأول',
    titleEn: 'Science – Grade 4 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g4_science_sem1.json (NCCD)',
  },
  {
    id: G4_SCIENCE_S2_BOOK_ID,
    gradeId: 'grade-4',
    subjectId: 'science',
    titleAr: 'العلوم – الصف الرابع – الفصل الثاني',
    titleEn: 'Science – Grade 4 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g4_science_sem2.json (NCCD)',
  },
  {
    id: G4_DIGITAL_S1_BOOK_ID,
    gradeId: 'grade-4',
    subjectId: 'digital-literacy',
    titleAr: 'المهارات الرقمية – الصف الرابع – الفصل الأول',
    titleEn: 'Digital Skills – Grade 4 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g4_digital_sem1.json (NCCD)',
  },
  {
    id: G4_DIGITAL_S2_BOOK_ID,
    gradeId: 'grade-4',
    subjectId: 'digital-literacy',
    titleAr: 'المهارات الرقمية – الصف الرابع – الفصل الثاني',
    titleEn: 'Digital Skills – Grade 4 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g4_digital_sem2.json (NCCD)',
  },
  {
    id: G4_ISLAMIC_S1_BOOK_ID,
    gradeId: 'grade-4',
    subjectId: 'islamic',
    titleAr: 'التربية الإسلامية – الصف الرابع – الفصل الأول',
    titleEn: 'Islamic Education – Grade 4 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g4_islamic_sem1.json (NCCD)',
  },
  {
    id: G4_ISLAMIC_S2_BOOK_ID,
    gradeId: 'grade-4',
    subjectId: 'islamic',
    titleAr: 'التربية الإسلامية – الصف الرابع – الفصل الثاني',
    titleEn: 'Islamic Education – Grade 4 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g4_islamic_sem2.json (NCCD)',
  },
  {
    id: G4_SOCIAL_S1_BOOK_ID,
    gradeId: 'grade-4',
    subjectId: 'social',
    titleAr: 'الدراسات الاجتماعية – الصف الرابع – الفصل الأول',
    titleEn: 'Social Studies – Grade 4 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g4_social_sem1.json (NCCD)',
  },
  {
    id: G4_SOCIAL_S2_BOOK_ID,
    gradeId: 'grade-4',
    subjectId: 'social',
    titleAr: 'الدراسات الاجتماعية – الصف الرابع – الفصل الثاني',
    titleEn: 'Social Studies – Grade 4 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g4_social_sem2.json (NCCD)',
  },
  {
    id: G4_ARABIC_S1_BOOK_ID,
    gradeId: 'grade-4',
    subjectId: 'arabic',
    titleAr: 'اللغة العربية – الصف الرابع – الفصل الأول',
    titleEn: 'Arabic – Grade 4 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g4_arabic_sem1.json (NCCD)',
  },
  {
    id: G4_ARABIC_S2_BOOK_ID,
    gradeId: 'grade-4',
    subjectId: 'arabic',
    titleAr: 'اللغة العربية – الصف الرابع – الفصل الثاني',
    titleEn: 'Arabic – Grade 4 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g4_arabic_sem2.json (NCCD)',
  },
  {
    id: G4_ENGLISH_S1_BOOK_ID,
    gradeId: 'grade-4',
    subjectId: 'english',
    titleAr: 'اللغة الإنجليزية – الصف الرابع – الفصل الأول',
    titleEn: 'English – Grade 4 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g4_english_sem1.json (NCCD)',
  },
  {
    id: G4_ENGLISH_S2_BOOK_ID,
    gradeId: 'grade-4',
    subjectId: 'english',
    titleAr: 'اللغة الإنجليزية – الصف الرابع – الفصل الثاني',
    titleEn: 'English – Grade 4 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g4_english_sem2.json (NCCD)',
  },
  {
    id: G4_CREATIVE_ARTS_BOOK_ID,
    gradeId: 'grade-4',
    subjectId: 'creative-arts',
    titleAr: 'التربية الفنّيّة والموسيقيّة والمسرحيّة – الصف الرابع',
    titleEn: 'Art, Music and Drama Education – Grade 4',
    // Not actually Semester 1 — this book has no semester split at all.
    // `semester` is required on KBBook, so 1 is used as the same technical
    // placeholder the id-namespacing scope uses (see g4CreativeArts.ts).
    semester: 1,
    source: 'iqra_curriculum_g4_creative_arts.json (NCCD)',
  },
  {
    id: G4_VOC_S1_BOOK_ID,
    gradeId: 'grade-4',
    subjectId: 'vocational-education',
    titleAr: 'التربية المهنية – الصف الرابع – الفصل الأول',
    titleEn: 'Vocational Education – Grade 4 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g4_vocational_sem1.json (NCCD)',
  },
  {
    id: G4_VOC_S2_BOOK_ID,
    gradeId: 'grade-4',
    subjectId: 'vocational-education',
    titleAr: 'التربية المهنية – الصف الرابع – الفصل الثاني',
    titleEn: 'Vocational Education – Grade 4 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g4_vocational_sem2.json (NCCD)',
  },
  {
    id: G3_MATH_S1_BOOK_ID,
    gradeId: 'grade-3',
    subjectId: 'mathematics',
    titleAr: 'الرياضيات – الصف الثالث – الفصل الأول',
    titleEn: 'Mathematics – Grade 3 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g3_math_sem1.json (NCCD)',
  },
  {
    id: G3_MATH_S2_BOOK_ID,
    gradeId: 'grade-3',
    subjectId: 'mathematics',
    titleAr: 'الرياضيات – الصف الثالث – الفصل الثاني',
    titleEn: 'Mathematics – Grade 3 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g3_math_sem2.json (NCCD)',
  },
  {
    id: G3_SCIENCE_S1_BOOK_ID,
    gradeId: 'grade-3',
    subjectId: 'science',
    titleAr: 'العلوم – الصف الثالث – الفصل الأول',
    titleEn: 'Science – Grade 3 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g3_science_sem1.json (NCCD)',
  },
  {
    id: G3_SCIENCE_S2_BOOK_ID,
    gradeId: 'grade-3',
    subjectId: 'science',
    titleAr: 'العلوم – الصف الثالث – الفصل الثاني',
    titleEn: 'Science – Grade 3 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g3_science_sem2.json (NCCD)',
  },
  {
    id: G3_ISLAMIC_S1_BOOK_ID,
    gradeId: 'grade-3',
    subjectId: 'islamic',
    titleAr: 'التربية الإسلامية – الصف الثالث – الفصل الأول',
    titleEn: 'Islamic Education – Grade 3 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g3_islamic_sem1.json (NCCD)',
  },
  {
    id: G3_ISLAMIC_S2_BOOK_ID,
    gradeId: 'grade-3',
    subjectId: 'islamic',
    titleAr: 'التربية الإسلامية – الصف الثالث – الفصل الثاني',
    titleEn: 'Islamic Education – Grade 3 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g3_islamic_sem2.json (NCCD)',
  },
  {
    id: G3_ARABIC_S1_BOOK_ID,
    gradeId: 'grade-3',
    subjectId: 'arabic',
    titleAr: 'اللغة العربية – الصف الثالث – الفصل الأول',
    titleEn: 'Arabic – Grade 3 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g3_arabic_sem1.json (NCCD)',
  },
  {
    id: G3_ARABIC_S2_BOOK_ID,
    gradeId: 'grade-3',
    subjectId: 'arabic',
    titleAr: 'اللغة العربية – الصف الثالث – الفصل الثاني',
    titleEn: 'Arabic – Grade 3 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g3_arabic_sem2.json (NCCD)',
  },
  {
    id: G3_SOCIAL_S1_BOOK_ID,
    gradeId: 'grade-3',
    subjectId: 'social',
    titleAr: 'الدراسات الاجتماعية – الصف الثالث – الفصل الأول',
    titleEn: 'Social Studies – Grade 3 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g3_social_sem1.json (NCCD)',
  },
  {
    id: G3_SOCIAL_S2_BOOK_ID,
    gradeId: 'grade-3',
    subjectId: 'social',
    titleAr: 'الدراسات الاجتماعية – الصف الثالث – الفصل الثاني',
    titleEn: 'Social Studies – Grade 3 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g3_social_sem2.json (NCCD)',
  },
  {
    id: G3_ENGLISH_S1_BOOK_ID,
    gradeId: 'grade-3',
    subjectId: 'english',
    titleAr: 'اللغة الإنجليزية – الصف الثالث – الفصل الأول',
    titleEn: 'English – Grade 3 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g3_english_sem1.json (NCCD)',
  },
  {
    id: G3_ENGLISH_S2_BOOK_ID,
    gradeId: 'grade-3',
    subjectId: 'english',
    titleAr: 'اللغة الإنجليزية – الصف الثالث – الفصل الثاني',
    titleEn: 'English – Grade 3 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g3_english_sem2.json (NCCD)',
  },
  {
    id: G3_CREATIVE_ARTS_BOOK_ID,
    gradeId: 'grade-3',
    subjectId: 'creative-arts',
    titleAr: 'التربية الفنّيّة والموسيقيّة والمسرحيّة – الصف الثالث',
    titleEn: 'Art, Music and Drama Education – Grade 3',
    // Not actually Semester 1 — this book has no semester split at all.
    // `semester` is required on KBBook, so 1 is used as the same technical
    // placeholder the id-namespacing scope uses (see g3CreativeArts.ts).
    semester: 1,
    source: 'iqra_curriculum_g3_creative_arts.json (NCCD)',
  },
  {
    id: G3_PE_S1_BOOK_ID,
    gradeId: 'grade-3',
    subjectId: 'physical-education',
    titleAr: 'التربية الرياضية – الصف الثالث – الفصل الأول',
    titleEn: 'Physical Education – Grade 3 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g3_physical_education_sem1.json (NCCD)',
  },
  {
    id: G3_PE_S2_BOOK_ID,
    gradeId: 'grade-3',
    subjectId: 'physical-education',
    titleAr: 'التربية الرياضية – الصف الثالث – الفصل الثاني',
    titleEn: 'Physical Education – Grade 3 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g3_physical_education_sem2.json (NCCD)',
  },
  {
    id: G1_MATH_S1_BOOK_ID,
    gradeId: 'grade-1',
    subjectId: 'mathematics',
    titleAr: 'الرياضيات – الصف الأول – الفصل الأول',
    titleEn: 'Mathematics – Grade 1 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g1_math_sem1.json (NCCD)',
  },
  {
    id: G1_MATH_S2_BOOK_ID,
    gradeId: 'grade-1',
    subjectId: 'mathematics',
    titleAr: 'الرياضيات – الصف الأول – الفصل الثاني',
    titleEn: 'Mathematics – Grade 1 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g1_math_sem2.json (NCCD)',
  },
  {
    id: G1_SCIENCE_S1_BOOK_ID,
    gradeId: 'grade-1',
    subjectId: 'science',
    titleAr: 'العلوم – الصف الأول – الفصل الأول',
    titleEn: 'Science – Grade 1 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g1_science_sem1.json (NCCD)',
  },
  {
    id: G1_SCIENCE_S2_BOOK_ID,
    gradeId: 'grade-1',
    subjectId: 'science',
    titleAr: 'العلوم – الصف الأول – الفصل الثاني',
    titleEn: 'Science – Grade 1 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g1_science_sem2.json (NCCD)',
  },
  {
    id: G1_ISLAMIC_S1_BOOK_ID,
    gradeId: 'grade-1',
    subjectId: 'islamic',
    titleAr: 'التربية الإسلامية – الصف الأول – الفصل الأول',
    titleEn: 'Islamic Education – Grade 1 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g1_islamic_sem1.json (NCCD)',
  },
  {
    id: G1_ISLAMIC_S2_BOOK_ID,
    gradeId: 'grade-1',
    subjectId: 'islamic',
    titleAr: 'التربية الإسلامية – الصف الأول – الفصل الثاني',
    titleEn: 'Islamic Education – Grade 1 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g1_islamic_sem2.json (NCCD)',
  },
  {
    id: G1_ENGLISH_S1_BOOK_ID,
    gradeId: 'grade-1',
    subjectId: 'english',
    titleAr: 'اللغة الإنجليزية – الصف الأول – الفصل الأول',
    titleEn: 'English – Grade 1 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g1_english_sem1.json (NCCD)',
  },
  {
    id: G1_ENGLISH_S2_BOOK_ID,
    gradeId: 'grade-1',
    subjectId: 'english',
    titleAr: 'اللغة الإنجليزية – الصف الأول – الفصل الثاني',
    titleEn: 'English – Grade 1 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g1_english_sem2.json (NCCD)',
  },
  {
    id: G1_ARABIC_S1_BOOK_ID,
    gradeId: 'grade-1',
    subjectId: 'arabic',
    titleAr: 'اللغة العربية – الصف الأول – الفصل الأول',
    titleEn: 'Arabic – Grade 1 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g1_arabic_sem1.json (NCCD)',
  },
  {
    id: G1_ARABIC_S2_BOOK_ID,
    gradeId: 'grade-1',
    subjectId: 'arabic',
    titleAr: 'اللغة العربية – الصف الأول – الفصل الثاني',
    titleEn: 'Arabic – Grade 1 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g1_arabic_sem2.json (NCCD)',
  },
  {
    id: G1_SOCIAL_S1_BOOK_ID,
    gradeId: 'grade-1',
    subjectId: 'social',
    titleAr: 'الدراسات الاجتماعية – الصف الأول – الفصل الأول',
    titleEn: 'Social Studies – Grade 1 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g1_social_sem1.json (NCCD)',
  },
  {
    id: G1_SOCIAL_S2_BOOK_ID,
    gradeId: 'grade-1',
    subjectId: 'social',
    titleAr: 'الدراسات الاجتماعية – الصف الأول – الفصل الثاني',
    titleEn: 'Social Studies – Grade 1 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g1_social_sem2.json (NCCD)',
  },
  {
    id: G1_CREATIVE_ARTS_BOOK_ID,
    gradeId: 'grade-1',
    subjectId: 'creative-arts',
    titleAr: 'التربية الفنّيّة والموسيقيّة والمسرحيّة – الصف الأول',
    titleEn: 'Art, Music and Drama Education – Grade 1',
    // Not actually Semester 1 — this book has no semester split at all.
    // `semester` is required on KBBook, so 1 is used as the same technical
    // placeholder the id-namespacing scope uses (see g1CreativeArts.ts).
    semester: 1,
    source: 'iqra_curriculum_g1_creative_arts.json (NCCD)',
  },
  {
    id: G1_PE_S1_BOOK_ID,
    gradeId: 'grade-1',
    subjectId: 'physical-education',
    titleAr: 'التربية الرياضية – الصف الأول – الفصل الأول',
    titleEn: 'Physical Education – Grade 1 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g1_physical_education_sem1.json (NCCD)',
  },
  {
    id: G1_PE_S2_BOOK_ID,
    gradeId: 'grade-1',
    subjectId: 'physical-education',
    titleAr: 'التربية الرياضية – الصف الأول – الفصل الثاني',
    titleEn: 'Physical Education – Grade 1 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g1_physical_education_sem2.json (NCCD)',
  },
  {
    id: G2_MATH_S1_BOOK_ID,
    gradeId: 'grade-2',
    subjectId: 'mathematics',
    titleAr: 'الرياضيات – الصف الثاني – الفصل الأول',
    titleEn: 'Mathematics – Grade 2 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g2_math_sem1.json (NCCD)',
  },
  {
    id: G2_MATH_S2_BOOK_ID,
    gradeId: 'grade-2',
    subjectId: 'mathematics',
    titleAr: 'الرياضيات – الصف الثاني – الفصل الثاني',
    titleEn: 'Mathematics – Grade 2 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g2_math_sem2.json (NCCD)',
  },
  {
    id: G2_SCIENCE_S1_BOOK_ID,
    gradeId: 'grade-2',
    subjectId: 'science',
    titleAr: 'العلوم – الصف الثاني – الفصل الأول',
    titleEn: 'Science – Grade 2 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g2_science_sem1.json (NCCD)',
  },
  {
    id: G2_SCIENCE_S2_BOOK_ID,
    gradeId: 'grade-2',
    subjectId: 'science',
    titleAr: 'العلوم – الصف الثاني – الفصل الثاني',
    titleEn: 'Science – Grade 2 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g2_science_sem2.json (NCCD)',
  },
  {
    id: G2_ISLAMIC_S1_BOOK_ID,
    gradeId: 'grade-2',
    subjectId: 'islamic',
    titleAr: 'التربية الإسلامية – الصف الثاني – الفصل الأول',
    titleEn: 'Islamic Education – Grade 2 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g2_islamic_sem1.json (NCCD)',
  },
  {
    id: G2_ISLAMIC_S2_BOOK_ID,
    gradeId: 'grade-2',
    subjectId: 'islamic',
    titleAr: 'التربية الإسلامية – الصف الثاني – الفصل الثاني',
    titleEn: 'Islamic Education – Grade 2 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g2_islamic_sem2.json (NCCD)',
  },
  {
    id: G2_ENGLISH_S1_BOOK_ID,
    gradeId: 'grade-2',
    subjectId: 'english',
    titleAr: 'اللغة الإنجليزية – الصف الثاني – الفصل الأول',
    titleEn: 'English – Grade 2 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g2_english_sem1.json (NCCD)',
  },
  {
    id: G2_ENGLISH_S2_BOOK_ID,
    gradeId: 'grade-2',
    subjectId: 'english',
    titleAr: 'اللغة الإنجليزية – الصف الثاني – الفصل الثاني',
    titleEn: 'English – Grade 2 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g2_english_sem2.json (NCCD)',
  },
  {
    id: G2_ARABIC_S1_BOOK_ID,
    gradeId: 'grade-2',
    subjectId: 'arabic',
    titleAr: 'اللغة العربية – الصف الثاني – الفصل الأول',
    titleEn: 'Arabic – Grade 2 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g2_arabic_sem1.json (NCCD)',
  },
  {
    id: G2_ARABIC_S2_BOOK_ID,
    gradeId: 'grade-2',
    subjectId: 'arabic',
    titleAr: 'اللغة العربية – الصف الثاني – الفصل الثاني',
    titleEn: 'Arabic – Grade 2 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g2_arabic_sem2.json (NCCD)',
  },
  {
    id: G2_SOCIAL_S1_BOOK_ID,
    gradeId: 'grade-2',
    subjectId: 'social',
    titleAr: 'الدراسات الاجتماعية – الصف الثاني – الفصل الأول',
    titleEn: 'Social Studies – Grade 2 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g2_social_sem1.json (NCCD)',
  },
  {
    id: G2_SOCIAL_S2_BOOK_ID,
    gradeId: 'grade-2',
    subjectId: 'social',
    titleAr: 'الدراسات الاجتماعية – الصف الثاني – الفصل الثاني',
    titleEn: 'Social Studies – Grade 2 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g2_social_sem2.json (NCCD)',
  },
  {
    id: G2_CREATIVE_ARTS_BOOK_ID,
    gradeId: 'grade-2',
    subjectId: 'creative-arts',
    titleAr: 'التربية الفنّيّة والموسيقيّة والمسرحيّة – الصف الثاني',
    titleEn: 'Art, Music and Drama Education – Grade 2',
    // Not actually Semester 1 — this book has no semester split at all.
    // `semester` is required on KBBook, so 1 is used as the same technical
    // placeholder the id-namespacing scope uses (see g2CreativeArts.ts).
    semester: 1,
    source: 'iqra_curriculum_g2_creative_arts.json (NCCD)',
  },
  {
    id: G2_PE_S1_BOOK_ID,
    gradeId: 'grade-2',
    subjectId: 'physical-education',
    titleAr: 'التربية الرياضية – الصف الثاني – الفصل الأول',
    titleEn: 'Physical Education – Grade 2 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g2_physical_education_sem1.json (NCCD)',
  },
  {
    id: G6_MATH_S1_BOOK_ID,
    gradeId: 'grade-6',
    subjectId: 'mathematics',
    titleAr: 'الرياضيات – الصف السادس – الفصل الأول',
    titleEn: 'Mathematics – Grade 6 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g6_math_sem1.json (NCCD)',
  },
  {
    id: G6_MATH_S2_BOOK_ID,
    gradeId: 'grade-6',
    subjectId: 'mathematics',
    titleAr: 'الرياضيات – الصف السادس – الفصل الثاني',
    titleEn: 'Mathematics – Grade 6 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g6_math_sem2.json (NCCD)',
  },
  {
    id: G6_ISLAMIC_S1_BOOK_ID,
    gradeId: 'grade-6',
    subjectId: 'islamic',
    titleAr: 'التربية الإسلامية – الصف السادس – الفصل الأول',
    titleEn: 'Islamic Education – Grade 6 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g6_islamic_sem1.json (NCCD)',
  },
  {
    id: G6_ISLAMIC_S2_BOOK_ID,
    gradeId: 'grade-6',
    subjectId: 'islamic',
    titleAr: 'التربية الإسلامية – الصف السادس – الفصل الثاني',
    titleEn: 'Islamic Education – Grade 6 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g6_islamic_sem2.json (NCCD)',
  },
  {
    id: G6_SOCIAL_S1_BOOK_ID,
    gradeId: 'grade-6',
    subjectId: 'social',
    titleAr: 'الدراسات الاجتماعية – الصف السادس – الفصل الأول',
    titleEn: 'Social Studies – Grade 6 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g6_social_sem1.json (NCCD)',
  },
  {
    id: G6_SOCIAL_S2_BOOK_ID,
    gradeId: 'grade-6',
    subjectId: 'social',
    titleAr: 'الدراسات الاجتماعية – الصف السادس – الفصل الثاني',
    titleEn: 'Social Studies – Grade 6 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g6_social_sem2.json (NCCD)',
  },
  {
    id: G6_VOCATIONAL_S1_BOOK_ID,
    gradeId: 'grade-6',
    subjectId: 'vocational-education',
    titleAr: 'التربية المهنية – الصف السادس – الفصل الأول',
    titleEn: 'Vocational Education – Grade 6 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g6_vocational_sem1.json (NCCD)',
  },
  {
    id: G6_VOCATIONAL_S2_BOOK_ID,
    gradeId: 'grade-6',
    subjectId: 'vocational-education',
    titleAr: 'التربية المهنية – الصف السادس – الفصل الثاني',
    titleEn: 'Vocational Education – Grade 6 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g6_vocational_sem2.json (NCCD)',
  },
  {
    id: G6_PE_S1_BOOK_ID,
    gradeId: 'grade-6',
    subjectId: 'physical-education',
    titleAr: 'التربية الرياضية – الصف السادس – الفصل الأول',
    titleEn: 'Physical Education – Grade 6 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g6_physical_education_sem1.json (NCCD)',
  },
  {
    id: G6_ART_S1_BOOK_ID,
    gradeId: 'grade-6',
    subjectId: 'creative-arts',
    titleAr: 'التربية الفنية – الصف السادس',
    titleEn: 'Art Education – Grade 6',
    semester: 1,
    source: 'iqra_curriculum_g6_art_sem1.json (NCCD)',
  },
  {
    id: G6_ENGLISH_S1_BOOK_ID,
    gradeId: 'grade-6',
    subjectId: 'english',
    titleAr: 'اللغة الإنجليزية – الصف السادس – الفصل الأول',
    titleEn: 'English – Grade 6 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g6_english_sem1.json (Pearson / York Press, third-party)',
  },
  {
    id: G6_ENGLISH_S2_BOOK_ID,
    gradeId: 'grade-6',
    subjectId: 'english',
    titleAr: 'اللغة الإنجليزية – الصف السادس – الفصل الثاني',
    titleEn: 'English – Grade 6 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g6_english_sem2.json (Pearson / York Press, third-party)',
  },
  {
    id: G6_DIGITAL_S1_BOOK_ID,
    gradeId: 'grade-6',
    subjectId: 'digital-literacy',
    titleAr: 'المهارات الرقمية – الصف السادس – الفصل الأول',
    titleEn: 'Digital Skills – Grade 6 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g6_digital_sem1.json (NCCD)',
  },
  {
    id: G6_ARABIC_S1_BOOK_ID,
    gradeId: 'grade-6',
    subjectId: 'arabic',
    titleAr: 'اللغة العربية – الصف السادس – الفصل الأول',
    titleEn: 'Arabic – Grade 6 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g6_arabic_sem1.json (NCCD)',
  },
  {
    id: G6_ARABIC_S2_BOOK_ID,
    gradeId: 'grade-6',
    subjectId: 'arabic',
    titleAr: 'اللغة العربية – الصف السادس – الفصل الثاني',
    titleEn: 'Arabic – Grade 6 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g6_arabic_sem2.json (NCCD)',
  },
  {
    id: G6_SCIENCE_S1_BOOK_ID,
    gradeId: 'grade-6',
    subjectId: 'science',
    titleAr: 'العلوم – الصف السادس – الفصل الأول',
    titleEn: 'Science – Grade 6 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g6_science_sem1.json (NCCD)',
  },
  {
    id: G6_SCIENCE_S2_BOOK_ID,
    gradeId: 'grade-6',
    subjectId: 'science',
    titleAr: 'العلوم – الصف السادس – الفصل الثاني',
    titleEn: 'Science – Grade 6 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g6_science_sem2.json (NCCD)',
  },
  {
    id: G7_SCIENCE_S1_BOOK_ID,
    gradeId: 'grade-7',
    subjectId: 'science',
    titleAr: 'العلوم – الصف السابع – الفصل الأول',
    titleEn: 'Science – Grade 7 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g7_science_sem1.json (NCCD)',
  },
  {
    id: G7_SCIENCE_S2_BOOK_ID,
    gradeId: 'grade-7',
    subjectId: 'science',
    titleAr: 'العلوم – الصف السابع – الفصل الثاني',
    titleEn: 'Science – Grade 7 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g7_science_sem2.json (NCCD)',
  },
  {
    id: G7_DIGITAL_S1_BOOK_ID,
    gradeId: 'grade-7',
    subjectId: 'digital-literacy',
    titleAr: 'المهارات الرقمية – الصف السابع – الفصل الأول',
    titleEn: 'Digital Skills – Grade 7 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g7_digital_sem1.json (NCCD)',
  },
  {
    id: G7_DIGITAL_S2_BOOK_ID,
    gradeId: 'grade-7',
    subjectId: 'digital-literacy',
    titleAr: 'المهارات الرقمية – الصف السابع – الفصل الثاني',
    titleEn: 'Digital Skills – Grade 7 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g7_digital_sem2.json (NCCD)',
  },
  {
    id: G7_SOCIAL_S1_BOOK_ID,
    gradeId: 'grade-7',
    subjectId: 'social',
    titleAr: 'الدراسات الاجتماعية – الصف السابع – الفصل الأول',
    titleEn: 'Social Studies – Grade 7 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g7_social_sem1.json (NCCD)',
  },
  {
    id: G7_SOCIAL_S2_BOOK_ID,
    gradeId: 'grade-7',
    subjectId: 'social',
    titleAr: 'الدراسات الاجتماعية – الصف السابع – الفصل الثاني',
    titleEn: 'Social Studies – Grade 7 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g7_social_sem2.json (NCCD)',
  },
  {
    id: G7_FINLIT_S1_BOOK_ID,
    gradeId: 'grade-7',
    subjectId: 'financial-literacy',
    titleAr: 'الثقافة المالية – الصف السابع – الفصل الأول',
    titleEn: 'Financial Literacy – Grade 7 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g7_financial_literacy_sem1.json (NCCD)',
  },
  {
    id: G7_FINLIT_S2_BOOK_ID,
    gradeId: 'grade-7',
    subjectId: 'financial-literacy',
    titleAr: 'الثقافة المالية – الصف السابع – الفصل الثاني',
    titleEn: 'Financial Literacy – Grade 7 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g7_financial_literacy_sem2.json (NCCD)',
  },
  {
    id: G7_VOC_S1_BOOK_ID,
    gradeId: 'grade-7',
    subjectId: 'vocational-education',
    titleAr: 'التربية المهنية – الصف السابع – الفصل الأول',
    titleEn: 'Vocational Education – Grade 7 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g7_vocational_sem1.json (NCCD)',
  },
  {
    id: G7_VOC_S2_BOOK_ID,
    gradeId: 'grade-7',
    subjectId: 'vocational-education',
    titleAr: 'التربية المهنية – الصف السابع – الفصل الثاني',
    titleEn: 'Vocational Education – Grade 7 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g7_vocational_sem2.json (NCCD)',
  },
  {
    id: G7_CREATIVE_ARTS_BOOK_ID,
    gradeId: 'grade-7',
    subjectId: 'creative-arts',
    titleAr: 'التربية الفنّيّة والموسيقيّة والمسرحيّة – الصف السابع',
    titleEn: 'Art, Music and Drama Education – Grade 7',
    // Not actually Semester 1 — this book has no semester split at all.
    // `semester` is required on KBBook, so 1 is used as the same technical
    // placeholder the id-namespacing scope uses (see g7CreativeArts.ts).
    semester: 1,
    source: 'iqra_curriculum_g7_creative_arts.json (NCCD)',
  },
  {
    id: G7_PE_S1_BOOK_ID,
    gradeId: 'grade-7',
    subjectId: 'physical-education',
    titleAr: 'التربية الرياضية – الصف السابع – الفصل الأول',
    titleEn: 'Physical Education – Grade 7 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g7_physical_education_sem1.json (NCCD)',
  },
  {
    id: G7_PE_S2_BOOK_ID,
    gradeId: 'grade-7',
    subjectId: 'physical-education',
    titleAr: 'التربية الرياضية – الصف السابع – الفصل الثاني',
    titleEn: 'Physical Education – Grade 7 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g7_physical_education_sem2.json (NCCD)',
  },
  {
    id: G7_ARABIC_S1_BOOK_ID,
    gradeId: 'grade-7',
    subjectId: 'arabic',
    titleAr: 'اللغة العربية – الصف السابع – الفصل الأول',
    titleEn: 'Arabic – Grade 7 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g7_arabic_sem1.json (NCCD)',
  },
  {
    id: G7_ARABIC_S2_BOOK_ID,
    gradeId: 'grade-7',
    subjectId: 'arabic',
    titleAr: 'اللغة العربية – الصف السابع – الفصل الثاني',
    titleEn: 'Arabic – Grade 7 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g7_arabic_sem2.json (NCCD)',
  },
  {
    id: G7_ENG_S1_BOOK_ID,
    gradeId: 'grade-7',
    subjectId: 'english',
    titleAr: 'اللغة الإنجليزية – الصف السابع – الفصل الأول',
    titleEn: 'English – Grade 7 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g7_eng_sem1.json (NCCD)',
  },
  {
    id: G7_ENG_S2_BOOK_ID,
    gradeId: 'grade-7',
    subjectId: 'english',
    titleAr: 'اللغة الإنجليزية – الصف السابع – الفصل الثاني',
    titleEn: 'English – Grade 7 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g7_eng_sem2.json (NCCD)',
  },
  {
    id: G8_ARABIC_S1_BOOK_ID,
    gradeId: 'grade-8',
    subjectId: 'arabic',
    titleAr: 'اللغة العربية – الصف الثامن – الفصل الأول',
    titleEn: 'Arabic – Grade 8 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g8_arabic_sem1.json (NCCD)',
  },
  {
    id: G8_ARABIC_S2_BOOK_ID,
    gradeId: 'grade-8',
    subjectId: 'arabic',
    titleAr: 'اللغة العربية – الصف الثامن – الفصل الثاني',
    titleEn: 'Arabic – Grade 8 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g8_arabic_sem2.json (NCCD)',
  },
  {
    id: G8_ISLAMIC_S1_BOOK_ID,
    gradeId: 'grade-8',
    subjectId: 'islamic',
    titleAr: 'التربية الإسلامية – الصف الثامن – الفصل الأول',
    titleEn: 'Islamic Education – Grade 8 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g8_islamic_sem1.json (NCCD)',
  },
  {
    id: G8_ISLAMIC_S2_BOOK_ID,
    gradeId: 'grade-8',
    subjectId: 'islamic',
    titleAr: 'التربية الإسلامية – الصف الثامن – الفصل الثاني',
    titleEn: 'Islamic Education – Grade 8 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g8_islamic_sem2.json (NCCD)',
  },
  {
    id: G8_ENG_S1_BOOK_ID,
    gradeId: 'grade-8',
    subjectId: 'english',
    titleAr: 'اللغة الإنجليزية – الصف الثامن – الفصل الأول',
    titleEn: 'English – Grade 8 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g8_eng_sem1.json (NCCD)',
  },
  {
    id: G8_ENG_S2_BOOK_ID,
    gradeId: 'grade-8',
    subjectId: 'english',
    titleAr: 'اللغة الإنجليزية – الصف الثامن – الفصل الثاني',
    titleEn: 'English – Grade 8 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g8_eng_sem2.json (NCCD)',
  },
  {
    id: G8_SCIENCE_S1_BOOK_ID,
    gradeId: 'grade-8',
    subjectId: 'science',
    titleAr: 'العلوم – الصف الثامن – الفصل الأول',
    titleEn: 'Science – Grade 8 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g8_science_sem1.json (NCCD)',
  },
  {
    id: G8_SCIENCE_S2_BOOK_ID,
    gradeId: 'grade-8',
    subjectId: 'science',
    titleAr: 'العلوم – الصف الثامن – الفصل الثاني',
    titleEn: 'Science – Grade 8 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g8_science_sem2.json (NCCD)',
  },
  {
    id: G9_CIV_S1_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'civic-education',
    titleAr: 'التربية الوطنية والمدنية – الصف التاسع – الفصل الأول',
    titleEn: 'National and Civic Education – Grade 9 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g9_civic_education_sem1.json (NCCD)',
  },
  {
    id: G9_CIV_S2_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'civic-education',
    titleAr: 'التربية الوطنية والمدنية – الصف التاسع – الفصل الثاني',
    titleEn: 'National and Civic Education – Grade 9 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g9_civic_education_sem2.json (NCCD)',
  },
  {
    id: CIV_S1_BOOK_ID,
    gradeId: 'grade-10',
    subjectId: 'civic-education',
    titleAr: 'التربية الوطنية والمدنية – الصف العاشر – الفصل الأول',
    titleEn: 'National and Civic Education – Grade 10 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g10_civic_education_sem1.json (NCCD)',
  },
  {
    id: CIV_S2_BOOK_ID,
    gradeId: 'grade-10',
    subjectId: 'civic-education',
    titleAr: 'التربية الوطنية والمدنية – الصف العاشر – الفصل الثاني',
    titleEn: 'National and Civic Education – Grade 10 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g10_civic_education_sem2.json (NCCD)',
  },
  {
    id: G9_PE_S1_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'physical-education',
    titleAr: 'التربية الرياضية – الصف التاسع – الفصل الأول',
    titleEn: 'Physical Education – Grade 9 – Semester 1',
    semester: 1,
    source: 'iqra_curriculum_g9_physical_education_sem1.json (NCCD)',
  },
  {
    id: G9_PE_S2_BOOK_ID,
    gradeId: 'grade-9',
    subjectId: 'physical-education',
    titleAr: 'التربية الرياضية – الصف التاسع – الفصل الثاني',
    titleEn: 'Physical Education – Grade 9 – Semester 2',
    semester: 2,
    source: 'iqra_curriculum_g9_physical_education_sem2.json (NCCD)',
  },
];

// ─────────────────────────────────────────────────────
// UNITS (hardcoded — S2 book rows kept but superseded below)
// ─────────────────────────────────────────────────────
const HARDCODED_KB_UNITS: KBUnit[] = [
  // ── CHEMISTRY S1 ───────────────────────────────────
  { id: 'kbu-chem-1', bookId: 'kb-chem-10-s1', order: 1, titleAr: 'بنية الذرة وتركيبها', titleEn: 'Atomic Structure' },
  { id: 'kbu-chem-2', bookId: 'kb-chem-10-s1', order: 2, titleAr: 'الجدول الدوري وخواص العناصر', titleEn: 'Periodic Table and Properties of Elements' },
  { id: 'kbu-chem-3', bookId: 'kb-chem-10-s1', order: 3, titleAr: 'الروابط الكيميائية', titleEn: 'Chemical Bonding' },
  // ── CHEMISTRY S2 ───────────────────────────────────
  { id: 'kbu-chem-s2-4', bookId: 'kb-chem-10-s2', order: 1, titleAr: 'الوحدة الرابعة', titleEn: 'Unit 4 (Semester 2)' },
  { id: 'kbu-chem-s2-5', bookId: 'kb-chem-10-s2', order: 2, titleAr: 'الوحدة الخامسة – التفاعلات الكيميائية', titleEn: 'Unit 5 – Chemical Reactions' },

  // ── MATH S1 legacy (superseded by NCCD JSON — kept for reference, not exported) ──
  { id: 'kbu-math-1', bookId: 'kb-math-10-s1', order: 5, titleAr: 'الاقترانات', titleEn: 'Functions' },
  { id: 'kbu-math-2', bookId: 'kb-math-10-s1', order: 6, titleAr: 'المشتقات', titleEn: 'Derivatives' },
  { id: 'kbu-math-3', bookId: 'kb-math-10-s1', order: 7, titleAr: 'المتجهات', titleEn: 'Vectors' },
  { id: 'kbu-math-8', bookId: 'kb-math-10-s1', order: 8, titleAr: 'الإحصاء والاحتمالات', titleEn: 'Statistics and Probability' },

  // ── MATH S2 legacy (superseded by NCCD JSON — kept for reference, not exported) ──
  { id: 'kbu-math-s2-1', bookId: 'kb-math-10-s2', order: 1, titleAr: 'المعادلات', titleEn: 'Equations' },
  { id: 'kbu-math-s2-2', bookId: 'kb-math-10-s2', order: 2, titleAr: 'الدائرة', titleEn: 'The Circle' },
  { id: 'kbu-math-s2-3', bookId: 'kb-math-10-s2', order: 3, titleAr: 'حساب المثلثات', titleEn: 'Trigonometry' },
  { id: 'kbu-math-s2-4', bookId: 'kb-math-10-s2', order: 4, titleAr: 'تطبيقات المثلثات', titleEn: 'Applications of Trigonometry' },
];

// ─────────────────────────────────────────────────────
// LESSONS (hardcoded — S2 book lessons kept but superseded below)
// ─────────────────────────────────────────────────────
const HARDCODED_KB_LESSONS: HardcodedKBLesson[] = [

  // ══════════════════════════════════════════════════════
  // CHEMISTRY
  // ══════════════════════════════════════════════════════

  // ── Unit 1: Atomic Structure ──────────────────────────
  {
    id: 'kbl-chem-1-1',
    unitId: 'kbu-chem-1',
    order: 1,
    titleAr: 'نظرية بور لذرة الهيدروجين',
    titleEn: "Bohr's Model of the Hydrogen Atom",
    summaryAr:
      'اقترح نيلز بور نموذجًا لذرة الهيدروجين يقوم على أن الإلكترونات تتحرك في مدارات محددة حول النواة. كل مدار له طاقة ثابتة. عندما ينتقل الإلكترون من مستوى طاقة أعلى إلى أدنى يُطلق طاقة على شكل فوتون، وعندما يمتص طاقة ينتقل إلى مستوى أعلى. هذا يفسر الطيف الذري لذرة الهيدروجين.',
    summaryEn:
      "Niels Bohr proposed that electrons orbit the nucleus in fixed energy levels. When an electron jumps from a higher to a lower energy level it emits a photon of light, and when it absorbs energy it jumps to a higher level. This explains the discrete line spectrum of hydrogen. Energy of level n: Eₙ = −R_H / n², with R_H = 2.18 × 10⁻¹⁸ J.",
    keyConceptsAr: [
      'مستويات الطاقة (n = 1, 2, 3, ...)',
      'انتقال الإلكترون بين المستويات',
      'الطيف الخطي للانبعاث',
      'الطيف الذري للهيدروجين',
      'الطاقة المنبعثة = hf',
    ],
    keyConceptsEn: [
      'Energy levels (n = 1, 2, 3, ...)',
      'Electron transitions between levels',
      'Line emission spectrum',
      'Hydrogen atomic spectrum',
      'Energy emitted = hf (Planck equation)',
    ],
    keyTerms: [
      { ar: 'الطيف الخطي', en: 'Line Emission Spectrum', definitionAr: 'مجموعة من الأطوال الموجية المحددة تصدر عن الذرات المثارة', definitionEn: 'A set of discrete wavelengths emitted by excited atoms as electrons return to lower energy levels' },
      { ar: 'الطيف الذري', en: 'Atomic Spectrum', definitionAr: 'الطيف الصادر عن ذرات العناصر المثارة في الحالة الغازية', definitionEn: 'The spectrum emitted by excited atoms of an element in the gaseous state' },
      { ar: 'الفوتون', en: 'Photon', definitionAr: 'حزمة من الطاقة الكهرومغناطيسية تُطلق أو تُمتص عند انتقال الإلكترون', definitionEn: 'A quantum of electromagnetic energy emitted or absorbed during electron transitions' },
      { ar: 'الكم', en: 'Quantum', definitionAr: 'مقدار محدد من الطاقة ينبعث من الذرة المثارة نتيجة انتقال الإلكترون', definitionEn: 'A discrete packet of energy emitted when an electron transitions between energy levels' },
    ],
    // The book (chem S1 pp.16–18) works in joules with Rydberg's constant;
    // it never uses 13.6 eV, so a key in eV would not match its answers.
    rulesAr: [
      'طاقة المستوى: Eₙ = −R_H / n²، حيث R_H = 2.18 × 10⁻¹⁸ J (ثابت ريدبيرغ)',
      'فرق الطاقة بين مستويين: |ΔE| = R_H (1/n₁² − 1/n₂²)، ويقاس بالجول',
      'كلما زادت n ابتعد المستوى عن النواة وزادت طاقته',
      'الانتقال إلى مستوى أدنى = انبعاث ضوء',
      'الانتقال إلى مستوى أعلى = امتصاص طاقة',
    ],
    rulesEn: [
      'Energy of level n: Eₙ = −R_H / n², where R_H = 2.18 × 10⁻¹⁸ J (Rydberg constant)',
      'Energy difference between two levels: |ΔE| = R_H (1/n₁² − 1/n₂²), in joules',
      'Higher n = farther from nucleus, higher energy',
      'Transition to lower level → photon emission',
      'Transition to higher level → energy absorption',
    ],
  },
  {
    id: 'kbl-chem-1-2',
    unitId: 'kbu-chem-1',
    order: 2,
    titleAr: 'النموذج الميكانيكي الموجي للذرة',
    titleEn: 'Wave-Mechanical Model of the Atom',
    // What chem S1 pp.20–23 teach. Heisenberg and Pauli are not in the book;
    // Aufbau, Hund and the filling order are the NEXT lesson (pp.30–31) and
    // live on «التوزيع الإلكتروني للذرات» below.
    summaryAr:
      'لم يفسّر نموذج بور أطياف ذرات العناصر غير الهيدروجين، فوضع شرودنغر النموذج الميكانيكي الموجي: أكبر احتمال لوجود الإلكترون في منطقة حول النواة تشبه السحابة تُسمّى الفلك. ونتج من حل معادلته الموجية أعداد الكم: الرئيس والفرعي والمغناطيسي، وأُضيف إليها عدد الكم المغزلي؛ وبها يوصف وجود الإلكترون وطاقته وشكل الفلك واتجاهه.',
    summaryEn:
      "Bohr's model could not explain the spectra of atoms other than hydrogen, so Schrödinger proposed the wave-mechanical model: the electron is most likely found in a cloud-like region around the nucleus called an orbital. Solving his wave equation gives the principal, angular (subsidiary) and magnetic quantum numbers, and a fourth, the spin quantum number, was added; together they describe the electron's location, its energy, and the orbital's shape and orientation.",
    keyConceptsAr: [
      'النظرية الميكانيكية الموجية (شرودنغر)',
      'الفلك',
      'أعداد الكم: الرئيس n، الفرعي l، المغناطيسي ml، المغزلي ms',
      'أشكال أفلاك المستويين الفرعيين s و p',
      'عدد الأفلاك في المستوى الرئيس = n²',
      'السعة القصوى للمستوى الرئيس = 2n²',
    ],
    keyConceptsEn: [
      'Wave-mechanical theory (Schrödinger)',
      'Orbital',
      'Quantum numbers: principal n, angular l, magnetic ml, spin ms',
      'Shapes of s and p orbitals',
      'Number of orbitals in a main level = n²',
      'Maximum electrons in a main level = 2n²',
    ],
    keyTerms: [
      { ar: 'الفلك', en: 'Orbital', definitionAr: 'منطقة فراغية حول النواة يكون فيها احتمال وجود الإلكترونات أكبر ما يمكن', definitionEn: 'A region of space around the nucleus where there is the highest probability of finding electrons' },
      { ar: 'أعداد الكم', en: 'Quantum Numbers', definitionAr: 'أعداد نتجت من حل معادلة شرودنغر الموجية: الرئيس والفرعي والمغناطيسي، وأُضيف إليها عدد الكم المغزلي', definitionEn: "Numbers from solving Schrödinger's wave equation (principal, angular, magnetic), with the spin quantum number added as a fourth" },
      { ar: 'النظرية الميكانيكية الموجية', en: 'Wave Mechanical Theory', definitionAr: 'تصوّر شرودنغر لحركة الإلكترون الموجية حول النواة، ويصف الإلكترون بأكبر احتمال لوجوده في الفلك', definitionEn: "Schrödinger's description of the electron's wave motion around the nucleus, locating it by the highest probability of finding it in an orbital" },
    ],
    rulesAr: [
      'عدد المستويات الفرعية في المستوى الرئيس يساوي n',
      'المستوى الفرعي s فيه فلك واحد ويتسع لـ 2 إلكترون',
      'المستوى الفرعي p فيه 3 أفلاك ويتسع لـ 6 إلكترونات',
      'المستوى الفرعي d فيه 5 أفلاك ويتسع لـ 10 إلكترونات',
      'المستوى الفرعي f فيه 7 أفلاك ويتسع لـ 14 إلكترونًا',
      'عدد الأفلاك في المستوى الرئيس = n²، والسعة القصوى = 2n²',
      'لا يتسع الفلك لأكثر من إلكترونين، يدوران حول نفسيهما باتجاهين متعاكسين',
    ],
    rulesEn: [
      'A main level n has n sublevels',
      's sublevel: 1 orbital, up to 2 electrons',
      'p sublevel: 3 orbitals, up to 6 electrons',
      'd sublevel: 5 orbitals, up to 10 electrons',
      'f sublevel: 7 orbitals, up to 14 electrons',
      'Orbitals in main level n = n²; maximum electrons = 2n²',
      'An orbital holds at most two electrons, spinning in opposite directions',
    ],
  },
  {
    // Enrichment for «التوزيع الإلكتروني للذرات» (chem S1 pp.30–38); the
    // definitions are the book's glossary (pp.75–76). Its unit is superseded,
    // so it serves only as content for the NCCD lesson of the same title.
    id: 'kbl-chem-2-0',
    unitId: 'kbu-chem-2',
    order: 0,
    titleAr: 'التوزيع الإلكتروني للذرات',
    titleEn: 'Electronic Configuration',
    summaryAr:
      'تتوزع الإلكترونات في كل مستوى وفق مبادئ تحقق الاستقرار للذرات: مبدأ أوفباو يملأ المستويات الأدنى طاقة أولًا، وقاعدة هوند توزع الإلكترونات منفردة على أفلاك المستوى الفرعي الواحد قبل اقترانها. ويحدد التوزيع الإلكتروني موقع العنصر في الجدول الدوري وصفاته العامة.',
    summaryEn:
      "Electrons fill each level by principles that keep the atom stable: the Aufbau principle fills the lowest-energy levels first, and Hund's rule spreads electrons singly over the orbitals of one sublevel before they pair. The configuration fixes an element's place in the periodic table and its general properties.",
    keyConceptsAr: ['مبدأ أوفباو', 'قاعدة هوند', 'ترتيب ملء المستويات الفرعية', 'العناصر الممثلة', 'العناصر الانتقالية', 'طاقة التأين'],
    keyConceptsEn: ['Aufbau principle', "Hund's rule", 'Sublevel filling order', 'Representative elements', 'Transition elements', 'Ionization energy'],
    keyTerms: [
      { ar: 'مبدأ أوفباو', en: 'Aufbau Principle', definitionAr: 'توزع الإلكترونات في أدنى مستوى للطاقة أولًا، ثم تملأ المستويات العليا للطاقة', definitionEn: 'Electrons occupy the lowest energy level first, then fill the higher levels' },
      { ar: 'قاعدة هوند', en: "Hund's Rule", definitionAr: 'توزع الإلكترونات بصورة منفردة على أفلاك المستوى الفرعي الواحد في اتجاه الغزل نفسه، ثم إضافة ما تبقى من إلكترونات إلى الأفلاك في اتجاه مغزلي معاكس', definitionEn: 'Electrons occupy the orbitals of one sublevel singly with the same spin before the rest are added with opposite spin' },
      { ar: 'العناصر الممثلة', en: 'The Representative Elements', definitionAr: 'عناصر المجموعات ذوات الأرقام (1، 2، 13–18) في الجدول الدوري، وينتهي توزيعها الإلكتروني بالمستوى الفرعي s أو p', definitionEn: 'Elements of groups 1, 2 and 13–18, whose configuration ends in an s or p sublevel' },
      { ar: 'العناصر الانتقالية', en: 'Transition Elements', definitionAr: 'عناصر تقع في وسط الجدول الدوري، ويضاف الإلكترون الأخير في توزيعها الإلكتروني إلى المستوى الفرعي d أو f', definitionEn: 'Elements in the middle of the periodic table whose last electron enters a d or f sublevel' },
      { ar: 'طاقة التأين', en: 'Ionization Energy', definitionAr: 'الحد الأدنى من الطاقة اللازمة لنزع الإلكترون الأبعد عن النواة في الحالة الغازية للذرة أو الأيون', definitionEn: 'The minimum energy needed to remove the outermost electron from a gaseous atom or ion' },
    ],
    rulesAr: [
      'ترتيب ملء المستويات الفرعية: 1s، 2s، 2p، 3s، 3p، 4s، 3d، 4p، 5s، 4d، 5p',
      'تُملأ أفلاك المستوى الفرعي الواحد بإلكترون واحد لكل فلك قبل الاقتران (قاعدة هوند)',
    ],
    rulesEn: [
      'Sublevel filling order: 1s, 2s, 2p, 3s, 3p, 4s, 3d, 4p, 5s, 4d, 5p',
      "Orbitals of one sublevel take one electron each before any pair (Hund's rule)",
    ],
  },

  // ── Unit 2: Periodic Table ────────────────────────────
  {
    id: 'kbl-chem-2-1',
    unitId: 'kbu-chem-2',
    order: 1,
    titleAr: 'الجدول الدوري وخواص العناصر',
    titleEn: 'Periodic Table and Element Properties',
    summaryAr:
      'يُرتَّب الجدول الدوري العناصر وفق تزايد العدد الذري. تظهر خواص دورية مثل نصف القطر الذري وطاقة التأين والكهروسالبية عبر الدورات والمجموعات، مما يساعد على تفسير سلوك العناصر وتفاعلاتها.',
    summaryEn:
      'The periodic table arranges elements by increasing atomic number. Periodic trends such as atomic radius, ionization energy, and electronegativity help explain element behavior and reactivity across periods and groups.',
    keyConceptsAr: ['العدد الذري', 'الدورات والمجموعات', 'نصف القطر الذري', 'طاقة التأين', 'الكهروسالبية'],
    keyConceptsEn: ['Atomic number', 'Periods and groups', 'Atomic radius', 'Ionization energy', 'Electronegativity'],
    keyTerms: [
      { ar: 'طاقة التأين', en: 'Ionization Energy', definitionAr: 'الطاقة اللازمة لنزع إلكترون من ذرة متعادلة في الحالة الغازية', definitionEn: 'Energy required to remove an electron from a gaseous neutral atom' },
      { ar: 'الكهروسالبية', en: 'Electronegativity', definitionAr: 'قدرة الذرة على جذب إلكترونات الرابطة نحوها', definitionEn: 'Ability of an atom to attract bonding electrons toward itself' },
    ],
    rulesAr: [
      'نصف القطر الذري يزداد نزولاً في المجموعة ويتناقص عبر الدورة',
      'طاقة التأين تزداد عمومًا عبر الدورة وتتراجع نزولاً في المجموعة',
    ],
    rulesEn: [
      'Atomic radius generally increases down a group and decreases across a period',
      'Ionization energy generally increases across a period and decreases down a group',
    ],
  },

  // ── Unit 3: Chemical Bonding ──────────────────────────
  {
    id: 'kbl-chem-3-1',
    unitId: 'kbu-chem-3',
    order: 1,
    titleAr: 'الرابطة الأيونية',
    titleEn: 'Ionic Bonding',
    summaryAr:
      'تنشأ الرابطة الأيونية بانتقال إلكترون أو أكثر من ذرة فلز إلى ذرة لافلز، مما يؤدي إلى تكوين أيونات موجبة وسالبة تتجاذب كهرباتيًا. المركبات الأيونية عادة ذات نقطة انصهار عالية وتوصل الكهرباء عند الذوبان أو الصهر.',
    summaryEn:
      'Ionic bonds form when one or more electrons are transferred from a metal atom to a non-metal atom, creating positive cations and negative anions that attract each other electrostatically. Ionic compounds typically have high melting points and conduct electricity when dissolved or melted.',
    keyConceptsAr: ['انتقال الإلكترونات', 'الأيونات الموجبة والسالبة', 'قوة التجاذب الكهرباتي', 'خواص المركبات الأيونية'],
    keyConceptsEn: ['Electron transfer', 'Cations and anions', 'Electrostatic attraction', 'Properties of ionic compounds'],
    keyTerms: [
      { ar: 'المركبات الأيونية', en: 'Ionic Compounds', definitionAr: 'مركبات تنشأ عن تجاذب الأيونات الموجبة والسالبة في البلورة الصلبة', definitionEn: 'Compounds formed by electrostatic attraction between positive and negative ions in a crystal lattice' },
      { ar: 'طاقة الشبكة البلورية', en: 'Lattice Energy', definitionAr: 'الطاقة اللازمة لتفكيك الشبكة البلورية الصلبة إلى أيونات منفصلة في الطور الغازي', definitionEn: 'The energy required to separate one mole of solid ionic compound into its gaseous ions' },
    ],
  },
  {
    id: 'kbl-chem-3-2',
    unitId: 'kbu-chem-3',
    order: 2,
    titleAr: 'الرابطة التساهمية',
    titleEn: 'Covalent Bonding',
    summaryAr:
      'تنشأ الرابطة التساهمية بتشارك ذرتين أو أكثر في زوج أو أكثر من الإلكترونات. الرابطة الأحادية: زوج واحد مشترك. الرابطة الثنائية: زوجان. الرابطة الثلاثية: ثلاثة أزواج. رابطة سيجما (σ) تنشأ من التداخل الرأسي، ورابطة باي (π) من التداخل الجانبي بين الأفلاك p.',
    summaryEn:
      'Covalent bonds form when atoms share pairs of electrons. Single bond: one pair. Double bond: two pairs. Triple bond: three pairs. Sigma (σ) bonds form by head-on orbital overlap; pi (π) bonds form by side-to-side p orbital overlap.',
    keyConceptsAr: [
      'الرابطة الأحادية (زوج إلكتروني واحد)',
      'الرابطة الثنائية (زوجان إلكترونيان)',
      'الرابطة الثلاثية (ثلاثة أزواج)',
      'رابطة سيجما σ: تداخل رأسي',
      'رابطة باي π: تداخل جانبي',
    ],
    keyConceptsEn: [
      'Single bond — one shared electron pair',
      'Double bond — two shared pairs (one σ + one π)',
      'Triple bond — three shared pairs (one σ + two π)',
      'Sigma bond: head-on overlap',
      'Pi bond: lateral p-orbital overlap',
    ],
    keyTerms: [
      { ar: 'رابطة سيجما', en: 'Sigma Bond (σ)', definitionAr: 'رابطة تنشأ من التداخل الرأسي بين الأفلاك s-s أو s-p أو p-p', definitionEn: 'A bond formed by head-on (axial) overlap of orbitals: s-s, s-p, or p-p' },
      { ar: 'رابطة باي', en: 'Pi Bond (π)', definitionAr: 'رابطة تنشأ من التداخل الجانبي بين فلكَي p متوازيَين', definitionEn: 'A bond formed by lateral (side-to-side) overlap of two parallel p orbitals' },
      { ar: 'المركبات الجزيئية', en: 'Molecular Compounds', definitionAr: 'المركبات الناتجة من تشارك ذرات العناصر اللافلزية في إلكترونات التكافؤ', definitionEn: 'Compounds formed when non-metallic atoms share valence electrons' },
    ],
    examplesAr: ['H₂: رابطة تساهمية أحادية بين ذرتَي هيدروجين', 'O₂: رابطة تساهمية ثنائية', 'N₂: رابطة تساهمية ثلاثية'],
    examplesEn: ['H₂: single covalent bond between two H atoms', 'O₂: double covalent bond', 'N₂: triple covalent bond'],
  },
  {
    id: 'kbl-chem-3-3',
    unitId: 'kbu-chem-3',
    order: 3,
    titleAr: 'الرابطة الفلزية',
    titleEn: 'Metallic Bonding',
    summaryAr:
      'الرابطة الفلزية هي قوة التجاذب بين الأيونات الموجبة للفلزات والإلكترونات الحرة الحركة (بحر الإلكترونات). تُفسر هذه الرابطة التوصيل الكهربائي والحراري وليونة الفلزات.',
    summaryEn:
      "Metallic bonding is the electrostatic attraction between positive metal cations and a 'sea' of free-moving (delocalized) electrons. This explains metals' high electrical and thermal conductivity, malleability, and ductility.",
    keyConceptsAr: ['بحر الإلكترونات', 'الأيونات الموجبة للفلزات', 'التوصيل الكهربائي والحراري', 'الليونة والمطيلية'],
    keyConceptsEn: ['Sea of electrons (delocalized)', 'Positive metal cations', 'Electrical and thermal conductivity', 'Malleability and ductility'],
    keyTerms: [
      { ar: 'الرابطة الفلزية', en: 'Metallic Bond', definitionAr: 'قوة التجاذب بين الأيونات الموجبة للفلزات والإلكترونات الحرة في الشبكة البلورية', definitionEn: 'The attraction between positive metal ions and the delocalized sea of electrons in the crystal lattice' },
    ],
  },

  // ── Chemistry S2 Unit 4 ───────────────────────────────
  {
    id: 'kbl-chem-s2-4-1',
    unitId: 'kbu-chem-s2-4',
    order: 1,
    titleAr: 'الوحدة الرابعة – مفاهيم أساسية',
    titleEn: 'Unit 4 – Core Concepts',
    summaryAr:
      'وحدة من الفصل الثاني في كيمياء الصف العاشر. استخدم ملخص الوحدة الرابعة ودوسية الفصل الثاني وكتاب الطالب للفصل الثاني لإثراء الشرح والتمارين.',
    summaryEn:
      'Semester-2 Grade 10 Chemistry unit. Use the Unit 4 summary, S2 dossiers, and the student book to enrich explanations and practice.',
    keyConceptsAr: ['مفاهيم الوحدة الرابعة', 'تطبيقات صفية', 'تمارين مراجعة'],
    keyConceptsEn: ['Unit 4 concepts', 'Classroom applications', 'Review practice'],
    keyTerms: [],
  },

  // ── Chemistry S2 Unit 5: Reactions ────────────────────
  {
    id: 'kbl-chem-s2-5-1',
    unitId: 'kbu-chem-s2-5',
    order: 1,
    titleAr: 'التفاعلات الكيميائية',
    titleEn: 'Chemical Reactions',
    summaryAr:
      'تتناول الوحدة الخامسة التفاعلات الكيميائية: أنواعها، تمثيلها بمعادلات، وربطها بالحسابات والتطبيقات الصفية. يمكن دعم الحصة بورقة عمل التفاعلات وملخص الوحدة الخامسة.',
    summaryEn:
      'Unit 5 covers chemical reactions: types, equation representation, and classroom applications. Support lessons with the reactions worksheet and Unit 5 summary.',
    // The lesson's own terms (chem S2 p.10), not generic headings.
    keyConceptsAr: ['التغير الكيميائي', 'المعادلة الكيميائية الموزونة', 'قانون حفظ الكتلة', 'تفاعل الاحتراق', 'تفاعل الاتحاد', 'تفاعل التحلل (التفكك)', 'تفاعل الإحلال الأحادي'],
    keyConceptsEn: ['Chemical change', 'Balanced chemical equation', 'Law of conservation of mass', 'Combustion reaction', 'Combination reaction', 'Decomposition reaction', 'Single displacement reaction'],
    keyTerms: [
      { ar: 'التفاعل الكيميائي', en: 'Chemical Reaction', definitionAr: 'تغيّر ينتج مواد جديدة بخواص مختلفة عن المواد المتفاعلة', definitionEn: 'A change that produces new substances with different properties from the reactants' },
    ],
  },

  // ══════════════════════════════════════════════════════
  // MATH — SEMESTER 1
  // ══════════════════════════════════════════════════════

  // ── Unit 5: Functions (الاقترانات) ────────────────────
  {
    id: 'kbl-math-1-1',
    unitId: 'kbu-math-1',
    order: 1,
    titleAr: 'كثيرات الحدود وخصائصها',
    titleEn: 'Polynomial Functions and Their Properties',
    summaryAr:
      'كثير الحدود هو اقتران من الشكل f(x) = aₙxⁿ + ... + a₀، حيث n عدد صحيح غير سالب والمعاملات أعداد حقيقية. درجة كثير الحدود هي أعلى أس. يمكن جمعها وطرحها وضربها وقسمتها. تُمثَّل بمنحنيات سلسة. من تطبيقاتها نمذجة العلاقات الاقتصادية والفيزيائية.',
    summaryEn:
      'A polynomial function has the form f(x) = aₙxⁿ + ... + a₀, where n is a non-negative integer and coefficients are real numbers. The degree is the highest power. Polynomials can be added, subtracted, multiplied, and divided. Their graphs are smooth continuous curves.',
    keyConceptsAr: ['درجة كثير الحدود', 'المعامل الرئيسي', 'جمع وطرح وضرب كثيرات الحدود', 'قسمة كثيرات الحدود (الطريقة الطويلة وهورنر)', 'التمثيل البياني', 'الأصفار والجذور'],
    keyConceptsEn: ['Degree of polynomial', 'Leading coefficient', 'Adding, subtracting, multiplying polynomials', 'Dividing polynomials (long division & synthetic division)', 'Graphing polynomial functions', 'Zeros and roots'],
    keyTerms: [
      { ar: 'كثير الحدود', en: 'Polynomial', definitionAr: 'اقتران رياضي يتكون من حدود على الشكل aₙxⁿ حيث n عدد صحيح غير سالب', definitionEn: 'A mathematical function consisting of terms of the form aₙxⁿ where n is a non-negative integer' },
      { ar: 'الجذر (الصفر)', en: 'Root / Zero', definitionAr: 'القيمة التي تجعل كثير الحدود يساوي صفرًا: f(x) = 0', definitionEn: 'A value of x where the polynomial equals zero: f(x) = 0' },
    ],
    examplesAr: ['f(x) = 3x³ − 2x² + x − 5: درجته 3، معامله الرئيسي 3', 'جمع: (x² + 2x) + (3x − 1) = x² + 5x − 1', 'ضرب: (x + 2)(x − 3) = x² − x − 6'],
    examplesEn: ['f(x) = 3x³ − 2x² + x − 5: degree 3, leading coefficient 3', 'Addition: (x² + 2x) + (3x − 1) = x² + 5x − 1', 'Multiplication: (x + 2)(x − 3) = x² − x − 6'],
  },
  {
    id: 'kbl-math-1-2',
    unitId: 'kbu-math-1',
    order: 2,
    titleAr: 'الاقترانات النسبية',
    titleEn: 'Rational Functions',
    summaryAr:
      'الاقتران النسبي هو اقتران من الشكل f(x) = P(x)/Q(x) حيث P وQ كثيرا حدود وQ(x) ≠ 0. المجال هو مجموعة جميع الأعداد الحقيقية باستثناء قيم x التي تجعل المقام صفرًا. قد يحتوي على مقاربات رأسية وأفقية ومائلة.',
    summaryEn:
      'A rational function has the form f(x) = P(x)/Q(x) where P and Q are polynomials and Q(x) ≠ 0. The domain excludes values that make the denominator zero. The function may have vertical, horizontal, or oblique asymptotes.',
    keyConceptsAr: ['مجال الاقتران النسبي', 'المقاربة الرأسية', 'المقاربة الأفقية', 'مدى الاقتران النسبي'],
    keyConceptsEn: ['Domain of rational function', 'Vertical asymptote', 'Horizontal asymptote', 'Range of rational function'],
    keyTerms: [
      { ar: 'المقاربة الرأسية', en: 'Vertical Asymptote', definitionAr: 'خط رأسي x = a تقترب منه قيم الاقتران دون أن تصله', definitionEn: 'A vertical line x = a that the function approaches but never reaches as x approaches a' },
      { ar: 'المقاربة الأفقية', en: 'Horizontal Asymptote', definitionAr: 'خط أفقي y = b تقترب منه قيم الاقتران عندما تتجه x نحو ما لا نهاية', definitionEn: 'A horizontal line y = b the function approaches as x goes to infinity' },
    ],
    examplesAr: ['f(x) = 1/(x − 2): مجاله ℝ \\ {2}، مقاربة رأسية x = 2', 'f(x) = (x + 1)/(x² − 4): مجاله ℝ \\ {2, −2}'],
    examplesEn: ['f(x) = 1/(x − 2): domain ℝ \\ {2}, vertical asymptote x = 2', 'f(x) = (x + 1)/(x² − 4): domain ℝ \\ {2, −2}'],
  },
  // The book (math S2) teaches composition (L3, p.25) and the inverse with
  // the radical function (L4, pp.32–41) as two lessons; this used to be one
  // merged row that, by prefix match, gave «تركيب الاقترانات» the inverse
  // content and left «الاقتران العكسي» with none.
  {
    id: 'kbl-math-1-3',
    unitId: 'kbu-math-1',
    order: 3,
    titleAr: 'تركيب الاقترانات',
    titleEn: 'Composition of Functions',
    summaryAr:
      'الاقتران المركب (f∘g)(x) = f(g(x)): نطبق g أولًا ثم نطبق f على الناتج، ويُسمّى f و g مركبتيه. يُوجد للتركيب شرط: أن تقع قيم g(x) في مجال f، فمجال f∘g هو قيم x من مجال g التي تكون g(x) عندها في مجال f. ونجد قيمة الاقتران المركب لعدد معطى، أو قاعدته إذا علمت قاعدتا مركبتيه. والتركيب ليس تبديليًا: f∘g لا يساوي g∘f عمومًا.',
    summaryEn:
      'The composite function (f∘g)(x) = f(g(x)): apply g first, then apply f to the result; f and g are its components. Composition needs g(x) to lie in the domain of f, so the domain of f∘g is the x in the domain of g whose g(x) is in the domain of f. We evaluate a composite at a given number or find its rule from the rules of its components. Composition is not commutative: f∘g generally differs from g∘f.',
    keyConceptsAr: ['الاقتران المركب f∘g', 'المركبتان', 'شرط تركيب اقترانين', 'مجال الاقتران المركب', 'إيجاد قيمة الاقتران المركب وقاعدته', 'التركيب ليس تبديليًا'],
    keyConceptsEn: ['Composite function f∘g', 'Components', 'Condition for composing two functions', 'Domain of a composite', 'Evaluating a composite and finding its rule', 'Composition is not commutative'],
    keyTerms: [
      { ar: 'تركيب الاقترانات', en: 'Composition of Functions', definitionAr: '(f∘g)(x) = f(g(x)): تطبيق g أولًا ثم f على الناتج', definitionEn: '(f∘g)(x) = f(g(x)): apply g first, then apply f to the result' },
      { ar: 'الاقتران المركب', en: 'Composite Function', definitionAr: 'الاقتران الناتج من تركيب اقترانين، ومجاله قيم x من مجال g التي تقع g(x) عندها في مجال f', definitionEn: 'The function made by composing two functions; its domain is the x in the domain of g with g(x) in the domain of f' },
    ],
    examplesAr: ['إذا f(x) = 3x + 5 و g(x) = 2x² − 6، فإن (f∘g)(x) = 6x² − 13، و (f∘g)(−2) = 11', '(g∘f)(x) = 18x² + 60x + 44 ≠ (f∘g)(x)'],
    examplesEn: ['If f(x) = 3x + 5 and g(x) = 2x² − 6, then (f∘g)(x) = 6x² − 13 and (f∘g)(−2) = 11', '(g∘f)(x) = 18x² + 60x + 44 ≠ (f∘g)(x)'],
  },
  {
    id: 'kbl-math-1-4',
    unitId: 'kbu-math-1',
    order: 4,
    titleAr: 'الاقتران العكسي',
    titleEn: 'Inverse Function',
    summaryAr:
      'الاقتران العكسي f⁻¹ يعكس عمل f: إذا كان f(a) = b فإن f⁻¹(b) = a، فمجال f⁻¹ هو مدى f ومداه مجال f. يكون للاقتران اقتران عكسي إذا كان اقتران واحد لواحد، ونتحقق من ذلك باختبار الخط الأفقي. لإيجاد f⁻¹ نكتب y = f(x) ونجعل x موضوع القانون ثم نبدل المتغيرين. التمثيل البياني لـ f⁻¹ انعكاس لتمثيل f حول المستقيم y = x، ويكون f و g عكسيين إذا كان (f∘g)(x) = (g∘f)(x) = x (الاقتران المحايد). وقد ينتج من إيجاد الاقتران العكسي اقتران جذري، أي اقتران يحوي جذرًا لمقدار جبري.',
    summaryEn:
      'The inverse f⁻¹ undoes f: if f(a) = b then f⁻¹(b) = a, so the domain of f⁻¹ is the range of f and its range is the domain of f. A function has an inverse when it is one-to-one, checked with the horizontal-line test. To find f⁻¹, write y = f(x), make x the subject, then swap the variables. The graph of f⁻¹ is the reflection of f in the line y = x, and f and g are inverses when (f∘g)(x) = (g∘f)(x) = x (the identity function). Finding an inverse can give a radical function: one that contains a root of an algebraic expression.',
    keyConceptsAr: ['العلاقة العكسية', 'الاقتران العكسي f⁻¹', 'اقتران واحد لواحد', 'اختبار الخط الأفقي', 'الاقتران المحايد', 'الانعكاس حول المستقيم y = x', 'الاقتران الجذري'],
    keyConceptsEn: ['Inverse relation', 'Inverse function f⁻¹', 'One-to-one function', 'Horizontal-line test', 'Identity function', 'Reflection in the line y = x', 'Radical function'],
    keyTerms: [
      { ar: 'الاقتران العكسي', en: 'Inverse Function', definitionAr: 'f⁻¹ الاقتران الذي يعكس عمل f، فيكون (f∘f⁻¹)(x) = (f⁻¹∘f)(x) = x', definitionEn: 'f⁻¹ undoes f, so (f∘f⁻¹)(x) = (f⁻¹∘f)(x) = x' },
      { ar: 'اقتران واحد لواحد', en: 'One-to-One Function', definitionAr: 'اقتران لا يرتبط فيه عنصران مختلفان من المجال بالعنصر نفسه من المدى؛ ولا يقطع أي خط أفقي تمثيله البياني في أكثر من نقطة', definitionEn: 'A function where no two domain elements share an image; no horizontal line meets its graph more than once' },
      { ar: 'الاقتران الجذري', en: 'Radical Function', definitionAr: 'اقتران يحوي جذرًا لمقدار جبري؛ مجال الجذر التربيعي القيم التي تجعل ما تحت الجذر ≥ 0، ومجال الجذر ذي الدليل الفردي جميع الأعداد الحقيقية', definitionEn: 'A function containing a root of an algebraic expression; a square root needs the radicand ≥ 0, an odd-index root is defined for all reals' },
    ],
    examplesAr: ['عكس f(x) = 4x − 20 هو f⁻¹(x) = (x + 20)/4', 'f(x) = 3x² − 4, x ≥ 0 واحد لواحد، وعكسه f⁻¹(x) = √((x + 4)/3)'],
    examplesEn: ['The inverse of f(x) = 4x − 20 is f⁻¹(x) = (x + 20)/4', 'f(x) = 3x² − 4, x ≥ 0 is one-to-one, with inverse f⁻¹(x) = √((x + 4)/3)'],
  },
  {
    id: 'kbl-math-1-5',
    unitId: 'kbu-math-1',
    order: 5,
    titleAr: 'المتتاليات',
    titleEn: 'Sequences',
    summaryAr:
      'المتتالية هي مجموعة مرتبة من الأعداد تُسمى حدودها. تُستنتج القاعدة العامة لمتتالية تربيعية بحساب الفروق الأولى (غير ثابتة) والفروق الثانية (ثابتة). للمتتالية التكعيبية تكون الفروق الثالثة ثابتة. تُستخدم القاعدة العامة للتنبؤ بأي حد.',
    summaryEn:
      'A sequence is an ordered list of numbers called terms. For a quadratic sequence, first differences are not constant but second differences are constant. For a cubic sequence, third differences are constant. The general rule aₙ lets you find any term without listing all preceding ones.',
    keyConceptsAr: ['المتتالية التربيعية: الفروق الثانية ثابتة', 'المتتالية التكعيبية: الفروق الثالثة ثابتة', 'الفروق الأولى والثانية والثالثة', 'القاعدة العامة للحد العام aₙ', 'استنتاج المعاملات من الفروق'],
    keyConceptsEn: ['Quadratic sequence: constant second differences', 'Cubic sequence: constant third differences', 'First, second, and third differences', 'General term rule aₙ', 'Deducing coefficients from differences'],
    keyTerms: [
      { ar: 'المتتالية', en: 'Sequence', definitionAr: 'مجموعة مرتبة من الأعداد تُسمى حدودها: a₁, a₂, a₃, ...', definitionEn: 'An ordered list of numbers called terms: a₁, a₂, a₃, ...' },
      { ar: 'الفروق الأولى', en: 'First Differences', definitionAr: 'الفرق بين كل حد والحد الذي يليه في المتتالية', definitionEn: 'The difference between each term and the next term in the sequence' },
      { ar: 'الفروق الثانية', en: 'Second Differences', definitionAr: 'الفرق بين الفروق الأولى المتتالية؛ تكون ثابتة في المتتالية التربيعية', definitionEn: 'Differences of the first differences; constant in a quadratic sequence' },
    ],
    rulesAr: [
      'متتالية تربيعية: aₙ = an² + bn + c حيث الفروق الثانية = 2a',
      'متتالية تكعيبية: aₙ = an³ + bn² + cn + d',
      'لإيجاد a: 2a = الفرق الثاني الثابت',
    ],
    rulesEn: [
      'Quadratic sequence: aₙ = an² + bn + c where second difference = 2a',
      'Cubic sequence: aₙ = an³ + bn² + cn + d',
      'To find a in quadratic: 2a = constant second difference',
    ],
    examplesAr: ['المتتالية 3, 7, 13, 21: فروق أولى 4,6,8 وفروق ثانية 2,2 → تربيعية. 2a=2 → a=1، القاعدة: n²+n+1'],
    examplesEn: ['Sequence 3, 7, 13, 21: first differences 4,6,8 and second differences 2,2 → quadratic. 2a=2 → a=1, rule: n²+n+1'],
  },

  // ── Unit 6: Derivatives (المشتقات) ────────────────────
  {
    id: 'kbl-math-2-1',
    unitId: 'kbu-math-2',
    order: 1,
    titleAr: 'تقدير ميل المنحنى',
    titleEn: 'Estimating the Slope of a Curve',
    summaryAr:
      // «touches the curve at that point only» is false in general — the
      // book's own figure (math S2 p.57) shows a tangent crossing the cubic.
      'ميل المنحنى عند نقطة واقعة عليه يساوي ميل المماس عند تلك النقطة، لذا يختلف ميل المنحنى من نقطة إلى أخرى. لتقدير الميل: نرسم المماس عند النقطة، ونختار نقطتين عليه ثم نحسب ميله. تطبيق: السرعة المتجهة اللحظية تساوي ميل منحنى (الموقع-الزمن) عند تلك اللحظة، والتسارع اللحظي يساوي ميل منحنى (السرعة-الزمن).',
    summaryEn:
      'The slope of a curve at a point is defined as the slope of the tangent line at that point. To estimate it: draw the tangent graphically, pick two points on it, and calculate m = (y₂−y₁)/(x₂−x₁). Application: instantaneous velocity equals the slope of the position-time curve at that moment.',
    keyConceptsAr: ['المماس عند نقطة: المستقيم الذي ميله يساوي ميل المنحنى عند تلك النقطة', 'ميل المنحنى عند نقطة = ميل المماس', 'تقدير الميل بيانيًا', 'السرعة المتجهة اللحظية', 'التسارع اللحظي', 'القاطع يصبح مماسًا عند تقليص الفترة الزمنية'],
    keyConceptsEn: ['Tangent at a point: the line whose slope equals the curve’s slope there', 'Slope of curve at a point = slope of tangent', 'Graphical estimation of slope', 'Instantaneous velocity', 'Instantaneous acceleration', 'Secant line approaches tangent as interval shrinks'],
    keyTerms: [
      { ar: 'المماس', en: 'Tangent Line', definitionAr: 'المستقيم الذي ميله يساوي ميل المنحنى عند نقطة التماس؛ وقد يقطع المنحنى في نقطة أخرى', definitionEn: "The line whose slope equals the curve's slope at the point of tangency; it may cross the curve elsewhere" },
      { ar: 'القاطع', en: 'Secant Line', definitionAr: 'مستقيم يمر بنقطتين على المنحنى، ويُستخدم لتقريب المماس', definitionEn: 'A line passing through two points on a curve, used to approximate the tangent' },
      { ar: 'السرعة اللحظية', en: 'Instantaneous Velocity', definitionAr: 'السرعة عند لحظة زمنية محددة، تساوي ميل مماس منحنى الموقع-الزمن', definitionEn: 'Speed at a specific instant, equal to the slope of the position-time curve at that moment' },
    ],
    rulesAr: ['ميل المستقيم = (y₂ − y₁) / (x₂ − x₁)', 'ميل المنحنى عند نقطة ≈ ميل مماسه عند تلك النقطة'],
    rulesEn: ['Slope of line = (y₂ − y₁) / (x₂ − x₁)', 'Slope of curve at a point ≈ slope of its tangent at that point'],
    examplesAr: ['إذا كان s(t) = 4.9t²، فإن السرعة اللحظية عند t=3 تُقدَّر برسم المماس وحساب ميله'],
    examplesEn: ['If s(t) = 4.9t², instantaneous velocity at t=3 is estimated by drawing the tangent and computing its slope'],
  },
  {
    id: 'kbl-math-2-2',
    unitId: 'kbu-math-2',
    order: 2,
    titleAr: 'الاشتقاق',
    titleEn: 'Differentiation',
    summaryAr:
      'المشتقة هي مقياس دقيق لمعدل تغير الاقتران. قواعد الاشتقاق: مشتقة الثابت = 0، مشتقة xⁿ = nxⁿ⁻¹، مشتقة مجموع أو فرق اقترانين = مجموع أو فرق مشتقتيهما. المشتقة = ميل المماس في أي نقطة على المنحنى.',
    summaryEn:
      "The derivative measures the exact rate of change of a function. Rules: derivative of a constant = 0, derivative of xⁿ = nxⁿ⁻¹, derivative of a sum/difference = sum/difference of derivatives. f'(x) gives the slope of the tangent at any point.",
    keyConceptsAr: ['المشتقة f\'(x): معدل التغير الفوري', 'قاعدة القوة: d/dx(xⁿ) = nxⁿ⁻¹', 'قاعدة الثابت: d/dx(c) = 0', 'قاعدة المجموع: (f+g)\' = f\' + g\'', 'مشتقة الضرب بثابت: d/dx(cf) = cf\''],
    keyConceptsEn: ["Derivative f'(x): instantaneous rate of change", "Power rule: d/dx(xⁿ) = nxⁿ⁻¹", "Constant rule: d/dx(c) = 0", "Sum rule: (f+g)' = f' + g'", "Constant multiple rule: d/dx(cf) = cf'"],
    keyTerms: [
      { ar: 'المشتقة', en: 'Derivative', definitionAr: 'معدل التغير الفوري للاقتران عند نقطة ما، يساوي ميل المماس', definitionEn: "The instantaneous rate of change of a function at a point, equal to the tangent slope" },
      { ar: 'قاعدة القوة', en: 'Power Rule', definitionAr: 'إذا f(x) = xⁿ فإن f\'(x) = nxⁿ⁻¹', definitionEn: "If f(x) = xⁿ then f'(x) = nxⁿ⁻¹" },
    ],
    rulesAr: ['d/dx(c) = 0', 'd/dx(xⁿ) = nxⁿ⁻¹', 'd/dx(cf(x)) = c·f\'(x)', 'd/dx(f ± g) = f\' ± g\''],
    rulesEn: ['d/dx(c) = 0', 'd/dx(xⁿ) = nxⁿ⁻¹', "d/dx(cf(x)) = c·f'(x)", "d/dx(f ± g) = f' ± g'"],
    examplesAr: ['f(x) = x³ → f\'(x) = 3x²', 'f(x) = 4x² + 3x − 1 → f\'(x) = 8x + 3', 'f(x) = 5 → f\'(x) = 0'],
    examplesEn: ["f(x) = x³ → f'(x) = 3x²", "f(x) = 4x² + 3x − 1 → f'(x) = 8x + 3", "f(x) = 5 → f'(x) = 0"],
  },
  {
    id: 'kbl-math-2-3',
    unitId: 'kbu-math-2',
    order: 3,
    titleAr: 'القيم العظمى والقيم الصغرى',
    titleEn: 'Maximum and Minimum Values',
    summaryAr:
      'القيمة العظمى المحلية هي أعلى قيمة للاقتران في منطقة معينة، والقيمة الصغرى المحلية هي أدنى قيمة. تقع عند النقاط الحرجة حيث f\'(x) = 0. لتحديد النوع: إذا تغيرت إشارة f\'(x) من + إلى − فالنقطة عظمى، ومن − إلى + فالنقطة صغرى.',
    summaryEn:
      "A local maximum is the highest value in a region; a local minimum is the lowest. Both occur at critical points where f'(x) = 0. To classify: if f'(x) changes from + to − it's a maximum; from − to + it's a minimum. Used in optimization problems.",
    keyConceptsAr: ['النقاط الحرجة: f\'(x) = 0', 'القيمة العظمى المحلية', 'القيمة الصغرى المحلية', 'اختبار إشارة المشتقة', 'مسائل التحسين (الأمثلية)'],
    keyConceptsEn: ["Critical points: f'(x) = 0", 'Local maximum', 'Local minimum', "Sign test of derivative", 'Optimization problems'],
    keyTerms: [
      { ar: 'النقطة الحرجة', en: 'Critical Point', definitionAr: 'نقطة x₀ حيث f\'(x₀) = 0، قد تكون قيمة عظمى أو صغرى أو نقطة انعطاف', definitionEn: "A point x₀ where f'(x₀) = 0; may be a max, min, or inflection point" },
      { ar: 'القيمة العظمى المحلية', en: 'Local Maximum', definitionAr: 'قيمة الاقتران عند نقطة تكون أكبر من قيمه في محيطها', definitionEn: 'Function value at a point that is greater than values in its neighborhood' },
      { ar: 'القيمة الصغرى المحلية', en: 'Local Minimum', definitionAr: 'قيمة الاقتران عند نقطة تكون أصغر من قيمه في محيطها', definitionEn: 'Function value at a point that is less than values in its neighborhood' },
    ],
    rulesAr: ['أجد النقاط الحرجة بحل f\'(x) = 0', 'قبل النقطة الحرجة: f\'(x) > 0 وبعدها f\'(x) < 0 → عظمى', 'قبل النقطة الحرجة: f\'(x) < 0 وبعدها f\'(x) > 0 → صغرى'],
    rulesEn: ["Find critical points by solving f'(x) = 0", "f' changes from + to − → local maximum", "f' changes from − to + → local minimum"],
    examplesAr: ['f(x) = −x² + 4x: f\'(x) = −2x + 4 = 0 → x = 2، قيمة عظمى = f(2) = 4'],
    examplesEn: ["f(x) = −x² + 4x: f'(x) = −2x + 4 = 0 → x = 2, maximum value = f(2) = 4"],
  },

  // ── Unit 7: Vectors (المتجهات) ─────────────────────────
  {
    id: 'kbl-math-3-1',
    unitId: 'kbu-math-3',
    order: 1,
    titleAr: 'المتجهات في المستوى الإحداثي',
    titleEn: 'Vectors in the Coordinate Plane',
    summaryAr:
      // Math S2 p.80 terms. Unit vectors are not in the book, and equal
      // vectors are the next lesson (p.88).
      'المتجه كمية تمتلك مقدارًا واتجاهًا، ويُمثَّل بقطعة مستقيمة موجَّهة من نقطة البداية إلى نقطة النهاية. الصورة الإحداثية للمتجه v = ⟨v₁, v₂⟩ حيث v₁ المركبة الأفقية و v₂ المركبة الرأسية، ويكون المتجه في الوضع القياسي إذا بدأ من نقطة الأصل (متجه الموقع). مقدار المتجه: |v| = √(v₁² + v₂²)، ويُحدَّد اتجاهه بالزاوية التي يصنعها مع الأفقي. ومن تطبيقاته السرعة المتجهة.',
    summaryEn:
      'A vector has both magnitude and direction and is drawn as a directed segment from initial to terminal point. Component form v = ⟨v₁, v₂⟩, with v₁ the horizontal and v₂ the vertical component; a vector starting at the origin is in standard position (a position vector). Magnitude: |v| = √(v₁² + v₂²); its direction is the angle it makes with the horizontal. Velocity is one application.',
    keyConceptsAr: ['المقدار والاتجاه', 'المركبة الأفقية والمركبة الرأسية', 'الصورة الإحداثية ⟨v₁, v₂⟩', 'الوضع القياسي ومتجه الموقع', 'مقدار المتجه |v|', 'الاتجاه (الزاوية مع الأفقي)', 'السرعة المتجهة'],
    keyConceptsEn: ['Magnitude and direction', 'Horizontal and vertical components', 'Component form ⟨v₁, v₂⟩', 'Standard position and position vector', 'Magnitude |v|', 'Direction (angle with the horizontal)', 'Velocity'],
    keyTerms: [
      { ar: 'المتجه', en: 'Vector', definitionAr: 'كمية لها مقدار واتجاه، تُمثَّل بسهم من نقطة البداية إلى نقطة النهاية', definitionEn: 'A quantity with both magnitude and direction, represented by an arrow from initial to terminal point' },
      { ar: 'مقدار المتجه', en: 'Magnitude', definitionAr: 'طول المتجه: |v| = √(v₁² + v₂²)', definitionEn: 'The length of a vector: |v| = √(v₁² + v₂²)' },
      { ar: 'متجه الموقع', en: 'Position Vector', definitionAr: 'متجه في الوضع القياسي، نقطة بدايته نقطة الأصل', definitionEn: 'A vector in standard position, starting at the origin' },
    ],
    rulesAr: ['إذا كانت نقطة البداية P₁(x₁,y₁) ونهاية P₂(x₂,y₂) فإن v = ⟨x₂−x₁, y₂−y₁⟩', '|v| = √(v₁² + v₂²)'],
    rulesEn: ['If initial point P₁(x₁,y₁) and terminal point P₂(x₂,y₂) then v = ⟨x₂−x₁, y₂−y₁⟩', '|v| = √(v₁² + v₂²)'],
    examplesAr: ['v = ⟨3, 4⟩: |v| = √(9+16) = √25 = 5', 'من P₁(1,2) إلى P₂(4,6): v = ⟨3, 4⟩'],
    examplesEn: ['v = ⟨3, 4⟩: |v| = √(9+16) = 5', 'From P₁(1,2) to P₂(4,6): v = ⟨3, 4⟩'],
  },
  {
    id: 'kbl-math-3-2',
    unitId: 'kbu-math-3',
    order: 2,
    titleAr: 'جمع المتجهات وطرحها',
    titleEn: 'Vector Addition and Subtraction',
    summaryAr:
      'جمع متجهَين: نجمع المركبات المتناظرة. طرح متجهَين: نطرح المركبات المتناظرة. الضرب بثابت: نضرب كل مركبة بالثابت. القانون الهندسي: بالمثلث أو متوازي الأضلاع. المتجه الصفري: ⟨0, 0⟩ هو المحايد للجمع.',
    summaryEn:
      'To add vectors: add corresponding components. To subtract: subtract components. Scalar multiplication: multiply each component by the scalar. Geometric method: triangle or parallelogram law. Zero vector ⟨0,0⟩ is the additive identity.',
    keyConceptsAr: ['جمع المتجهات: ⟨a₁+b₁, a₂+b₂⟩', 'طرح المتجهات: ⟨a₁−b₁, a₂−b₂⟩', 'الضرب بثابت: k⟨v₁, v₂⟩ = ⟨kv₁, kv₂⟩', 'قانون المثلث وقانون متوازي الأضلاع', 'المتجه الصفري ⟨0,0⟩'],
    keyConceptsEn: ['Vector addition: ⟨a₁+b₁, a₂+b₂⟩', 'Vector subtraction: ⟨a₁−b₁, a₂−b₂⟩', 'Scalar multiplication: k⟨v₁,v₂⟩ = ⟨kv₁,kv₂⟩', 'Triangle and parallelogram laws', 'Zero vector ⟨0,0⟩'],
    keyTerms: [
      { ar: 'الضرب القياسي للمتجه بثابت', en: 'Scalar Multiplication', definitionAr: 'ضرب كل مركبة من مركبات المتجه في الثابت: k⟨v₁,v₂⟩ = ⟨kv₁,kv₂⟩', definitionEn: 'Multiplying each component by a scalar: k⟨v₁,v₂⟩ = ⟨kv₁,kv₂⟩' },
    ],
    rulesAr: ['a + b = ⟨a₁+b₁, a₂+b₂⟩', 'a − b = ⟨a₁−b₁, a₂−b₂⟩', 'k·a = ⟨ka₁, ka₂⟩', '|ka| = |k|·|a|'],
    rulesEn: ['a + b = ⟨a₁+b₁, a₂+b₂⟩', 'a − b = ⟨a₁−b₁, a₂−b₂⟩', 'k·a = ⟨ka₁, ka₂⟩', '|ka| = |k|·|a|'],
    examplesAr: ['⟨2,3⟩ + ⟨1,−1⟩ = ⟨3,2⟩', '3·⟨2,4⟩ = ⟨6,12⟩', '⟨5,2⟩ − ⟨3,4⟩ = ⟨2,−2⟩'],
    examplesEn: ['⟨2,3⟩ + ⟨1,−1⟩ = ⟨3,2⟩', '3·⟨2,4⟩ = ⟨6,12⟩', '⟨5,2⟩ − ⟨3,4⟩ = ⟨2,−2⟩'],
  },
  {
    id: 'kbl-math-3-3',
    unitId: 'kbu-math-3',
    order: 3,
    titleAr: 'الضرب القياسي (الداخلي)',
    titleEn: 'Dot Product (Scalar Product)',
    summaryAr:
      'الضرب القياسي لمتجهَين ينتج عددًا حقيقيًا: a·b = a₁b₁ + a₂b₂. العلاقة مع الزاوية: a·b = |a||b| cos θ. إذا كان a·b = 0 فإن المتجهَين متعامدان (θ = 90°). يُستخدم لإيجاد الزاوية بين متجهَين.',
    summaryEn:
      'The dot product of two vectors produces a scalar: a·b = a₁b₁ + a₂b₂. Related to the angle: a·b = |a||b| cos θ. If a·b = 0 the vectors are perpendicular (θ = 90°). Used to find the angle between two vectors.',
    keyConceptsAr: ['الضرب القياسي: a·b = a₁b₁ + a₂b₂', 'العلاقة بالزاوية: cos θ = (a·b)/(|a||b|)', 'الشرط للتعامد: a·b = 0', 'إيجاد الزاوية بين متجهَين'],
    keyConceptsEn: ['Dot product: a·b = a₁b₁ + a₂b₂', 'Angle relation: cos θ = (a·b)/(|a||b|)', 'Perpendicularity condition: a·b = 0', 'Finding angle between two vectors'],
    keyTerms: [
      { ar: 'الضرب القياسي (الداخلي)', en: 'Dot Product', definitionAr: 'حاصل ضرب متجهَين يساوي a₁b₁ + a₂b₂، وهو عدد حقيقي', definitionEn: 'Product of two vectors giving a scalar: a₁b₁ + a₂b₂' },
    ],
    rulesAr: ['a·b = a₁b₁ + a₂b₂', 'cos θ = (a·b) / (|a|·|b|)', 'a ⊥ b ↔ a·b = 0'],
    rulesEn: ['a·b = a₁b₁ + a₂b₂', 'cos θ = (a·b) / (|a|·|b|)', 'a ⊥ b ↔ a·b = 0'],
    examplesAr: ['a=⟨2,3⟩ و b=⟨4,−1⟩: a·b = 8+(−3) = 5', 'a=⟨1,0⟩ و b=⟨0,1⟩: a·b=0 → متعامدان'],
    examplesEn: ['a=⟨2,3⟩ and b=⟨4,−1⟩: a·b = 8+(−3) = 5', 'a=⟨1,0⟩ and b=⟨0,1⟩: a·b=0 → perpendicular'],
  },

  // ── Unit 8: Statistics and Probability ────────────────
  {
    id: 'kbl-math-8-0',
    unitId: 'kbu-math-8',
    order: 1,
    titleAr: 'أشكال الانتشار',
    titleEn: 'Scatter Plots',
    summaryAr:
      'شكل الانتشار هو تمثيل بياني لمجموعة من الأزواج المرتبة (x, y) يكشف عن العلاقة بين متغيرَين. إذا ارتفعت قيم y مع x → ارتباط موجب. إذا انخفضت → ارتباط سالب. المستقيم الأفضل مطابقة يصف العلاقة ويُستخدم للتنبؤ.',
    summaryEn:
      'A scatter plot shows ordered pairs (x,y) to reveal the relationship between two variables. If y increases as x increases → positive correlation. If y decreases → negative correlation. The line of best fit describes the relationship and is used for prediction.',
    keyConceptsAr: ['شكل الانتشار (scatter plot)', 'الارتباط الموجب والسالب والمنعدم', 'المستقيم الأفضل مطابقة (خط الانحدار)', 'استعمال المستقيم للتنبؤ', 'برمجية جيوجبرا لرسم خط الانحدار'],
    keyConceptsEn: ['Scatter plot', 'Positive, negative, and zero correlation', 'Line of best fit (regression line)', 'Using the line for prediction', 'GeoGebra for drawing regression line'],
    keyTerms: [
      { ar: 'شكل الانتشار', en: 'Scatter Plot', definitionAr: 'تمثيل بياني تُوضع فيه نقاط البيانات كأزواج مرتبة لإظهار العلاقة بين متغيرَين', definitionEn: 'A graph where data points are plotted as ordered pairs to show the relationship between two variables' },
      { ar: 'المستقيم الأفضل مطابقة', en: 'Line of Best Fit', definitionAr: 'مستقيم يمر بأقرب مسافة ممكنة من جميع نقاط شكل الانتشار', definitionEn: 'A line that passes as close as possible to all points in a scatter plot' },
      { ar: 'الارتباط', en: 'Correlation', definitionAr: 'العلاقة بين المتغيرَين: موجب (تزامن الارتفاع) أو سالب (تعاكس) أو منعدم', definitionEn: 'The relationship between variables: positive (both rise), negative (opposite), or no correlation' },
    ],
    examplesAr: ['درجات الطلبة في الرياضيات والعلوم: ارتباط موجب → نقاط تتجه للأعلى يمينًا'],
    examplesEn: ['Student scores in Maths and Science: positive correlation → points trend up to the right'],
  },
  {
    id: 'kbl-math-8-02',
    unitId: 'kbu-math-8',
    order: 2,
    titleAr: 'المنحنى التكراري التراكمي',
    titleEn: 'Cumulative Frequency Graph',
    summaryAr:
      'المنحنى التكراري التراكمي يُمثِّل العلاقة بين التكرار التراكمي والحدود العليا للفئات. يُستخدم لإيجاد الربيعيات (Q1, Q2, Q3) والمئينات. الربيع الأول Q1: 25% من البيانات تحته. الوسيط Q2: 50%. الربيع الثالث Q3: 75%.',
    summaryEn:
      'The cumulative frequency graph plots cumulative frequency against upper class boundaries. Used to find quartiles (Q1, Q2, Q3) and percentiles. Q1: 25% of data below it. Median Q2: 50%. Q3: 75%. Interquartile range = Q3 − Q1.',
    keyConceptsAr: ['التكرار التراكمي', 'الحدود العليا للفئات', 'الربيعيات Q1 و Q2 و Q3', 'المئينات', 'المدى الربيعي = Q3 − Q1'],
    keyConceptsEn: ['Cumulative frequency', 'Upper class boundaries', 'Quartiles Q1, Q2, Q3', 'Percentiles', 'Interquartile range = Q3 − Q1'],
    keyTerms: [
      { ar: 'التكرار التراكمي', en: 'Cumulative Frequency', definitionAr: 'مجموع التكرارات من بداية البيانات حتى الفئة الحالية', definitionEn: 'The running total of frequencies from the start of the data up to the current class' },
      { ar: 'الربيعيات', en: 'Quartiles', definitionAr: 'Q1 و Q2 و Q3: قيم تقسم البيانات إلى أرباع متساوية', definitionEn: 'Q1, Q2, Q3: values dividing the data into four equal parts' },
      { ar: 'المدى الربيعي', en: 'Interquartile Range (IQR)', definitionAr: 'المدى الربيعي = Q3 − Q1، يقيس تشتت النصف الأوسط من البيانات', definitionEn: 'IQR = Q3 − Q1, measures the spread of the middle 50% of data' },
    ],
    rulesAr: ['أرسم المنحنى بوضع الحدود العليا على المحور الأفقي والتكرار التراكمي على العمودي', 'Q1 عند 25% من المجموع الكلي، Q2 عند 50%، Q3 عند 75%'],
    rulesEn: ['Plot cumulative frequency against upper class boundaries', 'Q1 at 25% of total, Q2 at 50%, Q3 at 75%'],
  },
  {
    id: 'kbl-math-8-03',
    unitId: 'kbu-math-8',
    order: 3,
    titleAr: 'مقاييس التشتت للجداول التكرارية ذات الفئات',
    titleEn: 'Measures of Dispersion for Grouped Data',
    summaryAr:
      // Math S2 pp.124–125: the lesson estimates variance and standard
      // deviation from a grouped frequency table, using class centres.
      'نقدّر التباين والانحراف المعياري لبيانات منظمة في جدول تكراري ذي فئات بالنظر إلى جميع القيم في الفئة على أنها ممثلة بمركز الفئة x. الوسط الحسابي μ = Σ(x × f) / Σf، والتباين σ² = Σ((x − μ)² × f) / Σf، والانحراف المعياري هو الجذر التربيعي للتباين.',
    summaryEn:
      'We estimate the variance and standard deviation of data in a grouped frequency table by treating every value in a class as its class centre x. Mean μ = Σ(x × f) / Σf, variance σ² = Σ((x − μ)² × f) / Σf, and the standard deviation is the square root of the variance.',
    keyConceptsAr: ['مركز الفئة ممثلًا لقيمها', 'الوسط الحسابي للجدول التكراري ذي الفئات', 'التباين للجدول التكراري ذي الفئات', 'الانحراف المعياري = الجذر التربيعي للتباين', 'مجموع الانحرافات عن الوسط الحسابي = صفر'],
    keyConceptsEn: ['Class centre representing its values', 'Mean of a grouped frequency table', 'Variance of a grouped frequency table', 'Standard deviation = square root of variance', 'Deviations from the mean sum to zero'],
    keyTerms: [
      { ar: 'التباين', en: 'Variance', definitionAr: 'الوسط الحسابي لمربعات انحرافات القيم عن وسطها الحسابي', definitionEn: 'The mean of the squared deviations of the values from their mean' },
      { ar: 'الانحراف المعياري', en: 'Standard Deviation', definitionAr: 'الجذر التربيعي للتباين', definitionEn: 'The square root of the variance' },
    ],
    rulesAr: ['μ = Σ(x × f) / Σf حيث x مركز الفئة و f تكرارها', 'σ² = Σ((x − μ)² × f) / Σf', 'σ = √σ²'],
    rulesEn: ['μ = Σ(x × f) / Σf where x is the class centre and f its frequency', 'σ² = Σ((x − μ)² × f) / Σf', 'σ = √σ²'],
  },
  {
    id: 'kbl-math-8-1',
    unitId: 'kbu-math-8',
    order: 4,
    titleAr: 'مفاهيم الاحتمال الأساسية',
    titleEn: 'Basic Concepts of Probability',
    summaryAr:
      'التجربة العشوائية هي تجربة لا يمكن التنبؤ بنتيجتها. فضاء العينة (Ω) هو مجموعة جميع النتائج الممكنة. الحادث هو جزء من فضاء العينة. احتمال الحادث E: P(E) = n(E) / n(Ω). احتمال أي حادث يقع بين 0 و1.',
    summaryEn:
      'A random experiment is one whose outcome cannot be predicted. The sample space Ω is the set of all possible outcomes. An event E is a subset of the sample space. Probability: P(E) = n(E)/n(Ω). For any event: 0 ≤ P(E) ≤ 1.',
    keyConceptsAr: ['التجربة العشوائية', 'فضاء العينة Ω', 'الحادث البسيط والمركب', 'P(E) = n(E)/n(Ω)', 'متممة الحادث: P(Ā) = 1 − P(A)'],
    keyConceptsEn: ['Random experiment', 'Sample space Ω', 'Simple and compound events', 'P(E) = n(E)/n(Ω)', 'Complement: P(Ā) = 1 − P(A)'],
    keyTerms: [
      { ar: 'فضاء العينة', en: 'Sample Space', definitionAr: 'مجموعة جميع النتائج الممكنة للتجربة العشوائية، يرمز لها بـ Ω', definitionEn: 'The set of all possible outcomes of a random experiment, denoted Ω' },
      { ar: 'الحادث', en: 'Event', definitionAr: 'جزء (مجموعة جزئية) من فضاء العينة', definitionEn: 'A subset of the sample space' },
      { ar: 'متممة الحادث', en: 'Complementary Event', definitionAr: 'P(Ā) = 1 − P(A): احتمال عدم وقوع الحادث A', definitionEn: "P(Ā) = 1 − P(A): the probability that event A does not occur" },
    ],
    rulesAr: ['P(E) = n(E) / n(Ω)', 'P(Ā) = 1 − P(A)', '0 ≤ P(E) ≤ 1', 'P(Ω) = 1', 'P(∅) = 0'],
    rulesEn: ['P(E) = n(E) / n(Ω)', 'P(Ā) = 1 − P(A)', '0 ≤ P(E) ≤ 1', 'P(Ω) = 1', 'P(∅) = 0'],
  },
  {
    id: 'kbl-math-8-2',
    unitId: 'kbu-math-8',
    order: 5,
    titleAr: 'الحوادث المتنافية وغير المتنافية',
    titleEn: 'Mutually Exclusive and Non-Exclusive Events',
    summaryAr:
      'الحادثان المتنافيان A وB لا يمكن وقوعهما معًا: A ∩ B = ∅، P(A ∪ B) = P(A) + P(B). غير المتنافيَين يمكنهما الوقوع معًا: P(A ∪ B) = P(A) + P(B) − P(A ∩ B).',
    summaryEn:
      'Two events A and B are mutually exclusive if A ∩ B = ∅: P(A ∪ B) = P(A) + P(B). Non-mutually exclusive events can occur together: P(A ∪ B) = P(A) + P(B) − P(A ∩ B). This avoids double-counting the intersection.',
    keyConceptsAr: ['الحوادث المتنافية: A ∩ B = ∅', 'P(A ∪ B) = P(A) + P(B) للمتنافية', 'P(A ∪ B) = P(A) + P(B) − P(A ∩ B) لغير المتنافية'],
    keyConceptsEn: ['Mutually exclusive: A ∩ B = ∅', 'P(A ∪ B) = P(A) + P(B) for mutually exclusive', 'P(A ∪ B) = P(A) + P(B) − P(A ∩ B) for non-exclusive'],
    keyTerms: [
      { ar: 'الحوادث المتنافية', en: 'Mutually Exclusive Events', definitionAr: 'حادثان لا يمكن وقوعهما معًا في نفس الوقت: A ∩ B = ∅', definitionEn: 'Two events that cannot occur at the same time: A ∩ B = ∅' },
    ],
    rulesAr: ['للمتنافية: P(A ∪ B) = P(A) + P(B)', 'لغير المتنافية: P(A ∪ B) = P(A) + P(B) − P(A ∩ B)', 'P(A ∩ B) = 0 إذا كانا متنافيَين'],
    rulesEn: ['Mutually exclusive: P(A ∪ B) = P(A) + P(B)', 'Non-exclusive: P(A ∪ B) = P(A) + P(B) − P(A ∩ B)', 'P(A ∩ B) = 0 if mutually exclusive'],
    examplesAr: ['إلقاء حجر نرد: ظهور 1 وعدد زوجي → متنافيان. P(A∪B) = 1/6 + 3/6 = 2/3'],
    examplesEn: ['Rolling a die: getting 1 AND getting an even number → mutually exclusive. P(A∪B) = 1/6 + 3/6 = 2/3'],
  },
  {
    id: 'kbl-math-8-3',
    unitId: 'kbu-math-8',
    order: 6,
    titleAr: 'احتمالات الحوادث المستقلة وغير المستقلة',
    titleEn: 'Independent and Dependent Events',
    summaryAr:
      'الحادثان المستقلان: وقوع أحدهما لا يؤثر على احتمال وقوع الآخر. P(A ∩ B) = P(A) × P(B). الحادثان غير المستقلَين (المتوقفَين): وقوع أحدهما يؤثر على الآخر. P(A ∩ B) = P(A) × P(B|A). الاحتمال الشرطي P(B|A): احتمال B بفرض وقوع A.',
    summaryEn:
      'Independent events: occurrence of one does not affect the other. P(A ∩ B) = P(A) × P(B). Dependent events: occurrence of one affects the other. P(A ∩ B) = P(A) × P(B|A). Conditional probability P(B|A): probability of B given A has occurred. Probability trees help organize multi-stage experiments.',
    keyConceptsAr: ['الحوادث المستقلة: P(A ∩ B) = P(A)·P(B)', 'الحوادث غير المستقلة', 'الاحتمال الشرطي P(B|A)', 'شجرة الاحتمالات', 'السحب بالإرجاع (مستقل) وبدون إرجاع (غير مستقل)'],
    keyConceptsEn: ['Independent events: P(A ∩ B) = P(A)·P(B)', 'Dependent events', 'Conditional probability P(B|A)', 'Probability tree', 'Sampling with replacement (independent) vs without (dependent)'],
    keyTerms: [
      { ar: 'الحوادث المستقلة', en: 'Independent Events', definitionAr: 'حادثان وقوع أحدهما لا يغيّر احتمال وقوع الآخر', definitionEn: 'Two events where the occurrence of one does not change the probability of the other' },
      { ar: 'الاحتمال الشرطي', en: 'Conditional Probability', definitionAr: 'P(B|A): احتمال وقوع B بشرط أن A قد وقع', definitionEn: 'P(B|A): probability of B given that A has occurred' },
    ],
    rulesAr: ['مستقلان: P(A ∩ B) = P(A) × P(B)', 'غير مستقلَين: P(A ∩ B) = P(A) × P(B|A)', 'P(B|A) = P(A ∩ B) / P(A)'],
    rulesEn: ['Independent: P(A ∩ B) = P(A) × P(B)', 'Dependent: P(A ∩ B) = P(A) × P(B|A)', 'P(B|A) = P(A ∩ B) / P(A)'],
    examplesAr: ['كيس فيه 5 كرات حمراء و3 خضراء، سحب كرتين بدون إرجاع: P(أحمر ثم أحمر) = (5/8)×(4/7) = 20/56'],
    examplesEn: ['Bag: 5 red + 3 green balls, drawing 2 without replacement: P(red then red) = (5/8)×(4/7) = 20/56'],
  },

  // ══════════════════════════════════════════════════════
  // MATH — SEMESTER 2
  // ══════════════════════════════════════════════════════

  // ── Unit 1: Equations (المعادلات) ──────────────────────
  {
    id: 'kbl-math-s2-1-1',
    unitId: 'kbu-math-s2-1',
    order: 1,
    titleAr: 'حل معادلات خاصة',
    titleEn: 'Solving Special Equations',
    summaryAr:
      'نتعلم حل معادلات أس المتغير فيها عدد صحيح موجب أكبر من 2، باستعمال التحليل وإخراج العامل المشترك الأكبر وخاصية الضرب الصفري. كذلك نحل معادلات يمكن تحويلها إلى صورة تربيعية بالتعويض (مثل x⁶ − 3x³ − 40 = 0 بتعويض u = x³).',
    summaryEn:
      'We solve equations where the variable exponent is a positive integer greater than 2, using factoring (GCF) and the zero-product property. Equations reducible to quadratic form (e.g. x⁶ − 3x³ − 40 = 0) are solved by substituting u = x³ then back-substituting.',
    keyConceptsAr: ['إخراج العامل المشترك الأكبر', 'خاصية الضرب الصفري', 'التحويل إلى الصورة التربيعية', 'التعويض u = xⁿ', 'التحليل إلى عوامل'],
    keyConceptsEn: ['Factoring out the GCF', 'Zero-product property', 'Reducing to quadratic form', 'Substitution u = xⁿ', 'Factoring into linear/quadratic factors'],
    keyTerms: [
      { ar: 'خاصية الضرب الصفري', en: 'Zero-Product Property', definitionAr: 'إذا كان ab = 0 فإن a = 0 أو b = 0', definitionEn: 'If ab = 0 then a = 0 or b = 0' },
      { ar: 'الصورة التربيعية', en: 'Quadratic Form', definitionAr: 'معادلة يمكن كتابتها كـ au² + bu + c = 0 بتعويض u = xⁿ', definitionEn: 'An equation that can be written as au² + bu + c = 0 by substituting u = xⁿ' },
    ],
    rulesAr: ['لحل x³ + 4x² − 5x = 0: أخرج x مشتركًا: x(x²+4x−5)=0 → x=0 أو حل x²+4x−5=0', 'لحل x⁶−3x³−40=0: ضع u=x³ → u²−3u−40=0 → حل u ثم x'],
    rulesEn: ['To solve x³+4x²−5x=0: factor x: x(x²+4x−5)=0 → x=0 or solve x²+4x−5=0', 'To solve x⁶−3x³−40=0: let u=x³ → u²−3u−40=0 → solve for u then x'],
    // Real roots only, as the book works it (math S1 p.9): x² + 9 = 0 has no real
    // solution, so the equation has the one root 2. Grade 10 has no complex numbers.
    examplesAr: ['x³−2x²+9x−18=0: بتجميع الحدود x²(x−2)+9(x−2)=0 → (x−2)(x²+9)=0 → x=2، ولا يوجد حل حقيقي للمعادلة x²+9=0، فللمعادلة جذر واحد هو 2', 'x⁶−3x³−40=0: u=x³ → (u−8)(u+5)=0 → x=2 أو x=∛(−5)'],
    examplesEn: ['x³−2x²+9x−18=0: grouping gives x²(x−2)+9(x−2)=0 → (x−2)(x²+9)=0 → x=2; x²+9=0 has no real solution, so the equation has the one root 2', 'x⁶−3x³−40=0: u=x³ → (u−8)(u+5)=0 → x=2 or x=∛(−5)'],
  },
  {
    id: 'kbl-math-s2-1-2',
    unitId: 'kbu-math-s2-1',
    order: 2,
    titleAr: 'حل نظام مكون من معادلة خطية ومعادلة تربيعية',
    titleEn: 'Solving a System: Linear and Quadratic Equations',
    summaryAr:
      'نحل نظامًا يتكون من معادلة خطية ومعادلة تربيعية بطريقة التعويض: نعزل المتغير من الخطية ونعوضه في التربيعية. الحلول الممكنة: لا يوجد حل (لا تتقاطع)، حل واحد (تتماس)، أو حلان (تتقاطعان في نقطتين).',
    summaryEn:
      'To solve a system of one linear and one quadratic equation, use substitution: isolate a variable from the linear equation and substitute into the quadratic. Solutions: no solution (no intersection), one solution (tangent), or two solutions (two intersection points).',
    keyConceptsAr: ['طريقة التعويض في أنظمة المعادلات', 'نظام خطي-تربيعي', 'الحلول الممكنة: 0 أو 1 أو 2', 'التحقق من الحل بالتعويض', 'تمثيل الحل بيانيًا'],
    keyConceptsEn: ['Substitution method for systems', 'Linear-quadratic system', 'Possible solutions: 0, 1, or 2', 'Checking solutions by substitution', 'Graphical representation of solutions'],
    keyTerms: [
      { ar: 'طريقة التعويض', en: 'Substitution Method', definitionAr: 'عزل متغير من معادلة وتعويضه في المعادلة الأخرى', definitionEn: 'Isolating a variable in one equation and substituting into the other' },
    ],
    rulesAr: ['الخطوات: 1) عزل y من المعادلة الخطية 2) تعويضه في التربيعية 3) حل المعادلة الناتجة 4) إيجاد y لكل x'],
    rulesEn: ['Steps: 1) Isolate y from the linear equation 2) Substitute into quadratic 3) Solve resulting equation 4) Find y for each x'],
    examplesAr: ['y = 2x−5 و y = x²−5x+7: 2x−5 = x²−5x+7 → x²−7x+12=0 → x=3 أو x=4'],
    examplesEn: ['y = 2x−5 and y = x²−5x+7: 2x−5 = x²−5x+7 → x²−7x+12=0 → x=3 or x=4'],
  },
  {
    id: 'kbl-math-s2-1-3',
    unitId: 'kbu-math-s2-1',
    order: 3,
    titleAr: 'حل نظام مكون من معادلتين تربيعيتين',
    titleEn: 'Solving a System of Two Quadratic Equations',
    summaryAr:
      'نحل نظامًا من معادلتين تربيعيتين بطريقة التعويض أو الطرح. نطرح المعادلتين للتخلص من حد x² إذا كانا متساويَي المعاملات، فنحصل على معادلة خطية ثم نعوض للحصول على y.',
    summaryEn:
      'Solve a system of two quadratic equations by substitution or elimination. If both equations have the same x² coefficient, subtract to get a linear equation, then substitute back to find both variables.',
    keyConceptsAr: ['طريقة الطرح لإلغاء حد x²', 'طريقة التعويض في نظام تربيعي-تربيعي', 'عدد الحلول الممكنة: 0 أو 1 أو 2 أو 4', 'التحقق من الحل'],
    keyConceptsEn: ['Subtraction to eliminate x² term', 'Substitution in quadratic-quadratic system', 'Possible solutions: 0, 1, 2, or 4', 'Verifying solutions'],
    keyTerms: [
      { ar: 'طريقة الطرح', en: 'Elimination Method', definitionAr: 'طرح معادلة من أخرى للتخلص من متغير ما', definitionEn: 'Subtracting one equation from another to eliminate a variable' },
    ],
    rulesAr: ['إذا كان معامل x² متساويًا: اطرح المعادلتين للحصول على معادلة خطية في x وy'],
    rulesEn: ['If x² coefficients are equal: subtract equations to get a linear equation in x and y'],
  },

  // ── Unit 2: The Circle (الدائرة) ───────────────────────
  {
    id: 'kbl-math-s2-2-1',
    unitId: 'kbu-math-s2-2',
    order: 1,
    titleAr: 'أوتار الدائرة وأقطارها ومماساتها',
    titleEn: 'Chords, Diameters, and Tangents of a Circle',
    summaryAr:
      'الوتر قطعة مستقيمة تصل نقطتين على الدائرة. القطر أطول وتر ويمر بالمركز. المماس خط يلمس الدائرة في نقطة واحدة وهو عمودي على نصف القطر عند نقطة التماس. الأوتار المتساوية تبعد مسافات متساوية عن المركز.',
    summaryEn:
      'A chord connects two points on the circle. The diameter is the longest chord and passes through the center. A tangent touches the circle at exactly one point and is perpendicular to the radius at that point. Equal chords are equidistant from the center.',
    keyConceptsAr: ['الوتر: قطعة مستقيمة تصل نقطتين على الدائرة', 'القطر = أطول وتر = 2r', 'المماس عمودي على نصف القطر عند نقطة التماس', 'الأوتار المتساوية متساوية البعد عن المركز', 'المنصف العمودي للوتر يمر بالمركز'],
    keyConceptsEn: ['Chord: connects two points on circle', 'Diameter = longest chord = 2r', 'Tangent perpendicular to radius at point of tangency', 'Equal chords are equidistant from center', 'Perpendicular bisector of a chord passes through center'],
    keyTerms: [
      { ar: 'الوتر', en: 'Chord', definitionAr: 'قطعة مستقيمة تصل نقطتين على محيط الدائرة', definitionEn: 'A line segment connecting two points on the circle' },
      { ar: 'المماس', en: 'Tangent', definitionAr: 'مستقيم يلمس الدائرة في نقطة واحدة فقط ويكون عموديًا على نصف القطر', definitionEn: 'A line that touches the circle at exactly one point, perpendicular to the radius at that point' },
    ],
    rulesAr: ['المماس ⊥ نصف القطر عند نقطة التماس', 'المنصف العمودي لأي وتر يمر بمركز الدائرة', 'أوتار متساوية → متساوية البعد عن المركز'],
    rulesEn: ['Tangent ⊥ radius at point of tangency', 'Perpendicular bisector of any chord passes through center', 'Equal chords → equidistant from center'],
  },
  {
    id: 'kbl-math-s2-2-2',
    unitId: 'kbu-math-s2-2',
    order: 2,
    titleAr: 'الأقواس والقطاعات الدائرية',
    titleEn: 'Arcs and Sectors of a Circle',
    summaryAr:
      // Math S1 p.41: a sector is bounded by ONE arc and the two radii to its
      // ends. The book works in degrees only — no radians in this lesson.
      'القوس جزء من الدائرة محدد بنقطتين عليها. والقطاع الدائري هو الجزء المحصور بين قوس منها ونصفي القطرين اللذين يمران بطرفي القوس، ويعد القطاع كسرًا من الدائرة قيمته θ/360° حيث θ قياس زاوية القطاع. طول القوس = (θ/360°) × 2πr، ومساحة القطاع = (θ/360°) × πr².',
    summaryEn:
      'An arc is part of a circle between two points on it. A sector is the region bounded by an arc and the two radii through its endpoints; it is the fraction θ/360° of the circle, where θ is the sector angle. Arc length = (θ/360°) × 2πr and sector area = (θ/360°) × πr².',
    keyConceptsAr: ['القوس: جزء من الدائرة محدد بنقطتين عليها', 'القطاع الدائري: محصور بين قوس ونصفي قطرين', 'القطاع كسر من الدائرة = θ/360°', 'طول القوس = (θ/360°) × 2πr', 'مساحة القطاع = (θ/360°) × πr²'],
    keyConceptsEn: ['Arc: part of a circle between two points', 'Sector: bounded by an arc and two radii', 'A sector is the fraction θ/360° of the circle', 'Arc length = (θ/360°) × 2πr', 'Sector area = (θ/360°) × πr²'],
    keyTerms: [
      { ar: 'القوس', en: 'Arc', definitionAr: 'جزء من الدائرة محدد بنقطتين عليها', definitionEn: 'A part of a circle between two points on it' },
      { ar: 'القطاع الدائري', en: 'Sector', definitionAr: 'الجزء المحصور بين قوس من الدائرة ونصفي القطرين اللذين يمران بطرفي القوس', definitionEn: 'The region bounded by an arc and the two radii through its endpoints' },
    ],
    rulesAr: ['طول القوس = (θ/360°) × 2πr', 'مساحة القطاع = (θ/360°) × πr²'],
    rulesEn: ['Arc length = (θ/360°) × 2πr', 'Sector area = (θ/360°) × πr²'],
    examplesAr: ['دائرة نصف قطرها 6 cm وزاوية مركزية 60°: طول القوس = (60/360)×2π×6 = 2π cm'],
    examplesEn: ['Circle radius 6 cm, central angle 60°: arc length = (60/360)×2π×6 = 2π cm'],
  },
  {
    id: 'kbl-math-s2-2-3',
    unitId: 'kbu-math-s2-2',
    order: 3,
    titleAr: 'الزوايا في الدائرة',
    titleEn: 'Angles in a Circle',
    summaryAr:
      'الزاوية المركزية رأسها مركز الدائرة وتساوي القوس الذي تحصره. الزاوية المحيطية رأسها على الدائرة وتساوي نصف الزاوية المركزية المقابلة لنفس القوس. الزاوية في نصف دائرة = 90°. الزوايا المحيطية المبنية على نفس القوس متساوية.',
    summaryEn:
      'A central angle has its vertex at the center and equals the intercepted arc. An inscribed angle has its vertex on the circle and equals half the central angle subtending the same arc. Angle in a semicircle = 90°. Inscribed angles subtending the same arc are equal.',
    keyConceptsAr: ['الزاوية المركزية = القوس الذي تحصره', 'الزاوية المحيطية = نصف الزاوية المركزية', 'الزاوية في نصف دائرة = 90°', 'زوايا محيطية على نفس القوس متساوية', 'مجموع الزوايا المتقابلة في الرباعي الدائري = 180°'],
    keyConceptsEn: ['Central angle = intercepted arc', 'Inscribed angle = half the central angle', 'Angle in semicircle = 90°', 'Inscribed angles on same arc are equal', 'Opposite angles in cyclic quadrilateral sum to 180°'],
    keyTerms: [
      { ar: 'الزاوية المركزية', en: 'Central Angle', definitionAr: 'زاوية رأسها مركز الدائرة وضلعاها نصفا قطر', definitionEn: 'An angle with its vertex at the center of the circle and sides as radii' },
      { ar: 'الزاوية المحيطية', en: 'Inscribed Angle', definitionAr: 'زاوية رأسها على محيط الدائرة وضلعاها وتران', definitionEn: 'An angle with its vertex on the circle and sides as chords' },
    ],
    rulesAr: ['الزاوية المحيطية = ½ × الزاوية المركزية على نفس القوس', 'الزاوية في نصف دائرة = 90°', 'زوايا محيطية على نفس القوس متساوية'],
    rulesEn: ['Inscribed angle = ½ × central angle on same arc', 'Angle in semicircle = 90°', 'Inscribed angles on same arc are equal'],
    examplesAr: ['زاوية مركزية = 80° → الزاوية المحيطية على نفس القوس = 40°'],
    examplesEn: ['Central angle = 80° → inscribed angle on same arc = 40°'],
  },
  {
    id: 'kbl-math-s2-2-4',
    unitId: 'kbu-math-s2-2',
    order: 4,
    titleAr: 'معادلة الدائرة',
    titleEn: 'Equation of a Circle',
    summaryAr:
      'معادلة الدائرة ذات المركز (h, k) ونصف القطر r هي: (x − h)² + (y − k)² = r². إذا كان المركز في الأصل: x² + y² = r². من معادلة مكتوبة بالصورة العامة x² + y² + Dx + Ey + F = 0 نجد المركز ونصف القطر بإكمال المربع.',
    summaryEn:
      'The equation of a circle with center (h, k) and radius r: (x − h)² + (y − k)² = r². If center is at origin: x² + y² = r². From general form x² + y² + Dx + Ey + F = 0, find center and radius by completing the square.',
    keyConceptsAr: ['معادلة الدائرة: (x−h)²+(y−k)²=r²', 'المركز (h, k) ونصف القطر r', 'الصورة العامة: x²+y²+Dx+Ey+F=0', 'إكمال المربع لإيجاد المركز ونصف القطر'],
    keyConceptsEn: ['Circle equation: (x−h)²+(y−k)²=r²', 'Center (h,k) and radius r', 'General form: x²+y²+Dx+Ey+F=0', 'Completing the square to find center and radius'],
    keyTerms: [
      { ar: 'معادلة الدائرة', en: 'Equation of a Circle', definitionAr: '(x−h)²+(y−k)²=r² حيث (h,k) المركز و r نصف القطر', definitionEn: '(x−h)²+(y−k)²=r² where (h,k) is the center and r is the radius' },
    ],
    rulesAr: ['معادلة الدائرة: (x−h)²+(y−k)²=r²', 'المركز في الأصل: x²+y²=r²', 'نصف القطر: r = √(h²+k²−F) من الصورة العامة بعد إكمال المربع'],
    rulesEn: ['Circle equation: (x−h)²+(y−k)²=r²', 'Center at origin: x²+y²=r²', 'From general form, r = √(h²+k²−F) after completing the square'],
    examplesAr: ['دائرة مركزها (2,−3) ونصف قطرها 5: (x−2)²+(y+3)²=25', 'x²+y²−4x+6y−3=0 → مركزها (2,−3) ونصف قطرها 4'],
    examplesEn: ['Circle center (2,−3) radius 5: (x−2)²+(y+3)²=25', 'x²+y²−4x+6y−3=0 → center (2,−3) radius 4'],
  },

  // ── Unit 3: Trigonometry (حساب المثلثات) ───────────────
  {
    id: 'kbl-math-s2-3-1',
    unitId: 'kbu-math-s2-3',
    order: 1,
    titleAr: 'النسب المثلثية',
    titleEn: 'Trigonometric Ratios',
    // Math S1 p.66: the Grade 10 lesson is angles in standard position and the
    // unit circle — right-triangle ratios were taught earlier.
    summaryAr:
      'الزاوية في الوضع القياسي رأسها نقطة الأصل وضلع ابتدائها على محور x الموجب، وقياسها موجب إذا دار ضلع الانتهاء عكس اتجاه حركة عقارب الساعة وسالب إذا دار معه. إذا قطع ضلع انتهاء الزاوية θ دائرة الوحدة في النقطة P(x, y) فإن cos θ = x و sin θ = y و tan θ = y/x، ومنها النسب المثلثية للزوايا الربعية 0° و90° و180° و270°، والعلاقة sin²θ + cos²θ = 1 لإيجاد نسبة من أخرى.',
    summaryEn:
      'An angle in standard position has its vertex at the origin and its initial side on the positive x-axis; its measure is positive when the terminal side turns anticlockwise and negative when it turns clockwise. If the terminal side of θ meets the unit circle at P(x, y), then cos θ = x, sin θ = y and tan θ = y/x. This gives the ratios of the quadrantal angles 0°, 90°, 180° and 270°, and sin²θ + cos²θ = 1 finds one ratio from another.',
    keyConceptsAr: ['الزاوية في الوضع القياسي', 'ضلع الابتداء وضلع الانتهاء', 'القياس الموجب والسالب للزاوية', 'دائرة الوحدة: P = (cos θ, sin θ)', 'الزوايا الربعية', 'sin²θ + cos²θ = 1'],
    keyConceptsEn: ['Angle in standard position', 'Initial side and terminal side', 'Positive and negative angle measure', 'Unit circle: P = (cos θ, sin θ)', 'Quadrantal angles', 'sin²θ + cos²θ = 1'],
    keyTerms: [
      { ar: 'الوضع القياسي', en: 'Standard Position', definitionAr: 'تكون الزاوية في الوضع القياسي إذا كان رأسها عند نقطة الأصل (0, 0) وضلع ابتدائها منطبقًا على محور x الموجب', definitionEn: 'An angle is in standard position when its vertex is at the origin and its initial side lies on the positive x-axis' },
      { ar: 'دائرة الوحدة', en: 'Unit Circle', definitionAr: 'دائرة مركزها نقطة الأصل ونصف قطرها وحدة واحدة؛ إحداثيا نقطة تقاطعها مع ضلع انتهاء الزاوية θ هما (cos θ, sin θ)', definitionEn: 'The circle of radius 1 centred at the origin; the terminal side of θ meets it at (cos θ, sin θ)' },
      { ar: 'الزاوية الربعية', en: 'Quadrantal Angle', definitionAr: 'زاوية في الوضع القياسي ينطبق ضلع انتهائها على أحد المحورين، مثل 0° و90° و180° و270°', definitionEn: 'An angle in standard position whose terminal side lies on an axis, such as 0°, 90°, 180°, 270°' },
    ],
    rulesAr: ['cos θ = x ، sin θ = y ، tan θ = y/x لنقطة P(x, y) على دائرة الوحدة', 'sin²θ + cos²θ = 1', 'sin 90° = 1 ، cos 180° = −1 ، sin 270° = −1 ، cos 0° = 1'],
    rulesEn: ['cos θ = x, sin θ = y, tan θ = y/x for P(x, y) on the unit circle', 'sin²θ + cos²θ = 1', 'sin 90° = 1, cos 180° = −1, sin 270° = −1, cos 0° = 1'],
    examplesAr: ['إذا كان sin θ = 0.6 وكانت θ في الربع الأول، فإن cos θ = √(1 − 0.36) = 0.8'],
    examplesEn: ['If sin θ = 0.6 with θ in the first quadrant, then cos θ = √(1 − 0.36) = 0.8'],
  },
  {
    id: 'kbl-math-s2-3-2',
    unitId: 'kbu-math-s2-3',
    order: 2,
    titleAr: 'النسب المثلثية للزوايا ضمن الدورة الواحدة',
    titleEn: 'Trigonometric Ratios for Angles in a Full Rotation',
    summaryAr:
      'تُعرَّف النسب المثلثية لأي زاوية (0°−360°) باستخدام الدائرة الوحدة والربعات الأربعة. إشارة النسب في الربعات: الأول (+،+،+)، الثاني (sin+، بقية −)، الثالث (tan+، بقية −)، الرابع (cos+، بقية −). قاعدة ASTC (All-Sin-Tan-Cos). الزاوية المرجعية: الزاوية الحادة المقابلة لأي زاوية.',
    summaryEn:
      'Trig ratios for any angle (0°−360°) use the unit circle and four quadrants. Signs by quadrant: 1st (all +), 2nd (sin +, rest −), 3rd (tan +, rest −), 4th (cos +, rest −). Rule ASTC (All-Sin-Tan-Cos). Reference angle: the acute angle corresponding to any angle.',
    keyConceptsAr: ['الربعات الأربعة وإشارة النسب المثلثية', 'قاعدة ASTC', 'الزاوية المرجعية', 'sin(180°−θ) = sin θ', 'cos(360°−θ) = cos θ'],
    keyConceptsEn: ['Four quadrants and sign of trig ratios', 'ASTC rule', 'Reference angle', 'sin(180°−θ) = sin θ', 'cos(360°−θ) = cos θ'],
    keyTerms: [
      { ar: 'الزاوية المرجعية', en: 'Reference Angle', definitionAr: 'الزاوية الحادة الموجبة بين ذراع الزاوية والمحور الأفقي، تساوي النسب المثلثية بصرف النظر عن الإشارة', definitionEn: 'The acute positive angle between the terminal side and the horizontal axis' },
    ],
    rulesAr: ['الربع الأول: جميع النسب موجبة', 'الربع الثاني: sin موجب فقط', 'الربع الثالث: tan موجب فقط', 'الربع الرابع: cos موجب فقط', 'sin(180°−θ)=sinθ, cos(180°−θ)=−cosθ'],
    rulesEn: ['Quadrant 1: all positive', 'Quadrant 2: sin positive only', 'Quadrant 3: tan positive only', 'Quadrant 4: cos positive only', 'sin(180°−θ)=sinθ, cos(180°−θ)=−cosθ'],
    examplesAr: ['sin 150° = sin(180°−30°) = sin 30° = ½', 'cos 270° = 0، sin 270° = −1'],
    examplesEn: ['sin 150° = sin(180°−30°) = sin 30° = ½', 'cos 270° = 0, sin 270° = −1'],
  },
  {
    id: 'kbl-math-s2-3-3',
    unitId: 'kbu-math-s2-3',
    order: 3,
    titleAr: 'تمثيل الاقترانات المثلثية',
    titleEn: 'Graphing Trigonometric Functions',
    // Math S1 pp.82–87: graphing sin, cos and tan on [0°, 360°] from a table
    // of values. Amplitude, period changes and shifts are not in this book.
    summaryAr:
      'نمثل الاقترانات y = sin x و y = cos x و y = tan x بيانيًا في الفترة [0°, 360°]: نكوّن جدولًا لزوايا شائعة (الزوايا الربعية والزوايا التي زاويتها المرجعية 30° أو 60°)، ثم نعيّن الأزواج المرتبة ونصل بينها بمنحنى أملس. أكبر قيمة لـ sin x و cos x هي 1 وأصغر قيمة −1؛ و sin x موجب عندما 0° < x < 180° وسالب عندما 180° < x < 360°؛ و tan x غير معرّف عند 90° و270°، فيُرسم منحناه أجزاءً لا تتصل عند هاتين الزاويتين. ويستعمل التمثيل البياني لتقدير حلول معادلات مثل sin x = k.',
    summaryEn:
      'We graph y = sin x, y = cos x and y = tan x on [0°, 360°]: tabulate common angles (quadrantal angles and those with reference angle 30° or 60°), plot the ordered pairs and join them with a smooth curve. sin x and cos x have maximum 1 and minimum −1; sin x is positive for 0° < x < 180° and negative for 180° < x < 360°; tan x is undefined at 90° and 270°, so its graph is drawn in pieces that do not join there. A graph is used to estimate solutions of equations such as sin x = k.',
    keyConceptsAr: ['تمثيل sin x و cos x و tan x في الفترة [0°, 360°]', 'جدول قيم للزوايا الشائعة', 'القيمة العظمى 1 والصغرى −1 لـ sin x و cos x', 'إشارة الاقتران على الفترة', 'tan x غير معرّف عند 90° و270°', 'قراءة حلول sin x = k من التمثيل البياني'],
    keyConceptsEn: ['Graphing sin x, cos x and tan x on [0°, 360°]', 'Table of values for common angles', 'Maximum 1 and minimum −1 for sin x and cos x', 'Sign of the function on the interval', 'tan x is undefined at 90° and 270°', 'Reading solutions of sin x = k from the graph'],
    keyTerms: [
      { ar: 'التمثيل البياني للاقتران المثلثي', en: 'Graph of a Trigonometric Function', definitionAr: 'منحنى أملس يصل الأزواج المرتبة (x, f(x)) لزوايا الفترة [0°, 360°]', definitionEn: 'A smooth curve through the ordered pairs (x, f(x)) for angles in [0°, 360°]' },
    ],
    rulesAr: ['y = sin x: صفر عند 0° و180° و360°، قيمة عظمى 1 عند 90°، قيمة صغرى −1 عند 270°', 'y = cos x: قيمة عظمى 1 عند 0° و360°، صفر عند 90° و270°، قيمة صغرى −1 عند 180°', 'y = tan x: صفر عند 0° و180° و360°، وغير معرّف عند 90° و270°'],
    rulesEn: ['y = sin x: zero at 0°, 180°, 360°; max 1 at 90°; min −1 at 270°', 'y = cos x: max 1 at 0° and 360°; zero at 90° and 270°; min −1 at 180°', 'y = tan x: zero at 0°, 180°, 360°; undefined at 90° and 270°'],
    examplesAr: ['من منحنى y = sin x: للمعادلة sin x = 0.5 حلان في الفترة [0°, 360°] هما 30° و150°'],
    examplesEn: ['From the graph of y = sin x: sin x = 0.5 has two solutions in [0°, 360°], 30° and 150°'],
  },
  {
    id: 'kbl-math-s2-3-4',
    unitId: 'kbu-math-s2-3',
    order: 4,
    titleAr: 'حل المعادلات المثلثية',
    titleEn: 'Solving Trigonometric Equations',
    summaryAr:
      'لحل معادلة مثلثية مثل sin x = k: أجد الحل الأساسي باستخدام arcsin، ثم أجد جميع الحلول في الفترة المطلوبة [0°, 360°] بمراعاة ربع الزاوية وإشارة النسبة. لـ cos x = k: حلان في الدورة. لـ tan x = k: حل واحد في [0°, 180°].',
    summaryEn:
      'To solve sin x = k: find the principal solution using arcsin, then find all solutions in [0°, 360°] using the quadrant and sign. For cos x = k: two solutions per cycle. For tan x = k: one solution in [0°, 180°].',
    // The book solves within one rotation only (0° ≤ x ≤ 360°, p.88); which
    // two quadrants hold the solutions depends on the sign of k.
    keyConceptsAr: ['arcsin و arccos و arctan (النسب العكسية)', 'الحلول في الفترة [0°, 360°]', 'تحديد ربعي الحلين حسب إشارة k', 'الزاوية المرجعية لإيجاد الحل الثاني'],
    keyConceptsEn: ['arcsin, arccos, arctan (inverse trig)', 'Solutions in [0°, 360°]', 'The two quadrants of the solutions follow the sign of k', 'Using the reference angle to find the second solution'],
    keyTerms: [
      { ar: 'الدالة العكسية للنسبة المثلثية', en: 'Inverse Trig Function', definitionAr: 'arcsin(k) تعطي الزاوية التي جيبها k، مجالها [−90°, 90°]', definitionEn: 'arcsin(k) gives the angle whose sine is k, range [−90°, 90°]' },
    ],
    rulesAr: ['sin x = k → x = arcsin(k) أو x = 180° − arcsin(k)', 'cos x = k → x = arccos(k) أو x = 360° − arccos(k)', 'tan x = k → x = arctan(k) أو x = 180° + arctan(k)'],
    rulesEn: ['sin x = k → x = arcsin(k) or x = 180° − arcsin(k)', 'cos x = k → x = arccos(k) or x = 360° − arccos(k)', 'tan x = k → x = arctan(k) or x = 180° + arctan(k)'],
    examplesAr: ['sin x = 0.5 في [0°,360°]: x = 30° أو x = 150°', 'cos x = −½: x = 120° أو x = 240°'],
    examplesEn: ['sin x = 0.5 in [0°,360°]: x = 30° or x = 150°', 'cos x = −½: x = 120° or x = 240°'],
  },

  // ── Unit 4: Applications of Trigonometry ──────────────
  {
    id: 'kbl-math-s2-4-1',
    unitId: 'kbu-math-s2-4',
    order: 1,
    titleAr: 'الاتجاه من الشمال',
    titleEn: 'Bearing (Direction from North)',
    summaryAr:
      'الاتجاه (البيرينج) هو زاوية تُقاس من الشمال باتجاه عقارب الساعة. يُكتب بثلاثة أرقام: 000° للشمال، 090° للشرق، 180° للجنوب، 270° للغرب. يُستخدم في الملاحة والمسائل التطبيقية. لحل المسائل نرسم مثلثًا ثم نطبق النسب المثلثية أو قوانين الجيوب/جيوب التمام.',
    summaryEn:
      'A bearing is an angle measured clockwise from north. Written as three digits: 000° = North, 090° = East, 180° = South, 270° = West. Used in navigation problems. To solve: draw a triangle then apply trig ratios or the sine/cosine rule.',
    keyConceptsAr: ['الاتجاه يُقاس من الشمال باتجاه عقارب الساعة', 'يُكتب بثلاثة أرقام: 000° إلى 360°', 'الشمال=000°، الشرق=090°، الجنوب=180°، الغرب=270°', 'رسم مثلث للمسألة ثم تطبيق القوانين المثلثية'],
    keyConceptsEn: ['Bearing measured clockwise from north', 'Written as three digits: 000° to 360°', 'North=000°, East=090°, South=180°, West=270°', 'Draw a triangle then apply trig laws'],
    keyTerms: [
      { ar: 'الاتجاه (البيرينج)', en: 'Bearing', definitionAr: 'زاوية تُقاس من اتجاه الشمال باتجاه عقارب الساعة للوصول إلى الاتجاه المطلوب', definitionEn: 'An angle measured clockwise from north to indicate a direction, written as three digits' },
    ],
    examplesAr: ['سفينة تسير بالاتجاه 045° تسير شمال شرق', 'من A إلى B الاتجاه 120°، من B إلى C الاتجاه 210°: أجد المسافة من A إلى C'],
    examplesEn: ['A ship on bearing 045° is heading northeast', 'A to B bearing 120°, B to C bearing 210°: find distance from A to C'],
  },
  {
    id: 'kbl-math-s2-4-2',
    unitId: 'kbu-math-s2-4',
    order: 2,
    titleAr: 'قانون الجيوب',
    titleEn: 'The Law of Sines',
    summaryAr:
      // Math S1 p.107: two cases, ASA/SAA and SSA; the book does not treat
      // the ambiguous case.
      'في أي مثلث: a/sin A = b/sin B = c/sin C حيث a و b و c أطوال الأضلاع، و A و B و C قياسات الزوايا المقابلة لها. يُستعمل قانون الجيوب لحل المثلث الذي علمت ثلاثة من قياساته في حالتين: ضلع واحد وزاويتان (ASA أو SAA)، أو ضلعان وزاوية مقابلة لأحدهما (SSA). ويُستعمل لإيجاد ضلع مجهول أو زاوية مجهولة.',
    summaryEn:
      'In any triangle: a/sin A = b/sin B = c/sin C, where a, b, c are side lengths and A, B, C the opposite angles. The law of sines solves a triangle with three known measures in two cases: one side and two angles (ASA or SAA), or two sides and an angle opposite one of them (SSA). It finds an unknown side or angle.',
    keyConceptsAr: ['a/sin A = b/sin B = c/sin C', 'الحالة الأولى: ضلع وزاويتان (ASA أو SAA)', 'الحالة الثانية: ضلعان وزاوية مقابلة لأحدهما (SSA)', 'إيجاد ضلع مجهول أو زاوية مجهولة'],
    keyConceptsEn: ['a/sin A = b/sin B = c/sin C', 'Case 1: one side and two angles (ASA or SAA)', 'Case 2: two sides and an angle opposite one of them (SSA)', 'Finding an unknown side or angle'],
    keyTerms: [
      { ar: 'قانون الجيوب', en: 'Law of Sines', definitionAr: 'في أي مثلث: a/sin A = b/sin B = c/sin C', definitionEn: 'In any triangle: a/sin A = b/sin B = c/sin C' },
    ],
    rulesAr: ['a/sin A = b/sin B = c/sin C', 'يُستخدم عند توفر (زاوية + ضلعها المقابل + زاوية أو ضلع آخر)'],
    rulesEn: ['a/sin A = b/sin B = c/sin C', 'Use when you know one angle-side pair and one other element'],
    examplesAr: ['مثلث: A=40°، B=75°، a=8.3 → C=65°، b=8.3×sin75°/sin40°≈12.5'],
    examplesEn: ['Triangle: A=40°, B=75°, a=8.3 → C=65°, b=8.3×sin75°/sin40°≈12.5'],
  },
  {
    id: 'kbl-math-s2-4-3',
    unitId: 'kbu-math-s2-4',
    order: 3,
    titleAr: 'قانون جيوب التمام',
    titleEn: 'The Law of Cosines',
    summaryAr:
      'في أي مثلث: a² = b² + c² − 2bc·cos A. يُستخدم عندما نعرف ثلاثة أضلاع (ضضض)، أو ضلعَين والزاوية المحصورة بينهما (ضزض). يُعمِّم نظرية فيثاغورس: إذا كانت A = 90° فإن 2bc·cos 90° = 0.',
    summaryEn:
      'In any triangle: a² = b² + c² − 2bc·cos A. Use when: all three sides known (SSS), or two sides and the included angle (SAS). Generalizes Pythagoras: when A = 90°, the formula reduces to a² = b² + c².',
    keyConceptsAr: ['a² = b² + c² − 2bc·cos A', 'يُستخدم عند معرفة (ضضض) أو (ضزض)', 'تعميم لنظرية فيثاغورس', 'إيجاد أي زاوية من ثلاثة أضلاع: cos A = (b²+c²−a²)/(2bc)'],
    keyConceptsEn: ['a² = b² + c² − 2bc·cos A', 'Use for SSS or SAS', 'Generalization of Pythagorean theorem', 'Find angle from three sides: cos A = (b²+c²−a²)/(2bc)'],
    keyTerms: [
      { ar: 'قانون جيوب التمام', en: 'Law of Cosines', definitionAr: 'a² = b² + c² − 2bc·cos A في أي مثلث', definitionEn: 'a² = b² + c² − 2bc·cos A in any triangle' },
    ],
    rulesAr: ['a² = b² + c² − 2bc·cos A', 'b² = a² + c² − 2ac·cos B', 'c² = a² + b² − 2ab·cos C', 'cos A = (b²+c²−a²)/(2bc)'],
    rulesEn: ['a² = b² + c² − 2bc·cos A', 'b² = a² + c² − 2ac·cos B', 'c² = a² + b² − 2ab·cos C', 'cos A = (b²+c²−a²)/(2bc)'],
    examplesAr: ['مثلث: b=6, c=8, A=60°: a²=36+64−2×6×8×½=100−48=52 → a=√52≈7.2'],
    examplesEn: ['Triangle: b=6, c=8, A=60°: a²=36+64−2×6×8×½=100−48=52 → a=√52≈7.2'],
  },
  {
    id: 'kbl-math-s2-4-4',
    unitId: 'kbu-math-s2-4',
    order: 4,
    titleAr: 'مساحة المثلث باستعمال جيب الزاوية',
    titleEn: 'Area of a Triangle Using Sine',
    summaryAr:
      'مساحة المثلث = ½ × a × b × sin C حيث a وb ضلعان وC الزاوية المحصورة بينهما. تُستخدم هذه الصيغة عندما لا نعرف ارتفاع المثلث لكن نعرف ضلعَين والزاوية بينهما.',
    summaryEn:
      'Area of a triangle = ½ × a × b × sin C, where a and b are two sides and C is the included angle. Use this formula when the height is unknown but two sides and the included angle are known.',
    keyConceptsAr: ['مساحة المثلث = ½ab·sin C', 'C هي الزاوية المحصورة بين الضلعَين a وb', 'تُستخدم عندما لا يُعطى الارتفاع'],
    keyConceptsEn: ['Area = ½ab·sin C', 'C is the angle included between sides a and b', 'Use when height is not given'],
    keyTerms: [
      { ar: 'مساحة المثلث بالجيب', en: 'Triangle Area (Sine Formula)', definitionAr: 'مساحة = ½ × a × b × sin C حيث C الزاوية المحصورة بين a وb', definitionEn: 'Area = ½ × a × b × sin C where C is included between sides a and b' },
    ],
    rulesAr: ['مساحة = ½ × a × b × sin C'],
    rulesEn: ['Area = ½ × a × b × sin C'],
    examplesAr: ['مثلث: a=7, b=5, C=38°: المساحة = ½×7×5×sin38° = 17.5×0.616 ≈ 10.8 وحدة²'],
    examplesEn: ['Triangle: a=7, b=5, C=38°: Area = ½×7×5×sin38° = 17.5×0.616 ≈ 10.8 sq units'],
  },
  {
    id: 'kbl-math-s2-4-5',
    unitId: 'kbu-math-s2-4',
    order: 5,
    titleAr: 'حل مسائل ثلاثية الأبعاد',
    titleEn: 'Solving 3D Problems',
    summaryAr:
      'نحل مسائل الهندسة الفراغية بتحديد المثلثات المناسبة في المسألة ثم تطبيق النسب المثلثية أو قانون الجيوب أو جيوب التمام. الزاوية بين خط ومستوى: نسقط الخط على المستوى ونجد الزاوية بين الخط وإسقاطه.',
    summaryEn:
      'Solve 3D geometry problems by identifying relevant triangles and applying trig ratios, the sine rule, or the cosine rule. Angle between a line and a plane: project the line onto the plane and find the angle between the line and its projection.',
    keyConceptsAr: ['تحديد المثلثات في الشكل الفراغي', 'الزاوية بين خط ومستوى', 'إسقاط الخط على المستوى', 'تطبيق قوانين المثلثية في الفضاء'],
    keyConceptsEn: ['Identifying triangles in 3D figures', 'Angle between line and plane', 'Projecting a line onto a plane', 'Applying trig laws in 3D space'],
    keyTerms: [
      { ar: 'الزاوية بين خط ومستوى', en: 'Angle between Line and Plane', definitionAr: 'الزاوية بين الخط وإسقاطه الأفقي على المستوى', definitionEn: 'The angle between the line and its orthogonal projection onto the plane' },
    ],
    rulesAr: ['ارسم الشكل الفراغي وحدد المثلثات', 'طبّق النسب المثلثية أو قانون الجيوب أو جيوب التمام'],
    rulesEn: ['Draw the 3D figure and identify the relevant triangles', 'Apply trig ratios or sine/cosine rule'],
    examplesAr: ['مكعب طول ضلعه 5 cm: زاوية قطر الوجه مع قطر المكعب = arctan(5/√50) ≈ 35.3°'],
    examplesEn: ['Cube side 5 cm: angle between face diagonal and space diagonal = arctan(5/√50) ≈ 35.3°'],
  },
];

// ─────────────────────────────────────────────────────
// EXPORTED CATALOG — NCCD S1/S2 supersede legacy Math book rows
// ─────────────────────────────────────────────────────
const _nccdSem1 = buildNccdSem1Catalog();
const _nccdSem2 = buildNccdSem2Catalog();
const _chemSem1 = buildChemSem1Catalog();
const _physSem1 = buildPhysSem1Catalog();
const _physSem2 = buildPhysSem2Catalog();
const _earthSem1 = buildEarthSem1Catalog();
const _earthSem2 = buildEarthSem2Catalog();
const _bioSem1 = buildBioSem1Catalog();
const _bioSem2 = buildBioSem2Catalog();
const _digitalSem1 = buildDigitalSem1Catalog();
const _digitalSem2 = buildDigitalSem2Catalog();
const _chemSem2 = buildChemSem2Catalog();
const _finlitSem1 = buildFinlitSem1Catalog();
const _arabicSem1 = buildArabicSem1Catalog();
const _arabicSem2 = buildArabicSem2Catalog();
const _islamicSem1 = buildIslamicSem1Catalog();
const _islamicSem2 = buildIslamicSem2Catalog();
const _g9MathSem1 = buildG9MathSem1Catalog();
const _g9ChemSem1 = buildG9ChemSem1Catalog();
const _g9ChemSem2 = buildG9ChemSem2Catalog();
const _g9PhysSem1 = buildG9PhysSem1Catalog();
const _g9PhysSem2 = buildG9PhysSem2Catalog();
const _g9BiologySem1 = buildG9BiologySem1Catalog();
const _g9BiologySem2 = buildG9BiologySem2Catalog();
const _g9EarthScienceSem1 = buildG9EarthScienceSem1Catalog();
const _g9EarthScienceSem2 = buildG9EarthScienceSem2Catalog();
const _g9DigitalSem1 = buildG9DigitalSem1Catalog();
const _g9DigitalSem2 = buildG9DigitalSem2Catalog();
const _g9EngSem1 = buildG9EngSem1Catalog();
const _g9EngSem2 = buildG9EngSem2Catalog();
const _g9ArabicSem1 = buildG9ArabicSem1Catalog();
const _g9ArabicSem2 = buildG9ArabicSem2Catalog();
const _g9IslamicSem1 = buildG9IslamicSem1Catalog();
const _g9IslamicSem2 = buildG9IslamicSem2Catalog();
const _g9FinlitSem1 = buildG9FinlitSem1Catalog();
const _g9FinlitSem2 = buildG9FinlitSem2Catalog();
const _g9GeoSem1 = buildG9GeoSem1Catalog();
const _g9GeoSem2 = buildG9GeoSem2Catalog();
const _geoSem1 = buildGeoSem1Catalog();
const _geoSem2 = buildGeoSem2Catalog();
const _g9HistSem1 = buildG9HistSem1Catalog();
const _g9HistSem2 = buildG9HistSem2Catalog();
const _histSem1 = buildHistSem1Catalog();
const _histSem2 = buildHistSem2Catalog();
const _g8FinlitSem1 = buildG8FinlitSem1Catalog();
const _g8DigitalSem1 = buildG8DigitalSem1Catalog();
const _g8DigitalSem2 = buildG8DigitalSem2Catalog();
const _g8CreativeArts = buildG8CreativeArtsCatalog();
const _g10CreativeArts = buildG10CreativeArtsCatalog();
const _g4CreativeArts = buildG4CreativeArtsCatalog();
const _g4VocSem1 = buildG4VocSem1Catalog();
const _g4VocSem2 = buildG4VocSem2Catalog();
const _g3MathSem1 = buildG3MathSem1Catalog();
const _g3MathSem2 = buildG3MathSem2Catalog();
const _g3ScienceSem1 = buildG3ScienceSem1Catalog();
const _g3ScienceSem2 = buildG3ScienceSem2Catalog();
const _g3IslamicSem1 = buildG3IslamicSem1Catalog();
const _g3IslamicSem2 = buildG3IslamicSem2Catalog();
const _g3ArabicSem1 = buildG3ArabicSem1Catalog();
const _g3ArabicSem2 = buildG3ArabicSem2Catalog();
const _g3SocialSem1 = buildG3SocialSem1Catalog();
const _g3SocialSem2 = buildG3SocialSem2Catalog();
const _g3EnglishSem1 = buildG3EnglishSem1Catalog();
const _g3EnglishSem2 = buildG3EnglishSem2Catalog();
const _g3CreativeArts = buildG3CreativeArtsCatalog();
const _g3PhysicalEducationSem1 = buildG3PhysicalEducationSem1Catalog();
const _g3PhysicalEducationSem2 = buildG3PhysicalEducationSem2Catalog();
const _g1MathSem1 = buildG1MathSem1Catalog();
const _g1MathSem2 = buildG1MathSem2Catalog();
const _g1ScienceSem1 = buildG1ScienceSem1Catalog();
const _g1ScienceSem2 = buildG1ScienceSem2Catalog();
const _g1IslamicSem1 = buildG1IslamicSem1Catalog();
const _g1IslamicSem2 = buildG1IslamicSem2Catalog();
const _g1EnglishSem1 = buildG1EnglishSem1Catalog();
const _g1EnglishSem2 = buildG1EnglishSem2Catalog();
const _g1ArabicSem1 = buildG1ArabicSem1Catalog();
const _g1ArabicSem2 = buildG1ArabicSem2Catalog();
const _g1SocialSem1 = buildG1SocialSem1Catalog();
const _g1SocialSem2 = buildG1SocialSem2Catalog();
const _g1CreativeArts = buildG1CreativeArtsCatalog();
const _g1PhysicalEducationSem1 = buildG1PhysicalEducationSem1Catalog();
const _g1PhysicalEducationSem2 = buildG1PhysicalEducationSem2Catalog();
const _g2MathSem1 = buildG2MathSem1Catalog();
const _g2MathSem2 = buildG2MathSem2Catalog();
const _g2ScienceSem1 = buildG2ScienceSem1Catalog();
const _g2ScienceSem2 = buildG2ScienceSem2Catalog();
const _g2IslamicSem1 = buildG2IslamicSem1Catalog();
const _g2IslamicSem2 = buildG2IslamicSem2Catalog();
const _g2EnglishSem1 = buildG2EnglishSem1Catalog();
const _g2EnglishSem2 = buildG2EnglishSem2Catalog();
const _g2ArabicSem1 = buildG2ArabicSem1Catalog();
const _g2ArabicSem2 = buildG2ArabicSem2Catalog();
const _g2SocialSem1 = buildG2SocialSem1Catalog();
const _g2SocialSem2 = buildG2SocialSem2Catalog();
const _g2CreativeArts = buildG2CreativeArtsCatalog();
const _g2PhysicalEducationSem1 = buildG2PhysicalEducationSem1Catalog();
const _g8VocSem1 = buildG8VocSem1Catalog();
const _g8VocSem2 = buildG8VocSem2Catalog();
const _g9VocSem1 = buildG9VocSem1Catalog();
const _g9VocSem2 = buildG9VocSem2Catalog();
const _g8SocialSem1 = buildG8SocialSem1Catalog();
const _g8SocialSem2 = buildG8SocialSem2Catalog();
const _g8MathSem2 = buildG8MathSem2Catalog();
const _g8MathSem1 = buildG8MathSem1Catalog();
const _g7MathSem2 = buildG7MathSem2Catalog();
const _g7MathSem1 = buildG7MathSem1Catalog();
const _g7IslamicSem1 = buildG7IslamicSem1Catalog();
const _g7IslamicSem2 = buildG7IslamicSem2Catalog();
const _g7ScienceSem1 = buildG7ScienceSem1Catalog();
const _g5MathSem1 = buildG5MathSem1Catalog();
const _g5MathSem2 = buildG5MathSem2Catalog();
const _g5ScienceSem1 = buildG5ScienceSem1Catalog();
const _g5ScienceSem2 = buildG5ScienceSem2Catalog();
const _g5IslamicSem1 = buildG5IslamicSem1Catalog();
const _g5IslamicSem2 = buildG5IslamicSem2Catalog();
const _g5EnglishSem1 = buildG5EnglishSem1Catalog();
const _g5EnglishSem2 = buildG5EnglishSem2Catalog();
const _g5ArabicSem1 = buildG5ArabicSem1Catalog();
const _g5ArabicSem2 = buildG5ArabicSem2Catalog();
const _g5SocialSem1 = buildG5SocialSem1Catalog();
const _g5SocialSem2 = buildG5SocialSem2Catalog();
const _g5DigitalSem1 = buildG5DigitalSem1Catalog();
const _g5CreativeArts = buildG5CreativeArtsCatalog();
const _g9CreativeArts = buildG9CreativeArtsCatalog();
const _g5VocSem1 = buildG5VocSem1Catalog();
const _g5VocSem2 = buildG5VocSem2Catalog();
const _g4MathSem1 = buildG4MathSem1Catalog();
const _g4MathSem2 = buildG4MathSem2Catalog();
const _g4ScienceSem1 = buildG4ScienceSem1Catalog();
const _g4ScienceSem2 = buildG4ScienceSem2Catalog();
const _g4DigitalSem1 = buildG4DigitalSem1Catalog();
const _g4DigitalSem2 = buildG4DigitalSem2Catalog();
const _g4IslamicSem1 = buildG4IslamicSem1Catalog();
const _g4IslamicSem2 = buildG4IslamicSem2Catalog();
const _g4SocialSem1 = buildG4SocialSem1Catalog();
const _g4SocialSem2 = buildG4SocialSem2Catalog();
const _g4ArabicSem1 = buildG4ArabicSem1Catalog();
const _g4ArabicSem2 = buildG4ArabicSem2Catalog();
const _g4EnglishSem1 = buildG4EnglishSem1Catalog();
const _g4EnglishSem2 = buildG4EnglishSem2Catalog();
const _g6MathSem1 = buildG6MathSem1Catalog();
const _g6MathSem2 = buildG6MathSem2Catalog();
const _g6ScienceSem1 = buildG6ScienceSem1Catalog();
const _g6ArabicSem1 = buildG6ArabicSem1Catalog();
const _g6DigitalSem1 = buildG6DigitalSem1Catalog();
const _g6VocationalSem1 = buildG6VocationalSem1Catalog();
const _g6VocationalSem2 = buildG6VocationalSem2Catalog();
const _g6PhysicalEducationSem1 = buildG6PhysicalEducationSem1Catalog();
const _g6ArtSem1 = buildG6ArtSem1Catalog();
const _g6EnglishSem1 = buildG6EnglishSem1Catalog();
const _g6EnglishSem2 = buildG6EnglishSem2Catalog();
const _g6IslamicSem1 = buildG6IslamicSem1Catalog();
const _g6IslamicSem2 = buildG6IslamicSem2Catalog();
const _g6SocialSem1 = buildG6SocialSem1Catalog();
const _g6SocialSem2 = buildG6SocialSem2Catalog();
const _g6ArabicSem2 = buildG6ArabicSem2Catalog();
const _g6ScienceSem2 = buildG6ScienceSem2Catalog();
const _g7ScienceSem2 = buildG7ScienceSem2Catalog();
const _g7DigitalSem1 = buildG7DigitalSem1Catalog();
const _g7DigitalSem2 = buildG7DigitalSem2Catalog();
const _g7SocialSem1 = buildG7SocialSem1Catalog();
const _g7SocialSem2 = buildG7SocialSem2Catalog();
const _g7FinlitSem1 = buildG7FinlitSem1Catalog();
const _g7FinlitSem2 = buildG7FinlitSem2Catalog();
const _g7VocSem1 = buildG7VocSem1Catalog();
const _g7VocSem2 = buildG7VocSem2Catalog();
const _g7CreativeArts = buildG7CreativeArtsCatalog();
const _g7PeSem1 = buildG7PeSem1Catalog();
const _g7PeSem2 = buildG7PeSem2Catalog();
const _g7ArabicSem1 = buildG7ArabicSem1Catalog();
const _g7ArabicSem2 = buildG7ArabicSem2Catalog();
const _g7EngSem1 = buildG7EngSem1Catalog();
const _g7EngSem2 = buildG7EngSem2Catalog();
const _g8ArabicSem1 = buildG8ArabicSem1Catalog();
const _g8ArabicSem2 = buildG8ArabicSem2Catalog();
const _g8IslamicSem1 = buildG8IslamicSem1Catalog();
const _g8IslamicSem2 = buildG8IslamicSem2Catalog();
const _g8EngSem1 = buildG8EngSem1Catalog();
const _g8EngSem2 = buildG8EngSem2Catalog();
const _g8ScienceSem1 = buildG8ScienceSem1Catalog();
const _g8ScienceSem2 = buildG8ScienceSem2Catalog();
const _g9CivSem1 = buildG9CivSem1Catalog();
const _g9CivSem2 = buildG9CivSem2Catalog();
const _civSem1 = buildCivSem1Catalog();
const _civSem2 = buildCivSem2Catalog();
const _g9PeSem1 = buildG9PeSem1Catalog();
const _g9PeSem2 = buildG9PeSem2Catalog();
const _g9MathSem2 = buildG9MathSem2Catalog();
// General English — the two books that had a catalog row and no lessons
// under it until 2026-09-05. Distinct from the four vocational ESP tracks
// below, which are separate books with their own subject slugs.
const _engSem1 = buildEngSem1Catalog();
const _engSem2 = buildEngSem2Catalog();
const _engCommerce = buildEnglishCommerceKbCatalog();
const _engAgriculture = buildEnglishAgricultureKbCatalog();
const _engHospitality = buildEnglishHospitalityKbCatalog();
const _engIndustry = buildEnglishIndustryKbCatalog();
const _g5PhysicalEducationSem1 = buildG5PhysicalEducationSem1Catalog();
const _g5PhysicalEducationSem2 = buildG5PhysicalEducationSem2Catalog();
const _g10PeSem1 = buildG10PeSem1Catalog();
const _g10VocSem1 = buildG10VocSem1Catalog();
const _g4PhysicalEducationSem1 = buildG4PhysicalEducationSem1Catalog();
const _g8PeSem1 = buildG8PeSem1Catalog();
const _legacyS1UnitIds = new Set(
  HARDCODED_KB_UNITS.filter(u => u.bookId === NCCD_S1_BOOK_ID).map(u => u.id),
);
const _legacyS2UnitIds = new Set(
  HARDCODED_KB_UNITS.filter(u => u.bookId === NCCD_S2_BOOK_ID).map(u => u.id),
);
// Chemistry S1 hardcoded rows are superseded by the student-book JSON —
// they mislabelled unit 2 («الجدول الدوري وخواص العناصر»; the book says
// «التوزيع الإلكتروني والدورية») and carried no objectives.
const _legacyChemS1UnitIds = new Set(
  HARDCODED_KB_UNITS.filter(u => u.bookId === CHEM_S1_BOOK_ID).map(u => u.id),
);
// Chemistry S2 hardcoded rows are superseded by the student-book JSON — unit 4
// had no real title («الوحدة الرابعة»; the book says «التفاعلات والحسابات
// الكيميائية») and unit 5 was labelled «التفاعلات الكيميائية», which is unit
// 4's subject — the book's unit 5 is «الطاقة الكيميائية».
const _legacyChemS2UnitIds = new Set(
  HARDCODED_KB_UNITS.filter(u => u.bookId === CHEM_S2_BOOK_ID).map(u => u.id),
);
const _supersededUnitIds = new Set([
  ..._legacyS1UnitIds,
  ..._legacyS2UnitIds,
  ..._legacyChemS1UnitIds,
  ..._legacyChemS2UnitIds,
]);

function normalizeHardcodedLesson(lesson: HardcodedKBLesson): KBLesson {
  return {
    ...lesson,
    objectives: lesson.objectives ?? [],
    periods: lesson.periods ?? null,
  };
}

// ─── Enrichment from the superseded hand-authored lessons ────────────────────
//
// The NCCD JSON carries what the Ministry's planning tables state — titles,
// objectives, vocabulary, periods — and nothing else. The superseded hardcoded
// lessons carry the rest: real summaries, key concepts, defined terms, rules
// and worked examples, hand-authored against the same book. Dropping their
// UNITS from the catalog (they duplicated the NCCD listing) never meant the
// CONTENT was wrong — `NccdUnit.prior_knowledge`'s own comment reserves a slot
// for exactly this "follow-up data enrichment".
//
// Merge rule: NCCD is authoritative for identity (ids, order, titles-as-shown,
// objectives, periods); enrichment fills only what NCCD leaves empty or
// carries as a placeholder (summary = objectives re-joined, concepts = the
// vocabulary list verbatim, terms with empty definitions, titleEn = titleAr).

/**
 * U+064B–U+065F harakat/tanween/shadda/sukun, U+0670 dagger alef,
 * U+0640 tatweel.
 *
 * One definition because there were three and they disagreed: `titleKey` had
 * all of it, `normalizeAr` was missing the dagger alef and the tatweel, and
 * `normalizeTokens` — the one deciding whether a lesson is a candidate at
 * all — stripped nothing.
 */
const TASHKEEL = /[\u064B-\u065F\u0670\u0640]/g;

/** Diacritics-insensitive Arabic title key — «مكوَّن» and «مكون» must match. */
function titleKey(s: string): string {
  return s.replace(TASHKEEL, '').replace(/\s+/g, ' ').trim();
}

const _enrichmentByTitle: Map<string, HardcodedKBLesson> = (() => {
  const map = new Map<string, HardcodedKBLesson>();
  for (const lesson of HARDCODED_KB_LESSONS) {
    if (!_supersededUnitIds.has(lesson.unitId)) continue;
    const key = titleKey(lesson.titleAr);
    if (!map.has(key)) map.set(key, lesson);
  }
  return map;
})();

function enrichmentFor(titleAr: string): HardcodedKBLesson | undefined {
  const key = titleKey(titleAr);
  const exact = _enrichmentByTitle.get(key);
  if (exact) return exact;
  // A few pairs differ by a clarifying suffix only — «الضرب القياسي» vs
  // «الضرب القياسي (الداخلي)». Accept a prefix match in either direction,
  // but only for titles long enough that a prefix identifies one lesson.
  if (key.length < 10) return undefined;
  for (const [k, lesson] of _enrichmentByTitle) {
    if (k.length >= 10 && (k.startsWith(key) || key.startsWith(k))) return lesson;
  }
  return undefined;
}

/** Fill an NCCD skeleton lesson from its hand-authored counterpart. */
function enrichLesson(lesson: KBLesson): KBLesson {
  const rich = enrichmentFor(lesson.titleAr);
  if (!rich) return lesson;
  const summaryIsPlaceholder =
    !lesson.summaryAr
    || lesson.summaryAr === lesson.objectives.join('؛ ')
    || lesson.summaryAr.startsWith('درس «');
  const conceptsArePlaceholder =
    lesson.keyConceptsAr.length === 0
    || lesson.keyConceptsAr.every(c => lesson.keyTerms.some(t => t.ar === c));
  const termsArePlaceholder =
    lesson.keyTerms.length === 0 || lesson.keyTerms.every(t => !t.definitionAr);
  return {
    ...lesson,
    titleEn: lesson.titleEn === lesson.titleAr && rich.titleEn ? rich.titleEn : lesson.titleEn,
    summaryAr: summaryIsPlaceholder && rich.summaryAr ? rich.summaryAr : lesson.summaryAr,
    summaryEn: summaryIsPlaceholder && rich.summaryEn ? rich.summaryEn : lesson.summaryEn,
    keyConceptsAr: conceptsArePlaceholder && rich.keyConceptsAr.length > 0
      ? rich.keyConceptsAr : lesson.keyConceptsAr,
    keyConceptsEn: conceptsArePlaceholder && rich.keyConceptsEn.length > 0
      ? rich.keyConceptsEn : lesson.keyConceptsEn,
    keyTerms: termsArePlaceholder && rich.keyTerms.length > 0 ? rich.keyTerms : lesson.keyTerms,
    ...(lesson.examplesAr?.length ? {} : rich.examplesAr?.length ? { examplesAr: rich.examplesAr } : {}),
    ...(lesson.examplesEn?.length ? {} : rich.examplesEn?.length ? { examplesEn: rich.examplesEn } : {}),
    ...(lesson.rulesAr?.length ? {} : rich.rulesAr?.length ? { rulesAr: rich.rulesAr } : {}),
    ...(lesson.rulesEn?.length ? {} : rich.rulesEn?.length ? { rulesEn: rich.rulesEn } : {}),
  };
}

/** Active units: NCCD Chem S1/S2 + NCCD Math S1/S2 + NCCD FinLit S1 + English vocational tracks. */
export const KB_UNITS: KBUnit[] = [
  ...HARDCODED_KB_UNITS.filter(
    u => u.bookId !== NCCD_S1_BOOK_ID
      && u.bookId !== NCCD_S2_BOOK_ID
      && u.bookId !== CHEM_S1_BOOK_ID
      && u.bookId !== CHEM_S2_BOOK_ID,
  ),
  ..._chemSem1.units,
  ..._engSem1.units,
  ..._engSem2.units,
  ..._physSem1.units,
  ..._physSem2.units,
  ..._earthSem1.units,
  ..._earthSem2.units,
  ..._bioSem1.units,
  ..._digitalSem1.units,
  ..._digitalSem2.units,
  ..._bioSem2.units,
  ..._chemSem2.units,
  ..._finlitSem1.units,
  ..._arabicSem1.units,
  ..._arabicSem2.units,
  ..._islamicSem1.units,
  ..._islamicSem2.units,
  ..._nccdSem1.units,
  ..._nccdSem2.units,
  ..._g9MathSem1.units,
  ..._g9ChemSem1.units,
  ..._g9ChemSem2.units,
  ..._g9PhysSem1.units,
  ..._g9PhysSem2.units,
  ..._g9BiologySem1.units,
  ..._g9BiologySem2.units,
  ..._g9EarthScienceSem1.units,
  ..._g9EarthScienceSem2.units,
  ..._g9DigitalSem1.units,
  ..._g9DigitalSem2.units,
  ..._g9EngSem1.units,
  ..._g9EngSem2.units,
  ..._g9ArabicSem1.units,
  ..._g9ArabicSem2.units,
  ..._g9IslamicSem1.units,
  ..._g9IslamicSem2.units,
  ..._g9FinlitSem1.units,
  ..._g9FinlitSem2.units,
  ..._g9GeoSem1.units,
  ..._g9GeoSem2.units,
  ..._geoSem1.units,
  ..._geoSem2.units,
  ..._g9HistSem1.units,
  ..._g9HistSem2.units,
  ..._histSem1.units,
  ..._histSem2.units,
  ..._g8FinlitSem1.units,
  ..._g8DigitalSem1.units,
  ..._g8DigitalSem2.units,
  ..._g8CreativeArts.units,
  ..._g10CreativeArts.units,
  ..._g4CreativeArts.units,
  ..._g4VocSem1.units,
  ..._g4VocSem2.units,
  ..._g3MathSem1.units,
  ..._g3MathSem2.units,
  ..._g3ScienceSem1.units,
  ..._g3ScienceSem2.units,
  ..._g3IslamicSem1.units,
  ..._g3IslamicSem2.units,
  ..._g3ArabicSem1.units,
  ..._g3ArabicSem2.units,
  ..._g3SocialSem1.units,
  ..._g3SocialSem2.units,
  ..._g3EnglishSem1.units,
  ..._g3EnglishSem2.units,
  ..._g3CreativeArts.units,
  ..._g3PhysicalEducationSem1.units,
  ..._g3PhysicalEducationSem2.units,
  ..._g1MathSem1.units,
  ..._g1MathSem2.units,
  ..._g1ScienceSem1.units,
  ..._g1ScienceSem2.units,
  ..._g1IslamicSem1.units,
  ..._g1IslamicSem2.units,
  ..._g1EnglishSem1.units,
  ..._g1EnglishSem2.units,
  ..._g1ArabicSem1.units,
  ..._g1ArabicSem2.units,
  ..._g1SocialSem1.units,
  ..._g1SocialSem2.units,
  ..._g1CreativeArts.units,
  ..._g1PhysicalEducationSem1.units,
  ..._g1PhysicalEducationSem2.units,
  ..._g2MathSem1.units,
  ..._g2MathSem2.units,
  ..._g2ScienceSem1.units,
  ..._g2ScienceSem2.units,
  ..._g2IslamicSem1.units,
  ..._g2IslamicSem2.units,
  ..._g2EnglishSem1.units,
  ..._g2EnglishSem2.units,
  ..._g2ArabicSem1.units,
  ..._g2ArabicSem2.units,
  ..._g2SocialSem1.units,
  ..._g2SocialSem2.units,
  ..._g2CreativeArts.units,
  ..._g2PhysicalEducationSem1.units,
  ..._g8VocSem1.units,
  ..._g8VocSem2.units,
  ..._g9VocSem1.units,
  ..._g9VocSem2.units,
  ..._g8SocialSem1.units,
  ..._g8SocialSem2.units,
  ..._g8MathSem2.units,
  ..._g8MathSem1.units,
  ..._g8ArabicSem1.units,
  ..._g8ArabicSem2.units,
  ..._g8IslamicSem1.units,
  ..._g8IslamicSem2.units,
  ..._g8EngSem1.units,
  ..._g8EngSem2.units,
  ..._g8ScienceSem1.units,
  ..._g8ScienceSem2.units,
  ..._g9CivSem1.units,
  ..._g9CivSem2.units,
  ..._civSem1.units,
  ..._civSem2.units,
  ..._g9PeSem1.units,
  ..._g9PeSem2.units,
  ..._g9MathSem2.units,
  ..._engCommerce.units,
  ..._engAgriculture.units,
  ..._engHospitality.units,
  ..._engIndustry.units,
  ..._g7MathSem1.units,
  ..._g7MathSem2.units,
  ..._g7IslamicSem1.units,
  ..._g7IslamicSem2.units,
  ..._g7ScienceSem1.units,
  ..._g5MathSem1.units,
  ..._g5MathSem2.units,
  ..._g5DigitalSem1.units,
  ..._g5CreativeArts.units,
  ..._g9CreativeArts.units,
  ..._g5VocSem1.units,
  ..._g5VocSem2.units,
  ..._g4MathSem1.units,
  ..._g4MathSem2.units,
  ..._g4ScienceSem1.units,
  ..._g4ScienceSem2.units,
  ..._g4DigitalSem1.units,
  ..._g4DigitalSem2.units,
  ..._g4IslamicSem1.units,
  ..._g4IslamicSem2.units,
  ..._g4SocialSem1.units,
  ..._g4SocialSem2.units,
  ..._g4ArabicSem1.units,
  ..._g4ArabicSem2.units,
  ..._g4EnglishSem1.units,
  ..._g4EnglishSem2.units,
  ..._g5ScienceSem1.units,
  ..._g5ScienceSem2.units,
  ..._g5IslamicSem1.units,
  ..._g5IslamicSem2.units,
  ..._g5EnglishSem1.units,
  ..._g5EnglishSem2.units,
  ..._g5ArabicSem1.units,
  ..._g5ArabicSem2.units,
  ..._g5SocialSem1.units,
  ..._g5SocialSem2.units,
  ..._g6MathSem1.units,
  ..._g6MathSem2.units,
  ..._g6ScienceSem1.units,
  ..._g6ArabicSem1.units,
  ..._g6DigitalSem1.units,
  ..._g6VocationalSem1.units,
  ..._g6VocationalSem2.units,
  ..._g6PhysicalEducationSem1.units,
  ..._g6ArtSem1.units,
  ..._g6EnglishSem1.units,
  ..._g6EnglishSem2.units,
  ..._g6IslamicSem1.units,
  ..._g6IslamicSem2.units,
  ..._g6SocialSem1.units,
  ..._g6SocialSem2.units,
  ..._g6ArabicSem2.units,
  ..._g6ScienceSem2.units,
  ..._g7ScienceSem2.units,
  ..._g7DigitalSem1.units,
  ..._g7DigitalSem2.units,
  ..._g7SocialSem1.units,
  ..._g7SocialSem2.units,
  ..._g7FinlitSem1.units,
  ..._g7FinlitSem2.units,
  ..._g7VocSem1.units,
  ..._g7VocSem2.units,
  ..._g7CreativeArts.units,
  ..._g7PeSem1.units,
  ..._g7PeSem2.units,
  ..._g7ArabicSem1.units,
  ..._g7ArabicSem2.units,
  ..._g7EngSem1.units,
  ..._g7EngSem2.units,
  ..._g5PhysicalEducationSem1.units,
  ..._g5PhysicalEducationSem2.units,
  ..._g10PeSem1.units,
  ..._g10VocSem1.units,
  ..._g4PhysicalEducationSem1.units,
  ..._g8PeSem1.units,
];

/** Active lessons: NCCD Chem S1/S2 + NCCD Math S1/S2 (G10 + G9) + NCCD FinLit S1 + English vocational tracks. */
export const KB_LESSONS: KBLesson[] = [
  ...HARDCODED_KB_LESSONS
    .filter(l => !_supersededUnitIds.has(l.unitId))
    .map(normalizeHardcodedLesson),
  ..._chemSem1.lessons.map(enrichLesson),
  ..._chemSem2.lessons.map(enrichLesson),
  ..._finlitSem1.lessons.map(enrichLesson),
  ..._arabicSem1.lessons.map(enrichLesson),
  ..._arabicSem2.lessons.map(enrichLesson),
  ..._islamicSem1.lessons.map(enrichLesson),
  ..._islamicSem2.lessons.map(enrichLesson),
  ..._nccdSem1.lessons.map(enrichLesson),
  ..._nccdSem2.lessons.map(enrichLesson),
  // No hand-authored G9 rows exist to enrich from — these carry only what
  // the NCCD JSON has (title-only lessons keep an empty summary/objectives).
  // Physics has no hand-authored rows to enrich from either — it arrived
  // with the 2026-09-03 intake and never had a hardcoded predecessor.
  ..._engSem1.lessons,
  ..._engSem2.lessons,
  ..._physSem1.lessons,
  ..._physSem2.lessons,
  ..._earthSem1.lessons,
  ..._earthSem2.lessons,
  ..._bioSem1.lessons,
  ..._digitalSem1.lessons,
  ..._digitalSem2.lessons,
  ..._bioSem2.lessons,
  ..._g9MathSem1.lessons,
  ..._g9ChemSem1.lessons,
  ..._g9ChemSem2.lessons,
  ..._g9PhysSem1.lessons,
  ..._g9PhysSem2.lessons,
  ..._g9BiologySem1.lessons,
  ..._g9BiologySem2.lessons,
  ..._g9EarthScienceSem1.lessons,
  ..._g9EarthScienceSem2.lessons,
  ..._g9DigitalSem1.lessons,
  ..._g9DigitalSem2.lessons,
  ..._g9EngSem1.lessons,
  ..._g9EngSem2.lessons,
  ..._g9ArabicSem1.lessons,
  ..._g9ArabicSem2.lessons,
  ..._g9IslamicSem1.lessons,
  ..._g9IslamicSem2.lessons,
  ..._g9FinlitSem1.lessons,
  ..._g9FinlitSem2.lessons,
  ..._g9GeoSem1.lessons,
  ..._g9GeoSem2.lessons,
  ..._geoSem1.lessons,
  ..._geoSem2.lessons,
  ..._g9HistSem1.lessons,
  ..._g9HistSem2.lessons,
  ..._histSem1.lessons,
  ..._histSem2.lessons,
  ..._g8FinlitSem1.lessons,
  ..._g8DigitalSem1.lessons,
  ..._g8DigitalSem2.lessons,
  ..._g8CreativeArts.lessons,
  ..._g10CreativeArts.lessons,
  ..._g4CreativeArts.lessons,
  ..._g4VocSem1.lessons,
  ..._g4VocSem2.lessons,
  ..._g3MathSem1.lessons,
  ..._g3MathSem2.lessons,
  ..._g3ScienceSem1.lessons,
  ..._g3ScienceSem2.lessons,
  ..._g3IslamicSem1.lessons,
  ..._g3IslamicSem2.lessons,
  ..._g3ArabicSem1.lessons,
  ..._g3ArabicSem2.lessons,
  ..._g3SocialSem1.lessons,
  ..._g3SocialSem2.lessons,
  ..._g3EnglishSem1.lessons,
  ..._g3EnglishSem2.lessons,
  ..._g3CreativeArts.lessons,
  ..._g3PhysicalEducationSem1.lessons,
  ..._g3PhysicalEducationSem2.lessons,
  ..._g1MathSem1.lessons,
  ..._g1MathSem2.lessons,
  ..._g1ScienceSem1.lessons,
  ..._g1ScienceSem2.lessons,
  ..._g1IslamicSem1.lessons,
  ..._g1IslamicSem2.lessons,
  ..._g1EnglishSem1.lessons,
  ..._g1EnglishSem2.lessons,
  ..._g1ArabicSem1.lessons,
  ..._g1ArabicSem2.lessons,
  ..._g1SocialSem1.lessons,
  ..._g1SocialSem2.lessons,
  ..._g1CreativeArts.lessons,
  ..._g1PhysicalEducationSem1.lessons,
  ..._g1PhysicalEducationSem2.lessons,
  ..._g2MathSem1.lessons,
  ..._g2MathSem2.lessons,
  ..._g2ScienceSem1.lessons,
  ..._g2ScienceSem2.lessons,
  ..._g2IslamicSem1.lessons,
  ..._g2IslamicSem2.lessons,
  ..._g2EnglishSem1.lessons,
  ..._g2EnglishSem2.lessons,
  ..._g2ArabicSem1.lessons,
  ..._g2ArabicSem2.lessons,
  ..._g2SocialSem1.lessons,
  ..._g2SocialSem2.lessons,
  ..._g2CreativeArts.lessons,
  ..._g2PhysicalEducationSem1.lessons,
  ..._g8VocSem1.lessons,
  ..._g8VocSem2.lessons,
  ..._g9VocSem1.lessons,
  ..._g9VocSem2.lessons,
  ..._g8SocialSem1.lessons,
  ..._g8SocialSem2.lessons,
  ..._g8MathSem2.lessons,
  ..._g8MathSem1.lessons,
  ..._g8ArabicSem1.lessons,
  ..._g8ArabicSem2.lessons,
  ..._g8IslamicSem1.lessons,
  ..._g8IslamicSem2.lessons,
  ..._g8EngSem1.lessons,
  ..._g8EngSem2.lessons,
  ..._g8ScienceSem1.lessons,
  ..._g8ScienceSem2.lessons,
  ..._g9CivSem1.lessons,
  ..._g9CivSem2.lessons,
  ..._civSem1.lessons,
  ..._civSem2.lessons,
  ..._g9PeSem1.lessons,
  ..._g9PeSem2.lessons,
  ..._g9MathSem2.lessons,
  // No hand-authored rows exist for English either — these carry only what
  // g10EnglishVocational.ts's browser catalog already assembled.
  ..._engCommerce.lessons,
  ..._engAgriculture.lessons,
  ..._engHospitality.lessons,
  ..._engIndustry.lessons,
  ..._g7MathSem1.lessons,
  ..._g7MathSem2.lessons,
  ..._g7IslamicSem1.lessons,
  ..._g7IslamicSem2.lessons,
  ..._g7ScienceSem1.lessons,
  ..._g5MathSem1.lessons,
  ..._g5MathSem2.lessons,
  ..._g5DigitalSem1.lessons,
  ..._g5CreativeArts.lessons,
  ..._g9CreativeArts.lessons,
  ..._g5VocSem1.lessons,
  ..._g5VocSem2.lessons,
  ..._g4MathSem1.lessons,
  ..._g4MathSem2.lessons,
  ..._g4ScienceSem1.lessons,
  ..._g4ScienceSem2.lessons,
  ..._g4DigitalSem1.lessons,
  ..._g4DigitalSem2.lessons,
  ..._g4IslamicSem1.lessons,
  ..._g4IslamicSem2.lessons,
  ..._g4SocialSem1.lessons,
  ..._g4SocialSem2.lessons,
  ..._g4ArabicSem1.lessons,
  ..._g4ArabicSem2.lessons,
  ..._g4EnglishSem1.lessons,
  ..._g4EnglishSem2.lessons,
  ..._g5ScienceSem1.lessons,
  ..._g5ScienceSem2.lessons,
  ..._g5IslamicSem1.lessons,
  ..._g5IslamicSem2.lessons,
  ..._g5EnglishSem1.lessons,
  ..._g5EnglishSem2.lessons,
  ..._g5ArabicSem1.lessons,
  ..._g5ArabicSem2.lessons,
  ..._g5SocialSem1.lessons,
  ..._g5SocialSem2.lessons,
  ..._g6MathSem1.lessons,
  ..._g6MathSem2.lessons,
  ..._g6ScienceSem1.lessons,
  ..._g6ArabicSem1.lessons,
  ..._g6DigitalSem1.lessons,
  ..._g6VocationalSem1.lessons,
  ..._g6VocationalSem2.lessons,
  ..._g6PhysicalEducationSem1.lessons,
  ..._g6ArtSem1.lessons,
  ..._g6EnglishSem1.lessons,
  ..._g6EnglishSem2.lessons,
  ..._g6IslamicSem1.lessons,
  ..._g6IslamicSem2.lessons,
  ..._g6SocialSem1.lessons,
  ..._g6SocialSem2.lessons,
  ..._g6ArabicSem2.lessons,
  ..._g6ScienceSem2.lessons,
  ..._g7ScienceSem2.lessons,
  ..._g7DigitalSem1.lessons,
  ..._g7DigitalSem2.lessons,
  ..._g7SocialSem1.lessons,
  ..._g7SocialSem2.lessons,
  ..._g7FinlitSem1.lessons,
  ..._g7FinlitSem2.lessons,
  ..._g7VocSem1.lessons,
  ..._g7VocSem2.lessons,
  ..._g7CreativeArts.lessons,
  ..._g7PeSem1.lessons,
  ..._g7PeSem2.lessons,
  ..._g7ArabicSem1.lessons,
  ..._g7ArabicSem2.lessons,
  ..._g7EngSem1.lessons,
  ..._g7EngSem2.lessons,
  ..._g5PhysicalEducationSem1.lessons,
  ..._g5PhysicalEducationSem2.lessons,
  ..._g10PeSem1.lessons,
  ..._g10VocSem1.lessons,
  ..._g4PhysicalEducationSem1.lessons,
  ..._g8PeSem1.lessons,
];

// ─────────────────────────────────────────────────────
// SEARCH UTILITIES
// ─────────────────────────────────────────────────────

/** Strip the most common Arabic one- or two-letter prefixes from a single word. */
function stripArabicPrefix(word: string): string {
  const prefixes = ['ال', 'وال', 'بال', 'لل', 'فال', 'و', 'ب', 'ل', 'ف', 'ك'];
  for (const p of prefixes) {
    if (word.startsWith(p) && word.length > p.length + 1) {
      return word.slice(p.length);
    }
  }
  return word;
}

/** Tokenise + normalise a string for fuzzy matching. */
function normalizeTokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[\s،,،.。]+/)
    .map(w => w.trim())
    .filter(Boolean)
    .map(stripArabicPrefix);
}

/**
 * Common English stopwords that should never contribute to relevance scoring.
 * These short words appear in almost every lesson, causing false positives via
 * substring matching (e.g. "to" inside "touching", "of" inside "coefficient").
 */
const SCORE_STOPWORDS = new Set([
  'the','of','a','an','to','is','in','it','at','on','by','or','and','for',
  'as','be','do','if','how','me','my','no','so','up','us','we','i','its',
  'was','are','not','but','can','has','have','with','this','that','from',
  'are','their','they','will','what','when','find',
]);

/**
 * A string lowercased and tokenised for `scoreFieldRaw`, remembered.
 *
 * One scan scores ~30 fields of each of 3,300+ lessons, and used to lowercase
 * and tokenise the field AND the query afresh every time: ~100 ms a search, of
 * which most was redoing the same work on the same strings. The fields are
 * static bundled data (about 19,000 distinct strings, twice that once a scoped
 * search folds harakat) and the query is one string per scan, so the result
 * never changes. Measured 2026-12-26 under Node: a search across all grades
 * went from 76 to 32 ms, a grade-scoped one from 116 to 47 ms, for ~8 MB of
 * heap, with the same results. Cleared, not evicted, past the cap, like
 * `coverageTokenCache`: the cap sits well above the KB's own strings, so only
 * a very long session of distinct queries ever reaches it.
 */
const preparedTextCache = new Map<string, { lower: string; tokens: string[] }>();
const PREPARED_TEXT_MAX = 60000;
function preparedText(text: string): { lower: string; tokens: string[] } {
  const hit = preparedTextCache.get(text);
  if (hit) return hit;
  const prepared = { lower: text.toLowerCase(), tokens: normalizeTokens(text) };
  if (preparedTextCache.size >= PREPARED_TEXT_MAX) preparedTextCache.clear();
  preparedTextCache.set(text, prepared);
  return prepared;
}

/**
 * Score a single query against a single field string.
 * Exact full-string match = 2× the per-token score.
 * Token exact match = full weight; token substring (≥3 chars each) = half weight.
 * Stopwords and single/double-char tokens are skipped to avoid false positives.
 */
function scoreFieldRaw(query: string, field: string, weight: number): number {
  const f = preparedText(field);
  const q = preparedText(query);

  if (f.lower.includes(q.lower)) return weight * 2;

  const qTokens = q.tokens;
  const fTokens = f.tokens;
  if (qTokens.length === 0 || fTokens.length === 0) return 0;

  let score = 0;
  for (const qt of qTokens) {
    // Skip very short tokens and English stopwords — they cause too many false positives
    if (qt.length < 3 || SCORE_STOPWORDS.has(qt)) continue;
    let best = 0;
    for (const ft of fTokens) {
      if (ft.length < 2) continue; // skip single-char field tokens
      if (ft === qt) {
        best = Math.max(best, weight);
      } else if (qt.length >= 3 && ft.length >= 3 && (ft.includes(qt) || qt.includes(ft))) {
        // Require minimum 3 chars on both sides to avoid spurious substring hits
        best = Math.max(best, weight * 0.5);
      }
    }
    score += best;
  }
  return score;
}

/**
 * The words of a title or query that can tell two lessons apart: harakat gone,
 * the prefix (ال، بال…) and a plural/feminine ending (ات، ة…) stripped, so
 * «المعادلة» and «المعادلات» meet. Used only to ask "does the query contain the
 * whole title", never to score a single word.
 */
function coverageStem(word: string): string {
  let w = stripArabicPrefix(word);
  for (const suffix of ['ات', 'ين', 'ون', 'ة', 'ه']) {
    if (w.length > suffix.length + 2 && w.endsWith(suffix)) { w = w.slice(0, -suffix.length); break; }
  }
  return w;
}
const coverageTokenCache = new Map<string, string[]>();
/**
 * `foldTashkeel` follows the scorer: harakat are folded only inside a
 * grade-scoped search. Across all grades a vowelled early-grade title («التفاعلاتُ
 * الكيميائيّةُ», grade 8 science) must NOT start matching a plain query and
 * outrank grade 10 chemistry's — see groundingTashkeel.test.ts.
 */
function coverageTokens(text: string, foldTashkeel: boolean): string[] {
  const key = (foldTashkeel ? '1' : '0') + text;
  const hit = coverageTokenCache.get(key);
  if (hit) return hit;
  const tokens = (foldTashkeel ? text.replace(TASHKEEL, '') : text)
    .toLowerCase()
    .split(/[\s،,.。]+/)
    .filter(w => w.length >= 3 && !SCORE_STOPWORDS.has(w))
    .map(coverageStem);
  if (coverageTokenCache.size > 6000) coverageTokenCache.clear();
  coverageTokenCache.set(key, tokens);
  return tokens;
}

/**
 * Added when every significant word of a lesson's title is in the query.
 *
 * `scoreField` sums over ~10 fields, so one common word that many of a lesson's
 * concepts and terms contain («تحليل» in the data-analysis lesson: 65) outweighs
 * a lesson whose title matches every word the teacher typed («حل المعادلات
 * التربيعية بالتحليل»: 26), and «جهّز ورقة عمل عن حل المعادلة التربيعية
 * بالتحليل» was asked "which subject?" with Digital Skills on the menu. A title
 * the query contains whole is the strongest signal there is. Two words at least:
 * one-word titles already win by the exact-substring rule, and a single shared
 * word proves nothing.
 */
const TITLE_COVERED_BONUS = 45;
function titleCoveredByQuery(titleTokens: string[], queryTokens: string[]): boolean {
  if (titleTokens.length < 2 || queryTokens.length < 2) return false;
  return titleTokens.every(ft =>
    queryTokens.some(qt => qt === ft
      || (qt.length >= 4 && ft.length >= 4 && (qt.includes(ft) || ft.includes(qt)))));
}

/**
 * Search the knowledge base for relevant lessons matching a query.
 * Handles Arabic prefix variation and partial word matches.
 * Returns ranked results (most relevant first).
 */
export type KBScoredLesson = {
  lesson: KBLesson;
  score: number;
  /** The query contains every significant word of this lesson's title (see `titleCoveredByQuery`). */
  titleCovered?: boolean;
};

/** Ranked KB hits with scores — used for confidence gating in chat. */
/**
 * `gradeId` searches one grade only, and ignores harakat while it does.
 * Early-grade books are fully vowelled («الْجَمْعُ») and teachers type bare
 * («الجمع»), so without it a grade 1–3 lesson never matched a typed word. It
 * is scoped to the grade-filtered search on purpose: across all grades the
 * same change surfaces same-named lessons in other subjects (grade 8 science
 * «التفاعلاتُ الكيميائيّةُ» outranks grade 10 chemistry's) and re-grounds the
 * generators — see chemPractice.test.ts before widening it.
 */
/**
 * Ranked results, remembered per (query, lang, grade).
 *
 * One scan tokenises ~10 fields of every one of 3,200+ lessons — 100–200 ms
 * on a desktop V8, several times that on a phone — and the generator screens
 * call it 4 (worksheet) to 8 (slides) times for the same topic on one tap,
 * synchronously, before the request leaves. Nothing re-rendered until they
 * all finished, so the tap looked dead. The KB is static bundled data, so the
 * result for a query never changes within a session.
 */
const rankedCache = new Map<string, KBScoredLesson[]>();
const RANKED_CACHE_MAX = 64;

export function searchKBRanked(
  query: string,
  lang: 'ar' | 'en' = 'ar',
  opts: { gradeId?: string } = {},
): KBScoredLesson[] {
  const q = query.trim();
  if (!q) return [];
  const cacheKey = `${lang}\u0000${opts.gradeId ?? ''}\u0000${q}`;
  const hit = rankedCache.get(cacheKey);
  if (hit) return hit;
  const ranked = searchKBRankedUncached(q, lang, opts);
  // ponytail: FIFO eviction; a teacher types a handful of topics per session.
  if (rankedCache.size >= RANKED_CACHE_MAX) rankedCache.delete(rankedCache.keys().next().value!);
  rankedCache.set(cacheKey, ranked);
  return ranked;
}

// Static bundled data, so the visible set never changes within a session.
let visibleIdsCache: Set<string> | null = null;
function visibleLessonIds(): Set<string> {
  return (visibleIdsCache ??= new Set(filterVisibleLessons(KB_LESSONS).map(l => l.id)));
}

function searchKBRankedUncached(
  q: string,
  lang: 'ar' | 'en',
  opts: { gradeId?: string },
): KBScoredLesson[] {
  const { gradeId } = opts;
  const scoreField = gradeId
    ? (qq: string, f: string, w: number) => scoreFieldRaw(qq.replace(TASHKEEL, ''), f.replace(TASHKEEL, ''), w)
    : scoreFieldRaw;
  // Invisible lessons were scored and then dropped; skip them up front.
  const visibleIds = visibleLessonIds();
  const pool = KB_LESSONS.filter(l =>
    visibleIds.has(l.id) && (!gradeId || getBookForLesson(l)?.gradeId === gradeId));
  const queryTokens = coverageTokens(q, Boolean(gradeId));

  const foldedQueryTokens = gradeId ? queryTokens : coverageTokens(q, true);
  let maxCovered = 0;
  const scored = pool.map(lesson => {
    let score = 0;
    let coveredSize = 0;

    const title    = lang === 'ar' ? lesson.titleAr    : lesson.titleEn;
    const titleTokens = coverageTokens(title, Boolean(gradeId));
    const titleCovered = titleCoveredByQuery(titleTokens, queryTokens);
    coveredSize = titleCovered ? titleTokens.length : 0;
    // Specificity ignores harakat even where the bonus does not: a vowelled
    // lesson the query names whole earns no bonus (see `gradeId` above), but it
    // is still a longer title than the plain one inside it, which must not win.
    const foldedTokens = gradeId ? titleTokens : coverageTokens(title, true);
    if (titleCoveredByQuery(foldedTokens, foldedQueryTokens)) {
      maxCovered = Math.max(maxCovered, foldedTokens.length);
    }
    const summary  = lang === 'ar' ? lesson.summaryAr  : lesson.summaryEn;
    const concepts = lang === 'ar' ? lesson.keyConceptsAr : lesson.keyConceptsEn;
    const terms    = lesson.keyTerms.map(t => lang === 'ar' ? t.ar : t.en);
    const unit = getUnitForLesson(lesson);
    const unitTitle = unit
      ? (lang === 'ar' ? unit.titleAr : unit.titleEn)
      : '';

    score += scoreField(q, title,   10);
    // Unit titles (e.g. الأسس والمعادلات) must rank — teachers often ask by unit name
    if (unitTitle) score += scoreField(q, unitTitle, 12);
    concepts.forEach(c => { score += scoreField(q, c, 4); });
    terms.forEach(t =>    { score += scoreField(q, t, 3); });
    score += scoreField(q, summary, 2);

    // Cross-check English side for mixed/transliterated queries
    score += scoreField(q, lesson.titleEn, 5);
    if (unit) score += scoreField(q, unit.titleEn, 6);
    lesson.keyConceptsEn.forEach(c => { score += scoreField(q, c, 2); });
    lesson.keyTerms.forEach(t => {
      score += scoreField(q, t.en, 2);
      score += scoreField(q, t.definitionEn, 1);
    });

    return { lesson, score, titleCovered, coveredSize };
  });

  // Only the most specific title the query contains counts. A query that is the
  // whole title «حوار الفريق: توقع وظيفة أليكس المستقبلية» also contains the
  // shorter «حوار الفريق», and four lessons by that name outranked the lesson
  // actually named (rank 1 → 5; an Arabic debate lesson 1 → 40).
  return scored
    .map(({ lesson, score, titleCovered, coveredSize }) => {
      const decisive = titleCovered && coveredSize === maxCovered;
      return { lesson, score: decisive ? score + TITLE_COVERED_BONUS : score, titleCovered: decisive };
    })
    .filter(s => s.score > 0)
    .sort((a, b) => b.score - a.score);
}

export function searchKB(query: string, lang: 'ar' | 'en' = 'ar'): KBLesson[] {
  return searchKBRanked(query, lang).map(s => s.lesson);
}

/**
 * Confidence gating lives in `kbSuggestion.ts` — pure, and importable by tests
 * without dragging the curriculum data in this module along with it. Re-exported
 * here so existing callers keep their import path.
 */
export {
  isConfidentKbHit,
  titleDecides,
  KB_CONFIDENT_SCORE,
  KB_SUGGEST_SCORE,
  resolveKbCandidates,
} from './kbSuggestion.ts';
export type { KbCandidateResolution } from './kbSuggestion.ts';

/**
 * Normalize Arabic text for fuzzy matching:
 * strips hamza variants (أإآ→ا), alef maqsura (ى→ي), taa marbuta (ة→ه),
 * and diacritics so that "الاول" matches "الأول", etc.
 */
function normalizeAr(s: string): string {
  return s
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(TASHKEEL, '');
}

function normalizeTitleKey(s: string): string {
  return normalizeAr(s)
    .toLowerCase()
    .replace(/[-–—_/\\|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Query and lesson title share an exact or strong lexical overlap. */
function titleAffinity(query: string, title: string): boolean {
  const nq = normalizeTitleKey(query);
  const nt = normalizeTitleKey(title);
  if (!nq || !nt) return false;
  if (nq === nt) return true;
  if (nt.includes(nq) || nq.includes(nt)) return true;

  const qTokens = nq.split(' ').map(stripArabicPrefix).filter(t => t.length >= 3);
  if (qTokens.length === 0) return false;
  const titleBlob = nt.split(' ').map(stripArabicPrefix).join(' ');
  const hits = qTokens.filter(t => titleBlob.includes(t));
  return hits.length >= Math.max(1, Math.ceil(qTokens.length * 0.6));
}

/**
 * Stricter affinity for generator grounding — every distinctive query token
 * (length ≥ 4) must appear in the title so "معادلات خاصة" does not ground
 * onto a lab that merely mentions "معادلات".
 */
function strongTitleAffinity(query: string, title: string): boolean {
  const nq = normalizeTitleKey(query);
  const nt = normalizeTitleKey(title);
  if (!nq || !nt) return false;
  if (nq === nt) return true;
  if (nt.includes(nq)) return true;

  const qTokens = [...new Set(
    nq.split(' ').map(stripArabicPrefix).filter(t => t.length >= 4),
  )];
  if (qTokens.length === 0) return titleAffinity(query, title);
  const titleBlob = nt.split(' ').map(stripArabicPrefix).join(' ');
  return qTokens.every(t => titleBlob.includes(t));
}

/**
 * Last resort when `searchKBRanked` scored nothing at all.
 *
 * Scoring compares tokens WITHOUT folding tashkeel, and the catalogs store
 * titles fully vowelled — so «تكاثر الكائنات الحية ودورات حياتها» scored 0
 * against its own lesson «تَكاثُرُ الْكائِناتِ الْحَيَّةِ...», was filtered out, and
 * the whole grounding chain went quiet: no lesson meant
 * `groundedSubjectConflict` had nothing to compare, and a science topic
 * generated a maths paper under a science title.
 *
 * Deliberately NOT fixed by folding tashkeel inside the scorer. That re-ranks
 * results that already worked: grade-8 science «التفاعلاتُ الكيميائيّةُ» and
 * grade-10 chemistry «التفاعلات الكيميائية» are different lessons with the
 * same name, and folding promoted the science one over the chemistry one for
 * a chemistry topic. This runs only where the answer was previously `null`,
 * so it can add a resolution but never change one.
 *
 * Two lessons can share a title across subjects, so an ambiguous match stays
 * `null`: ungrounded is recoverable, silently grounding to the wrong subject
 * is what this whole path exists to prevent.
 */
function titleOnlyFallback(query: string, lang: 'ar' | 'en', scope?: KbScope): KBLesson | null {
  const key = normalizeTitleKey(query);
  if (!key) return null;

  const hits: KBLesson[] = [];
  for (const lesson of KB_LESSONS) {
    const title = lang === 'ar' ? lesson.titleAr : lesson.titleEn;
    if (normalizeTitleKey(title) === key) hits.push(lesson);
  }
  if (hits.length <= 1) return hits[0] ?? null;
  // Ambiguous across the KB — but the caller's picked grade/subject can
  // settle it where the title alone cannot.
  return lessonsInKbScope(hits, scope)[0] ?? null;
}

/**
 * The grade/subject a caller already knows the lesson belongs to — the
 * generator screens' pickers, or a saved material's scope.
 *
 * A title does not identify a lesson (CLAUDE.md): 107 Arabic titles are
 * shared across books, so «النسب المثلثية» is both Grade 10 S1 and Grade 9
 * S2 maths, and «جمع المتجهات وطرحها» is both Grade 10 maths and physics.
 * Resolving on the title alone took whichever ranked first, so a Grade 10
 * quiz was built from Grade 9 objectives and sent with the Grade 9 lesson id,
 * and a maths topic was refused as "belongs to physics". The scope is a
 * tie-break only: it never promotes a lesson whose title does not match.
 */
export type KbScope = { gradeId?: string; subjectId?: string };

function lessonsInKbScope(lessons: readonly KBLesson[], scope: KbScope | undefined): KBLesson[] {
  if (!scope || (!scope.gradeId && !scope.subjectId)) return [];
  return lessons.filter(lesson => {
    const book = getBookForLesson(lesson);
    if (!book) return false;
    if (scope.gradeId && book.gradeId !== scope.gradeId) return false;
    if (scope.subjectId && book.subjectId !== scope.subjectId) return false;
    return true;
  });
}

/** The first candidate inside the scope, else the first candidate. */
function preferInScope(lessons: readonly KBLesson[], scope: KbScope | undefined): KBLesson {
  return (lessonsInKbScope(lessons, scope)[0] ?? lessons[0])!;
}

/**
 * Resolve a curriculum-grounded lesson for AI generation.
 * Returns null when there is no exact / high-confidence title-aligned match.
 * Callers must treat null as ungrounded — never substitute a weak fuzzy hit.
 */
// Static bundled data, like rankedCache: one answer per (query, lang) a session.
// Generators resolve the same topic 4+ times per tap (conflict check, unit id,
// lesson id, figure count) and each resolve re-ran the title fallbacks.
const groundedCache = new Map<string, KBLesson | null>();

export function resolveGroundedKbLesson(
  query: string,
  lang: 'ar' | 'en' = 'ar',
  scope?: KbScope,
): KBLesson | null {
  const key = `${lang} ${scope?.gradeId ?? ''} ${scope?.subjectId ?? ''} ${query.trim()}`;
  if (groundedCache.has(key)) return groundedCache.get(key)!;
  const lesson = resolveGroundedKbLessonUncached(query, lang, scope);
  // ponytail: FIFO eviction, same ceiling as rankedCache.
  if (groundedCache.size >= RANKED_CACHE_MAX) groundedCache.delete(groundedCache.keys().next().value!);
  groundedCache.set(key, lesson);
  return lesson;
}

function resolveGroundedKbLessonUncached(
  query: string,
  lang: 'ar' | 'en',
  scope?: KbScope,
): KBLesson | null {
  const q = query.trim();
  if (!q) return null;

  const ranked = searchKBRanked(q, lang);

  const qKey = normalizeTitleKey(q);
  const exact = ranked
    .filter(r => normalizeTitleKey(lang === 'ar' ? r.lesson.titleAr : r.lesson.titleEn) === qKey)
    .map(r => r.lesson);
  // Several books can share the title; the caller's scope picks among them.
  if (exact.length > 0) return preferInScope(exact, scope);

  // The scorer does not fold tashkeel, so a lesson whose title IS the query
  // can score 0 and never appear in `ranked` at all — the check above then
  // searches a list the right answer was already filtered out of. Ask the
  // whole KB before falling through to the fuzzy heuristics: an exact title
  // is a stronger signal than an affinity guess, and this is the only way
  // the unvowelled form of a vowelled title is ever reachable.
  const byTitle = titleOnlyFallback(q, lang, scope);
  if (byTitle) return byTitle;

  if (ranked.length === 0) return null;
  if (!isConfidentKbHit(ranked)) return null;

  const top = ranked[0]!;
  const title = lang === 'ar' ? top.lesson.titleAr : top.lesson.titleEn;
  if (strongTitleAffinity(q, title)) return top.lesson;

  // Unit-name asks (e.g. الأسس والمعادلات) may rank via unit-title boost.
  // Accept only when the query is essentially the unit title — not a longer
  // different topic that shares a word like "معادلات".
  const unit = getUnitForLesson(top.lesson);
  const unitTitle = unit
    ? (lang === 'ar' ? unit.titleAr : unit.titleEn)
    : '';
  if (!unitTitle) return null;
  const nq = normalizeTitleKey(q);
  const nu = normalizeTitleKey(unitTitle);
  const qTokenCount = nq.split(' ').filter(Boolean).length;
  const uTokenCount = nu.split(' ').filter(Boolean).length;
  const unitIsQuery =
    nq === nu
    || nu.includes(nq)
    || (nq.includes(nu) && qTokenCount <= uTokenCount + 1);
  if (!unitIsQuery) return null;

  return top.lesson;
}

/**
 * Semantic KB search that handles:
 *  • "semester 2 / الفصل الثاني" with no specific topic  → all S2 lessons
 *  • "first/second/... lesson (in semester N)"           → lesson by ordinal
 *  • Falls back to regular scoreField search otherwise
 *
 * Use this everywhere instead of bare searchKB so vague queries still return
 * useful context for the AI.
 */

export function searchKBSemantic(query: string, lang: 'ar' | 'en' = 'ar'): KBLesson[] {
  const q = query.trim();
  const qn = normalizeAr(q); // normalized for Arabic pattern matching

  // Semester preference signals (work on normalized text)
  const prefersS2 = /فصل\s*(ال)?ثاني|semester\s*2|\bs2\b/i.test(qn);
  const prefersS1 = /فصل\s*(ال)?(اول)|semester\s*1|\bs1\b/i.test(qn);

  // 1. Regular score-based search
  const regular = searchKB(q, lang);

  if (prefersS2 && regular.length > 0) {
    // Prefer S2 lessons when the query explicitly mentions semester 2
    const s2UnitIds = KB_UNITS.filter(u => u.bookId === 'kb-math-10-s2').map(u => u.id);
    const s2Results = regular.filter(l => s2UnitIds.includes(l.unitId));
    if (s2Results.length > 0) return s2Results;
  }
  if (regular.length > 0) return regular;

  // 2. Ordinal lesson references — normalized so "الاول" == "الأول"
  const ordinals: [RegExp, number][] = [
    [/(اول|اولي|الاول|الاولي|first|1st|درس\s*1)/i, 1],
    [/(ثاني|ثانيه|الثاني|الثانيه|second|2nd|درس\s*2)/i, 2],
    [/(ثالث|ثالثه|الثالث|الثالثه|third|3rd|درس\s*3)/i, 3],
    [/(رابع|رابعه|الرابع|الرابعه|fourth|4th|درس\s*4)/i, 4],
    [/(خامس|خامسه|الخامس|الخامسه|fifth|5th|درس\s*5)/i, 5],
  ];

  const bookId = prefersS2 ? 'kb-math-10-s2' : 'kb-math-10-s1';
  const orderedLessons = getLessonsForBook(bookId);

  for (const [pattern, num] of ordinals) {
    if (pattern.test(qn)) {
      const lesson = orderedLessons[num - 1];
      if (lesson) return [lesson];
    }
  }

  // 3. Bare semester query with no topic match → return first 4 lessons as overview
  if (prefersS2) return getLessonsForBook('kb-math-10-s2').slice(0, 4);
  if (prefersS1) return getLessonsForBook('kb-math-10-s1').slice(0, 4);

  return [];
}

/**
 * Fetch a single lesson by its ID — used when suggestion chips are pinned
 * directly to a lesson so the result is guaranteed.
 */
export function getLessonById(id: string): KBLesson | undefined {
  const lesson = KB_LESSONS.find(l => l.id === id);
  if (!lesson) return undefined;
  return isKbLessonVisible(lesson) ? lesson : undefined;
}

/**
 * Get the book for a lesson (traverses unit → book).
 */
export function getBookForLesson(lesson: KBLesson): KBBook | undefined {
  const unit = KB_UNITS.find(u => u.id === lesson.unitId);
  if (!unit) return undefined;
  return KB_BOOKS.find(b => b.id === unit.bookId);
}

export function getUnitForLesson(lesson: KBLesson): KBUnit | undefined {
  return KB_UNITS.find(u => u.id === lesson.unitId);
}

/** Every visible lesson of one grade's subject, in book order. */
export function getLessonsInScope(gradeId: string, subjectId: string): KBLesson[] {
  return filterVisibleLessons(KB_LESSONS).filter(l => {
    const book = getBookForLesson(l);
    return book?.gradeId === gradeId && book.subjectId === subjectId;
  });
}

export function getLessonsForBook(bookId: string): KBLesson[] {
  const unitIds = KB_UNITS.filter(u => u.bookId === bookId).map(u => u.id);
  return KB_LESSONS.filter(l => unitIds.includes(l.unitId));
}

function isKbBookVisible(book: KBBook): boolean {
  return isPickerCurriculumVisible(book.subjectId, book.gradeId);
}

function isKbLessonVisible(lesson: KBLesson): boolean {
  if (!INVESTOR_MVP_CURRICULUM) return true;
  const book = getBookForLesson(lesson);
  return book ? isKbBookVisible(book) : false;
}

function filterVisibleLessons(lessons: KBLesson[]): KBLesson[] {
  if (!INVESTOR_MVP_CURRICULUM) return lessons;
  return lessons.filter(isKbLessonVisible);
}

/** All KB units for a given subject + grade (S1 then S2), ordered within each book. */
export function getUnitsForSubjectGrade(subjectId: string, gradeId: string): KBUnit[] {
  if (!isPickerCurriculumVisible(subjectId, gradeId) && INVESTOR_MVP_CURRICULUM) {
    return [];
  }
  const books = KB_BOOKS
    .filter(b => b.subjectId === subjectId && b.gradeId === gradeId && isKbBookVisible(b))
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id)); // s1 before s2 by id

  const units: KBUnit[] = [];
  for (const book of books) {
    units.push(
      ...KB_UNITS
        .filter(u => u.bookId === book.id)
        .sort((a, b) => a.order - b.order),
    );
  }
  return units;
}

/** The track a unit's book belongs to (`KBBook.track`), or undefined for a subject's own book. */
export function trackOfUnit(unit: Pick<KBUnit, 'bookId'>): KBBook['track'] {
  return KB_BOOKS.find(b => b.id === unit.bookId)?.track;
}

/**
 * `getUnitsForSubjectGrade` without track books: the subject's own book(s).
 * What a whole-semester / whole-book scope and a term's auto-schedule mean —
 * Grade 10 English is its 10 units, not those plus four vocational tracks'.
 */
export function getMainUnitsForSubjectGrade(subjectId: string, gradeId: string): KBUnit[] {
  return getUnitsForSubjectGrade(subjectId, gradeId).filter(u => !trackOfUnit(u));
}

/** A unit's title, led by its track when it belongs to one: «القطاع التجاري · Ways of working». */
export function unitTitleWithTrack(unit: KBUnit, lang: 'ar' | 'en'): string {
  const title = lang === 'ar' ? unit.titleAr : unit.titleEn;
  const track = trackOfUnit(unit);
  return track ? `${lang === 'ar' ? track.titleAr : track.titleEn} · ${title}` : title;
}

/** All KB lessons inside a single unit, ordered by their `order` field. */
export function getLessonsForUnit(unitId: string): KBLesson[] {
  return KB_LESSONS
    .filter(l => l.unitId === unitId)
    .sort((a, b) => a.order - b.order);
}

/** True when there is KB content for the given subject + grade. */
export function hasKBContent(subjectId: string, gradeId: string): boolean {
  return KB_BOOKS.some(
    b => b.subjectId === subjectId && b.gradeId === gradeId && isKbBookVisible(b),
  );
}

/**
 * Return `count` representative lesson suggestions spread across the KB
 * so the user can discover what iQra covers.
 */
export function getTopicSuggestions(
  count: number,
  lang: 'ar' | 'en',
): { text: string; lessonId: string }[] {
  // Handpicked Grade 10 Math lessons (S1 + S2). Chemistry kept in data, hidden in MVP.
  const REPRESENTATIVE_IDS = INVESTOR_MVP_CURRICULUM
    ? [
        'kbl-math-s1-nccd-u1_l4',    // حل المعادلة الأسية (NCCD S1)
        'kbl-math-s1-nccd-u2_l1',    // أوتار الدائرة (NCCD S1 title-only)
        'kbl-math-s2-nccd-u5_l3',    // تركيب الاقترانات (NCCD S2)
        'kbl-math-s2-nccd-u6_l2',    // الاشتقاق (NCCD S2)
        'kbl-chem-1-1',              // نظرية بور
        'kbl-chem-3-2',              // الرابطة التساهمية
        'kbl-chem-s2-5-1',           // التفاعلات الكيميائية
      ]
    : [
        'kbl-chem-1-1',
        'kbl-chem-3-2',
        'kbl-math-s1-nccd-u1_l4',
        'kbl-math-s2-nccd-u5_l3',
        'kbl-math-s2-nccd-u6_l2',
        'kbl-math-s2-nccd-u8_l4',
      ];

  const lessons = REPRESENTATIVE_IDS
    .map(id => KB_LESSONS.find(l => l.id === id))
    .filter((l): l is KBLesson => l !== undefined);

  const selected = lessons.slice(0, Math.min(count, lessons.length));
  return selected.map(l => ({
    text: lang === 'ar' ? l.titleAr : l.titleEn,
    lessonId: l.id,
  }));
}
