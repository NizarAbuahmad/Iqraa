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
  "2 تفسير البيانات الممثلة بجدول الإشارات worksheet ar": "febd395858838698f626712aec33e1f9978bab0cfca524bbce8c4962c931a481",
  "2 تفسير البيانات الممثلة بجدول الإشارات quiz ar": "ecf46cf3d6ffe90d0176d7dd4afd0f70080d5757fa2f24850316a6994d047b40",
  "2 تفسير البيانات الممثلة بجدول الإشارات worksheet en": "c48eeed56d1ff84aa9ac4b3364a7928da9ffcea795b287cf2c7bf026205e73cc",
  "2 تفسير البيانات الممثلة بجدول الإشارات quiz en": "77170809ec43a0e25c20f092c984cd63fad28c5d2516f603830e5bd60c0d33d3",
  "2 تفسير البيانات الممثلة بجدول الإشارات worksheet key ar": "f65eee57a40869849def79e61715496ba988cc3bb6844126eada46981f715d0b",
  "2 تفسير البيانات الممثلة بجدول الإشارات worksheet key en": "5cfaceef3933c358ae3d6a0ea014b4927f439bc6be5a7280808ca172579cbd59",
  "2 تفسير البيانات الممثلة بجدول الإشارات homework key ar": "5b7ee27e672482e5716b3bca32780475f362343d2e6d4118558da808102ad90a",
  "2 تفسير البيانات الممثلة بجدول الإشارات homework key en": "f7997fd1fac84c081c817db1ae2a7f91c005a38bd654fbcfbb5f8b22ee3d0bb6",
  "2 تفسير البيانات الممثلة بجدول الإشارات quiz key ar": "56de6d4031543aaacb5ecbe7ffa3d634bf6cf4b1d4cae2f84d1e9799b4c25e8a",
  "2 تفسير البيانات الممثلة بجدول الإشارات quiz key en": "1527be17c9c1674478e6e2adb9c3ca0904aa694c44e70d197f1ddd2656b9ed3c",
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
  "3 تمثيل البيانات بالأعمدة worksheet ar": "835aed64028d720339ab76f754b65b2d24d3225d342c0c2051ea4d8e4ec52851",
  "3 تمثيل البيانات بالأعمدة quiz ar": "0b138df0f949cc412f80cccb16a13731cb599b67e231ec07da2483079df72bea",
  "3 تمثيل البيانات بالأعمدة worksheet en": "a6dc086a80ecf0181059cd5166b7e7fdb746ad1aa06d0f40b3387888d463e27e",
  "3 تمثيل البيانات بالأعمدة quiz en": "3643398ffa4243de11db3d64f642c4c57988dcd52fc7aa2bfe9ecba9534d8f0c",
  "3 تمثيل البيانات بالأعمدة worksheet key ar": "e0d9691dd14c83aad3efadf970702b5693a595bb41ce43eab042b363ad49b98d",
  "3 تمثيل البيانات بالأعمدة worksheet key en": "583f3869ced4d06cc29cec8617e197d052d2d55d7229b7fd5e070172d90e4a63",
  "3 تمثيل البيانات بالأعمدة homework key ar": "9a29c52239f82e020b94e7a1365ebc7c143630fb2ad0e8db93148cd1fb04a9b9",
  "3 تمثيل البيانات بالأعمدة homework key en": "3e18051db2fea676862e872e3dbe1ee8975c867d4c9c578869b100084304e994",
  "3 تمثيل البيانات بالأعمدة quiz key ar": "52c267577c582cee8db5a3f2f638dc6190eb17c9f16258e1c70cba811d093eba",
  "3 تمثيل البيانات بالأعمدة quiz key en": "271b0eb6d5ba4cc309d6be4c11a4dd7a59c622010057f56e586bc4d75ccf2688",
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
  "1 تمثيل البيانات بالصور worksheet ar": "23d15cd24f4dda48a891a76ca8c41fd6e6659ef35e6d61cb5460d5a208d9784c",
  "1 تمثيل البيانات بالصور quiz ar": "cabb4762b17ef6cb70d6e133fe7753a2706a419a97cc7ea6e7eee78041c37849",
  "1 تمثيل البيانات بالصور worksheet en": "d6390756d6a346cff3a2d0aa0e3248cfba6b3b27c1b72bc70e912149fb271237",
  "1 تمثيل البيانات بالصور quiz en": "71ab17d608806930a63b83700987590cc8dfa1d9af7880ceeb5593c3ec0692ff",
  "1 تمثيل البيانات بالصور worksheet key ar": "dda9657e4997a0185528c693f94f192cb85e6502771ef2ec59deaf034a969a00",
  "1 تمثيل البيانات بالصور worksheet key en": "398a4aba6a7a536b666d362d5f3b6b6e3d78d06e1dc59b9b96d8dbf369a7d463",
  "1 تمثيل البيانات بالصور homework key ar": "1a4a6c91f3d286b89b2928d3cbd5e47e52ff4419f91b5b7f7b786dfb26dd8cf1",
  "1 تمثيل البيانات بالصور homework key en": "43bb7a9e1940bff0c76b0e639d816f9bcece1f19feb655130c93497751fa60ca",
  "1 تمثيل البيانات بالصور quiz key ar": "98b44b785a1baba315517c51be01c33d8263789075d19f87cadfd0aabf2e1d5f",
  "1 تمثيل البيانات بالصور quiz key en": "101f6dca30537fbe57669cf30e089183abf1dfe11a2eb2383b4fa0bd2b42d0a3",
  "2 تفسير البيانات الممثلة بالصور worksheet ar": "e1e0e56303ba1fe5ac5b9f02f68c7171355679f13d66a99ab4da2b0c1ac4daba",
  "2 تفسير البيانات الممثلة بالصور quiz ar": "16d6b41ec1b291c47a020597c8f471878756b2f1e9e833b75bf65679af8d5fdf",
  "2 تفسير البيانات الممثلة بالصور worksheet en": "a8a8353a87549713ce9f51e8ad228fd732815a54c697dbb2c9e6a7d2f7b62085",
  "2 تفسير البيانات الممثلة بالصور quiz en": "f963463cbd4f6f8ec5341c83f02fbb49aeceef778981d15fa36c082cbe07cf94",
  "2 تفسير البيانات الممثلة بالصور worksheet key ar": "539f78871630927b044743154e2b2ab9339b79e5f3a398594878d39fcdfd6b4a",
  "2 تفسير البيانات الممثلة بالصور worksheet key en": "6cfe8cdeadf327e83b90dfff7f8a7d59ea33e754297e5e459d2ddc875cee96ab",
  "2 تفسير البيانات الممثلة بالصور homework key ar": "2607d2138898fec3afe018d7dc77fea774ed88e427deb4a3838ac34db728df71",
  "2 تفسير البيانات الممثلة بالصور homework key en": "5aebd622c43e06fea82910d924d6be5d11a8d34fd19e44e9b2800d9377c52488",
  "2 تفسير البيانات الممثلة بالصور quiz key ar": "b0e314a4065c129a57fbdeb11d8a9efda71f3cd35935548ea13bca4dc6e39124",
  "2 تفسير البيانات الممثلة بالصور quiz key en": "a629d1a95b04921c79cc07ee13244436ab2dd66ff3aa078f101e3580a27521ff",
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
