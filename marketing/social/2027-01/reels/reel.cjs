// Builds a reel from recorded app frames: node reels/reel.cjs <r1|r2> <frames list.txt> [music]
// The browser draws every Arabic caption; ffmpeg only lays the pictures over the recording.
const fs=require('fs'),path=require('path'),os=require('os'),{execFileSync}=require('child_process');const {chromium}=require('playwright');
const [,,id,list,music]=process.argv;const spec=JSON.parse(fs.readFileSync(path.join(__dirname,id+'.json'),'utf8'));
const T=fs.mkdtempSync(path.join(os.tmpdir(),'reel-'));const W={x:150,y:470,w:780,h:1460};
const icon='data:image/png;base64,'+fs.readFileSync(path.join(__dirname,'../design/icon.png')).toString('base64');
const css=`<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;700&display=swap" rel="stylesheet"><style>*{margin:0;box-sizing:border-box}body{width:1080px;height:1920px;direction:rtl;font-family:"IBM Plex Sans Arabic";color:#fff;background:transparent}
.brand{display:flex;gap:16px;align-items:center;font-size:38px;font-weight:700}.brand img{width:58px;border-radius:15px}
.cap{position:absolute;top:196px;right:80px;left:80px;font-weight:700;font-size:66px;line-height:1.35}.cap em{font-style:normal;color:#FF9478}
.end{height:1920px;background:#FF7A59;color:#1E1B5E;display:flex;flex-direction:column;justify-content:center;padding:0 90px;gap:36px}.end h1{font-size:112px;line-height:1.25}.end p{font-size:50px;line-height:1.5}.end b{align-self:flex-start;background:#1E1B5E;color:#fff;border-radius:28px;padding:22px 44px;font-size:52px;direction:ltr}</style>`;
const brand=`<div class="brand"><img src="${icon}">إقرأ</div>`;
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1080,height:1920}});
 const shot=async(n,h,t=true)=>{await p.setContent(`<html lang="ar"><meta charset="utf-8">${css}<body>${h}</body></html>`,{waitUntil:'load'});await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(200);await p.screenshot({path:`${T}/${n}.png`,omitBackground:t})};
 const r=(d)=>`x="${W.x-d}" y="${W.y-d}" width="${W.w+2*d}" height="${W.h+200}" rx="${44+d}"`;
 await shot('frame',`<svg width="1080" height="1920" style="position:absolute;inset:0"><mask id="m"><rect width="1080" height="1920" fill="#fff"/><rect ${r(0)} fill="#000"/></mask><g mask="url(#m)"><rect width="1080" height="1920" fill="#1E1B5E"/><rect ${r(14)} fill="#0F0D33"/></g></svg><div style="position:absolute;left:0;right:0;top:1780px;bottom:0;background:linear-gradient(transparent,#1E1B5E 24px)"></div><div style="position:absolute;top:112px;right:80px">${brand}</div>`);
 for(const [k,c] of spec.captions.entries())await shot('c'+k,`<div class="cap">${c.text}</div>`);
 await shot('end',`<div class="end">${brand}<h1>${spec.end.line}</h1><p>${spec.end.sub}</p><b>www.iqrra.com</b></div>`,false);await b.close();
 const D=spec.dur,inp=['-f','concat','-safe','0','-i',list,'-loop','1','-i',T+'/frame.png'];let fc=`color=0x1E1B5E:s=1080x1920:r=30:d=${D}[bg];[0:v]fps=30,scale=${W.w}:-2,setsar=1,tpad=stop_mode=clone:stop_duration=1[s];[bg][s]overlay=${W.x}:${W.y}[a];[a][1:v]overlay=0:0:shortest=1[v0]`;
 spec.captions.forEach((c,k)=>{inp.push('-loop','1','-i',`${T}/c${k}.png`);const f0=k?`fade=in:st=${c.t0}:d=0.2:alpha=1,`:'';fc+=`;[${k+2}:v]format=rgba,${f0}fade=out:st=${(c.t1-.2).toFixed(2)}:d=0.2:alpha=1[k${k}];[v${k}][k${k}]overlay=0:0:shortest=1:enable='between(t,${c.t0},${c.t1})'[v${k+1}]`});
 const n=spec.captions.length;inp.push('-loop','1','-t','3.2','-i',T+'/end.png');fc+=`;[v${n}]trim=0:${D},settb=1/30,fps=30,format=yuv420p[m];[${n+2}:v]fps=30,settb=1/30,setsar=1,format=yuv420p[e];[m][e]xfade=transition=slideup:duration=0.4:offset=${(D-.4).toFixed(2)}[out]`;
 const tot=D+2.8;const a=music?['-i',music]:[];if(music)fc+=`;[${n+3}:a]atrim=0:${tot},volume=0.6,afade=in:st=0:d=0.4,afade=out:st=${(tot-1.4).toFixed(2)}:d=1.4[au]`;
 const out=path.join(__dirname,'out',id+'.mp4');fs.mkdirSync(path.dirname(out),{recursive:true});
 execFileSync('ffmpeg',['-y','-v','error',...inp,...a,'-filter_complex',fc,'-map','[out]',...(music?['-map','[au]','-c:a','aac','-b:a','160k']:[]),'-t',String(tot),'-c:v','libx264','-crf','20','-preset','veryfast','-pix_fmt','yuv420p','-movflags','+faststart',out],{stdio:'inherit'});
 execFileSync('ffmpeg',['-y','-v','error','-ss','1','-i',out,'-frames:v','1',path.join(__dirname,'out',id+'-cover.png')]);
 fs.rmSync(T,{recursive:true});console.log(out,tot)})();
