// The by-ear review page: one self-contained file (clips inlined as data URIs). Pure.
import { reviewOrder, type ReviewRow } from './audioWork.ts';

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const FLAG_LABEL: Record<string, string> = { syllable: 'مقطع منفرد', short: 'قصير جدًا', long: 'طويل على غير العادة', trimmed: 'قُصّ منه' };
const KIND_LABEL: Record<string, string> = { letter: 'اسم حرف', syllable: 'مقطع', word: 'كلمة' };

export function buildReviewHtml(rows: readonly ReviewRow[]): string {
  const items = reviewOrder(rows)
    .map(r => `<li data-slug="${esc(r.slug)}" data-sha="${esc(r.sha256)}" class="${r.flag ? 'flag' : ''}">
  <div class="t">${esc(r.text)}</div>
  <div class="m">${KIND_LABEL[r.kind] ?? r.kind}${r.flag ? ` · ${FLAG_LABEL[r.flag]}` : ''} · ${r.speechS.toFixed(2)}s · ${esc(r.slug)}</div>
  <audio controls preload="none" src="${r.dataUri}"></audio>
  <label><input type="radio" name="r-${esc(r.slug)}" value="approve"> مقبول</label>
  <label><input type="radio" name="r-${esc(r.slug)}" value="redo"> إعادة</label>
</li>`)
    .join('\n');
  return `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>مراجعة مقاطع لغتي</title>
<meta name="claude:search" content="A listening checklist: each short Arabic clip (letter name, syllable or word) has a play button and two choices, accept or redo. The chosen slugs are copied out as a small JSON list. Plain right-to-left page, red outline for the clips to hear first.">
<style>
body{font-family:system-ui,sans-serif;margin:16px;line-height:1.5}
li{list-style:none;border:1px solid #ccc;border-radius:8px;padding:10px;margin:8px 0}
li.flag{border-color:#BE123C}
.t{font-size:40px}.m{color:#555;font-size:14px}
label{margin-inline-end:16px;font-size:18px}
button{font-size:18px;padding:10px 18px}
</style></head><body>
<h1>مراجعة المقاطع الصوتية</h1>
<p>استمع إلى كل مقطع واختر «مقبول» إذا نُطق النص تمامًا كما هو مكتوب، وإلا اختر «إعادة». المقاطع المؤطرة بالأحمر تُسمع أولًا.</p>
<p><span id="n">0</span> من ${rows.length} تم اختيارها <button id="x" type="button">تصدير reviewed.json</button> <button id="c" type="button">نسخ النتيجة</button></p>
<textarea id="out" readonly rows="4" style="width:100%;font-family:monospace" aria-label="reviewed.json"></textarea>
<ul style="padding:0">
${items}
</ul>
<script>
function pick(){var a=[],r=[],h={},n=0;document.querySelectorAll('li[data-slug]').forEach(function(li){
var c=li.querySelector('input:checked');if(!c)return;n++;var sl=li.getAttribute('data-slug');if(c.value==='approve'){a.push(sl);h[sl]=li.getAttribute('data-sha');}else r.push(sl);});
document.getElementById('n').textContent=n;var o={approved:a,redo:r,hashes:h};document.getElementById('out').value=JSON.stringify(o);return o;}
document.addEventListener('change',pick);
document.getElementById('x').addEventListener('click',function(){
var b=new Blob([JSON.stringify(pick(),null,2)],{type:'application/json'});
var u=URL.createObjectURL(b),l=document.createElement('a');l.href=u;l.download='reviewed.json';l.click();});
document.getElementById('c').addEventListener('click',function(){var t=document.getElementById('out');pick();t.select();try{navigator.clipboard.writeText(t.value);}catch(e){}});
</script></body></html>
`;
}
