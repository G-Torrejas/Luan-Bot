import { auth, db, iniciarSesionAnonima, esperarConexionRealtimeDatabase } from './firebase.js';
import { ref, get, set, onValue, update, remove, runTransaction } from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-database.js';
const $ = id => document.getElementById(id);
const screens = ['home','setup','game','multiplayer'];
let playerName = localStorage.getItem('ajedrezweb_player_name') || '', roomCode = null, roomData = null, stopListener = null, busy = false, mode = '1v1', color = 'random';
let onlineChess = null, onlineSeat = null, onlineTurnOrder = [], onlineSelected = null, onlineBusy = false, onlineLastPgn = '';
const SEATS = ['seat1','seat2','seat3','seat4'];
function showScreen(id){screens.forEach(x=>$(x)?.classList.toggle('hidden',x!==id));}
function panel(id){['mp-register','mp-menu','mp-create-form','mp-join-form','mp-lobby'].forEach(x=>$(x).classList.toggle('hidden',x!==id));$('mp-feedback').textContent='';}
function message(t,error=false){$('mp-feedback').textContent=t;$('mp-feedback').classList.toggle('is-error',error);$('mp-feedback').classList.toggle('is-success',!!t&&!error);}
function pick(id,value){$(id).querySelectorAll('.choice').forEach(b=>b.classList.toggle('selected',b.dataset.value===value));}
function lock(b,on,text){if(on){b.dataset.old=b.textContent;b.textContent=text;}else if(b.dataset.old){b.textContent=b.dataset.old;delete b.dataset.old;}b.disabled=on;}
function code8(){const a='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';return Array.from({length:8},()=>a[Math.floor(Math.random()*a.length)]).join('');}
async function connect(){if(!auth.currentUser)await iniciarSesionAnonima();await esperarConexionRealtimeDatabase();}
function enter(){showScreen('multiplayer');if(playerName){$('mp-name-display').textContent=playerName;panel('mp-menu');}else{panel('mp-register');$('mp-player-name').value='';}}
$('open-multiplayer')?.addEventListener('click',async()=>{const b=$('open-multiplayer'),s=$('firebase-status');if(b.disabled)return;lock(b,true,'Conectando…');s.textContent='Comprobando conexión…';try{await connect();s.textContent='Conexión correcta. Jugador autenticado.';s.classList.add('is-success');b.textContent='Multijugador conectado';b.disabled=false;enter();}catch(e){console.error(e);s.textContent='No se pudo conectar. Comprueba Internet.';s.classList.add('is-error');b.disabled=false;b.textContent='Reintentar conexión';}});
$('mp-home').addEventListener('click',()=>{if(stopListener)stopListener();showScreen('home');});
$('mp-save-name').addEventListener('click',()=>{const n=$('mp-player-name').value.trim().replace(/[<>\u0000-\u001f]/g,'').slice(0,18);if(n.length<2)return message('Escribe un nombre de al menos 2 caracteres.',true);playerName=n;localStorage.setItem('ajedrezweb_player_name',n);$('mp-name-display').textContent=n;panel('mp-menu');});
$('mp-create').addEventListener('click',()=>{mode='1v1';color='random';pick('mp-mode',mode);pick('mp-color',color);panel('mp-create-form');});
$('mp-join-open').addEventListener('click',()=>{panel('mp-join-form');$('mp-room-code').value='';});
$('mp-mode').addEventListener('click',e=>{const b=e.target.closest('.choice');if(b){mode=b.dataset.value;pick('mp-mode',mode);}});
$('mp-color').addEventListener('click',e=>{const b=e.target.closest('.choice');if(b){color=b.dataset.value;pick('mp-color',color);}});
async function createRoom(){const b=$('mp-create-confirm');if(busy)return;busy=true;lock(b,true,'Creando sala…');try{await connect();const uid=auth.currentUser.uid;let done=false;for(let i=0;i<8&&!done;i++){const c=code8(),r=ref(db,`rooms/${c}`);if((await get(r)).exists())continue;const hostColor=color==='random'?(Math.random()<.5?'white':'black'):color;await set(r,{hostUid:uid,hostName:playerName,mode,hostColor,status:'waiting',createdAt:Date.now(),players:{seat1:{uid,name:playerName,joinedAt:Date.now(),team:hostColor}}});roomCode=c;done=true;}if(!done)throw Error('No se pudo generar un código. Inténtalo de nuevo.');listen(roomCode);panel('mp-lobby');$('mp-code-display').textContent=roomCode;message('Sala creada. Comparte el código con los demás jugadores.');}catch(e){console.error(e);message(e.code==='PERMISSION_DENIED'?'Firebase rechazó la escritura. Publica las reglas incluidas en el ZIP.':e.message||'No se pudo crear la sala.',true);}finally{busy=false;lock(b,false);}}
async function joinRoom(){const b=$('mp-join-confirm');if(busy)return;const c=$('mp-room-code').value.trim().toUpperCase().replace(/[^A-Z0-9]/g,'');if(!/^[A-Z0-9]{8}$/.test(c))return message('El código debe tener 8 caracteres.',true);busy=true;lock(b,true,'Buscando sala…');try{await connect();const uid=auth.currentUser.uid,s=await get(ref(db,`rooms/${c}`));if(!s.exists())throw Error('No encontramos esa sala. Comprueba el código.');const r=s.val(),players=r.players||{},max=r.mode==='2v2'?4:2;if(r.status!=='waiting')throw Error('La partida ya comenzó o la sala está cerrada.');if(Object.values(players).some(p=>p.uid===uid))throw Error('Ya estás dentro de esta sala.');const seats=['seat2',...(r.mode==='2v2'?['seat3','seat4']:[])],seat=seats.find(k=>!players[k]);if(!seat)throw Error('La sala está completa.');const team=(seat==='seat2'||seat==='seat4')?(r.hostColor==='white'?'black':'white'):r.hostColor;await set(ref(db,`rooms/${c}/players/${seat}`),{uid,name:playerName,joinedAt:Date.now(),team});roomCode=c;listen(c);panel('mp-lobby');$('mp-code-display').textContent=c;message('Te has unido a la sala.');}catch(e){console.error(e);message(e.code==='PERMISSION_DENIED'?'Firebase rechazó el acceso. Revisa las reglas del ZIP.':e.message,true);}finally{busy=false;lock(b,false);}}
function listen(c){if(stopListener)stopListener();stopListener=onValue(ref(db,`rooms/${c}`),s=>{if(!s.exists()){message('La sala ya no existe.',true);return;}roomData=s.val();if(roomData.status==='starting'&&roomData.game){if(!onlineChess)openOnlineGame();syncOnlineGame(roomData.game);}else renderLobby();},e=>message('Error al actualizar la sala: '+e.message,true));}
function renderLobby(){const ps=Object.values(roomData.players||{}),max=roomData.mode==='2v2'?4:2,host=auth.currentUser?.uid===roomData.hostUid;$('mp-code-display').textContent=roomCode;$('mp-player-count').textContent=`${ps.length}/${max}`;$('mp-room-description').textContent=`Modalidad ${roomData.mode} · Anfitrión con ${roomData.hostColor==='white'?'blancas':'negras'}.`;const list=$('mp-player-list');list.replaceChildren();ps.forEach((p,i)=>{const row=document.createElement('div');row.className='mp-player';const av=document.createElement('div');av.className='avatar';av.textContent=p.team==='white'?'♙':'♟';const info=document.createElement('div');info.className='mp-player-info';const name=document.createElement('strong');name.textContent=p.name||'Jugador';const detail=document.createElement('small');detail.textContent=roomData.mode==='2v2'?(p.team==='white'?'Equipo blancas':'Equipo negras'):(i===0?'Anfitrión':'Invitado');info.append(name,detail);row.append(av,info);if(p.uid===roomData.hostUid){const tag=document.createElement('span');tag.className='host-tag';tag.textContent='ANFITRIÓN';row.append(tag);}list.append(row);});$('mp-start').classList.toggle('hidden',!host);$('mp-start').disabled=ps.length!==max;$('mp-lobby-status').textContent=ps.length<max?`Faltan ${max-ps.length} jugador(es) para completar la sala.`:'Sala completa. El anfitrión puede iniciar la partida.';}
$('mp-create-confirm').addEventListener('click',createRoom);$('mp-join-confirm').addEventListener('click',joinRoom);
$('mp-copy-code').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(roomCode);message('Código copiado.');}catch{message('No se pudo copiar. Mantén pulsado el código para copiarlo.',true);}});
$('mp-leave').addEventListener('click',async()=>{if(!roomCode)return;const c=roomCode,uid=auth.currentUser?.uid,host=roomData?.hostUid===uid;if(stopListener)stopListener();try{if(host)await set(ref(db,`rooms/${c}/status`),'closed');else {const seat=Object.keys(roomData?.players||{}).find(k=>roomData.players[k].uid===uid);if(seat)await remove(ref(db,`rooms/${c}/players/${seat}`));}}catch(e){console.warn(e);}roomCode=null;roomData=null;panel('mp-menu');message('Has salido de la sala.');});
$('mp-start').addEventListener('click',startOnlineMatch);

