// Records the app screens for r1 and r2 as sharp stills, one per state.
// Build and serve the web app first (e2e/README-screens.md), then: OUT=<dir> node reels/record.cjs
const {chromium}=require('playwright');
const F=require('path').join(__dirname,'../../../../e2e/fixtures/demoApi.mjs');
const open=async(opts={})=>{const {seedDemoSession,installDemoApi}=await import(F);
 const b=await chromium.launch();
 const c=await b.newContext({viewport:{width:414,height:736},isMobile:true,hasTouch:true,deviceScaleFactor:opts.dsf||2,locale:'ar-JO',colorScheme:'light',timezoneId:'Asia/Amman',...(opts.ctx||{})});
 await seedDemoSession(c,'ar');await installDemoApi(c,{rich:opts.rich!==false});
 const p=await c.newPage();return {b,c,p}};
const go=async(p,path)=>{await p.goto('http://localhost:8098'+path,{waitUntil:'networkidle'}).catch(()=>{});const s=p.locator('[role="progressbar"][aria-label="Iqrra"]');await s.waitFor({state:'attached',timeout:3000}).catch(()=>{});await s.waitFor({state:'detached',timeout:15000}).catch(()=>{});await p.waitForTimeout(900)};
const fs=require('fs');
const FPS=30;
async function rec(id,path,fn){const {b,p}=await open({dsf:1.625,ctx:{viewport:{width:480,height:898}}});const D=process.env.OUT+'/'+id;fs.rmSync(D,{recursive:true,force:true});fs.mkdirSync(D,{recursive:true});
 await go(p,path);let n=0,t=0;const list=[],marks={};
 const cap=async(sec)=>{const f=`${D}/${String(n++).padStart(4,'0')}.jpg`;await p.screenshot({path:f,type:'jpeg',quality:95});list.push([f,sec]);t+=sec};
 const scroller=()=>p.evaluate(()=>{const e=[...document.querySelectorAll('div')].filter(d=>d.scrollHeight>d.clientHeight+40&&/auto|scroll/.test(getComputedStyle(d).overflowY)).sort((a,b)=>b.clientHeight-a.clientHeight)[0];window.__s=e;return e?.scrollTop});
 const api={p,hold:cap,mark:k=>{marks[k]=+t.toFixed(2);},
  scroll:async(dy,sec=.8)=>{const s0=await scroller();const N=Math.round(sec*20);for(let i=1;i<=N;i++){const x=i/N,e=x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;await p.evaluate(v=>{window.__s.scrollTop=v},s0+dy*e);await cap(sec/N)}},
  dot:async(loc,run,after=.12)=>{const r=await loc.boundingBox();const x=r.x+r.width/2,y=r.y+r.height/2;await p.evaluate(([x,y])=>{let d=document.getElementById('__d');if(!d){d=document.createElement('div');d.id='__d';d.style.cssText='position:fixed;z-index:99999;width:54px;height:54px;border-radius:50%;background:rgba(255,122,89,.55);border:3px solid #FF7A59;pointer-events:none;transform:translate(-50%,-50%)';document.body.appendChild(d)}d.style.left=x+'px';d.style.top=y+'px';d.style.display='block'},[x,y]);
    if(run){await cap(.18);await loc.click();await p.waitForTimeout(60);await cap(after)}},
  undot:()=>p.evaluate(()=>{const d=document.getElementById('__d');if(d)d.style.display='none'})};
 await fn(api);fs.writeFileSync(D+'/list.txt',list.map(([f,s])=>`file '${f}'\nduration ${s}`).join('\n')+`\nfile '${list.at(-1)[0]}'\n`);console.log(id,'total',t.toFixed(2),JSON.stringify(marks));await b.close()}
(async()=>{await Promise.all([
rec('r1','/curriculum/skills',async a=>{const {p}=a;
 a.mark('hook');await a.hold(3.2);await a.hold(.7);a.mark('steps');await a.hold(6);a.mark('count');await a.hold(3);
 const btn=p.getByText('أظهر الإجابة').first();await a.dot(btn,true,.1);await a.undot();await p.waitForTimeout(700);a.mark('reveal');await a.hold(4.2);
 await a.scroll(430,1);a.mark('why');await a.hold(3);await a.scroll(420,1.4);a.mark('more');await a.hold(3.2)}),
rec('r2','/curriculum/lab/lab-vector-addition',async a=>{const {p}=a;
 a.mark('hook');await a.hold(3.2);a.mark('ask');await a.hold(4);a.mark('try');
 const minus=p.getByText('−',{exact:true});console.log('minus',await minus.count(),await p.locator('[role=button]').evaluateAll(e=>e.map(x=>x.getAttribute('aria-label')||x.innerText).join('|')));
 for(let i=0;i<40;i++){const txt=await p.locator('body').innerText();if(/الزاوية[^٠-٩]*٠\s*\+\s*المحصلة/.test(txt.replace(/\n/g,' ')))break;await a.dot(minus.nth(3),true,.32)}
 await a.undot();a.mark('result');await a.hold(3.6);await a.hold(.5);console.log((await p.locator('body').innerText()).slice(40,330).replace(/\n/g,' '));await a.hold(1);a.mark('end')})
])})()
