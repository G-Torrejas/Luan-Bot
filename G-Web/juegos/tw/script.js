(() => {
const $ = id => document.getElementById(id);
const screens = ["menu","setup","settings","gameScreen"];
const show = id => screens.forEach(s => $(s).classList.toggle("hidden", s !== id));
const colors = ["#62d64b","#e1b34c","#55b7e8","#e36b61"];
const botPalette = ["#f05a5a","#e69b35","#b56be0","#35c6b2","#e5d94b","#ed75ad","#8d9cff","#f28b45","#58d18b","#b7d6e8","#d58c63","#9bd34c"];
const controlLabels = ["Avanzar","Retroceder","Girar izquierda","Girar derecha","Disparar"];
let settings = Array.from({length:4},(_,i)=>({name:`Jugador ${i+1}`,color:colors[i],keys:[["w","s","a","d"," "],["i","k","j","l","enter"],["t","g","f","h","y"],["arrowup","arrowdown","arrowleft","arrowright","0"]][i]}));
try{
 const saved=JSON.parse(localStorage.getItem("gweb-tank-warfare-settings")||"null");
 if(Array.isArray(saved)&&saved.length===4)settings=settings.map((base,i)=>{
  const item=saved[i];if(!item||!Array.isArray(item.keys)||item.keys.length!==5)return base;
  return {name:typeof item.name==="string"?item.name:base.name,color:/^#[0-9a-f]{6}$/i.test(item.color||"")?item.color:base.color,keys:item.keys.every(k=>typeof k==="string")?item.keys:base.keys};
 });
}catch(e){}
let mode="bot", matchMode="survival", mapIndex=0, players=[], bullets=[], walls=[], running=false, paused=false, raf=0, last=0, elapsed=0, winnerText="";
const canvas=$("gameCanvas"),ctx=canvas.getContext("2d"),demo=$("demoCanvas"),dctx=demo.getContext("2d");
const mapImages=Array.from({length:10},(_,i)=>{
 const img=new Image();
 img.src=`assets/maps/map_${String(i+1).padStart(2,"0")}.png`;
 return img;
});
let mapMasks=Array(10).fill(null),mapsReady=false;
const mapSelect=$("mapSelect");
mapSelect.innerHTML=mapImages.map((_,i)=>`<option value="${i}">Mapa ${i+1}</option>`).join("");
const mapLoadPromise=Promise.all(mapImages.map((img)=>new Promise((resolve)=>{
 img.onload=()=>{
  const maskCanvas=document.createElement("canvas");
  maskCanvas.width=900;maskCanvas.height=620;
  const maskCtx=maskCanvas.getContext("2d",{willReadFrequently:true});
  maskCtx.drawImage(img,0,0,900,620);
  mapMasks[mapImages.indexOf(img)]=maskCtx.getImageData(0,0,900,620).data;
  resolve(true);
 };
 img.onerror=()=>resolve(false);
}))).then(results=>{mapsReady=results.every(Boolean);$("startGame").disabled=!mapsReady;$("startGame").textContent=mapsReady?"Aceptar y comenzar":"Error al cargar mapas";});
function isWallPoint(x,y){
 const mask=mapMasks[mapIndex];
 if(!mask||x<0||y<0||x>=900||y>=620)return true;
 const px=Math.max(0,Math.min(899,Math.floor(x))),py=Math.max(0,Math.min(619,Math.floor(y)));
 return mask[(py*900+px)*4+3]>24;
}
function drawTank(c,x,y,a,size=18,turret=a,color="#62d64b"){
 c.save();c.translate(x,y);c.rotate(a);
 c.fillStyle="#101510";c.fillRect(-size*.72,-size*.82,size*1.44,size*1.64);
 c.fillStyle=color;c.fillRect(-size*.5,-size*.64,size,size*1.28);
 c.strokeStyle="#101510";c.lineWidth=Math.max(1,size*.08);c.strokeRect(-size*.5,-size*.64,size,size*1.28);
 c.fillStyle="#263322";c.fillRect(-size*.28,-size*.3,size*.56,size*.6);c.restore();
 c.save();c.translate(x,y);c.rotate(turret);c.fillStyle=color;c.fillRect(-size*.28,-size*.3,size*.56,size*.6);
 c.fillStyle="#d7e2d0";c.fillRect(0,-size*.12,size*1.05,size*.24);c.restore()
}
function drawArena(c,w,h,mini=false){
 c.fillStyle="#263322";c.fillRect(0,0,w,h);
 c.strokeStyle="#31422c";c.lineWidth=1;
 for(let x=0;x<w;x+=40){c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.stroke()}
 for(let y=0;y<h;y+=40){c.beginPath();c.moveTo(0,y);c.lineTo(w,y);c.stroke()}
 const scaleX=w/900,scaleY=h/620;
 if(mini){
  c.save();c.scale(scaleX,scaleY);c.fillStyle="#536348";c.strokeStyle="#829274";
  walls.forEach(([x,y,ww,hh])=>{c.fillRect(x,y,ww,hh);c.strokeRect(x,y,ww,hh)});
  c.restore();
 }else if(mapImages[mapIndex]?.complete){c.drawImage(mapImages[mapIndex],0,0,w,h)}
 if(!mini){players.forEach(p=>{if(p.alive){drawTank(c,p.x*scaleX,p.y*scaleY,p.angle,17*Math.min(scaleX,scaleY),p.aimAngle??p.angle,p.color);c.fillStyle="#fff";c.font="11px Arial";c.textAlign="center";c.fillText(p.name,p.x*scaleX,(p.y-23)*scaleY)}});bullets.forEach(b=>{c.fillStyle="#ffe49a";c.beginPath();c.arc(b.x*scaleX,b.y*scaleY,4*Math.min(scaleX,scaleY),0,Math.PI*2);c.fill()})}
}
function wallCollision(x,y,r){
 if(x<r||y<r||x>900-r||y>620-r)return true;
 if(isWallPoint(x,y))return true;
 for(let a=0;a<Math.PI*2;a+=Math.PI/12){
  if(isWallPoint(x+Math.cos(a)*r,y+Math.sin(a)*r))return true;
  if(isWallPoint(x+Math.cos(a)*r*.55,y+Math.sin(a)*r*.55))return true;
 }
 return false;
}
function tankAt(x,y,except){return players.some(p=>p!==except&&p.alive&&Math.hypot(p.x-x,p.y-y)<30)}
function chooseTankColor(preferred){
 const used=new Set(players.map(p=>(p.color||"").toLowerCase()));
 if(preferred&&!used.has(preferred.toLowerCase()))return preferred;
 const available=botPalette.filter(c=>!used.has(c.toLowerCase()));
 if(available.length)return available[Math.floor(Math.random()*available.length)];
 let hue=Math.floor(Math.random()*360);return `hsl(${hue} 75% 58%)`;
}
function spawn(i){
 const spots=[[70,70],[830,70],[70,550],[830,550],[450,70],[450,550],[450,310]];
 const valid=spots.filter(([x,y])=>!wallCollision(x,y,20)&&!tankAt(x,y,null));const preferred=spots[i%spots.length];
 const [x,y]=(valid.find(([sx,sy])=>sx===preferred[0]&&sy===preferred[1])||valid[0]||[70,70]);
 const bot=i>=humanCount,chosenColor=bot?chooseTankColor(null):chooseTankColor(settings[i].color);
 return {x,y,angle:Math.atan2(310-y,450-x),aimAngle:Math.atan2(310-y,450-x),alive:true,score:0,cool:0,bot,name:bot?`Bot ${i-humanCount+1}`:settings[i].name,color:chosenColor,keys:bot?null:[...settings[i].keys],ai:Math.random()*2-1,turn:0,respawnAt:0}
}
let humanCount=1;
function start(){
 if(!mapsReady)return;
 cancelAnimationFrame(raf);matchMode=$("gameMode").value;mapIndex=Number($("mapSelect").value);humanCount=mode==="bot"?1:Number($("playerCount").value);
 players=[];for(let i=0;i<(mode==="bot"?7:humanCount);i++)players.push(spawn(i));bullets=[];elapsed=0;paused=false;running=true;
 $("matchName").textContent=matchMode==="survival"?"SUPERVIVENCIA":"PUNTUACIÓN · META 20";
 $("mapName").textContent=`Mapa ${mapIndex+1}`;$("pauseOverlay").classList.add("hidden");$("resultOverlay").classList.add("hidden");show("gameScreen");updateHud();last=performance.now();raf=requestAnimationFrame(loop);
}
function updateHud(){
 const board=$("scoreboard");
 board.classList.toggle("hidden",matchMode!=="score");
 if(matchMode!=="score"){board.innerHTML="";return}
 board.innerHTML=players.map(p=>`<span class="score-item"><i class="score-dot" style="background:${p.color}"></i>${p.name}: <b>${p.score}</b>${!p.alive?" · reaparece":""}</span>`).join("");
}
function shoot(p){if(!p.alive||p.cool>0)return;const a=p.aimAngle??p.angle;p.cool=360;bullets.push({x:p.x+Math.cos(a)*23,y:p.y+Math.sin(a)*23,vx:Math.cos(a)*390,vy:Math.sin(a)*390,owner:p,life:1.7})}
const held=new Set();
window.addEventListener("keydown",e=>{const k=e.key.toLowerCase();held.add(k);if([" ","arrowup","arrowdown","arrowleft","arrowright"].includes(k))e.preventDefault();if(k==="escape"&&running)togglePause(true)});
window.addEventListener("keyup",e=>held.delete(e.key.toLowerCase()));
function humanUpdate(p,dt){const k=p.keys;if(!k)return;const left=held.has(k[2]),right=held.has(k[3]),up=held.has(k[0]),down=held.has(k[1]);if(left)p.angle-=2.9*dt;if(right)p.angle+=2.9*dt;let dir=up?1:down?-1:0;if(dir){let nx=p.x+Math.cos(p.angle)*dir*150*dt,ny=p.y+Math.sin(p.angle)*dir*150*dt;if(!wallCollision(nx,p.y,15)&&!tankAt(nx,p.y,p))p.x=nx;if(!wallCollision(p.x,ny,15)&&!tankAt(p.x,ny,p))p.y=ny}p.aimAngle=p.angle;if(held.has(k[4]))shoot(p)}
function clearShot(a,b){
 const dx=b.x-a.x,dy=b.y-a.y,dist=Math.hypot(dx,dy),steps=Math.ceil(dist/3);
 for(let i=1;i<steps;i++){const x=a.x+dx*i/steps,y=a.y+dy*i/steps;if(isWallPoint(x,y))return false}
 return true;
}
function gridBlocked(gx,gy){
 const x=gx*30+15,y=gy*30+15;
 if(x<22||y<22||x>878||y>598)return true;
 if(isWallPoint(x,y))return true;
 for(let a=0;a<Math.PI*2;a+=Math.PI/16){
  if(isWallPoint(x+Math.cos(a)*20,y+Math.sin(a)*20))return true;
  if(isWallPoint(x+Math.cos(a)*10,y+Math.sin(a)*10))return true;
 }
 return false;
}
function findPath(from,to){
 const cols=30,rows=21,cell=(x,y)=>y*cols+x;
 const sx=Math.max(0,Math.min(cols-1,Math.floor(from.x/30))),sy=Math.max(0,Math.min(rows-1,Math.floor(from.y/30)));
 const tx=Math.max(0,Math.min(cols-1,Math.floor(to.x/30))),ty=Math.max(0,Math.min(rows-1,Math.floor(to.y/30)));
 const candidates=[];
 for(let oy=-2;oy<=2;oy++)for(let ox=-2;ox<=2;ox++){const x=tx+ox,y=ty+oy;if(x>=0&&y>=0&&x<cols&&y<rows&&!gridBlocked(x,y))candidates.push({x,y,d:Math.hypot(ox,oy)});}
 candidates.sort((a,b)=>a.d-b.d);
 const start=cell(sx,sy),dirs=[[1,0],[-1,0],[0,1],[0,-1]];
 for(const candidate of candidates){const goal=cell(candidate.x,candidate.y),queue=[start],prev=new Map([[start,-1]]);let head=0,found=false;
  while(head<queue.length){const cur=queue[head++];if(cur===goal){found=true;break}const x=cur%cols,y=Math.floor(cur/cols);
   for(const [dx,dy] of dirs){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=cols||ny>=rows||gridBlocked(nx,ny))continue;const n=cell(nx,ny);if(!prev.has(n)){prev.set(n,cur);queue.push(n)}}
  }
  if(found){let cur=goal,path=[];while(cur!==start&&cur!==-1){path.push({x:(cur%cols)*30+15,y:Math.floor(cur/cols)*30+15});cur=prev.get(cur)}return path.reverse()}
 }
 return null;
}
function dodgeVector(p){
 let vx=0,vy=0,threat=false;
 bullets.forEach(b=>{if(b.owner===p)return;const rx=p.x-b.x,ry=p.y-b.y,dist=Math.hypot(rx,ry)||1;const speed=Math.hypot(b.vx,b.vy)||1;const closing=(rx*b.vx+ry*b.vy)/speed;
 if(closing<0||dist>145)return;
 const cross=Math.abs(rx*b.vy-ry*b.vx)/speed;
 if(cross<48){const urgency=(145-dist)/145;vx+=(b.vy/speed)*urgency*(rx*b.vy-ry*b.vx>=0?1:-1);vy-=(b.vx/speed)*urgency*(rx*b.vy-ry*b.vx>=0?1:-1);threat=true}
 });
 return {vx,vy,threat};
}
function botUpdate(p,dt){
 const enemies=players.filter(q=>q!==p&&q.alive);
 if(!enemies.length)return;
 const ranked=enemies.map(q=>({q,d:Math.hypot(q.x-p.x,q.y-p.y),visible:clearShot(p,q)})).sort((a,b)=>(b.visible-a.visible)||(a.d-b.d));
 const target=ranked[0].q,dist=Math.hypot(target.x-p.x,target.y-p.y),visible=clearShot(p,target);
 p.brainTime=(p.brainTime||0)-dt;
 if(!p.path||p.brainTime<=0||p.targetId!==players.indexOf(target)){
  p.path=findPath(p,target)||[];p.pathIndex=0;p.brainTime=.45+Math.random()*.2;p.targetId=players.indexOf(target);
 }
 const dodge=dodgeVector(p);
 let goal=target;
 if(p.path&&p.path.length){while(p.pathIndex<p.path.length-1&&Math.hypot(p.path[p.pathIndex].x-p.x,p.path[p.pathIndex].y-p.y)<25)p.pathIndex++;goal=p.path[Math.min(p.pathIndex,p.path.length-1)]}
 let desiredMove=Math.atan2(goal.y-p.y,goal.x-p.x);
 if(dodge.threat){desiredMove=Math.atan2(dodge.vy,dodge.vx);p.evading=.35}
 else if(dist<115){desiredMove=Math.atan2(p.y-target.y,p.x-target.x);p.evading=.2}
 else if(dist<235&&visible){desiredMove=Math.atan2(target.y-p.y,target.x-p.x)+Math.PI/2*(p.strafe||1);p.evading=Math.max(0,(p.evading||0)-dt)}
 else{p.evading=Math.max(0,(p.evading||0)-dt)}
 let diff=Math.atan2(Math.sin(desiredMove-p.angle),Math.cos(desiredMove-p.angle));
 let reverse=Math.abs(diff)>Math.PI*.72;
 if(reverse)diff=Math.atan2(Math.sin(diff+Math.PI),Math.cos(diff+Math.PI));
 p.angle+=Math.max(-2.7*dt,Math.min(2.7*dt,diff));
 const speed=dodge.threat?175:(dist<115?115:dist<235?75:140),step=(reverse?-1:1)*speed*dt;
 let nx=p.x+Math.cos(p.angle)*step,ny=p.y+Math.sin(p.angle)*step,moved=false;
 if(!wallCollision(nx,p.y,15)&&!tankAt(nx,p.y,p)){p.x=nx;moved=true}
 if(!wallCollision(p.x,ny,15)&&!tankAt(p.x,ny,p)){p.y=ny;moved=true}
 if(moved){p.stuckTime=0;p.lastX=p.x;p.lastY=p.y}
 else{p.stuckTime=(p.stuckTime||0)+dt;if(p.stuckTime>.42){p.path=null;p.brainTime=0;p.strafe=-(p.strafe||1);p.angle+=p.strafe*1.15;p.stuckTime=0}}
 const aim=Math.atan2(target.y-p.y,target.x-p.x);
 p.aimAngle=p.aimAngle??p.angle;
 const aimDiff=Math.atan2(Math.sin(aim-p.aimAngle),Math.cos(aim-p.aimAngle));
 p.aimAngle+=Math.max(-4.8*dt,Math.min(4.8*dt,aimDiff));
 const aligned=Math.abs(Math.atan2(Math.sin(aim-p.aimAngle),Math.cos(aim-p.aimAngle)))<.19;
 if(visible&&aligned&&dist<520&&Math.random()<.9)shoot(p);
}
function respawnTank(p){
 const spots=[[70,70],[830,70],[70,550],[830,550],[450,70],[450,550],[450,310],[260,310],[640,310]];
 let choices=spots.filter(([x,y])=>!wallCollision(x,y,18)&&!tankAt(x,y,p));
 if(!choices.length)return false;
 const [x,y]=choices[Math.floor(Math.random()*choices.length)];
 p.x=x;p.y=y;p.angle=Math.random()*Math.PI*2;p.aimAngle=p.angle;p.alive=true;p.cool=700;p.respawnAt=0;p.path=null;p.brainTime=0;
 return true;
}
function loop(now){if(!running||paused)return;let dt=Math.min((now-last)/1000,.04);last=now;elapsed+=dt;
 players.forEach(p=>{
 if(!p.alive){if(matchMode==="score"&&p.respawnAt&&now>=p.respawnAt)respawnTank(p);return}
 p.cool=Math.max(0,p.cool-dt*1000);if(p.bot)botUpdate(p,dt);else humanUpdate(p,dt)
});
 bullets.forEach(b=>{b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;if(wallCollision(b.x,b.y,4))b.life=0;players.forEach(p=>{if(p.alive&&p!==b.owner&&Math.hypot(p.x-b.x,p.y-b.y)<17){p.alive=false;p.respawnAt=matchMode==="score"?now+2200:0;b.life=0;if(matchMode==="score")b.owner.score++;}})});
 bullets=bullets.filter(b=>b.life>0);updateHud();drawArena(ctx,900,620);
 const alive=players.filter(p=>p.alive);
 if(matchMode==="score"){let top=players.filter(p=>p.score>=20);if(top.length){endMatch(`${top[0].name} gana con ${top[0].score} puntos`);return}}
 else if(alive.length<=1){endMatch(alive.length?`${alive[0].name} es el último tanque en pie`:"Todos los tanques han sido destruidos");return}
 if(matchMode==="survival"&&humanCount===1&&!players[0].alive){endMatch("Tu tanque ha sido destruido");return}
 raf=requestAnimationFrame(loop)}
function endMatch(msg){running=false;cancelAnimationFrame(raf);$("resultTitle").textContent="¡Fin de partida!";$("resultText").textContent=msg;$("resultOverlay").classList.remove("hidden")}
function togglePause(force){if(!running)return;paused=force??!paused;$("pauseOverlay").classList.toggle("hidden",!paused);if(!paused){last=performance.now();raf=requestAnimationFrame(loop)}}
function menu(){running=false;paused=false;cancelAnimationFrame(raf);$("pauseOverlay").classList.add("hidden");$("resultOverlay").classList.add("hidden");show("menu")}
function keyLabel(key){if(key===" ")return "Espacio";if(key==="arrowup")return "↑";if(key==="arrowdown")return "↓";if(key==="arrowleft")return "←";if(key==="arrowright")return "→";if(key==="enter")return "Enter";if(key==="escape")return "Esc";return key.length===1?key.toUpperCase():key}
function renderSettings(){
 $("playerSettings").innerHTML=settings.map((p,i)=>`<section class="player-settings-card"><h3>Jugador ${i+1}</h3><div class="player-row"><label>Nombre<input data-name="${i}" value="${p.name.replace(/&/g,"&amp;").replace(/"/g,"&quot;")}" maxlength="12"></label><label>Color<input type="color" data-color="${i}" value="${p.color}"></label></div><div class="key-grid">${controlLabels.map((label,k)=>`<div class="key-setting"><span>${label}</span><button type="button" class="key-bind" data-bind="${i}:${k}">${keyLabel(p.keys[k])}</button></div>`).join("")}</div></section>`).join("")+`<p id="keyStatus" class="muted" aria-live="polite">Toca una tecla de cada acción para cambiarla. Cada tecla solo puede asignarse una vez entre los cuatro jugadores.</p><p class="muted">Los cambios de controles se aplican también a los botones táctiles del Jugador 1.</p>`;
 document.querySelectorAll("[data-bind]").forEach(btn=>btn.addEventListener("click",()=>{
  pendingBinding=btn.dataset.bind;document.querySelectorAll("[data-bind]").forEach(b=>b.classList.remove("listening"));btn.classList.add("listening");btn.textContent="Pulsa una tecla…";
  const status=$("keyStatus");if(status)status.textContent=`Jugador ${Number(pendingBinding.split(":")[0])+1}: pulsa la tecla para «${controlLabels[Number(pendingBinding.split(":")[1])]}».`;
 }));
}
let pendingBinding=null;
document.addEventListener("keydown",e=>{
 if(!pendingBinding)return;
 e.preventDefault();e.stopPropagation();
 const key=e.key.toLowerCase();
 if(key==="escape"){pendingBinding=null;renderSettings();const status=$("keyStatus");if(status)status.textContent="Asignación cancelada.";return}
 const [pi,ki]=pendingBinding.split(":").map(Number);
 let conflict=null;
 settings.forEach((player,pIndex)=>player.keys.forEach((assigned,kIndex)=>{if(assigned===key)conflict={player:pIndex,control:kIndex}}));
 if(conflict){const status=$("keyStatus");if(status)status.textContent=`${keyLabel(key)} ya está asignada a Jugador ${conflict.player+1} · ${controlLabels[conflict.control]}. Elige otra tecla.`;const btn=document.querySelector(`[data-bind="${pi}:${ki}"]`);if(btn)btn.textContent="Intenta otra vez";return}
 settings[pi].keys[ki]=key;persistSettings();pendingBinding=null;renderSettings();const status=$("keyStatus");if(status)status.textContent=`Control actualizado: Jugador ${pi+1} · ${controlLabels[ki]} = ${keyLabel(key)}.`;
},true);
function persistSettings(){try{localStorage.setItem("gweb-tank-warfare-settings",JSON.stringify(settings))}catch(e){}}
function saveSettings(){settings.forEach((p,i)=>{const n=document.querySelector(`[data-name="${i}"]`),c=document.querySelector(`[data-color="${i}"]`);if(n)p.name=n.value.trim()||`Jugador ${i+1}`;if(c)p.color=c.value});persistSettings()}
$("botMode").onclick=()=>{mode="bot";$("setupTitle").textContent="Modo Bot";$("localPlayers").classList.add("hidden");show("setup")};
$("localMode").onclick=()=>{mode="local";$("setupTitle").textContent="Multijugador local";$("localPlayers").classList.remove("hidden");show("setup")};
$("settingsOpen").onclick=()=>{renderSettings();show("settings")};
document.querySelectorAll("[data-back]").forEach(b=>b.onclick=()=>show("menu"));
$("startGame").onclick=start;$("pauseBtn").onclick=()=>togglePause(true);$("mobileMenu").onclick=()=>togglePause(true);
$("resumeBtn").onclick=()=>togglePause(false);$("quitBtn").onclick=menu;$("restartBtn").onclick=start;$("playAgain").onclick=start;$("resultMenu").onclick=menu;
$("saveSettings").onclick=()=>{saveSettings();show("menu")};
$("changeControlsBtn").onclick=()=>{$("pauseOverlay").classList.add("hidden");$("quickControls").innerHTML=`Los controles se cambian desde Configuración, en el menú principal. Cada jugador tiene asignaciones independientes. En Android, los botones táctiles usan las teclas configuradas para el Jugador 1.`;$("controlOverlay").classList.remove("hidden")};
$("closeControls").onclick=()=>{$("controlOverlay").classList.add("hidden");togglePause(true)};
document.querySelectorAll("[data-control]").forEach(btn=>{const action=btn.dataset.control;const index={up:0,down:1,left:2,right:3,fire:4}[action];let activeKey=null;const down=e=>{e.preventDefault();activeKey=settings[0].keys[index];held.add(activeKey)},up=e=>{e.preventDefault();if(activeKey!==null)held.delete(activeKey);activeKey=null};btn.addEventListener("pointerdown",down);["pointerup","pointercancel","pointerleave"].forEach(ev=>btn.addEventListener(ev,up))});
function demoLoop(t){const ww=demo.width,hh=demo.height;walls=[[90,80,100,14],[320,80,100,14],[200,170,100,14],[80,260,120,14],[350,250,100,14]];drawArena(dctx,ww,hh,true);let bots=[{x:100+Math.sin(t/900)*35,y:90,angle:t/900},{x:390,y:95+Math.cos(t/800)*30,angle:2+t/900},{x:130,y:280,angle:3+t/1000},{x:390+Math.sin(t/700)*20,y:280,angle:4+t/900}];bots.forEach((p,i)=>drawTank(dctx,p.x,p.y,p.angle,13,p.angle,["#62d64b","#e1b34c","#55b7e8","#e36b61"][i]));requestAnimationFrame(demoLoop)}
requestAnimationFrame(demoLoop);
})();