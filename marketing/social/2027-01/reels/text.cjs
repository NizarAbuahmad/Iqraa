// Text-only reel: one full screen per line of reels/<id>.json, cross-faded. node reels/text.cjs <id>
// Music is taken from out/r1.mp4, the bed already used in the December reels.
const fs=require('fs'),path=require('path'),os=require('os'),{execFileSync}=require('child_process');const {chromium}=require('playwright');
const id=process.argv[2];const spec=JSON.parse(fs.readFileSync(path.join(__dirname,id+'.json'),'utf8'));
const T=fs.mkdtempSync(path.join(os.tmpdir(),'reel-'));
const icon='data:image/png;base64,'+fs.readFileSync(path.join(__dirname,'../design/icon.png')).toString('base64');
const C={navy:['#1E1B5E','#fff','#FF9478'],coral:['#FF7A59','#1E1B5E','#fff'],cream:['#FAF8F5','#1B1840','#4338B0']};
const css=`<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@500;700&display=swap" rel="stylesheet"><style>*{margin:0;box-sizing:border-box}body{width:1080px;height:1920px;direction:rtl;font-family:"IBM Plex Sans Arabic";display:flex;flex-direction:column;justify-content:center;padding:0 90px 160px;gap:44px}
.brand{position:absolute;top:120px;right:90px;display:flex;gap:16px;align-items:center;font-size:40px;font-weight:700}.brand img{width:62px;border-radius:15px}
h1{font-size:104px;line-height:1.3}h1 b{display:block;font-size:240px;line-height:1.15;direction:ltr;text-align:right}p{font-size:56px;line-height:1.55;font-weight:500}.src{position:absolute;bottom:230px;right:90px;left:90px;font-size:30px;opacity:.75}</style>`;
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1080,height:1920}});
 for(const [k,s] of spec.scenes.entries()){const [bg,fg,em]=C[s.bg];
  await p.setContent(`<html lang="ar"><meta charset="utf-8">${css}<style>body{background:${bg};color:${fg}}em{font-style:normal;color:${em}}</style><body><div class="brand"><img src="${icon}">إقرأ</div><h1>${s.h}</h1>${s.p?`<p>${s.p}</p>`:''}${s.src?`<div class="src">${s.src}</div>`:''}</body></html>`,{waitUntil:'load'});
  await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(250);await p.screenshot({path:`${T}/${k}.png`})}
 await b.close();const F=.35,inp=[];let fc='',last='s0',off=0;
 spec.scenes.forEach((s,k)=>{inp.push('-loop','1','-t',String(s.t),'-i',`${T}/${k}.png`);fc+=`[${k}:v]fps=30,settb=1/30,setsar=1,format=yuv420p[s${k}];`});
 for(let k=1;k<spec.scenes.length;k++){off+=spec.scenes[k-1].t-F;fc+=`[${last}][s${k}]xfade=transition=slideup:duration=${F}:offset=${off.toFixed(2)}[x${k}];`;last='x'+k}
 const tot=off+spec.scenes.at(-1).t,n=spec.scenes.length;
 fc+=`[${n}:a]atrim=0:${tot},afade=out:st=${(tot-1.4).toFixed(2)}:d=1.4[au]`;
 const out=path.join(__dirname,'out',id+'.mp4');
 execFileSync('ffmpeg',['-y','-v','error',...inp,'-stream_loop','-1','-i',path.join(__dirname,'out/r1.mp4'),'-filter_complex',fc,'-map',`[${last}]`,'-map','[au]','-c:v','libx264','-crf','20','-preset','veryfast','-c:a','aac','-b:a','160k','-t',String(tot),'-movflags','+faststart',out],{stdio:'inherit'});
 execFileSync('ffmpeg',['-y','-v','error','-ss','1','-i',out,'-frames:v','1',path.join(__dirname,'out',id+'-cover.png')]);
 fs.rmSync(T,{recursive:true});console.log(out,tot.toFixed(1))})();
