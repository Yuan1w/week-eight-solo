(()=>{
const canvas=document.querySelector('#game'),ctx=canvas.getContext('2d'),W=canvas.width,H=canvas.height;
const background=new Image();background.src='office-background.png';
ctx.imageSmoothingEnabled=false;
const ui={clock:document.querySelector('#clock'),papers:document.querySelector('#papers'),printer:document.querySelector('#printerState'),boss:document.querySelector('#bossState'),toast:document.querySelector('#toast'),intro:document.querySelector('#intro')};
const keys=new Set();let started=false,won=false,elapsed=0,last=0,toastTimer=0,glitch=0,selectedRole=null,captureActive=false,captureTimer=0,slacking=0,nextSlack=10;
const player={x:470,y:300,r:12,speed:155,face:1};
const desk=[{x:38,y:128,w:245,h:112},{x:352,y:80,w:78,h:137},{x:493,y:134,w:173,h:107},{x:78,y:281,w:337,h:126},{x:561,y:271,w:211,h:190},{x:53,y:468,w:391,h:70},{x:869,y:246,w:63,h:182},{x:268,y:511,w:487,h:35}];
const papers=[{x:300,y:250,got:false},{x:450,y:430,got:false},{x:800,y:490,got:false}];
const printer={x:408,y:119,w:56,h:42,state:0,progress:0}; // 0待命 1打印 2卡纸 3完成
const clockin={x:897,y:114};
const bosses=[{x:300,y:260,r:14,route:0,alert:false,speed:22},{x:820,y:250,r:14,route:0,alert:false,speed:19}];const routes=[[{x:300,y:260},{x:490,y:260},{x:490,y:445},{x:300,y:445}],[{x:790,y:245},{x:850,y:245},{x:850,y:445},{x:790,y:445}]];
const obstacles=[...desk.map(d=>({x:d.x,y:d.y,w:d.w,h:d.h})),{x:35,y:35,w:890,h:18},{x:35,y:35,w:18,h:530},{x:35,y:547,w:890,h:18},{x:907,y:35,w:18,h:530}];
function rect(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),w,h)}
function poly(points,c){ctx.fillStyle=c;ctx.beginPath();ctx.moveTo(...points[0]);for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);ctx.closePath();ctx.fill()}
function text(t,x,y,size=14,c='#26363b',align='center'){ctx.fillStyle=c;ctx.font=`900 ${size}px monospace`;ctx.textAlign=align;ctx.fillText(t,x,y)}
function drawFloor(){
 if(background.complete&&background.naturalWidth){ctx.drawImage(background,0,-20,W,640)}else{rect(0,0,W,H,'#18232e')}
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
function drawClockin(){const pulse=.72+.28*Math.sin(performance.now()/180);ctx.globalAlpha=pulse;text('出口 / EXIT',clockin.x,clockin.y-35,13,'#fff06a');poly([[clockin.x,clockin.y-29],[clockin.x-8,clockin.y-20],[clockin.x-3,clockin.y-20],[clockin.x-3,clockin.y-12],[clockin.x+3,clockin.y-12],[clockin.x+3,clockin.y-20],[clockin.x+8,clockin.y-20]],'#fff06a');ctx.globalAlpha=1;ctx.strokeStyle='#fff06a';ctx.lineWidth=2;ctx.beginPath();ctx.arc(clockin.x,clockin.y,23,0,Math.PI*2);ctx.stroke();rect(clockin.x-13,clockin.y-20,26,40,'#52656b');rect(clockin.x-9,clockin.y-15,18,12,'#b8f5ef');text('打卡',clockin.x,clockin.y+3,8,'#1b3439');rect(clockin.x-6,clockin.y+9,12,3,'#e5e8df')}
function drawPerson(o,isBoss=false){
 const x=Math.round(o.x),y=Math.round(o.y),bob=(keys.size&&!isBoss&&slacking<=0)?Math.floor(elapsed*9)%2:0,female=!isBoss&&selectedRole==='female';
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
function drawBoss(o,index){const x=Math.round(o.x),y=Math.round(o.y),hair=index?'#302923':'#39302b';rect(x-11,y+12,23,4,'#05090dbb');rect(x-7,y+3,5,10,'#252830');rect(x+2,y+3,5,10,'#252830');rect(x-9,y+11,8,4,'#11151b');rect(x+1,y+11,9,4,'#11151b');poly([[x-11,y-6],[x-7,y-11],[x+7,y-11],[x+11,y-6],[x+8,y+6],[x-8,y+6]],'#262a30');poly([[x-7,y-8],[x-3,y-10],[x,y-5],[x+3,y-10],[x+7,y-8],[x+5,y-3],[x,y],[x-5,y-3]],'#e8e0cf');poly([[x-2,y-7],[x,y-5],[x+2,y-7],[x+2,y+4],[x,y+6],[x-2,y+4]],'#aa2f32');rect(x-6,y-22,12,11,'#d99970');rect(x-8,y-19,2,5,'#c98565');rect(x+6,y-19,2,5,'#c98565');poly([[x-7,y-20],[x-7,y-27],[x-3,y-31],[x+4,y-30],[x+8,y-25],[x+7,y-18],[x+3,y-21],[x-2,y-20]],hair);rect(x-4,y-18,3,2,'#201e1c');rect(x+2,y-18,3,2,'#201e1c');poly([[x-5,y-21],[x-1,y-22],[x-1,y-20],[x-5,y-19]],'#30251f');poly([[x+1,y-22],[x+5,y-21],[x+5,y-19],[x+1,y-20]],'#30251f');if(index===1){rect(x-7,y-16,14,2,'#bfc5c3');rect(x-1,y-17,2,4,'#bfc5c3')}if(o.alert){text('!',x,y-35,20,'#ff4545');ctx.strokeStyle='#fa453f99';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y-6,25,0,Math.PI*2);ctx.stroke()}}
function draw(){ctx.clearRect(0,0,W,H);drawFloor();papers.forEach(drawPaper);drawPrinter();drawClockin();
 bosses.forEach(drawBoss);drawPerson(player,false);if(slacking>0){rect(player.x+11,player.y-19,12,17,'#10151b');rect(player.x+13,player.y-16,8,10,'#92daf0');rect(player.x+15,player.y-13,4,2,'#e9f6c4');rect(player.x+14,player.y-1,6,2,'#b5b8aa');text('摸鱼中…',player.x,player.y-39,12,'#fff06a');text(slacking.toFixed(1)+'s',player.x,player.y-28,8,'#f5f0df')}
 // image grain and scanline texture, like the reference
 for(let i=0;i<900;i++){const x=(i*97+Math.floor(elapsed*13))%W,y=(i*193+Math.floor(elapsed*7))%H;rect(x,y,1,1,i%3===0?'#e4f6ff18':'#02070b22')}
 for(let y=0;y<H;y+=4)rect(0,y,W,1,'#02060b16');
 const vignette=ctx.createRadialGradient(W/2,H/2,140,W/2,H/2,540);vignette.addColorStop(0,'#00000000');vignette.addColorStop(1,'#03070bcc');ctx.fillStyle=vignette;ctx.fillRect(0,0,W,H);
 if(glitch>0){ctx.fillStyle=`rgba(130,35,55,${glitch*.12})`;ctx.fillRect(0,0,W,H);for(let i=0;i<4;i++){const yy=Math.random()*H;rect(Math.random()*20,yy,W,2,'#fff8')}}
}
function triggerCapture(){if(captureActive)return;captureActive=true;captureTimer=1.05;started=false;keys.clear();glitch=1;toast('掉线！主管抓到你了，返回周八起点。')}
function toast(s){ui.toast.textContent=s;ui.toast.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>ui.toast.classList.remove('show'),1500)}
function near(a,b,r=30){return Math.hypot(a.x-b.x,a.y-b.y)<r}
function reset(){slacking=0;nextSlack=10;player.x=470;player.y=300;bosses[0].x=300;bosses[0].y=260;bosses[0].route=0;bosses[0].alert=false;bosses[1].x=820;bosses[1].y=250;bosses[1].route=0;bosses[1].alert=false;elapsed=0;won=false;updateUI();toast('周八循环重置。已完成的工作还在。')}
function restartAll(){papers.forEach(p=>p.got=false);printer.state=0;printer.progress=0;reset()}
function updateUI(){ui.papers.textContent=`${papers.filter(p=>p.got).length} / 3`;ui.printer.textContent=['待命','打印中','卡纸','完成'][printer.state];ui.boss.textContent=bosses.some(b=>b.alert)?'主管警觉！':'双人巡逻中';ui.clock.textContent=elapsed<15?'17:00':elapsed<30?'23:59':elapsed<45?'03:00':'07:59'}
function interact(){if(won)return;if(slacking>0){toast('强制摸鱼中，暂时不能操作。');return}let did=false;for(const p of papers)if(!p.got&&near(player,p,27)){p.got=true;toast('文件到手。主管最好没看见。');did=true;break}if(!did&&near(player,printer,48)){if(printer.state===0){if(papers.every(p=>p.got)){printer.state=1;printer.progress=0;toast('打印开始……声音有点大。')}else toast(`还差 ${3-papers.filter(p=>p.got).length} 份文件。`);did=true}else if(printer.state===2){printer.state=1;printer.progress=.55;toast('卡纸清除了！');did=true}}if(!did&&near(player,clockin,40)){if(printer.state===3){won=true;toast('08:00 下班打卡成功！周九见。');ui.intro.style.display='grid';document.querySelectorAll('.menu-screen').forEach(screen=>screen.hidden=true);document.querySelector('#win-screen').hidden=false;}else toast('打印还没完成，主管还在巡逻。');}}
function circleRect(x,y,r,b){const cx=Math.max(b.x,Math.min(x,b.x+b.w)),cy=Math.max(b.y,Math.min(y,b.y+b.h));return (x-cx)**2+(y-cy)**2<r*r}
function step(dt){if(!started||won)return;elapsed+=dt;glitch=Math.max(0,glitch-dt*2);if(elapsed>60){reset();return}
 if(slacking>0)slacking=Math.max(0,slacking-dt);if(slacking<=0&&elapsed>=nextSlack){slacking=2;nextSlack+=10;keys.clear();toast('摸鱼时间到！刷两秒手机，再继续搬砖。')}
 let dx=0,dy=0;if(slacking<=0){if(keys.has('ArrowUp')||keys.has('w'))dy=1;if(keys.has('ArrowDown')||keys.has('s'))dy=-1;if(keys.has('ArrowLeft')||keys.has('a'))dx=1;if(keys.has('ArrowRight')||keys.has('d'))dx=-1}if(dx&&dy){dx*=.707;dy*=.707}
 let nx=player.x+dx*player.speed*dt,ny=player.y+dy*player.speed*dt;const can=(x,y)=>!obstacles.some(b=>circleRect(x,y,player.r,b));if(can(nx,player.y))player.x=nx;if(can(player.x,ny))player.y=ny;
 // printer progresses and jams once
 if(printer.state===1){printer.progress+=dt/5;if(printer.progress>=.5&&printer.progress<.53){printer.state=2;glitch=.7;toast('打印机卡纸了！靠近按空格维修');}else if(printer.progress>=1){printer.state=3;toast('文件打印完成！去打卡机！')}}
 // two supervisors follow separate slow patrol loops; they never chase the player
 for(let i=0;i<bosses.length;i++){const boss=bosses[i],route=routes[i],target=route[boss.route],dd=Math.hypot(target.x-boss.x,target.y-boss.y);if(dd<9)boss.route=(boss.route+1)%route.length;else if(dd>0){boss.x+=(target.x-boss.x)/dd*boss.speed*dt;boss.y+=(target.y-boss.y)/dd*boss.speed*dt}const close=Math.hypot(player.x-boss.x,player.y-boss.y);boss.alert=close<72;if(close<20){triggerCapture();break}}
 updateUI();draw()}
