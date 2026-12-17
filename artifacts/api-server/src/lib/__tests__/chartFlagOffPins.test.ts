/**
 * Flag-off byte identity, against the BASE (final review round): the prompts and pool keys of the data lessons, with the figures
 * flag OFF, hashed as they were at commit `06d6f68b` (the plan commit, before any slice-4b code) and compared with today's. A test that
 * compares a request to "the same request without figures" (as `chartMoreFigurePrompt.test.ts` does) cannot see a change that moves
 * both; this one can. It covers the six lessons slice 4b adds a chart to AND the five lessons slice 4 already had, in Arabic and
 * English, for the worksheet and the quiz prompts, and the strict and coarse pool keys of the worksheet, homework and quiz.
 *
 * The constants were computed in `git worktree add <dir> 06d6f68b` running this very file with `CAPTURE_PINS=1` (it prints the table
 * instead of asserting). A prompt or a key that changes on purpose changes the table: re-capture it from the commit that is the new
 * baseline, never from the working tree under test.
 *
 * The 40 hashes of Grades 1-3 (the table keys that start with 1, 2 or 3) were re-captured when the Grade 1-3 maths
 * counting-wording rule entered those prompts (`MATH_WORDING_AR/EN`, `earlyMathWording` in the pool key): every Grade 4-9
 * hash is still the one from `06d6f68b`, which is what this file is for.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { generationKeys } from "../generationKey.ts";
import { quizPromptAr, quizPromptEn, worksheetPromptAr, worksheetPromptEn } from "../prompts.ts";

const DATA = fileURLToPath(new URL("../../../../../lib/curriculum/src/data/", import.meta.url));
const TASHKEEL = /[ً-ٰٟـ]/g;
const GRADE_NAME = ["", "الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس", "السابع", "الثامن", "التاسع", "العاشر"];
/** The curriculum's own English title of a lesson known by its plain Arabic spelling. */
const english = (g: number, plain: string): string => {
  for (const sem of [1, 2]) {
    const d = JSON.parse(readFileSync(`${DATA}iqra_curriculum_g${g}_math_sem${sem}.json`, "utf8"));
    for (const u of d.units) for (const l of u.lessons) if (String(l.title_ar ?? "").replace(TASHKEEL, "") === plain) return String(l.title_en ?? "");
  }
  throw new Error(`no Grade ${g} lesson «${plain}»`);
};

// [grade, plain Arabic title]: slice 4b's six, then slice 4's five
const LESSONS: [number, string][] = [
  [2, "تفسير البيانات الممثلة بجدول الإشارات"], [5, "التمثيل بالخطوط"], [5, "التمثيل بالأعمدة المزدوجة"], [6, "القطاعات الدائرية"], [8, "الربيعيات"], [9, "المدرجات التكرارية"],
  [3, "تمثيل البيانات بالأعمدة"], [4, "تمثيل البيانات بالنقاط"], [1, "تمثيل البيانات بالصور"], [2, "تفسير البيانات الممثلة بالصور"], [7, "التمثيل بالساق والورقة"],
];

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

/** Every flag-off hash of the table, keyed `<grade> <title> <what>`. The flag is unset: this is the production default. */
function compute(): Record<string, string> {
  const before = process.env["QUESTION_FIGURES_LIVE"];
  delete process.env["QUESTION_FIGURES_LIVE"];
  try {
    const out: Record<string, string> = {};
    for (const [g, plain] of LESSONS) {
      const ar = { subject: "الرياضيات", grade: `الصف ${GRADE_NAME[g]}`, topic: plain, numQuestions: 8, figures: true };
      const en = { subject: "Mathematics", grade: `Grade ${g}`, topic: english(g, plain), numQuestions: 8, figures: true };
      const key = `${g} ${plain}`;
      out[`${key} worksheet ar`] = sha(worksheetPromptAr(ar));
      out[`${key} quiz ar`] = sha(quizPromptAr(ar));
      out[`${key} worksheet en`] = sha(worksheetPromptEn(en));
      out[`${key} quiz en`] = sha(quizPromptEn(en));
      for (const kind of ["worksheet", "homework", "quiz"]) {
        out[`${key} ${kind} key ar`] = sha(JSON.stringify(generationKeys(kind, "m", { ...ar, language: "arabic" })));
        out[`${key} ${kind} key en`] = sha(JSON.stringify(generationKeys(kind, "m", { ...en, language: "english" })));
      }
    }
    return out;
  } finally {
    if (before !== undefined) process.env["QUESTION_FIGURES_LIVE"] = before;
  }
}

