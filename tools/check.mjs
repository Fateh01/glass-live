/* Does everything a visitor could do to the page, in a real browser, and
   checks that it lands right: dragging, zooming, typing fast, odd words,
   every slider at both ends, own pictures and videos, losing the graphics
   chip, and browsers with parts missing. It also compares the light paths
   with a slow version of the page that takes no shortcuts.

   Run it from a folder where Playwright is installed (bench2 has it):
     cd ~/Desktop/BAG/bench2
     node ../glass-live/tools/check.mjs ../glass-live/index.html

   The first line says which graphics chip it runs on. Then one line per
   check. The last line says "all passed", or how many failed. */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';

const FILE = process.argv[2];
if (!FILE) { console.error('usage: node tools/check.mjs index.html'); process.exit(2); }
let chromium;
try { ({ chromium } = createRequire(path.join(process.cwd(), 'x.js'))('playwright')); }
catch { console.error('Playwright not found. Run this from a folder that has it, for example bench2.'); process.exit(2); }

const dir = path.dirname(path.resolve(FILE)), name = path.basename(FILE), TYPES = { '.html': 'text/html', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const extra = {}, page = fs.readFileSync(FILE, 'utf8');
const srv = http.createServer((q, s) => {
  const u = q.url.split('?')[0]; if (extra[u]) { s.writeHead(200, { 'content-type': 'text/html' }); return s.end(extra[u]); }
  const p = path.join(dir, decodeURIComponent(u));
  if (!p.startsWith(dir) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); s.end(fs.readFileSync(p));
}).listen(0);
const U = `http://localhost:${srv.address().port}/${name}`;
// An invisible Chrome often skips the graphics chip and draws on the processor.
// So this tries to get the real chip, asks which one it got, and says so.
const args = ['--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'], mac = process.platform === 'darwin' ? ['--use-angle=metal'] : [], soft1 = ['--enable-unsafe-swiftshader'];
const ways = process.env.CHROME ? [{ executablePath: process.env.CHROME, args: args.concat(soft1) }] : [{ channel: 'chromium', args: args.concat(mac) }, { args: args.concat(mac) }, { channel: 'chrome', args: args.concat(mac) }, { args: args.concat(soft1) }];
let b, chip = '', soft = true;
for (const w of ways) {
  if (b) await b.close(); b = null; chip = '';
  try {
    b = await chromium.launch(w); const q = await b.newPage();
    chip = await q.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); if (!g) return ''; const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown'; });
    await q.close();
  } catch { chip = ''; }
  soft = !chip || /swiftshader|llvmpipe|software|unknown/i.test(chip); if (!soft) break;
}
if (!b) { console.error('Could not start Chrome. In bench2, run: npx playwright install chromium'); process.exit(2); }
console.log(soft ? 'chip: NONE, drawn on the processor. Speed is not judged.' : 'chip: ' + chip);
let bad=0;const ok=(n,c,x='')=>{console.log(c?'ok  ':'FAIL',n,x);if(!c)bad++;};
async function open(q='',o={},init){const c=await b.newContext({viewport:{width:500,height:400},...o});const p=await c.newPage();p.er=[];p.on('pageerror',e=>p.er.push(e.message));p.on('console',m=>{if(m.type()=='error'&&!/404/.test(m.text())||/GL_INVALID|incomplete|feedback/.test(m.text()))p.er.push(m.text().slice(0,160));});if(init)await p.addInitScript(...[].concat(init));await p.goto(U+'?samples=4&'+q);await p.waitForFunction(()=>window.Glass&&Glass.report().map,null,{timeout:20000}).catch(()=>{});return p;}
const settled=p=>p.waitForFunction(()=>Glass.report().settled,null,{timeout:40000}).then(()=>true,()=>false);const g=p=>p.evaluate(()=>Glass.report());
// how many dots differ from the bare picture inside the screen
const glassSeen=async p=>{const s=(await p.screenshot()).toString('base64');return p.evaluate(async s=>{const i=new Image();i.src='data:image/png;base64,'+s;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const x=c.getContext('2d');x.drawImage(i,0,0);const d=x.getImageData(0,0,c.width,c.height).data;let n=0;for(let k=0;k<d.length;k+=4)n+=d[k]+d[k+1]+d[k+2]>40;return n;},s);};
let p=await open('intro=0');ok('settles',await settled(p));let r=await g(p);ok('C letter map in use',r.c,r.workMs+' ms');let f=r.frames;await p.waitForTimeout(1200);ok('draws nothing at rest',(await g(p)).frames===f);
await p.mouse.move(250,150);await p.mouse.down();await p.mouse.move(300,150,{steps:5});r=await g(p);ok('drag 50 px is 20 degrees',Math.abs(r.yaw-20)<.01,r.yaw);await settled(p);f=(await g(p)).frames;await p.waitForTimeout(800);ok('held still draws nothing',(await g(p)).frames===f);await p.mouse.up();await p.waitForTimeout(500);ok('no coasting after letting go',(await g(p)).yaw===r.yaw);
const ax=await p.evaluate(()=>{let w=0;const D=new Set();const y0=Glass.view.yaw,p0=Glass.view.pitch;for(let y=-180;y<=180;y+=7)for(let q=-85;q<=85;q+=17){Glass.view.yaw=y;Glass.view.pitch=q;const c=Glass.cam(),R=c.R,E=c.eye;D.add(c.dist.toFixed(5));w=Math.max(w,Math.abs(R[0]*E[0]+R[3]*E[1]+R[6]*E[2]),Math.abs(R[1]*E[0]+R[4]*E[1]+R[7]*E[2]),Math.abs(R[3]));}Glass.view.yaw=y0;Glass.view.pitch=p0;return [w,D.size];});ok('turns on the spot, from every angle',ax[0]<1e-5&&ax[1]===1,'middle off by '+ax[0].toExponential(1));
await p.mouse.dblclick(250,150);ok('double click resets',(await g(p)).yaw===0);
await p.mouse.wheel(0,-900);await p.waitForTimeout(300);await p.mouse.wheel(0,-900);await p.waitForTimeout(300);for(const y of [0,90,180]){await p.evaluate(y=>Glass.set('yaw',y),y);await settled(p);}ok('full zoom at every side',p.er.length===0,p.er[0]);
for(const t of ['','   ','i','WWWWWWWWWWWWWW','日本','🙂','.','Ice'])await p.evaluate(t=>Glass.set('text',t),t),ok('word "'+t+'"',await settled(p)&&!p.er.length,(await g(p)).map+(p.er[0]||''));
for(const c of 'typing fast'.split(''))await p.locator('#text').pressSequentially(c,{delay:15});await p.waitForTimeout(700);{await p.click('#text');await p.keyboard.press('ControlOrMeta+A');await p.keyboard.type('Merry Christmas everyone',{delay:15});await p.waitForTimeout(200);await settled(p);r=await g(p);ok('typing a phrase by hand',r.lines.join(' ')==='Merry Christmas everyone'&&r.lines.length>1,r.lines.join(' / '));
await p.keyboard.press('ControlOrMeta+A');await p.keyboard.type('one');await p.keyboard.press('Enter');await p.keyboard.type('two words');await p.waitForTimeout(200);await settled(p);r=await g(p);ok('Enter starts a new line',r.lines.join('/')==='one/two words',r.lines.join(' / '));
await p.fill('#text','x'.repeat(60));await p.waitForTimeout(200);ok('60 letters without a space',await settled(p)&&!p.er.length,(await g(p)).map);
await p.fill('#text','');await p.waitForTimeout(200);await settled(p);ok('empty field falls back',(await g(p)).lines.join()==='Glass');}
ok('typing fast ends on the last word',(await p.getAttribute('#stage','aria-label')).includes((await p.inputValue('#text')).trim()));
for(const k of ['type','sea','lines','photo']){await p.click(`.sw[data-k=${k}]`);await p.waitForTimeout(300);ok('backdrop '+k,await settled(p)&&!p.er.length,p.er[0]);}
for(let i=0;i<8;i++)await p.click(`.sw[data-k=${['type','photo','sea','photo'][i%4]}]`);await p.waitForTimeout(800);ok('switching fast ends on the last',(await g(p)).back==='photo'&&!p.er.length);
await p.setInputFiles('#file',path.join(dir, 'blossom.jpg'));await p.waitForTimeout(700);ok('own picture',(await g(p)).back==='own'&&await settled(p));
await p.evaluate(async()=>{const c=document.createElement('canvas');c.width=320;c.height=180;const x=c.getContext('2d'),m=new MediaRecorder(c.captureStream(30),{mimeType:'video/webm'}),d=[];m.ondataavailable=e=>d.push(e.data);m.start();for(let i=0;i<45;i++){x.fillStyle=`hsl(${i*8} 80% 60%)`;x.fillRect(0,0,320,180);x.fillStyle='#fff';x.fillRect(i*7,60,40,60);await new Promise(r=>setTimeout(r,33));}await new Promise(r=>{m.onstop=r;m.stop();});const t=new DataTransfer();t.items.add(new File(d,'v.webm',{type:'video/webm'}));const f=document.getElementById('file');f.files=t.files;f.dispatchEvent(new Event('change'));});await p.waitForTimeout(1500);f=(await g(p)).frames;await p.waitForTimeout(1000);let vf=(await g(p)).frames-f;ok('own video keeps playing',vf>3,vf+' frames/s');
await p.evaluate(()=>{const e=Glass.gl().getExtension('WEBGL_lose_context');window.L=e;e.loseContext();});await p.waitForTimeout(300);await p.evaluate(()=>L.restoreContext());await p.waitForTimeout(1200);f=(await g(p)).frames;await p.waitForTimeout(800);ok('graphics chip lost during video',(await g(p)).frames>f&&!p.er.length,p.er[0]);
await p.click('.sw[data-k=photo]');await settled(p);await p.setViewportSize({width:320,height:600});await p.waitForTimeout(300);ok('window resized',await settled(p)&&!p.er.length,p.er[0]);
await p.click('#open');const ids=await p.$$eval('.panel input[type=range]',a=>a.map(e=>e.id));for(const id of ids)for(const e of ['min','max'])await p.evaluate(([id,e])=>{const i=document.getElementById(id);i.value=i[e];i.dispatchEvent(new Event('input'));},[id,e]);ok('every slider at both ends',await settled(p)&&!p.er.length,p.er[0]);await p.click('#reset');await p.waitForTimeout(200);r=await g(p);ok('reset',r.persp===36&&r.ior===1.2);await p.close();
p=await open('intro=0');await settled(p);const n0=await glassSeen(p);await p.evaluate(()=>{const e=Glass.gl().getExtension('WEBGL_lose_context');window.L=e;e.loseContext();});await p.waitForTimeout(300);await p.evaluate(()=>L.restoreContext());await p.waitForTimeout(500);await settled(p);const n1=await glassSeen(p);ok('graphics chip lost and back',Math.abs(n0-n1)<50&&!p.er.length,n0+' '+n1+(p.er[0]||''));await p.close();
p=await open('intro=0',{},()=>{delete window.Worker;window.Worker=undefined;});ok('no workers',await settled(p)&&!p.er.length,p.er[0]);await p.close();
p=await open('intro=0',{},()=>{const W=Worker;window.Worker=function(u){return new W('data:text/javascript,throw 1');};});ok('broken worker',await settled(p),p.er[0]||'');await p.close();
p=await open('intro=0',{},()=>{const B=Blob;window.WebAssembly=undefined;window.Blob=function(a,o){return new B(['self.WebAssembly=undefined;',...a],o);};});ok('no WebAssembly',await settled(p)&&!p.er.length,'c='+(await g(p)).c);await p.close();
p=await open('intro=0',{},()=>{const g=WebGL2RenderingContext.prototype.getExtension;WebGL2RenderingContext.prototype.getExtension=function(n){return /color_buffer|parallel/.test(n)?null:g.call(this,n);};});ok('no fine colour buffers',await settled(p)&&!p.er.length,p.er[0]);await p.close();
p=await open('intro=0',{},()=>{window.createImageBitmap=undefined;});ok('no createImageBitmap',await settled(p)&&!p.er.length,p.er[0]);await p.close();
p=await open('intro=0&font=nope.woff2');ok('missing font',await settled(p)&&!p.er.length,p.er[0]);await p.close();
p=await open('intro=0',{},()=>{const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,o){return k==='webgl2'?null:g.call(this,k,o);};});ok('no WebGL2 says so',(await p.textContent('#err')).length>10);await p.close();
// ── how fast it's back ──
{p=await b.newPage({viewport:{width:1280,height:800}});p.er=[];p.on('pageerror',e=>p.er.push(e.message));await p.goto(U+'?intro=0');await p.waitForFunction(()=>window.Glass&&Glass.report().settled,null,{timeout:40000});await p.waitForTimeout(300);
const t=[];for(let i=0;i<5;i++){t.push(await p.evaluate(async()=>{const f=Glass.report().frames,a=performance.now();let one=0;document.getElementById('reset').click();while(performance.now()-a<20000){await new Promise(r=>requestAnimationFrame(r));const r=Glass.report();if(!one&&r.frames>f)one=performance.now()-a;if(one&&r.settled)return [one,performance.now()-a];}return [one,1e9];}));await p.waitForTimeout(150);}
const mid=k=>t.map(x=>x[k]).sort((a,b)=>a-b)[2];
if(soft)console.log('SKIP reset speed, no real chip.',mid(0).toFixed(0)+' ms, '+mid(1).toFixed(0)+' ms');else{ok('something on screen right after reset',mid(0)<60,mid(0).toFixed(0)+' ms, limit 60');ok('finished picture after reset',mid(1)<400,mid(1).toFixed(0)+' ms, limit 400');}
if(!soft){await p.evaluate(()=>Glass.set('text','made of glass, light goes right through'));await settled(p);await p.waitForTimeout(200);const w=[];for(let i=0;i<5;i++){w.push(await p.evaluate(async()=>{const a=performance.now();document.getElementById('reset').click();do await new Promise(r=>requestAnimationFrame(r));while(!Glass.report().settled&&performance.now()-a<20000);return performance.now()-a;}));await p.waitForTimeout(150);}w.sort((x,y)=>x-y);ok('finished picture, long phrase',w[2]<400,w[2].toFixed(0)+' ms, limit 400');}
await p.evaluate(()=>{for(let i=0;i<30;i++)Glass.set('yaw',i);});ok('and it stays quiet after',await settled(p)&&!p.er.length,p.er[0]);await p.close();}
for(const n of [2,4]){p=await open('intro=0&taps='+n);for(let i=0;i<4;i++){await p.evaluate(i=>Glass.set('yaw',i*9),i);await p.waitForTimeout(40);}ok(n+' looks per dot',await settled(p)&&!p.er.length,p.er[0]);await p.close();}
// ── covers ──
// A copy of the canvas can only be read right after it's drawn, so these pages
// keep it. Everything else is what a visitor gets.
const keep=()=>{const G=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,o){return G.call(this,t,t==='webgl2'?{...o,preserveDrawingBuffer:true}:o);};};
const still2=async p=>{await p.waitForTimeout(450);return settled(p);};
// Is a saved file what was on the screen? The file is sharper, so both are made
// the same small size first. It has to be close, and clearly closer than when it's
// moved three dots to the side.
const sameAsScreen=(p,b64,type)=>p.evaluate(async([d,type])=>{const i=new Image();i.src='data:'+type+';base64,'+d;await i.decode();const s=document.getElementById('stage'),w=400,h=Math.round(w*i.height/i.width);const px=async q=>{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.drawImage(await createImageBitmap(q,{resizeWidth:w,resizeHeight:h,resizeQuality:'high'}),0,0);return x.getImageData(0,0,w,h).data;};const A=await px(i),B=await px(s);const at=m=>{let e=0,n=0;for(let y=0;y<h;y++)for(let X=3;X<w-3;X++)for(let j=0;j<3;j++){e+=(A[(y*w+X)*4+j]-B[(y*w+X+m)*4+j])**2;n++;}return 10*Math.log10(65025/(e/n+1e-9));};let sum=0;for(let k=0;k<A.length;k+=4)sum+=A[k]+A[k+1]+A[k+2];const db=at(0),off=Math.max(at(3),at(-3));return {w:i.width,h:i.height,db,off,same:db>22&&db>off+3,mean:sum/(A.length*.75)};},[b64,type]);
async function save(p){const[d]=await Promise.all([p.waitForEvent('download',{timeout:120000}),p.click('#save')]);const b=fs.readFileSync(await d.path());return{name:d.suggestedFilename(),bytes:b.length,b64:b.toString('base64'),type:/jpg$/.test(d.suggestedFilename())?'image/jpeg':'image/png'};}
{p=await open('intro=0&back=sea&text=Fateh',{viewport:{width:1200,height:760},acceptDownloads:true},keep);await settled(p);const box0=await p.evaluate(()=>[document.getElementById('stage').width,document.getElementById('stage').height]);
await p.click('#make');const size={linkedin:[1584,396,8e6],x:[1500,500,2e6],facebook:[851,315,8e6],youtube:[2560,1440,6e6],discord:[1360,480,1e7],bluesky:[3000,1000,1e6]};
for(const a in size){await p.selectOption('#app',a);let out='';for(const t of ['i','Fateh','WWWWWWWWWWWWWW','made of glass, light goes right through']){await p.fill('#text',t);await still2(p);r=await g(p);if(r.under||r.gone)out+=' "'+t+'"';}ok(a+': the words find the free part',!out,out);
await p.fill('#text','Fateh');await still2(p);const bx=await p.locator('#stage').boundingBox();out='';for(const[dx,dy]of[[-45,15],[-120,0],[200,-60],[60,120]]){await p.mouse.move(bx.x+200,bx.y+50);await p.mouse.down();await p.mouse.move(bx.x+200+dx/2,bx.y+50+dy/2);await p.mouse.move(bx.x+200+dx,bx.y+50+dy);await p.mouse.up();await still2(p);r=await g(p);if(r.under||r.gone)out+=' '+[dx,dy];}ok(a+': turned words tuck back in',!out,out);
await p.evaluate(()=>{Glass.set('yaw',-20);Glass.set('pitch',8);});await p.click('#make');await p.click('#make');await still2(p);const f=await save(p),m=await sameAsScreen(p,f.b64,f.type);ok(a+': the file',m.w===size[a][0]&&m.h===size[a][1]&&f.bytes<=size[a][2],f.name+' '+m.w+'x'+m.h+' '+Math.round(f.bytes/1000)+' KB');ok(a+': looks like the screen',m.same&&m.mean>10,m.db.toFixed(1)+' dB, moved 3 dots '+m.off.toFixed(1));}
ok('no errors while making covers',!p.er.length,p.er[0]);
await p.selectOption('#app','linkedin');await still2(p);let bx=await p.locator('#stage').boundingBox();const drag=async(x,y,X,Y)=>{await p.mouse.move(bx.x+x,bx.y+y);await p.mouse.down();await p.mouse.move(bx.x+X,bx.y+Y,{steps:4});await p.mouse.up();await still2(p);};
await p.click('[data-grab=word]');await drag(700,100,200,150);ok('warns about words under the profile picture',(await g(p)).under&&/under your profile/.test(await p.textContent('#note')));const yaw=(await g(p)).yaw;ok('moving the words doesn\'t turn them',yaw===(await g(p)).yaw&&(await g(p)).ox<0);
await p.click('[data-grab=photo]');await p.mouse.move(bx.x+300,bx.y+80);await p.mouse.wheel(0,-600);await drag(300,80,-4000,-4000);r=await g(p);ok('the photo never runs out',r.pan.zoom>1&&r.pan.x<=1&&r.pan.y<=1&&r.pan.x>.5,JSON.stringify(r.pan));
{const f=await save(p),m=await sameAsScreen(p,f.b64,f.type);ok('the file has the moved words and photo',m.same,m.db.toFixed(1)+' dB, moved 3 dots '+m.off.toFixed(1));}
await p.click('#open');await p.click('#reset');await still2(p);r=await g(p);ok('reset puts it all back',!r.under&&!r.gone&&r.pan.zoom===1&&r.ox===0);await p.click('#open');
for(const back of ['type','lines','photo']){await p.evaluate(b=>Glass.set('back',b),back);await still2(p);const f=await save(p),m=await sameAsScreen(p,f.b64,f.type);ok('cover with '+back+' behind it',m.same,m.db.toFixed(1)+' dB, moved 3 dots '+m.off.toFixed(1));}
await p.selectOption('#app','custom');for(const[w,h]of[[777,333],[300,900],[99999,1]]){await p.fill('#cw',String(w));await p.locator('#cw').blur();await p.fill('#ch',String(h));await p.locator('#ch').blur();await still2(p);r=await g(p);const f=w<9999?await save(p):null,m=f&&await sameAsScreen(p,f.b64,f.type);ok('own size '+w+'x'+h,!r.gone&&(f?m.w===w&&m.h===h&&m.same:await p.inputValue('#cw')==='4096'&&await p.inputValue('#ch')==='100'),f?m.db.toFixed(1)+' dB, moved 3 dots '+m.off.toFixed(1):'kept to 4096x100');}
await p.click('#make');await still2(p);const box1=await p.evaluate(()=>[document.getElementById('stage').width,document.getElementById('stage').height]);ok('back to the whole screen',box0[0]===box1[0]&&box0[1]===box1[1]&&!(await g(p)).app);
await p.setInputFiles('#file',{name:'a.png',mimeType:'image/png',buffer:Buffer.from(await p.evaluate(()=>{const c=document.createElement('canvas');c.width=900;c.height=700;const x=c.getContext('2d');for(let i=0;i<9;i++){x.fillStyle='hsl('+i*40+' 80% 60%)';x.fillRect(i*100,0,100,700);}return c.toDataURL().split(',')[1];}),'base64')});await p.waitForTimeout(500);await p.click('#make');await p.selectOption('#app','x');await still2(p);const own=await save(p);{const f=own,m=await sameAsScreen(p,f.b64,f.type);ok('cover with your own picture',m.same&&(await g(p)).back==='own',m.db.toFixed(1)+' dB, moved 3 dots '+m.off.toFixed(1));}
await p.evaluate(()=>{const l=Glass.gl().getExtension('WEBGL_lose_context');l.loseContext();setTimeout(()=>l.restoreContext(),200);});await p.waitForTimeout(700);await still2(p);ok('your picture survives losing the graphics chip',(await g(p)).back==='own'&&(await sameAsScreen(p,own.b64,own.type)).same);
ok('covers: no errors',!p.er.length,p.er[0]);await p.close();}
// On a phone Download opens the share sheet. A Mac has one too, and nobody is there
// to press it, so the check brings its own: one that works, none at all, and one
// that says no. Without a working one it has to save the file.
const sheet=how=>{window.shared=[];const set=(k,v)=>Object.defineProperty(navigator,k,{value:v,configurable:true});set('canShare',how==='none'?undefined:()=>true);set('share',how==='none'?undefined:async d=>{if(how==='no')throw new DOMException('no','NotAllowedError');const f=d.files[0],i=await createImageBitmap(f);window.shared.push([f.name,i.width,i.height]);});};
for(const[n,v,how]of[['phone',{width:390,height:750},'yes'],['small phone',{width:320,height:560},'none'],['phone on its side',{width:844,height:390},'no']]){p=await open('intro=0&back=sea&text=Fateh',{viewport:v,hasTouch:true,isMobile:true,deviceScaleFactor:2,acceptDownloads:true},[sheet,how]);await settled(p);await p.click('#make');let out='';for(const a of['linkedin','youtube','facebook']){await p.selectOption('#app',a);await still2(p);const s=await p.locator('#stage').boundingBox(),q=await p.locator('#bar').boundingBox();const hit=s.x<q.x+q.width&&q.x<s.x+s.width&&s.y<q.y+q.height&&q.y<s.y+s.height;if(hit||s.x<0||s.y<0||s.x+s.width>v.width||s.height<30||q.y<0)out+=' '+a+JSON.stringify([s,q]);}ok('covers on a '+n,!out&&!p.er.length,out+(p.er[0]||''));if(how==='yes'){await p.click('#save');await p.waitForFunction(()=>shared.length,null,{timeout:120000}).catch(()=>{});const f=(await p.evaluate(()=>shared[0]))||[];ok('download on a '+n+': share sheet gets the picture',/facebook/.test(f[0])&&f[1]===851&&f[2]===315,f.join(' '));}else{const f=await save(p);ok('download on a '+n+': '+(how==='no'?'share sheet says no':'no share sheet')+', saves the file',/facebook/.test(f.name),f.name);}await p.waitForFunction(()=>!document.getElementById('save').disabled,null,{timeout:5000}).catch(()=>{});ok('download button works again on a '+n,await p.isEnabled('#save'));await p.close();}
// ── the opening ──
p=await b.newPage({viewport:{width:500,height:400}});p.er=[];p.on('pageerror',e=>p.er.push(e.message));await p.goto(U+'?samples=4');await p.waitForFunction(()=>window.Glass&&Glass.report().map);
{const Y=await p.evaluate(async()=>{const a=[];window.wasted=0;for(let i=0;i<900;i++){a.push(Glass.view.yaw);if(Math.max(...a)<359)wasted=Math.max(wasted,Glass.report().still);if(a.length>5&&Glass.view.yaw===0&&Math.max(...a)>300)break;await new Promise(r=>requestAnimationFrame(r));}return a;});let back=0;for(let i=1;i<Y.length-1;i++)if(Y[i]<Y[i-1]&&Y[i]!==0)back++;ok('opens with one full turn and stops flat',Math.max(...Y)>300&&Y.at(-1)===0&&!back);ok('nothing drawn sharp before the turn is over',await p.evaluate(()=>wasted)===0);await p.waitForTimeout(200);ok('then says you can drag it',/on/.test(await p.getAttribute('#hint','class')));ok('and goes quiet',await settled(p)&&!p.er.length);r=await g(p);ok('the panel tells the truth about getting sharp',r.sharpMs<(soft?3000:400),r.sharpMs+' ms');}await p.close();
// ── the shaders never let the chip guess how sharp to look ──
ok('no guessing in the shaders',!/[^A-Za-z]texture\(/.test(page.slice(page.indexOf('var VS'),page.indexOf('var gl,'))));
// ── light paths against a version without shortcuts ──
{const must=(t,a,c)=>{if(!t.includes(a))throw Error('check.mjs no longer fits the page: '+a);return t.replaceAll(a,c);};
const count=(t)=>{t=must(t,'int met = 0;','int met = 0; float at0 = 0.;');t=must(t,'        met++;','        met++; if (met == 1) at0 = distance(p, uCam);');t=must(t,'  if (met == 0) { o = vec4(0.); return; }','  o = vec4(at0, float(met), 0., 1.); return;');t=must(t,'[moveTex, moveFb, gl.SRGB8_ALPHA8, gl.UNSIGNED_BYTE]','[moveTex, moveFb, gl.RGBA32F, gl.FLOAT]');t=must(t,'else if (taps < 2 && mixing && dt < 30) mix(Math.min(1, .6 + far * .1));','');return must(t,"trace('fast', W, H, o[0], o[1], 0, sh);","trace('fast', W, H, 0, 0, 0, sh);if(!window.OUT){const a=new Float32Array(W*H*4);gl.readPixels(0,0,W,H,gl.RGBA,gl.FLOAT,a);window.OUT=a;}");};
const fastHead=/#define EVENTS 7\\n#define STEPS \d+\\n#define EPS [\d.]+/,rest=page.match(/#define EVENTS 9\\n(#define STEPS \d+\\n#define EPS [\d.]+)/)[1],jump=page.match(/      else if \(rate > \.05\) go = max\(go, min\([^;]*;/)[0];
extra['/moving.html']=count(page);extra['/still.html']=count(page.replace(fastHead,'#define EVENTS 7\\n'+rest));extra['/careful.html']=count(must(page.replace(fastHead,'#define EVENTS 7\\n#define STEPS 1500\\n#define EPS .0002'),jump,''));
const base=U.replace(name,''),sum={moving:[0,0],still:[0,0]};
for(const v of ['','yaw=35','yaw=75&pitch=12&zoom=2.5','yaw=60&pitch=10&persp=72','font=fonts/m-plus-rounded-1c.woff2&depth=.25&persp=72&yaw=84&zoom=2','font=fonts/m-plus-rounded-1c.woff2&depth=.4&round=.02&ior=1.5&persp=60&yaw=30&pitch=20','text=made+of+glass,+light+goes+right+through&yaw=25']){const o={};for(const k of ['careful','moving','still']){const q=await b.newPage({viewport:{width:560,height:420}});await q.goto(base+k+'.html?ui=0&turn=1&lock=1&'+v);await q.waitForFunction(()=>window.OUT,null,{timeout:90000});o[k]=await q.evaluate(()=>{const a=[];for(let i=0;i<OUT.length;i+=4)a.push(Math.round(OUT[i]*2000));return a;});await q.close();}
for(const k in sum)o.careful.forEach((x,i)=>{if(x||o[k][i])sum[k][0]++;if(Math.abs(x-o[k][i])>16)sum[k][1]++;});}
const pc=k=>100*sum[k][1]/sum[k][0];ok('light finds the right surface, moving',pc('moving')<.4,pc('moving').toFixed(3)+'% of dots wrong, limit 0.4');ok('light finds the right surface, still',pc('still')<.15,pc('still').toFixed(3)+'% of dots wrong, limit 0.15');}
const c=await b.newContext({viewport:{width:390,height:700},hasTouch:true,isMobile:true,deviceScaleFactor:2});p=await c.newPage();p.er=[];p.on('pageerror',e=>p.er.push(e.message));await p.goto(U+'?samples=2&intro=0');await p.waitForFunction(()=>window.Glass&&Glass.report().settled,null,{timeout:40000});
const cd=await c.newCDPSession(p),T=(t,a)=>cd.send('Input.dispatchTouchEvent',{type:t,touchPoints:a});await T('touchStart',[{x:150,y:300,id:0},{x:250,y:300,id:1}]);for(let i=1;i<=6;i++)await T('touchMove',[{x:150-i*8,y:300,id:0},{x:250+i*8,y:300,id:1}]);await T('touchEnd',[]);r=await g(p);ok('pinch zooms',r.zoom>1.5&&r.zoom<2.3,r.zoom);await T('touchStart',[{x:150,y:300,id:3}]);await T('touchMove',[{x:200,y:300,id:3}]);await T('touchEnd',[]);r=await g(p);ok('one finger turns after a pinch',Math.abs(r.yaw-20)<1,r.yaw);await c.close();
console.log(bad?bad+' FAILED':soft?'all passed, but speed was not judged':'all passed');await b.close();srv.close();process.exit(bad?1:0);
