(()=>{
const canvas=document.querySelector('#game'),ctx=canvas.getContext('2d'),W=canvas.width,H=canvas.height;
ctx.imageSmoothingEnabled=false;
const ui={clock:document.querySelector('#clock'),papers:document.querySelector('#papers'),printer:document.querySelector('#printerState'),boss:document.querySelector('#bossState'),toast:document.querySelector('#toast'),intro:document.querySelector('#intro')};
const keys=new Set();let started=false,won=false,elapsed=0,last=0,toastTimer=0,glitch=0,selectedRole=null;
const player={x:115,y:500,r:12,speed:155,face:1};
const desk=[{x:185,y:175,w:160,h:75},{x:420,y:155,w:160,h:75},{x:680,y:190,w:150,h:75},{x:230,y:365,w:160,h:78},{x:505,y:375,w:155,h:74},{x:735,y:400,w:120,h:68}];
const papers=[{x:300,y:275,got:false},{x:615,y:290,got:false},{x:825,y:520,got:false}];
const printer={x:465,y:285,w:56,h:42,state:0,progress:0}; // 0待命 1打印 2卡纸 3完成
const clockin={x:895,y:295};
const boss={x:560,y:500,r:14,route:0,alert:false,speed:66};const route=[{x:560,y:500},{x:860,y:500},{x:860,y:125},{x:620,y:125},{x:560,y:500}];
const obstacles=[...desk.map(d=>({x:d.x,y:d.y,w:d.w,h:d.h})),{x:35,y:35,w:890,h:18},{x:35,y:35,w:18,h:530},{x:35,y:547,w:890,h:18},{x:907,y:35,w:18,h:530}];
function rect(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),w,h)}
function poly(points,c){ctx.fillStyle=c;ctx.beginPath();ctx.moveTo(...points[0]);for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);ctx.closePath();ctx.fill()}
function text(t,x,y,size=14,c='#26363b',align='center'){ctx.fillStyle=c;ctx.font=`900 ${size}px monospace`;ctx.textAlign=align;ctx.fillText(t,x,y)}
function drawFloor(){
 // dark midnight office, cold blue spill from the windows
 rect(0,0,W,H,'#101923');rect(0,0,W,134,'#101a29');
 for(let i=0;i<5;i++){const x=63+i*170;rect(x,5,148,104,'#26384b');rect(x+5,10,138,92,'#111d2c');rect(x+9,15,130,79,'#172b41');rect(x+72,12,3,86,'#41566a');rect(x+8,57,132,3,'#41566a');
   for(let j=0;j<5;j++){const bx=x+14+j*23,by=24+((j*17+i*11)%54);rect(bx,by,8,9,j%2?'#f0d68b':'#7cc6e6');rect(bx+2,by+3,2,6,'#f6dfa2')}
 }
 // distant skyline glow
 rect(0,103,W,33,'#26364a');for(let i=0;i<42;i++){let x=(i*47)%W,h=10+(i*19)%25;rect(x,133-h,25,h,'#182536');if(i%3===0)rect(x+6,130-h,3,4,'#ffe2a0')}
 // room shell and cold fluorescent floor
 rect(24,130,912,440,'#18232e');rect(35,140,890,398,'#202c38');
 for(let y=144;y<538;y+=32)for(let x=39;x<924;x+=40){let c=((x/40+y/32|0)%4===0)?'#23313d':'#202e3a';poly([[x,y],[x+40,y],[x+36,y+32],[x-4,y+32]],c)}
 // pools of cold white fluorescent light
 for(const [x,y,r] of [[270,225,155],[650,255,175],[475,465,185]]){const g=ctx.createRadialGradient(x,y,4,x,y,r);g.addColorStop(0,'#e7f8ff65');g.addColorStop(.38,'#b7dbe32a');g.addColorStop(1,'#b7dbe300');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2)}
 // wall top, calendar and the impossible clock
 rect(24,130,912,12,'#394653');rect(24,130,912,3,'#83909a');
 rect(505,25,72,76,'#b7b9ad');rect(510,30,62,66,'#29323b');for(let i=0;i<5;i++)for(let j=0;j<5;j++)rect(516+j*10,38+i*10,6,6,'#89939a');text('8',541,81,36,'#ddcfaa');
 ctx.fillStyle='#c8c8b8';ctx.beginPath();ctx.arc(456,68,34,0,Math.PI*2);ctx.fill();ctx.fillStyle='#242e39';ctx.beginPath();ctx.arc(456,68,29,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#d4d3c4';ctx.lineWidth=2;ctx.beginPath();ctx.arc(456,68,25,0,Math.PI*2);ctx.stroke();
 for(let i=1;i<=8;i++){let a=(i/8)*Math.PI*2-Math.PI/2;text(String(i),456+19*Math.cos(a),73+19*Math.sin(a),9,'#f1e8d0')};ctx.strokeStyle='#eee2bd';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(456,68);ctx.lineTo(441,77);ctx.moveTo(456,68);ctx.lineTo(458,50);ctx.stroke();
 // exit and time clock
 rect(814,141,80,9,'#9eb7be');rect(824,150,60,78,'#303b45');rect(832,158,44,56,'#101923');rect(832,144,44,5,'#efffff');
 // wall-side filing cabinets
 for(const x of [46,883]){rect(x,174,28,101,'#35424d');for(let y=181;y<267;y+=27){rect(x+3,y,22,22,'#47535e');rect(x+11,y+8,7,2,'#a2acaa')}}
}
function drawDesk(d,i){
 // chunky pixel-art cubicle workstation with bright cold highlights
 const top=i%2?'#788894':'#87929a',side='#394650',front='#4b5963';rect(d.x+6,d.y+11,d.w,d.h,'#0c131b');
 // partition walls
 rect(d.x-5,d.y-11,7,d.h+13,'#46535d');rect(d.x-5,d.y-11,d.w+13,7,'#53616b');rect(d.x-2,d.y-8,2,d.h+8,'#a7b5b8');rect(d.x+2,d.y-8,d.w+5,2,'#a7b5b8');
 poly([[d.x,d.y+3],[d.x+10,d.y-4],[d.x+d.w+5,d.y-1],[d.x+d.w,d.y+10]],top);poly([[d.x,d.y+10],[d.x+d.w,d.y+10],[d.x+d.w,d.y+d.h],[d.x,d.y+d.h]],front);rect(d.x+5,d.y+d.h-2,d.w-10,3,side);
 // drawers
 for(const x of [d.x+8,d.x+d.w-28]){rect(x,d.y+25,22,35,'#35414b');rect(x+2,d.y+27,18,14,'#53616a');rect(x+2,d.y+44,18,14,'#46535c');rect(x+9,d.y+33,5,2,'#c0c7c3');rect(x+9,d.y+50,5,2,'#c0c7c3')}
 // monitor, keyboard, scattered paper
 rect(d.x+35,d.y+9,48,31,'#202a32');poly([[d.x+35,d.y+9],[d.x+41,d.y+4],[d.x+88,d.y+4],[d.x+83,d.y+10]],'#89969a');rect(d.x+39,d.y+13,40,22,'#152a3b');rect(d.x+43,d.y+16,17,2,'#85b4c5');rect(d.x+43,d.y+21,27,2,'#537484');rect(d.x+56,d.y+40,7,5,'#29343c');rect(d.x+50,d.y+45,20,3,'#4b5860');
 rect(d.x+92,d.y+21,30,17,'#8d948e');for(let k=0;k<4;k++)rect(d.x+95+k*6,d.y+24,3,2,'#343f45');rect(d.x+92,d.y+40,30,2,'#404b50');
 // paper clutter / yellow focal note
 poly([[d.x+15,d.y+48],[d.x+35,d.y+46],[d.x+37,d.y+62],[d.x+17,d.y+64]],'#d3d0c2');rect(d.x+20,d.y+52,11,1,'#777d7c');
 if(i===0||i===4){poly([[d.x+d.w-50,d.y+43],[d.x+d.w-28,d.y+40],[d.x+d.w-25,d.y+60],[d.x+d.w-47,d.y+63]],'#f5d64e');rect(d.x+d.w-44,d.y+49,11,2,'#655d35')}
}
function drawPrinter(){const p=printer;rect(p.x-2,p.y+8,p.w+8,p.h,'#64777c');poly([[p.x,p.y+8],[p.x+8,p.y],[p.x+p.w+4,p.y+2],[p.x+p.w,p.y+10]],'#f4f5ef');rect(p.x+6,p.y+16,40,18,'#7e9195');rect(p.x+10,p.y+20,32,7,p.state===2?'#ed5656':'#26363b');rect(p.x+42,p.y+12,5,5,p.state===2?'#ff4141':'#a9efff');if(p.state===2||p.state===3){poly([[p.x+12,p.y+33],[p.x+45,p.y+33],[p.x+50,p.y+60],[p.x+15,p.y+60]],'#fffdec');for(let i=0;i<4;i++)rect(p.x+20,p.y+39+i*4,20,1,'#8a9694')}text(p.state===2?'卡纸!':p.state===3?'完成':'打印机',p.x+27,p.y-7,12,p.state===2?'#cf3434':'#34474c')}
function drawPaper(p,i){if(p.got)return;ctx.save();ctx.translate(p.x,p.y);ctx.rotate((i-1)*.12);poly([[-9,-13],[8,-13],[11,10],[-11,12]],'#fff16a');poly([[-9,-13],[8,-13],[5,-8],[-9,-7]],'#fff9bd');rect(-5,0,11,2,'#9c9655');rect(-5,5,9,2,'#9c9655');ctx.restore();text('!',p.x,p.y-17,14,'#c4a900')}
function drawClockin(){rect(clockin.x-13,clockin.y-20,26,40,'#52656b');rect(clockin.x-9,clockin.y-15,18,12,'#b8f5ef');text('打卡',clockin.x,clockin.y+3,8,'#1b3439');rect(clockin.x-6,clockin.y+9,12,3,'#e5e8df')}
function drawPerson(o,isBoss=false){
 const x=Math.round(o.x),y=Math.round(o.y),bob=(keys.size&&!isBoss)?Math.floor(elapsed*9)%2:0,female=!isBoss&&selectedRole==='female';
 // small blocky low-poly office worker, rendered as a top-down game sprite
 rect(x-12,y+16,25,5,'#05090dbb');
 // legs and shoes
 rect(x-8,y+7+bob,6,12,'#202631');rect(x+2,y+7-bob,6,12,'#252b36');rect(x-9,y+17+bob,8,4,'#10141b');rect(x+1,y+17-bob,9,4,'#11151c');
 // shirt torso, shoulders and tie
 if(female){rect(x+5,y-18,6,12,'#49352c');rect(x+8,y-10,5,6,'#49352c')}
 poly([[x-10,y-7],[x-6,y-12],[x+6,y-12],[x+11,y-6],[x+8,y+9],[x-8,y+9]],isBoss?'#263545':female?'#aebbb9':'#b8c2c3');
 poly([[x-9,y-7],[x-5,y-11],[x-2,y-7],[x-6,y-2]],isBoss?'#445363':'#e0e3dc');poly([[x+2,y-7],[x+6,y-11],[x+10,y-7],[x+6,y-2]],isBoss?'#445363':'#e0e3dc');
 if(isBoss){poly([[x-3,y-7],[x,y-5],[x+3,y-7],[x+2,y+6],[x,y+9],[x-2,y+6]],'#8a292e');rect(x+5,y-1,3,4,'#d9b65a')}
 else if(female){poly([[x-7,y-7],[x-3,y-10],[x,y-5],[x+4,y-10],[x+9,y-7],[x+6,y-2],[x,y+1]],'#dfe3dc');rect(x+5,y-1,4,6,'#d5ccae');rect(x+6,y,2,2,'#76a9bd')}
 else {poly([[x-2,y-7],[x,y-5],[x+2,y-7],[x+2,y+5],[x,y+8],[x-2,y+5]],'#252a32');rect(x+5,y-1,4,6,'#d5ccae');rect(x+6,y,2,2,'#76a9bd')}
 // blocky head, ears, hair cap; facing follows movement direction
 rect(x-7,y-23,14,13,'#d99a70');rect(x-9,y-20,3,6,'#c98565');rect(x+6,y-20,3,6,'#c98565');
 poly([[x-8,y-19],[x-8,y-26],[x-3,y-30],[x+4,y-29],[x+8,y-24],[x+7,y-18],[x+3,y-22],[x-1,y-20],[x-4,y-22]],isBoss?'#40352e':female?'#49352c':'#553b2d');
 if(!isBoss){rect(x-4,y-17,2,2,'#20242a');rect(x+3,y-17,2,2,'#20242a');rect(x-4,y-20,3,1,'#392c28');rect(x+2,y-20,3,1,'#392c28')}
 else {rect(x-3,y-17,2,2,'#201e1c');rect(x+3,y-17,2,2,'#201e1c')}
 if(isBoss&&o.alert){text('!',x,y-34,20,'#ff4545');ctx.strokeStyle='#fa453f99';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y-7,25,0,Math.PI*2);ctx.stroke()}
}
function draw(){ctx.clearRect(0,0,W,H);drawFloor();desk.forEach(drawDesk);papers.forEach(drawPaper);drawPrinter();drawClockin();
 // chairs and potted plants
 for(const [x,y] of [[370,260],[700,300],[160,480]]){rect(x,y,25,19,'#202b34');rect(x+3,y-5,19,8,'#46545d');rect(x+9,y+18,7,8,'#141d25')}
 for(const [x,y] of [[104,325],[851,335],[730,145]]){rect(x-6,y+10,13,10,'#566368');for(const [ox,oy] of [[0,0],[-9,-6],[8,-8],[-3,-14],[7,-17]]){poly([[x+ox,y+oy+6],[x+ox-3,y+oy],[x+ox+3,y+oy-5],[x+ox+5,y+oy+2]],'#304c42')}}
 // cold-white fluorescent ceiling fixtures
 for(const x of [190,445,700]){rect(x,135,105,5,'#d6f7ff');rect(x+4,136,97,2,'#fff');}
 drawPerson(boss,true);drawPerson(player,false);
 // image grain and scanline texture, like the reference
 for(let i=0;i<900;i++){const x=(i*97+Math.floor(elapsed*13))%W,y=(i*193+Math.floor(elapsed*7))%H;rect(x,y,1,1,i%3===0?'#e4f6ff18':'#02070b22')}
 for(let y=0;y<H;y+=4)rect(0,y,W,1,'#02060b16');
 const vignette=ctx.createRadialGradient(W/2,H/2,140,W/2,H/2,540);vignette.addColorStop(0,'#00000000');vignette.addColorStop(1,'#03070bcc');ctx.fillStyle=vignette;ctx.fillRect(0,0,W,H);
 if(glitch>0){ctx.fillStyle=`rgba(130,35,55,${glitch*.12})`;ctx.fillRect(0,0,W,H);for(let i=0;i<4;i++){const yy=Math.random()*H;rect(Math.random()*20,yy,W,2,'#fff8')}}
}
function toast(s){ui.toast.textContent=s;ui.toast.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>ui.toast.classList.remove('show'),1500)}
function near(a,b,r=30){return Math.hypot(a.x-b.x,a.y-b.y)<r}
function reset(){player.x=115;player.y=500;boss.x=560;boss.y=500;boss.route=0;boss.alert=false;elapsed=0;won=false;updateUI();toast('周八循环重置。已完成的工作还在。')}
function restartAll(){papers.forEach(p=>p.got=false);printer.state=0;printer.progress=0;reset()}
function updateUI(){ui.papers.textContent=`${papers.filter(p=>p.got).length} / 3`;ui.printer.textContent=['待命','打印中','卡纸','完成'][printer.state];ui.boss.textContent=boss.alert?'发现你了!':'巡逻中';ui.clock.textContent=elapsed<15?'17:00':elapsed<30?'23:59':elapsed<45?'03:00':'07:59'}
function interact(){if(won)return;let did=false;for(const p of papers)if(!p.got&&near(player,p,27)){p.got=true;toast('文件到手。主管最好没看见。');did=true;break}if(!did&&near(player,printer,48)){if(printer.state===0){if(papers.every(p=>p.got)){printer.state=1;printer.progress=0;toast('打印开始……声音有点大。')}else toast(`还差 ${3-papers.filter(p=>p.got).length} 份文件。`);did=true}else if(printer.state===2){printer.state=1;printer.progress=.55;toast('卡纸清除了！');did=true}}if(!did&&near(player,clockin,40)){if(printer.state===3){won=true;toast('08:00 下班打卡成功！周九见。');ui.intro.style.display='grid';ui.intro.querySelector('h2').textContent='下班成功！';ui.intro.querySelector('p').innerHTML='08:00 打卡完成。<br>周九见，别迟到。';ui.intro.querySelector('button').textContent='再值一次班';ui.intro.querySelector('small').textContent='方向键反向 · 空格互动 · R 重开';}else toast('打印还没完成，主管还在巡逻。');}}
function circleRect(x,y,r,b){const cx=Math.max(b.x,Math.min(x,b.x+b.w)),cy=Math.max(b.y,Math.min(y,b.y+b.h));return (x-cx)**2+(y-cy)**2<r*r}
function step(dt){if(!started||won)return;elapsed+=dt;glitch=Math.max(0,glitch-dt*2);if(elapsed>60){reset();return}
 let dx=0,dy=0;if(keys.has('ArrowUp')||keys.has('w'))dy=1;if(keys.has('ArrowDown')||keys.has('s'))dy=-1;if(keys.has('ArrowLeft')||keys.has('a'))dx=1;if(keys.has('ArrowRight')||keys.has('d'))dx=-1;if(dx&&dy){dx*=.707;dy*=.707}
 let nx=player.x+dx*player.speed*dt,ny=player.y+dy*player.speed*dt;const can=(x,y)=>!obstacles.some(b=>circleRect(x,y,player.r,b));if(can(nx,player.y))player.x=nx;if(can(player.x,ny))player.y=ny;
 // printer progresses and jams once
 if(printer.state===1){printer.progress+=dt/5;if(printer.progress>=.5&&printer.progress<.53){printer.state=2;glitch=.7;toast('打印机卡纸了！靠近按空格维修');}else if(printer.progress>=1){printer.state=3;toast('文件打印完成！去打卡机！')}}
 // boss patrol route / pursuit
 const target=boss.alert?player:route[boss.route];const dd=Math.hypot(target.x-boss.x,target.y-boss.y);if(dd<9&&!boss.alert)boss.route=(boss.route+1)%route.length;else if(dd>0){const sp=boss.alert?105:boss.speed;boss.x+=(target.x-boss.x)/dd*sp*dt;boss.y+=(target.y-boss.y)/dd*sp*dt}
 const close=Math.hypot(player.x-boss.x,player.y-boss.y);boss.alert=close<105; if(close<20){glitch=1;reset()}
 updateUI();draw()}