function orderedTurnSeats(players){
  const active=SEATS.filter(k=>players[k]);
  const whites=active.filter(k=>players[k].team==='white');
  const blacks=active.filter(k=>players[k].team==='black');
  const order=[];for(let i=0;i<Math.max(whites.length,blacks.length);i++){if(whites[i])order.push(whites[i]);if(blacks[i])order.push(blacks[i]);}
  return order;
}
function buildInitialGame(){
  const players=roomData.players||{},order=orderedTurnSeats(players);
  if(order.length!==(roomData.mode==='2v2'?4:2))throw Error('La sala todavía no está completa.');
  const whiteSeat=SEATS.find(k=>players[k]?.team==='white');
  const blackSeat=SEATS.find(k=>players[k]?.team==='black');
  return {fen:'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',pgn:'',turnSeat:whiteSeat,turnUid:players[whiteSeat].uid,turnOrder:order,moveCount:0,lastMove:{from:'',to:'',san:''},result:'',updatedAt:Date.now(),startedAt:Date.now()};
}
async function startOnlineMatch(){
  if(!roomCode||auth.currentUser?.uid!==roomData?.hostUid||busy)return;
  const max=roomData.mode==='2v2'?4:2, players=roomData.players||{};
  if(Object.keys(players).length!==max)return message('La sala debe estar completa para iniciar.',true);
  busy=true;lock($('mp-start'),true,'Iniciando…');
  try{
    const initial=buildInitialGame();
    // Publica el estado inicial y el cambio de estado en una sola operación atómica.
    // Las reglas evalúan ambos cambios contra el estado previo (sala waiting).
    await update(ref(db,`rooms/${roomCode}`),{game:initial,status:'starting'});
    message('Partida iniciada. Abriendo tablero en todos los dispositivos…');
  }catch(e){
    console.error('Error al iniciar partida online:',e);
    const code=e?.code||'sin código';
    const detail=e?.message||'Sin detalle adicional.';
    message(`No se pudo iniciar (${code}): ${detail}`,true);
  }
  finally{busy=false;lock($('mp-start'),false);}
}
function openOnlineGame(){
  if(!roomData||!auth.currentUser)return;
  onlineSeat=SEATS.find(k=>roomData.players?.[k]?.uid===auth.currentUser.uid)||null;
  if(!onlineSeat)return;
  onlineTurnOrder=roomData.game?.turnOrder||orderedTurnSeats(roomData.players||{});
  onlineChess=window.Chess?new Chess():null;
  if(!onlineChess){message('No se pudo cargar el motor de ajedrez.',true);return;}
  document.getElementById('multiplayer').classList.add('hidden');
  document.getElementById('game').classList.remove('hidden');
  document.getElementById('result').classList.add('hidden');
  document.getElementById('promotion').classList.add('hidden');
  const players=roomData.players||{};
  const whiteNames=SEATS.map(k=>players[k]).filter(x=>x?.team==='white').map(x=>x.name);
  const blackNames=SEATS.map(k=>players[k]).filter(x=>x?.team==='black').map(x=>x.name);
  $('white-display').textContent=whiteNames.join(' + ')||'Blancas';$('black-display').textContent=blackNames.join(' + ')||'Negras';
  const mine=players[onlineSeat];const isWhite=mine.team==='white';
  $('white-strip').classList.toggle('online-active',false);$('black-strip').classList.toggle('online-active',false);
  $('white-clock').textContent='∞';$('black-clock').textContent='∞';
  $('quit-game').textContent='← Salir';$('game-substatus').textContent=`Online · ${roomData.mode} · ${isWhite?'Equipo blancas':'Equipo negras'}`;
  if(!window.__onlineBoardBound){$('board').addEventListener('click',onlineBoardClick);window.__onlineBoardBound=true;}
  if(!window.__onlineControlsBound){
    $('quit-game').addEventListener('click',e=>{if(onlineChess){e.stopImmediatePropagation();leaveOnlineGame();}},true);
    $('flip-board').addEventListener('click',e=>{if(onlineChess){e.stopImmediatePropagation();onlineOrientation=onlineOrientation==='white'?'black':'white';arrangeOnlineStrips();renderOnlineBoard();}},true);
    $('result-home').addEventListener('click',e=>{if(onlineChess){e.stopImmediatePropagation();leaveOnlineGame();}},true);
    window.__onlineControlsBound=true;
  }
  onlineOrientation=isWhite?'white':'black';
  arrangeOnlineStrips();
  ['undo-move','restart-game','draw-game'].forEach(id=>$(id).classList.add('hidden'));
}
let onlineOrientation='white';
function arrangeOnlineStrips(){const col=document.querySelector('.board-column');const top=$(onlineOrientation==='white'?'black-strip':'white-strip');const bottom=$(onlineOrientation==='white'?'white-strip':'black-strip');col.insertBefore(top,col.firstChild);col.appendChild($('board'));col.appendChild(bottom);}
function syncOnlineGame(data){
  if(!onlineChess||!data)return;
  const pgn=data.pgn||'';
  if(pgn!==onlineLastPgn){
    const fresh=new Chess();
    try{if(pgn)fresh.load_pgn(pgn);else fresh.load(data.fen);}catch(e){console.error('No se pudo reconstruir la partida',e);return;}
    onlineChess=fresh;onlineLastPgn=pgn;onlineSelected=null;
  }
  renderOnlineBoard();
  const turnPlayer=roomData.players?.[data.turnSeat];
  $('game-status').textContent=data.result?'Partida terminada':(onlineChess.in_check()?'¡Jaque!':(onlineChess.turn()==='w'?'Juegan blancas':'Juegan negras'));
  $('game-substatus').textContent=data.result?data.result:`Turno de ${turnPlayer?.name||'jugador'} · ${data.turnSeat===onlineSeat?'Te toca mover':'Esperando movimiento del rival'}`;
  $('white-strip').classList.toggle('online-active',!data.result&&onlineChess.turn()==='w');$('black-strip').classList.toggle('online-active',!data.result&&onlineChess.turn()==='b');
  $('move-count').textContent=String(data.moveCount||0);
  const hist=onlineChess.history();const list=$('move-list');list.innerHTML='';
  for(let i=0;i<hist.length;i+=2){const li=document.createElement('li');li.textContent=`${Math.floor(i/2)+1}. ${hist[i]}${hist[i+1]?'　'+hist[i+1]:''}`;list.appendChild(li);}
  if(data.result){$('result-title').textContent='Partida terminada';$('result-message').textContent=data.result;$('result').classList.remove('hidden');$('play-again').classList.add('hidden');}
}
function renderOnlineBoard(){
  if(!onlineChess)return;const board=onlineChess.board(),el=$('board');el.innerHTML='';
  const rows=onlineOrientation==='white'?[0,1,2,3,4,5,6,7]:[7,6,5,4,3,2,1,0],cols=onlineOrientation==='white'?[0,1,2,3,4,5,6,7]:[7,6,5,4,3,2,1,0];
  const legal=onlineSelected?onlineChess.moves({square:onlineSelected,verbose:true}):[];
  rows.forEach(r=>cols.forEach(c=>{const sq='abcdefgh'[c]+(8-r),piece=board[r][c],btn=document.createElement('button');btn.type='button';btn.dataset.square=sq;btn.className='square '+((r+c)%2===0?'light':'dark');if(onlineSelected===sq)btn.classList.add('selected');if(legal.some(m=>m.to===sq))btn.classList.add('legal');if(piece){btn.classList.add('has-piece');const span=document.createElement('span');span.className='piece '+(piece.color==='w'?'white':'black');span.textContent=({wk:'♔',wq:'♕',wr:'♖',wb:'♗',wn:'♘',wp:'♙',bk:'♚',bq:'♛',br:'♜',bb:'♝',bn:'♞',bp:'♟'})[piece.color+piece.type];btn.appendChild(span);}el.appendChild(btn);}));
}
function onlineBoardClick(e){
  const btn=e.target.closest('button[data-square]');if(!btn||!onlineChess||onlineBusy||roomData?.game?.result)return;
  const uid=auth.currentUser?.uid;if(roomData.game?.turnUid!==uid)return;
  const sq=btn.dataset.square,piece=onlineChess.get(sq);
  if(onlineSelected){const candidate=onlineChess.moves({square:onlineSelected,verbose:true}).find(m=>m.to===sq);if(candidate){if(candidate.flags.includes('p')){showOnlinePromotion(onlineSelected,sq);return;}submitOnlineMove({from:onlineSelected,to:sq});return;}}
  onlineSelected=piece&&piece.color===onlineChess.turn()?sq:null;renderOnlineBoard();
}
function showOnlinePromotion(from,to){const box=$('promotion-choices');box.innerHTML='';[['q','♛'],['r','♜'],['b','♝'],['n','♞']].forEach(([promotion,glyph])=>{const b=document.createElement('button');b.textContent=glyph;b.addEventListener('click',()=>{$('promotion').classList.add('hidden');submitOnlineMove({from,to,promotion});},{once:true});box.appendChild(b);});$('promotion').classList.remove('hidden');}
async function submitOnlineMove(move){
  if(onlineBusy||!roomCode)return;onlineBusy=true;onlineSelected=null;renderOnlineBoard();
  try{
    const gameRef=ref(db,`rooms/${roomCode}/game`),uid=auth.currentUser.uid;
    const result=await runTransaction(gameRef,current=>{
      if(!current||current.turnUid!==uid||current.result)return;
      const chess=new Chess();try{if(current.pgn)chess.load_pgn(current.pgn);else chess.load(current.fen);}catch{return;}
      const played=chess.move(move);if(!played)return;
      const order=current.turnOrder||onlineTurnOrder;const at=order.indexOf(current.turnSeat);const nextSeat=order[(at+1)%order.length];
      let outcome='';if(chess.game_over()){if(chess.in_checkmate())outcome=`Jaque mate. Ganan ${chess.turn()==='w'?'negras':'blancas'}.`;else if(chess.in_stalemate())outcome='Tablas por ahogado.';else if(chess.in_threefold_repetition())outcome='Tablas por triple repetición.';else if(chess.insufficient_material())outcome='Tablas por material insuficiente.';else outcome='Partida terminada en tablas.';}
      return {fen:chess.fen(),pgn:chess.pgn(),turnSeat:nextSeat,turnUid:roomData.players[nextSeat].uid,turnOrder:order,moveCount:chess.history().length,lastMove:{from:played.from,to:played.to,san:played.san},result:outcome,updatedAt:Date.now(),startedAt:current.startedAt||Date.now()};
    });
    if(!result.committed)message('No se pudo mover: quizá el turno cambió o perdiste la conexión.',true);
  }catch(e){console.error(e);message('Error al sincronizar el movimiento: '+(e.message||'conexión'),true);}
  finally{onlineBusy=false;}
}
async function leaveOnlineGame(){
  if(!roomCode)return;
  if(!confirm('¿Salir de la partida online en este dispositivo? La sala permanecerá activa para los demás jugadores.'))return;
  if(stopListener)stopListener();roomCode=null;roomData=null;onlineChess=null;onlineLastPgn='';['undo-move','restart-game','draw-game','play-again'].forEach(id=>$(id).classList.remove('hidden'));document.getElementById('game').classList.add('hidden');document.getElementById('multiplayer').classList.remove('hidden');panel('mp-menu');message('Has salido de la partida.');
}