// CAPTURED from commit 06d6f68b (see the header).
const PINS: Record<string, string> = {
  "2 تفسير البيانات الممثلة بجدول الإشارات worksheet ar": "23765d67bc598a99da72f0b431392e05e08e57fcaddc11acdd1da2e384ffae04",
  "2 تفسير البيانات الممثلة بجدول الإشارات quiz ar": "901620979a8609acd66379a05a4378ad2ae96c9b823150517867d465e392b025",
  "2 تفسير البيانات الممثلة بجدول الإشارات worksheet en": "e07d939624f5ada2ced17a84517a62684abe401ea24f976ac57248c60439dedc",
  "2 تفسير البيانات الممثلة بجدول الإشارات quiz en": "facb6c81bca6deb53a92a12e8d6fdbad8191df2516099b724f2eb4f8565e2f2e",
  "2 تفسير البيانات الممثلة بجدول الإشارات worksheet key ar": "90780dc33acdf908ae32bef56fe77fc7339e214ce0152e84e532e8bda71c180a",
  "2 تفسير البيانات الممثلة بجدول الإشارات worksheet key en": "bfcf0d04db9d0453229b2ba70852466048cb6591d32bd46f6b62fa0154ee3d5a",
  "2 تفسير البيانات الممثلة بجدول الإشارات homework key ar": "c99fdfc7e70f2eef0fa3f868e933514febb2e9bbe1048a83a09b21414e7819ad",
  "2 تفسير البيانات الممثلة بجدول الإشارات homework key en": "86cc3a8473e9421972d565b742c20070472c4651d6219da4fe137f9a22992aa1",
  "2 تفسير البيانات الممثلة بجدول الإشارات quiz key ar": "6985eee57011d74cdea81439d1eff143816fcfff74e53b009ee8822f4d0af5b4",
  "2 تفسير البيانات الممثلة بجدول الإشارات quiz key en": "e6b88cec56768642f84d1f4140f9ca55c2960a4d851904267a412bf36f5b4ec6",
  "5 التمثيل بالخطوط worksheet ar": "567c1d6ae7b99d472c37b51c494b2ff713cb0ea088b1e0a3c095254d92737491",
  "5 التمثيل بالخطوط quiz ar": "aafa20fda68c7ddbd6240c26e3015021377be321ea9795c181847f6e4daed567",
  "5 التمثيل بالخطوط worksheet en": "c4d6e37b0c6ee037d9d0fc905a5c47f074d13320bd07cc5607005d06bd39fcac",
  "5 التمثيل بالخطوط quiz en": "f9ec890cd0564012eef0257dcf26f2b7b5433d0c7bd1ab9dcf394e5091d54404",
  "5 التمثيل بالخطوط worksheet key ar": "588a05998201a9eda47ef0dc1493fd54b26c3833b4a56bd820f85e077d2a5ed9",
  "5 التمثيل بالخطوط worksheet key en": "f632efc7d7526c00ee5fe258d3f2c5f008286bccd48fc4436794206c75b51329",
  "5 التمثيل بالخطوط homework key ar": "ed3f49c46f1e368af4300f9feeb57a879843a7956d6e3b57b7e94e24322846db",
  "5 التمثيل بالخطوط homework key en": "06eb0e1cb5e94e78968aaab47bafb6c6f6fb70080ee476f6becb4fcb0d0ad79a",
  "5 التمثيل بالخطوط quiz key ar": "e5295e1f3accbf2638f51fa472876556aa13abca65766c142e38f6da361814c8",
  "5 التمثيل بالخطوط quiz key en": "c87f39359ae57da57b140d46c596f9dfab1b6e4d203b4438a14a746b75d502b2",
  "5 التمثيل بالأعمدة المزدوجة worksheet ar": "24d30da0fd06059607c63cd3fd81d760b00d26ac9fdfa2d34686610bbb6eaa1b",
  "5 التمثيل بالأعمدة المزدوجة quiz ar": "de9b1069d8111108dc13a8bfa66e47e12dc88142026111cc1c65edb6ff4cb450",
  "5 التمثيل بالأعمدة المزدوجة worksheet en": "161f4576aee1114d6a291b1cf46c640174f0c3f481bb30f8301dfe862d40c5c1",
  "5 التمثيل بالأعمدة المزدوجة quiz en": "868e078cfb31380e09eefaa4da9833846a28a38b4844a3e898256f3d9977efb4",
  "5 التمثيل بالأعمدة المزدوجة worksheet key ar": "22253c7d4eec595c596eb76405c85d0331f223f75be3a6a66e7fba183c84ce38",
  "5 التمثيل بالأعمدة المزدوجة worksheet key en": "239228cec6a41b39d002442226f6985e3a4844ba98429229c687a35b30cd2314",
  "5 التمثيل بالأعمدة المزدوجة homework key ar": "16bf56a73d42ebdfe58a1da24795eccacf5624f92733f7db2225c04aca739da9",
  "5 التمثيل بالأعمدة المزدوجة homework key en": "698b880405d1f24ec11c2135e15dcc8d118b4b0deac46fd572330974fadeebb6",
  "5 التمثيل بالأعمدة المزدوجة quiz key ar": "f79673821ad40739dde0d06473aab64e60220bc47c1446ef9f06697571b85218",
  "5 التمثيل بالأعمدة المزدوجة quiz key en": "fa86d3e46204b82e973e53abf61a876905a361125e05e0a7573182b2108a0f23",
  "6 القطاعات الدائرية worksheet ar": "9812c824dae7941a6802346662c9c4481f69d5285274c6ae7214a8970d5bdde6",
  "6 القطاعات الدائرية quiz ar": "9e8c2e6aebfea2901df151bb09a38088f09026ed281a3d82d57775b9b154660d",
  "6 القطاعات الدائرية worksheet en": "be49e564cc96598cdbb0847fa73009bf3959d9ec9b305ce5d5df084774afb2f3",
  "6 القطاعات الدائرية quiz en": "92c0e40c9f23e71a6f79a0d881fd9440d656c160b92775a1dadbd969158b355b",
  "6 القطاعات الدائرية worksheet key ar": "8a0c8a43ffc1b0fa159d12fc96e2a88e4666f89589600cdc6fea33b49fefa991",
  "6 القطاعات الدائرية worksheet key en": "b8f53f6fdd4ab2e7b87513ed3cfdb9e1a8de6f63b44d3bf320596eb2524de8f1",
  "6 القطاعات الدائرية homework key ar": "36b2a7dc8c3e0b31840c702ba01c6fbf5ed6509f12e40fcd506ceac624058c76",
  "6 القطاعات الدائرية homework key en": "e3ff525e078a5b6fe95d3a3de76a3bf607efd11078a4a2822a7b1af8214c7e85",
  "6 القطاعات الدائرية quiz key ar": "194a099fbbaa567ea707ce376c6544197927a68dee10942cb6d78ddab7ff58d6",
  "6 القطاعات الدائرية quiz key en": "3f5915c3032abd524557616acd48c942d44f026f7ed5e29d9448454290818c67",
  "8 الربيعيات worksheet ar": "8ebf3f75bf483ebaec1b17694e71f6f63f144018758a0a1e47b7e4e2853ebb98",
  "8 الربيعيات quiz ar": "f1dbd27d1378cfe497569b89fad8ceb3d59cf4ab51b179c11d73bc4d31e1b699",
  "8 الربيعيات worksheet en": "0e08c3760bc9feaf7e9c6552362e1e643510bbb554390db048ef70b99eb8b4ce",
  "8 الربيعيات quiz en": "3b44bf1313973018839d115cbbd34c6acd5e28a01e7962823d1934254b338b42",
  "8 الربيعيات worksheet key ar": "39965ea8cac0d248b5a07e3dc91282ca0abcffe14a3de368852b223488c94c81",
  "8 الربيعيات worksheet key en": "439fdd88ff03115c991fb759e85d252a9014dffd64aa50e996bfc7c54daa35cf",
  "8 الربيعيات homework key ar": "e9f63985dc1260bb84ff283f72c5c2ace3e7af8f14387134bcdc25357f72ba3c",
  "8 الربيعيات homework key en": "9995a86cd5dbb50387c1f6bf4b341514cb3f238f4dfe8124ad3cf2f2716ef8a3",
  "8 الربيعيات quiz key ar": "35a79cd29bd793c60b398035b2b24042d4434e1861b475f5e1cc8de5ed7f89a5",
  "8 الربيعيات quiz key en": "0a363ae739fa08918ab1571d99cc56b0252a63a553415e6b6e4db38e7eee9b4a",
  "9 المدرجات التكرارية worksheet ar": "b43a160c2650daee517e2f513d196d72451d0a3c561feb0b8065b916ac14a4fa",
  "9 المدرجات التكرارية quiz ar": "cc5e486b62db24bc15a4aafcab1f33c3087a62111d53479d8a35e0439add0071",
  "9 المدرجات التكرارية worksheet en": "21d19b1e410124ac04b01053478fd0527ae245cdc8209fe1e00334543ca73f06",
  "9 المدرجات التكرارية quiz en": "e6c3c07fd0a31eff5d601102dc1641243bfcf5cd1cdbd6a92c0405c4339789ef",
  "9 المدرجات التكرارية worksheet key ar": "9d0a3c6c852d2a6b9cf4c871b460a2ed7178441979f89fee66d080725b686248",
  "9 المدرجات التكرارية worksheet key en": "23a0273b55ef73816eb72199c8cb9889bfe5609eecb8b8728f9a9835fec6eee1",
  "9 المدرجات التكرارية homework key ar": "96638475a65a8f7b6cf50aa7623268767c47289f058815f6e33385ccbffdb27b",
  "9 المدرجات التكرارية homework key en": "7b9809ebe857fdb7eb1554808c1f02d432ffa7db5b7c33772efb216aa68acdc2",
  "9 المدرجات التكرارية quiz key ar": "269410ef446f5c888cf1ceb6d847e3b5f3a1b6137093bf4a58810bf3d5daa174",
  "9 المدرجات التكرارية quiz key en": "2219abe499b643d0cd91a71498e31ef2d4533f72c1de4d3483af1a984c1ed4fd",
  "3 تمثيل البيانات بالأعمدة worksheet ar": "aaad235fbf96cd0a82eabb690af17a2b36e5381c23ac8e3c2a0281b299093312",
  "3 تمثيل البيانات بالأعمدة quiz ar": "353a0f0243128be972edcfa054426f67cd733d3e23ba4cc7d6d673b1452ee309",
  "3 تمثيل البيانات بالأعمدة worksheet en": "f847683014fd12d233486cb386fb031345e18925153f97f48d06df60748d25cb",
  "3 تمثيل البيانات بالأعمدة quiz en": "bf718a1e47d2d211ca81b102e9e3e31abb7acbb3d157c0913780a37005da89c3",
  "3 تمثيل البيانات بالأعمدة worksheet key ar": "2f7866c852f22f8c04f4de0b67f2e49503ba01e7109e8b69d24f06cd1d3050b9",
  "3 تمثيل البيانات بالأعمدة worksheet key en": "be15649233da28349259406e473d677a28b9401e6d2d79c1578ce92139372e5f",
  "3 تمثيل البيانات بالأعمدة homework key ar": "9615a496614974013931d2f298d9deb5178e19a21f5566ef71433c7a1a25caf9",
  "3 تمثيل البيانات بالأعمدة homework key en": "b2b5dfa9b1b790b43730f326ea9c85d52ad61a90fd61d09d79cd270ec1fe59c2",
  "3 تمثيل البيانات بالأعمدة quiz key ar": "69e09b73a9602788a3c6e7d18b484608ab8941cd84fbed528642bf60bd11b0ba",
  "3 تمثيل البيانات بالأعمدة quiz key en": "d09495cedf7d55740e4f06c734838591073cdc9d4525ec285b99fcd256268ee4",
  "4 تمثيل البيانات بالنقاط worksheet ar": "5276486ab6e98423554623e8150be78a7d0e38947c88fedd02ad44e176ffe2a7",
  "4 تمثيل البيانات بالنقاط quiz ar": "29a7d5a0ee4c384186959e4ab99abab3b549980391ac159bd323331b6560007c",
  "4 تمثيل البيانات بالنقاط worksheet en": "eb0a7b5335a64aa5725a88e6de36b059e86ba44fda0a6169f7f71dbe070fcb99",
  "4 تمثيل البيانات بالنقاط quiz en": "efe2e3051d3ac1a28eae0c38c5e97bf693919a63ba4ddd7e30e59bde2a138ab3",
  "4 تمثيل البيانات بالنقاط worksheet key ar": "ac3e006dcb544ca58c0790915357a65555dd0cd5a775da8e8d77ed3c9ac51fa4",
  "4 تمثيل البيانات بالنقاط worksheet key en": "ef9076e81fb27f3a9ed742bae62a232d0abc5edcd64cc3a968ab16dde563e33c",
  "4 تمثيل البيانات بالنقاط homework key ar": "c9264e0cafb9060022976ac25486f2825d3c006d498a873b90ccdbcd526f74c4",
  "4 تمثيل البيانات بالنقاط homework key en": "98495e282aa1ff92528edd44d91bb95528d918ceb5f6a0e49a6464348e2c9040",
  "4 تمثيل البيانات بالنقاط quiz key ar": "caeacfe4258dadc87bf0d068aca0092a7b9e5fd85e9fae6b3decf793d8cd98f7",
  "4 تمثيل البيانات بالنقاط quiz key en": "d5cbf163fca835294f6e5805bba6a0e32cdf364451ac02f577681ada8a7d8f49",
  "1 تمثيل البيانات بالصور worksheet ar": "a4a84ed7254d601aee6ea2b95d1b121e29171f0d9aeb51a1904805126f4e010e",
  "1 تمثيل البيانات بالصور quiz ar": "658db4ec597d2e026cbc8afdb851965fb568860c4dac98761a4a2de544badde9",
  "1 تمثيل البيانات بالصور worksheet en": "c062fd047a9899c1fcd6b9948e37824ee007e88e49e360ec265548f5b87f919b",
  "1 تمثيل البيانات بالصور quiz en": "5e2e8f3bc19d89d6ed6c59edfe089c1504bce7ea5e3719d4170e55d81dd6d076",
  "1 تمثيل البيانات بالصور worksheet key ar": "9d7b963d96a0b26e6b8a2c531b2295cc6501092e395234f8698fe55279a82b5b",
  "1 تمثيل البيانات بالصور worksheet key en": "76771e54de8e0cca69df7b3fda715e75628e3ed54c043be8bf66024ca762b0a8",
  "1 تمثيل البيانات بالصور homework key ar": "b978761e4c37fb78684e23b4e42d460287dbe74d485399f711ad1bc87a3dda45",
  "1 تمثيل البيانات بالصور homework key en": "9b45acea625a015640c5661c1acdcb9bb95d2115f4e2ce6ce8dc6834bedb8bb5",
  "1 تمثيل البيانات بالصور quiz key ar": "c579d760c66bf934ad352dc57f29204803402b89d8f4bae6d7c37a93e1f464e1",
  "1 تمثيل البيانات بالصور quiz key en": "c8cff6065146669b2586c4d7ca6e077a732a3be434225155b4e062f3e2e484cb",
  "2 تفسير البيانات الممثلة بالصور worksheet ar": "c6f3b5c7164e86162a800fc833cd7eda79ae6e462637b9100d619f14741d4d2f",
  "2 تفسير البيانات الممثلة بالصور quiz ar": "57f832a703fa7c7e0333ddb54b517de747794ba6781e2a096c86d0d1e26c456b",
  "2 تفسير البيانات الممثلة بالصور worksheet en": "a9e234d9dc25c38aed9df120af93178c5b649f05f7f91f41a84659cda44d4288",
  "2 تفسير البيانات الممثلة بالصور quiz en": "72dacd757d4ed87f362f98bedd036cb6747ea934bb2509a2f1c3bb633487dd11",
  "2 تفسير البيانات الممثلة بالصور worksheet key ar": "902fe0173833d2ff6d9bf4421c2236bac23d7f359ad29fdbdb96fafb0fd8ba90",
  "2 تفسير البيانات الممثلة بالصور worksheet key en": "083021c08e21f8e7002c65852e8fa9dead9476ff03295b40d4ae20edff646fb2",
  "2 تفسير البيانات الممثلة بالصور homework key ar": "387340cf87b2d63db87610912e6a9e42f33eff831f7bc65d0707abfccebaab21",
  "2 تفسير البيانات الممثلة بالصور homework key en": "440bbb2baff1a29b8567c58c7b7b1871186631da9da0a1af1268f57a6a13fb51",
  "2 تفسير البيانات الممثلة بالصور quiz key ar": "843651cf6f4fb714662b6f707b380b3ca9d03b07dc019d0230ad606407459d2a",
  "2 تفسير البيانات الممثلة بالصور quiz key en": "577cadfc5020b6dce06559df526ea67efeab15591ec60d35ec1a218faed319c3",
  "7 التمثيل بالساق والورقة worksheet ar": "ffc96bf9ecfe48cc13c81537a70258e5be24ba1b0cbae774b78d9d191570fd68",
  "7 التمثيل بالساق والورقة quiz ar": "4597d2eb7edcdb66304f081705b550d7409dd310ef307a0ceea159ca2edceb6e",
  "7 التمثيل بالساق والورقة worksheet en": "4126dd8a7f2214a9209e38211c95b8ea616dda36143c96b906c9b4be350e366e",
  "7 التمثيل بالساق والورقة quiz en": "2e5bd2a32b3d46c7e8ccda322f8cdc3724bddb09854a586697d7319ba4c8e5d0",
  "7 التمثيل بالساق والورقة worksheet key ar": "a79b9d02fb0c55ac4e7e66874435b4dba93a0807e03edf6e57b3c5b94ed1a4b4",
  "7 التمثيل بالساق والورقة worksheet key en": "534f5bbd46dc9cf304b96bce044a582532d24f8dd31dd2db6feb67cea6d416e9",
  "7 التمثيل بالساق والورقة homework key ar": "58d63afd3f68024c126faa8a8c974dd458f81a0f71b4fd3930e2902b81efc049",
  "7 التمثيل بالساق والورقة homework key en": "7a86ba4cb9a21e85701321483b9ba189a461a07c05341aa380136033b7219dfe",
  "7 التمثيل بالساق والورقة quiz key ar": "fae15dfe082f8e338b25269547f1bfc7d269d36fb2546e466eabed99981c8b4c",
  "7 التمثيل بالساق والورقة quiz key en": "f9d8030d59b6ccc4f91901d7b43e0da005b49a9b1c716ad8f3477a2941514e77",
};

describe("flag OFF: the prompts and pool keys of the data lessons are byte for byte what they were at 06d6f68b", () => {
  it("every hash of the table", () => {
    const now = compute();
    if (process.env["CAPTURE_PINS"] === "1") {
      console.log(`@@PINS@@${JSON.stringify(now)}@@END@@`);
      return;
    }
    assert.deepEqual(Object.keys(now), Object.keys(PINS), "the table covers the same lessons");
    for (const k of Object.keys(PINS)) assert.equal(now[k], PINS[k], `${k}: a flag-off prompt or pool key changed`);
    assert.equal(Object.keys(PINS).length, LESSONS.length * 10);
  });
});