function loop(t){if(!last)last=t;const dt=Math.min((t-last)/1000,.04);last=t;step(dt);if(!started)draw();requestAnimationFrame(loop)}
window.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();if(e.key===' ')interact();if(e.key.toLowerCase()==='r'&&started)restartAll();keys.add(e.key)});window.addEventListener('keyup',e=>keys.delete(e.key));
document.querySelectorAll('.role-choice').forEach(btn=>btn.addEventListener('click',()=>{
 selectedRole=btn.dataset.role;
 document.querySelectorAll('.role-choice').forEach(item=>item.classList.toggle('selected',item===btn));
 const start=document.querySelector('#start');start.disabled=false;start.textContent=`选择${selectedRole==='female'?'小林':'小周'}，开始值班`;
}));
document.querySelector('#start').onclick=()=>{
 if(!selectedRole)return;
 if(won){restartAll();ui.intro.querySelector('h2').textContent='又是周八。';ui.intro.querySelector('.card p').innerHTML='下午五点上班，早上八点下班。<br>收齐文件、修好打印机，再躲过主管去打卡。<br><b>注意：方向键是反的。</b>';}
 started=true;won=false;ui.intro.style.display='none';last=0;toast(`员工${selectedRole==='female'?'小林':'小周'}开始值班！`)
};draw();requestAnimationFrame(loop);
})();
