# Hook reels — three trend-format videos

_Made 2026-12-04._ Three 9:16 reels (1080×1920, 30 fps, silent) built on hook formats that
are trending with Arabic teacher and self-improvement accounts: the **"successful X doesn't…"**
list, the **POV** story, and the **"two kinds of people — which one are you?"** versus.
Hooks are in Jordanian dialect (the audience), app screens stay in the app's own Arabic.

| File | Length | Hook | Best day to post |
| --- | --- | --- | --- |
| `out/hook-1.mp4` | 28 s | «المعلّم الناجح ما بيقضي ساعات بتحضير الحصة…» | Sunday / Saturday evening (week prep) |
| `out/hook-2.mp4` | 28 s | «POV: الساعة ١١ بالليل… وبكرا عندك امتحان» | Exam weeks (from 13 Dec) |
| `out/hook-3.mp4` | 25 s | «في نوعين من المعلّمين… إنت أيّ واحد؟» | Any weekday, 20:30 |

`out/hook-N-poster.png` is the cover frame for each (the full hook).

**Sound.** The files are silent on purpose: on Instagram and TikTok add a trending sound in
the app at ~20% volume (the reach comes from the sound), as in `../reels/README.md`. For
Facebook/YouTube Shorts, mux one of the Pixabay beds used before:
`ffmpeg -i out/hook-1.mp4 -i bed.m4a -map 0:v -map 1:a -c:v copy -c:a aac -shortest hook-1-music.mp4`.

## Scripts (what is on screen)

**1 · المعلّم الناجح** — hook: «المعلّم الناجح / ما بيقضي ساعات / بتحضير الحصة…» → «هاد اللي بيعمله بدالها».
١ بيبدأ من كتابه نفسه (curriculum picker, taps «حل المعادلة الأسية») · ٢ خطة درس على مقاس صفّه
(the plan) · ٣ ورقة العمل من نفس الدرس (worksheet) · ٤ وما بيحلّ المفتاح بإيده (maths key,
«مفتاح مُتحقَّق منه») · punchline «النجاح مش بعدد الساعات… بالأداة الصح.» · end card
«حضّر حصة بكرا من كتابك نفسه».

**2 · POV** — clock ١٠:٥٨ → ١١:٠٠, «الساعة ١١ بالليل… وبكرا عندك امتحان» «ولسّا ما كتبت ولا سؤال».
بتفتح إقرأ… وبتختار النتاجات (new evaluation) · «تاني يوم بالصف» بتعطيهم رمز واحد (code, no
account or app for students) · الامتحان ورقي؟ صوّره (photo marks, «لا يُحفظ شيء حتى تراجعها»
stays on screen) · والنتائج جاهزة (results board) · «ولحقت تنام.» · end card «امتحانك من نتاجات
المنهاج، يُصحَّح ويُحلَّل».

**3 · نوعين من المعلّمين** — «في نوعين من المعلّمين…» المرهَق / المرتاح «إنت أيّ واحد؟».
Three rounds, المرهَق vs المرتاح: تحضير الحصة · ورقة العمل (with a verified maths key) ·
العلامات (photo marks) → «الفرق مش بالخبرة… بالأداة.» · end card «خلّيك المعلّم المرتاح».

**Claims check** (rules in `../README.md` §7): every feature shown is in the app today (curriculum
picker, lesson plan with teaching style and period length, worksheet with key, evaluations from
outcomes, student code without an account, scan paper marks, results board). Verified keys are
said for **maths only**. No hours-saved figure, user count, school or Ministry claim. Maths on
screen checked: ٢^(س+١)=٣٢ → س=٤; ٣^(٢س)=٨١ → ٢; (س³)²×س⁴ = س¹⁰; ٥^(س−١)=١٢٥ → ٤;
٩^س=٢٧ → ٣/٢; ٢^س×٢^ص=٦٤ و س−ص=٢ → س=٤، ص=٢. Screens are the same mock-ups of real app
screens as the October teacher reel (`marketing/reel/slides.html`); students' names and marks
are made up.

## Captions

Link in bio = `app.iqrra.com/?utm_source=<platform>&utm_medium=social&utm_campaign=dec26_h<N>`.

**H1**
> المعلّم الناجح ما بيقضي ساعات بتحضير الحصة… بيشتغل أذكى مش أكثر 👇
> ١. بيبدأ من الدرس نفسه بالكتاب
> ٢. خطة على مقاس صفّه
> ٣. ورقة عمل من نفس الدرس، ومفتاحها معها
> ٤. ومفتاح الرياضيات متحقَّق منه قبل ما يوصل للطلاب
>
> كل هاد بـ«إقرأ» — مجاني، وبالعربي، وعلى المنهاج الأردني. الرابط بالبايو.
> احفظ الفيديو 🔖 وابعثه لزميلك.
>
> #إقرأ_للمعلمين #المنهاج_الأردني #معلمو_الأردن #تحضير_الدروس

**H2**
> POV: الساعة ١١ بالليل، وبكرا امتحان، ولسّا ما كتبت ولا سؤال 😅
> بـ«إقرأ» بتختار نتاجات الدرس والأسئلة بتتولّد منها، بتعطي الطلاب رمز واحد (بلا حساب)،
> وإذا الامتحان ورقي بتصوّر الورقة بعد التصحيح والعلامات بتنعبى — وبتراجعها قبل الحفظ.
>
> مين عاش هالـPOV؟ 🙋 الرابط بالبايو.
>
> #إقرأ_للمعلمين #امتحانات_نهاية_الفصل #معلمو_الأردن #المنهاج_الأردني

**H3**
> في نوعين من المعلّمين… إنت أيّ واحد؟ 👀
> المرهَق بيبدأ من الصفر كل يوم، والمرتاح بيبدأ من كتابه: خطة، ورقة عمل بمفتاحها، وعلامات من صورة الورقة.
> الفرق مش بالخبرة… بالأداة.
>
> اكتب بالتعليقات: مرهَق ولا مرتاح؟ 👇 الرابط بالبايو.
>
> #إقرأ_للمعلمين #معلمو_الأردن #تحضير_الدروس #المنهاج_الأردني

TikTok: add `#معلم #تعليم #الأردن #fyp`.

## Re-rendering

```bash
node render.cjs            # all three -> out/ (about 2.5 min; needs Playwright + ffmpeg)
node render.cjs 2          # one reel
node render.cjs 2 --at 9   # a single still at 9 s, for checking -> out/still-2.png
```

Edit the text and timing in `hooks.html`: each `<section class="sc">` has `data-t0`/`data-t1`
(seconds), and anything with `data-in` animates in that many seconds after its scene starts
(`data-fx`: up, pop, fade, right, left, word; `data-tap` draws a touch; `data-words` reveals a
line word by word).