function loop(t){if(!last)last=t;const dt=Math.min((t-last)/1000,.04);last=t;if(captureActive){captureTimer-=dt;if(captureTimer<=0){captureActive=false;reset();ui.intro.style.display='grid';document.querySelector('#home-screen').hidden=false;document.querySelector('#select-screen').hidden=true;document.querySelector('#win-screen').hidden=true;document.querySelector('#captureNotice').hidden=false}}step(dt);if(!started)draw();requestAnimationFrame(loop)}
window.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();if(e.key===' ')interact();if(e.key.toLowerCase()==='r'&&started)restartAll();keys.add(e.key)});window.addEventListener('keyup',e=>keys.delete(e.key));
document.querySelectorAll('.role-choice').forEach(btn=>btn.addEventListener('click',()=>{
 selectedRole=btn.dataset.role;
 document.querySelectorAll('.role-choice').forEach(item=>item.classList.toggle('selected',item===btn));
 const start=document.querySelector('#start');start.disabled=false;start.textContent=`开始值班 · ${selectedRole==='female'?'小林':'小周'}`;
}));
document.querySelector('#play-button').onclick=()=>{document.querySelector('#home-screen').hidden=true;document.querySelector('#select-screen').hidden=false};
document.querySelector('#back-home').onclick=()=>{document.querySelector('#select-screen').hidden=true;document.querySelector('#home-screen').hidden=false};
document.querySelector('#start').onclick=()=>{
 if(!selectedRole)return;
 if(won)restartAll();
 started=true;won=false;ui.intro.style.display='none';last=0;toast(`员工${selectedRole==='female'?'小林':'小周'}开始值班！`)
};
document.querySelector('#play-again').onclick=()=>{started=false;won=true;selectedRole=null;document.querySelectorAll('.role-choice').forEach(item=>item.classList.remove('selected'));document.querySelector('#start').disabled=true;document.querySelector('#start').textContent='开始值班';document.querySelector('#win-screen').hidden=true;document.querySelector('#select-screen').hidden=false;ui.intro.style.display='grid'};
draw();requestAnimationFrame(loop);
})();









