# Final fix wave — report

Branch `claude/values-in-plans`, base HEAD `00c02acca`. Tests were written first and seen failing for I4, M1, I2, I1/M3 (the
`editedPhases` import and the workspace source-scan failed before the change) and M2.

## Changes
- **I1** `app/ai-tools/lesson-plan.tsx` `handleMinistry`: `values: result.values?.map(v => v.value)`. Pinned in `planValuesScreen.test.ts`.
- **I2** `app/workspace/view.tsx` `LessonView`: read-only values section (`sectionValues`, «value (tag): how» via `valueTag`, `useColors` colours passed in, `SPACE.xs`, no palette). `'values'` added to the `Exclude<>` of the string-section key type and not to the list. Source-scan test in `planValuesScreen.test.ts`.
- **I4** `valuesList.ts`: keyword `'أمان'` -> `'أمانة'` (other keywords of that value, `تدقيق` and `نزاه`, unchanged and still sensible). Tests: «قواعد الأمان في المختبر» and «خداع الأماني» (vowelled and plain) do not get «الأمانة»; «الأمانة» and «قيمة الأمانة في العمل» do.
- **M1** `values.ts`: `stripMarks` removes U+064B–U+0652 and tatweel U+0640 from title + objectives before matching. Test: vowelled / tatweel titles give the same value as the plain ones.
- **M2** `schoolReviewView.ts` `outlineOf`: inside a `values` array, an item shaped like a plan value (`value` string, `source` book/list) prints only `value` and `how`. `SKIP_KEYS` untouched (it is local to that file; a global skip of `source`/`page` would have hidden real fields, and a second test pins that they still print elsewhere).
- **M3** `ministryPlan.ts` new `editedPhases(editedFields)` (ignores `values`); `lesson-plan.tsx` uses it for `teacherFromPhases`. Tested in `ministryPlan.test.ts`.
- **Docs**: status-log entry (coverage numbers, product-owner decision, live-fallback correction, Hermes wording, «233 books» removed, verify-vs-3381 note, M5, fix-wave list, new verification row); `whatsNewValuesBody` and `howPlanValues` in ar/en.

## Coverage after the changes (script in the scratchpad, not committed; matches title + objectives over `KB_LESSONS`, as `planValues.ts` does)
| | before | after |
| --- | --- | --- |
| lessons with a value, of 3381 | 340 | **495** (14.6%) |
| Grade 10 chemistry, of 17 | 0 | **0** |
| Grade 10 maths, of 37 | 1 | **1** |

Book values remain 0. Not ~502 as estimated: the `أمانة` change removes ~20 safety/finance false matches (e.g. «أداء الشبكة», «إصلاح الأعطال», «أنواع الادخار» no longer get «الأمانة»).

## New matches that look weak (not fixed, they are keyword-list quality, for the product owner)
- «الْوَقْتُ بِالسّاعاتِ الْكامِلَةِ», «قراءة الوقت…», «الزمن», «قبل الظهر، بعد الظهر» (telling the time) -> «احترام الوقت».
- «الْقِطَعُ النَّقْدِيَّةُ», «فِئاتُ النُّقودِ الْوَرَقِيَّة» -> «الانتماء والمواطنة» (probably objectives mentioning the Jordanian dinar).
- «الجمَلُ الشرطيةُ المُركَّبةُ», «حلقاتُ التكرارِ المُتداخِلةُ» (digital literacy) -> «الانتماء والمواطنة» (likely a Jordan-related objective).
- «الظِّلُّ», «طبيعةُ العلمِ», «مكوِّناتُ الذرَّةِ», «القياسُ والأرقامُ المعنويّةُ» -> الدقة / الفضول / احترام الرأي الآخر (from objectives wording).
- «المهمة الاستكشافية …» (about 30 lessons) -> «الفضول»; «الاستماع والتحدث» (10 lessons) -> «احترام الرأي الآخر»: plausible but mechanical.
- Arabic reading lessons often get «احترام الرأي الآخر» (via the keyword `رأي` / `احترام` in objectives).
No title is outright harmful; none of Grade 10 chemistry/maths is affected.

## Verification
| Command | Result |
| --- | --- |
| `lib/curriculum` `node --experimental-strip-types --test src/__tests__/values.test.ts src/__tests__/bookValues.test.ts` | exit 0, 19 pass / 0 fail |
| `lib/curriculum` `pnpm test` | exit 0, 1173 pass / 0 fail |
| `lib/curriculum` `pnpm run verify` | exit 0, 200 files, 3369 lessons, 0 errors |
| mobile targeted (with the package's `--import` flags): appHelp, ariaState, designScale, i18n, i18nTerminology, ministryPlan, planValues, planValuesExport, planValuesScreen, schoolCodeInput/Errors/FollowUp/ReviewView, whatsNew, iconSystem, generatorScreens | 1739 pass / 0 fail |
| api-server `OPENAI_API_KEY=dummy node --experimental-strip-types --test src/lib/__tests__/lessonValuesPrompt.test.ts` | 10 pass / 0 fail (no golden re-pin needed) |
| root `pnpm run typecheck` | exit 0 |
| mobile full `pnpm test` (`mobile-full.log` in the scratchpad) | exit 0; 11426 tests, 11416 pass, 0 fail, 10 skipped |

Note: running mobile test files with bare `node --test` (without the `--import` flags of `pnpm test`) fails 812 appHelp subtests on the untouched baseline too; not a regression.
An early full-suite run was killed because I briefly `git stash`ed during it; the reported full run is a clean restart.
I appended one test with a shell heredoc (ASCII only), noticed at once, reverted it with `git checkout` and redid it with the Edit tool.

## Not done / concerns
- The api-server full suite was not re-run (only the prompt test, as asked); `values.ts` change is internal to matching.
- Not viewed in a browser/device: the new workspace values section.
- Keyword quality (list above) and the 12 values/prompts still await product-owner review; book coverage is zero.
