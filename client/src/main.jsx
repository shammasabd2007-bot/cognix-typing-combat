import React from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter,Routes,Route,Navigate,Link} from 'react-router-dom';
import {io} from 'socket.io-client';
import './style.css';
import './countdown.css';
import './relay.css';

const socket=io(import.meta.env.VITE_SERVER_URL||undefined,{autoConnect:true});
const PLAYER_AVATARS=["⚔️","🛡️","🗡️","🏹","🥷","🧙","🧛","🧟","🦸‍♂️","🦹‍♀️","🧝‍♂️","👾","👽","🤖","💀","☠️","👻","🔥","⚡","💥","💣","🧨","🎯","🏆","🎮","🕹️","🚀","🛸","🪄","🔮","🪓","🪖"];
const PLAYER_SESSION_KEY="cognexPlayerSession";
function clearPlayerSession(){try{localStorage.removeItem(PLAYER_SESSION_KEY);return true}catch{return false}}
const TEAM_TEXT="Precision begins with calm focus, steady hands, and a clear plan. Every keystroke should move the team forward, one careful word at a time. Accuracy builds momentum; correct mistakes quickly and keep your rhythm. When the baton arrives, read the next line and continue without delay. Strong teams communicate through action, trust each teammate, and stay composed. A missed character is a chance to recover, not a reason to stop. Keep your eyes on the track, your fingers on the keys, and your goal in sight. Finish the final sentence with confidence and carry your squad across the line.";
const FINAL_TEXT="Extraordinary perseverance transforms difficult challenges into memorable achievements. Precision, concentration, consistency, and calm decision making separate a good attempt from a great performance. Every deliberate keystroke demonstrates discipline, resilience, and the ability to maintain accuracy under pressure.";
const CODE_TEXT=`#include <stdio.h>\n\nint main(void) {\n    int number;\n    printf("Enter a number: ");\n    scanf("%d", &number);\n\n    if (number % 2 == 0) {\n        printf("Even number\\n");\n    } else {\n        printf("Odd number\\n");\n    }\n    return 0;\n}`;
function typingStats(value,target,elapsedSeconds){let correct=0;for(let i=0;i<value.length;i++)if(value[i]===target[i])correct++;const minutes=Math.max(elapsedSeconds,1)/60;return{wpm:Math.round(correct/5/minutes),accuracy:value.length?Math.round(correct/value.length*100):0,errors:value.length-correct}}
function isAllowedTypingEdit(previous,next,allowIndent=false){
 let prefix=0;
 while(prefix<previous.length&&prefix<next.length&&previous[prefix]===next[prefix])prefix++;
 let suffix=0;
 while(suffix<previous.length-prefix&&suffix<next.length-prefix&&previous[previous.length-1-suffix]===next[next.length-1-suffix])suffix++;
 const removed=previous.length-prefix-suffix,added=next.length-prefix-suffix;
 return removed===1&&added===0||removed===0&&(added===1||allowIndent&&added===4&&next.slice(prefix,prefix+added)==='    ');
}
function applyRelayProgress(state,event){
 if(!state)return state;
 const relay=Array.isArray(state.game?.relay)?state.game.relay:Array.isArray(state.relay)?state.relay:null;
 if(!relay)return state;
 const updatedRelay=relay.map(team=>team.groupId===event.groupId?{...team,legs:team.legs.map((leg,index)=>index===event.legIndex&&leg.playerId===event.playerId?{...leg,progress:event.progress}:leg)}:team);
 return Array.isArray(state.game?.relay)?{...state,game:{...state.game,relay:updatedRelay}}:{...state,relay:updatedRelay};
}
function TypingPrompt({text,value,className=''}){return <pre className={`target-text ${className}`} aria-label="Typing prompt">{Array.from(text).map((char,index)=><span className={`${index<value.length?(value[index]===char?'typed-correct':'typed-error'):'typed-pending'} ${index===value.length?'typing-cursor':''}`} key={index}>{char}</span>)}</pre>}
function useStartCountdown(game){const [stage,setStage]=React.useState(null);React.useEffect(()=>{const start=({round})=>setStage({round,label:'3'});const update=({round,label})=>setStage({round,label});socket.on('game:countdown',start);socket.on('game:ready-countdown',update);return()=>{socket.off('game:countdown',start);socket.off('game:ready-countdown',update)}},[]);return game?.active&&stage?.round===game.round?stage.label:null}
function StartCountdown({game,label}){if(!label)return null;return <div className="start-countdown" role="status" aria-live="assertive"><div className="countdown-card"><span className="countdown-kicker">ROUND 0{game.round} · GET READY</span><div key={label} className={`countdown-core ${label==='GO'?'countdown-go':''}`}><span>{label}</span></div><b className="countdown-message">{label==='GO'?'STRIKE!':'PREPARE TO TYPE'}</b><i className="countdown-orbit countdown-orbit-one"/><i className="countdown-orbit countdown-orbit-two"/></div></div>}
function LetterRush({game,now,hitIds}){
 const elapsed=Math.max(0,now-game.startsAt),elapsedSeconds=Math.min(game.duration,elapsed/1000);
 const level=Math.min(5,1+Math.floor(elapsedSeconds/6));
 const pace=['SLOW','CALM','STEADY','BRISK','QUICK','FAST'][level];
 const targets=game.active?(game.targets||[]).filter(target=>{
  const age=elapsed-target.spawnAt;
  return age>=0&&age<target.travelMs;
 }):[];
 const nextTarget=targets.find(target=>!hitIds.has(target.id));
 return <div className={`word-rush letter-rush-game level-${level}`}>
  <div className="word-rush-status"><span>PACE <b>{pace}</b></span><div className="velocity-meter"><i style={{width:`${level*20}%`}}/></div><strong>LEVEL {level} / 5</strong></div>
  <div className="letter-rush-track" aria-label="Mixed letters and numbers move left to right">{targets.filter(target=>!hitIds.has(target.id)).map(target=><span className={`letter-rush-character ${/\d/.test(target.text)?'is-number':''} ${target.id===nextTarget?.id?'letter-rush-next':''}`} key={target.id} style={{animationDuration:`${target.travelMs}ms`,animationDelay:`-${Math.max(0,elapsed-target.spawnAt)}ms`}}>{target.text}</span>)}</div>
  <div className="word-rush-hint"><span>← INCOMING</span><span>TYPE THE GLOWING CHARACTER · WAIT FOR THE NEXT</span><span>EXIT →</span></div>
 </div>
}
function Header(){return <header className="topbar"><Link to="/" className="brand"><img className="brand-mark" src="/assets/cognex-mark.png" alt="Cognex logo"/><span>COGNEX <b>TYPING COMBAT</b></span></Link><span className="live"><i/> LIVE ARENA</span></header>}
function Shell({children}){return <><Header/><main className="wrap">{children}</main><footer>COGNEX CLUB × OPEN SOURCE CLUB <span>FOCUS. STRIKE. TYPE.</span></footer></>}
function Home(){return <Shell><section className="hero home-hero"><img className="hero-art" src="/assets/Samurai.png" alt="" aria-hidden="true"/><div className="hero-copy"><div className="eyebrow">◆ THE KEYBOARD DOJO ◆</div><h1>READY.<br/><em>SET. TYPE.</em></h1><p>A live typing arena where speed meets precision. Enter the combat, prove your focus, and climb the leaderboard.</p><div className="actions"><Link className="btn primary" to="/host">HOST A COMBAT ↗</Link><Link className="btn secondary" to="/play">JOIN AS PLAYER →</Link></div><div className="stats"><div><strong>100</strong><small>PLAYER CAPACITY</small></div><div><strong>04</strong><small>COMBAT ROUNDS</small></div><div><strong>01</strong><small>ULTIMATE CHAMPION</small></div></div></div></section><section className="cards"><article><span>01 / TEAM RELAY</span><h3>Squad Relay</h3><p>Race as a team. Each teammate types a passage leg, hands off the baton, and shares the team's time-based finish score.</p></article><article><span>02 / CODE</span><h3>Code Rush</h3><p>Type a shared C program with speed and accuracy under a strict timer.</p></article><article><span>03 / REFLEX</span><h3>Letter Rush</h3><p>Type a continuous stream of letters and numbers in order as they race across the arena.</p></article></section></Shell>}
function Leaderboard({players,final=false,showPodium=false}){return <div className="table-scroll"><table><thead><tr><th>#</th><th>FIGHTER</th><th>CLUB</th><th>GROUP</th><th>R1</th><th>R2</th><th>R3</th><th>R4</th><th>TOTAL</th></tr></thead><tbody>{players.map((p,i)=><tr key={p.id} className={final&&p.finishOrder?'finished-row':''}><td className="rank">{String(i+1).padStart(2,'0')}</td><td><span className="fighter-avatar" aria-hidden="true">{p.avatar||'🥷'}</span><b>{p.gameName}</b>{showPodium&&i<2&&<span className={`podium-tag ${i===0?'champion':'runner-up'}`}>{i===0?'CHAMPION':'RUNNER-UP'}</span>}<small>{p.name}{p.connected===false?' · offline':''}</small></td><td>{p.club==='Cognex'?'COGNEX':'OSC'}</td><td>{p.group?`G${p.group}`:'—'}</td>{[1,2,3,4].map(n=><td key={n}>{p.scores?.[n]??'—'}</td>)}<td className="total">{p.total||0}</td></tr>)}</tbody></table>{!players.length&&<p className="empty">Players will appear here.</p>}</div>}
function RaceBoard({players}){const finalists=players.filter(p=>p.qualified).sort((a,b)=>(a.finishOrder||999)-(b.finishOrder||999)||b.finalProgress-a.finalProgress);return <div className="race-board">{finalists.map((p,i)=><div className={`race-row ${p.finishOrder?'race-finished':''}`} key={p.id}><div className="race-name"><b>{p.finishOrder?`🏁 ${p.finishOrder}.`:String(i+1).padStart(2,'0')}</b><span>{p.gameName}</span></div><div className="track"><div className="runner" style={{width:`${p.finalProgress||0}%`}}><span>⚔</span></div><i className="finish-line"/></div><strong>{p.finishOrder?`FINISHED #${p.finishOrder}`:`${p.finalProgress||0}%`}</strong></div>)}{!finalists.length&&<p className="empty">The top 10 will appear here after Round 4 starts.</p>}</div>}
function TeamRelayBoard({relay,players,playerId,groupId}){
 const teams=(relay||[]).filter(team=>groupId===undefined||team.groupId===groupId);
 return <div className="team-relay-board">{teams.map(team=>{
  const activeLeg=team.legs[team.currentLeg],finished=team.finishedAt!==null,timedOut=team.timedOut===true;
  return <article className={`team-relay-card ${!finished&&!timedOut?'team-relay-card-active':''}`} key={team.groupId}>
   <div className="relay-team-heading"><div><span className="eyebrow">SQUAD {String(team.groupId).padStart(2,'0')}</span><strong>{finished?`FINISHED · ${team.score} PTS`:timedOut?'TIME EXPIRED · 0 PTS':activeLeg?`LEG ${team.currentLeg+1} / ${team.legs.length}`:'READY'}</strong></div>{finished&&<span className="relay-finish-time">{(team.elapsedMs/1000).toFixed(2)}s</span>}</div>
   <div className="relay-lanes">{team.legs.map((leg,index)=>{
    const player=players.find(member=>member.id===leg.playerId),legFinished=leg.completedAt!==null,isActive=!finished&&!timedOut&&index===team.currentLeg;
    const progress=legFinished?100:Math.round((leg.progress||0)*100);
    const state=legFinished?'COMPLETE · 100%':isActive?`RUNNING · ${progress}%`:timedOut&&index===team.currentLeg?'TIME EXPIRED':timedOut?'NOT REACHED':'ON DECK';
    return <div className={`relay-lane ${isActive?'relay-lane-active':''} ${legFinished?'relay-lane-complete':''}`} key={leg.playerId}>
     <div className="relay-lane-info"><span className="relay-checkpoint">{index+1}</span><b>{player?.gameName||'Player'}{player?.id===playerId?' · YOU':''}</b><small>{state}</small></div>
     <div className="relay-lane-track"><i style={{width:`${progress}%`}}/></div>
    </div>
   })}</div>
  </article>
 })}</div>
}
function Host(){
 const [room,setRoom]=React.useState(null),[code,setCode]=React.useState(''),[requests,setRequests]=React.useState([]),[groupSize,setGroupSize]=React.useState(3),[error,setError]=React.useState(''),[sessionStatus,setSessionStatus]=React.useState('checking');
 const countdownLabel=useStartCountdown(room?.game);
 React.useEffect(()=>{let disposed=false;let reconnecting=false;const restore=()=>{if(disposed||reconnecting)return;let saved;try{saved=localStorage.getItem('cognixHost')}catch{setError('Host session storage is unavailable in this browser.');setSessionStatus('unavailable');return}if(!saved){setSessionStatus('new');return}let session;try{session=JSON.parse(saved)}catch{localStorage.removeItem('cognixHost');setError('Saved host session was invalid. Create a new room to continue.');setSessionStatus('new');return}if(!session?.code||!session?.token){localStorage.removeItem('cognixHost');setError('Saved host session was incomplete. Create a new room to continue.');setSessionStatus('new');return}reconnecting=true;setSessionStatus('restoring');socket.emit('host:reconnect',{code:session.code,hostToken:session.token},res=>{reconnecting=false;if(disposed)return;if(res.ok){setCode(session.code);setRoom(res.room);setRequests(res.room.requests||[]);setError('');setSessionStatus('active')}else{setRoom(null);setCode('');setError('This host session could not be restored. The server may have restarted; its in-memory room may no longer exist.');setSessionStatus('unavailable')}})};const update=r=>{setRoom(r);setRequests(r.requests||[]);setSessionStatus('active')};const err=e=>setError(e.message);const disconnected=()=>{if(!disposed&&localStorage.getItem('cognixHost'))setSessionStatus('restoring')};const scoreUpdate=x=>setRoom(r=>r?{...r,players:r.players.map(p=>p.id===x.playerId?{...p,scores:{...p.scores,3:x.score},total:x.total,stats:{...p.stats,3:x.stats}}:p)}:r);const raceProgress=x=>setRoom(r=>r?{...r,players:r.players.map(p=>p.id===x.playerId?{...p,finalProgress:x.progress,finishOrder:x.finishOrder??p.finishOrder}:p)}:r);socket.on('host:room-update',update);socket.on('host:error',err);socket.on('disconnect',disconnected);socket.on('connect',restore);socket.on('player:score-update',scoreUpdate);socket.on('final:progress',raceProgress);if(socket.connected)restore();return()=>{disposed=true;socket.off('host:room-update',update);socket.off('host:error',err);socket.off('disconnect',disconnected);socket.off('connect',restore);socket.off('player:score-update',scoreUpdate);socket.off('final:progress',raceProgress)}},[]);
 React.useEffect(()=>{const progress=event=>setRoom(current=>applyRelayProgress(current,event));socket.on('relay:progress',progress);return()=>socket.off('relay:progress',progress)},[]);
 const create=()=>{setError('');socket.emit('host:create',{hostName:'Cognex Host'},res=>{if(res.ok){setCode(res.code);setRoom(res.room);setRequests(res.room.requests||[]);try{localStorage.setItem('cognixHost',JSON.stringify({code:res.code,token:res.hostToken}));setSessionStatus('active')}catch{setError('Room created, but this browser could not save the host session. Keep this page open or you may not be able to recover the room.');setSessionStatus('active')}}else setError(res.error)})};
 const deleteRoom=()=>{if(!window.confirm('End and delete this arena? All players will be disconnected and this room cannot be restored.'))return;setError('');socket.emit('host:delete-room',{code},res=>{if(!res.ok){setError(res.error||'The arena could not be deleted.');return}try{localStorage.removeItem('cognixHost')}catch{setError('Arena closed, but this browser could not clear the saved host token.')}setCode('');setRoom(null);setRequests([]);setSessionStatus('new')})};
 const decide=(id,approved)=>socket.emit('host:decision',{code,playerId:id,approved});
 const players=(room?.players||[]).filter(p=>p.approved).sort((a,b)=>b.total-a.total);
 const start=r=>{setError('');socket.emit('host:start-round',{code,round:r})};
 const copy=()=>navigator.clipboard?.writeText(`${location.origin}/play?code=${encodeURIComponent(code)}`);
 return <Shell><div className="page-head"><div><div className="eyebrow">HOST CONTROL / 01</div><h1>COMMAND <em>CENTER</em></h1><p>Private host console. Return here from this browser to resume your live arena.</p></div><Link to="/play" className="textlink">PLAYER PORTAL ↗</Link></div>
 {sessionStatus==='checking'||sessionStatus==='restoring'?<section className="panel waiting"><div className="spinner"/><h2>Restoring host session</h2><p>Reconnecting to your saved arena. Keep this page open for a moment.</p></section>:sessionStatus==='unavailable'?<section className="panel create-panel"><div className="big-icon">刃</div><h2>Host session unavailable</h2><p>{error||'The saved room could not be restored.'}</p><button className="btn primary" onClick={()=>{localStorage.removeItem('cognixHost');setCode('');setRoom(null);setRequests([]);setError('');setSessionStatus('new')}}>＋ CREATE A NEW ARENA</button></section>:!code?<section className="panel create-panel"><div className="big-icon">刃</div><h2>Open a new arena</h2><p>Create a private combat room and share its code with your players. This browser will save host access so you can return later.</p>{error&&<div className="notice">{error}</div>}<button className="btn primary" onClick={create}>＋ CREATE COMBAT ROOM</button></section>:<>
 <div className="room-banner"><div><small>ROOM CODE</small><strong>{code}</strong></div><button className="btn secondary" onClick={copy}>COPY PLAYER LINK</button><div className="room-status"><i/> {room?.status||'LOBBY'}</div><button className="btn danger" onClick={deleteRoom}>END / DELETE ARENA</button></div>{error&&<div className="notice">{error}</div>}
 <section className="panel"><div className="section-title"><div><div className="eyebrow">ENTRY GATE</div><h2>Join requests <span className="count">{requests.length}</span></h2></div><span className="muted">Host approval required</span></div>{requests.length===0?<p className="empty">No pending requests. Share the player link and room code.</p>:requests.map(r=><div className="request" key={r.id}><span className="request-avatar" aria-hidden="true">{r.avatar||'🥷'}</span><div><b>{r.name}</b><small>{r.gameName} · {r.club}</small></div><button className="icon-btn accept" onClick={()=>decide(r.id,true)}>✓</button><button className="icon-btn reject" onClick={()=>decide(r.id,false)}>×</button></div>)}</section>
 <section className="panel"><div className="section-title"><div><div className="eyebrow">SQUAD FORMATION</div><h2>Randomize teams</h2></div><span className="muted">{players.length} approved / 100 max</span></div><div className="inline-controls"><label>Players per group<select value={groupSize} onChange={e=>setGroupSize(+e.target.value)} disabled={room?.round>0||room?.status==='playing'}>{[2,3,4,5,6,7,8].map(n=><option key={n}>{n}</option>)}</select></label><button className="btn primary" disabled={room?.round>0||room?.status==='playing'} onClick={()=>socket.emit('host:groups',{code,groupSize})}>✣ CREATE GROUPS</button></div>{(room?.groups||[]).length>0&&<div className="group-list">{room.groups.map(g=><div className="group-chip" key={g.id}><b>GROUP {g.id}</b><span>{g.playerIds.map(id=>room.players.find(p=>p.id===id)?.gameName).filter(Boolean).join(' · ')}</span></div>)}</div>}</section>
 {room?.round===1&&room?.game?.relay&&<section className="panel"><div className="section-title"><div><div className="eyebrow">ROUND 01 / LIVE RELAY</div><h2>Team baton race</h2></div><span className="muted">First leg to final leg · scores follow finish time</span></div><TeamRelayBoard relay={room.game.relay} players={players}/></section>}
 <section className="panel"><div className="section-title"><div><div className="eyebrow">ROUND CONTROL</div><h2>Launch combat</h2></div><span className="muted">{room?.status==='playing'?`Round ${room.round} is live — wait for its timer to finish.`:room?.status==='round-finished'?`Round ${room.round} finished. Start the next round when ready.`:'Rounds must be played in order.'}</span></div><div className="round-grid">{[{n:1,t:'Squad Relay',s:`Sentence relay · ${room?.settings?.teamSeconds||180} sec`},{n:2,t:'Code Rush',s:'C program · 60 sec'},{n:3,t:'Letter Rush',s:'Moving letters + numbers · 30 sec'},{n:4,t:'Final Duel',s:'Top 10 · 60 sec'}].map(r=>{const ready=r.n===room?.round+1&&room?.status!=='playing'&&(r.n!==1||room?.groups?.length);const state=r.n<room?.round?'COMPLETED':r.n===room?.round?(room?.status==='playing'?'IN PROGRESS':'COMPLETE'):ready?'READY':'LOCKED';return <button disabled={!ready} className={`round-card ${room?.round===r.n?'selected':''} ${ready?'round-ready':''}`} key={r.n} onClick={()=>start(r.n)}><span>ROUND 0{r.n} / {state}</span><h3>{r.t}</h3><small>{r.s}</small><b>{state==='READY'?'LAUNCH ROUND ↗':state==='COMPLETED'?'✓ COMPLETED':state}</b></button>})}</div><p className="tiny-note">All relay teams begin together. The baton passes after each teammate finishes their leg; each member receives their team's time-based placement score. Round 4 qualifies the top 10 from Rounds 1–3.</p></section>
 {room?.round===4&&<section className="panel"><div className="section-title"><div><div className="eyebrow">FINAL ROUND / LIVE TRACK</div><h2>Finalists race to the finish</h2></div><span className="pill">LIVE FINISH ORDER</span></div><RaceBoard players={players}/></section>}
 <section className="panel"><div className="section-title"><div><div className="eyebrow">LIVE RANKINGS</div><h2>Leaderboard</h2></div><span className="muted">{players.length} fighters</span></div><Leaderboard players={players} showPodium={room?.round===4&&room?.status==='round-finished'}/></section>
 </>}{countdownLabel&&<StartCountdown game={room?.game} label={countdownLabel}/>}</Shell>
}
function Player(){
 const roomCodeFromLink=new URLSearchParams(window.location.search).get('code')||'';
 const [form,setForm]=React.useState({name:'',gameName:'',avatar:PLAYER_AVATARS[0],club:'Cognex',code:roomCodeFromLink}),[joined,setJoined]=React.useState(false),[approved,setApproved]=React.useState(false),[playerId,setPlayerId]=React.useState(''),[error,setError]=React.useState(''),[room,setRoom]=React.useState(null),[game,setGame]=React.useState(null),[input,setInput]=React.useState(''),[letterDraft,setLetterDraft]=React.useState(''),[left,setLeft]=React.useState(0),[rushNow,setRushNow]=React.useState(Date.now()),[rushHitIds,setRushHitIds]=React.useState(()=>new Set()),[submitted,setSubmitted]=React.useState(false),[roomClosed,setRoomClosed]=React.useState(false),[restoring,setRestoring]=React.useState(true);
 React.useEffect(()=>{
  const approval=x=>setApproved(x.approved);
  const rejected=()=>{setError(clearPlayerSession()?'The host did not approve this request.':'The host rejected the request, but this browser could not clear its saved player session.');setJoined(false)};
  const update=r=>{setRoom(r);if(r.game?.round===1)setGame(current=>current?.round===1?{...current,relay:r.game.relay}:current)};
  const relayProgress=event=>{setRoom(current=>applyRelayProgress(current,event));setGame(current=>current?.round===1?applyRelayProgress(current,event):current)};
  const scoreUpdate=x=>setRoom(r=>r?{...r,players:r.players.map(p=>p.id===x.playerId?{...p,scores:{...p.scores,3:x.score},total:x.total,stats:{...p.stats,3:x.stats}}:p)}:r);
  const letterHit=x=>{if(x?.letterId)setRushHitIds(current=>new Set(current).add(x.letterId))};
  const closed=()=>{setRoomClosed(true);setGame(null);setApproved(false);if(!clearPlayerSession())setError('The arena closed, but this browser could not clear its saved player session.')};
  const countdown=x=>{const serverOffset=Date.now()-(x.serverNow||Date.now());setGame({...x,active:true,serverOffset});setInput('');setLetterDraft('');setRushHitIds(new Set());setLeft(x.duration);setRushNow(Date.now()-serverOffset);setSubmitted(false)};
  const end=()=>setGame(g=>g?{...g,active:false}:g);
  socket.on('player:approval',approval);socket.on('player:rejected',rejected);socket.on('room:update',update);socket.on('relay:progress',relayProgress);socket.on('player:score-update',scoreUpdate);socket.on('letterrush:hit',letterHit);socket.on('room:closed',closed);socket.on('game:countdown',countdown);socket.on('game:ended',end);
  return()=>{socket.off('player:approval',approval);socket.off('player:rejected',rejected);socket.off('room:update',update);socket.off('relay:progress',relayProgress);socket.off('player:score-update',scoreUpdate);socket.off('letterrush:hit',letterHit);socket.off('room:closed',closed);socket.off('game:countdown',countdown);socket.off('game:ended',end)};
 },[]);
 React.useEffect(()=>{
  let disposed=false,reconnecting=false;
  const restore=()=>{
   if(disposed||reconnecting)return;
   let saved;
   try{saved=localStorage.getItem(PLAYER_SESSION_KEY)}catch{setError('Player session storage is unavailable in this browser.');setRestoring(false);return}
   if(!saved){setRestoring(false);return}
   let session;
   try{session=JSON.parse(saved)}catch{setError(clearPlayerSession()?'Saved player session was invalid. Join the arena again.':'Saved player session was invalid and could not be cleared.');setRestoring(false);return}
   if(!session?.code||!session?.playerToken){setError(clearPlayerSession()?'Saved player session was incomplete. Join the arena again.':'Saved player session was incomplete and could not be cleared.');setRestoring(false);return}
   if(roomCodeFromLink&&roomCodeFromLink!==session.code){setRestoring(false);return}
   setForm({name:session.name||'',gameName:session.gameName||'',avatar:session.avatar||PLAYER_AVATARS[0],club:session.club||'Cognex',code:session.code});
   reconnecting=true;
   socket.emit('player:reconnect',{code:session.code,playerToken:session.playerToken},res=>{
    reconnecting=false;
    if(disposed)return;
    if(!res.ok){setError(clearPlayerSession()?res.error:`${res.error} This browser could not clear the expired player session.`);setJoined(false);setApproved(false);setRestoring(false);return}
    const serverOffset=Date.now()-res.serverNow;
    setPlayerId(res.playerId);setJoined(true);setApproved(res.approved);setRoom(res.room);setGame(res.room.game?{...res.room.game,serverOffset}:null);
    const serverTime=Date.now()-serverOffset;
    const remaining=res.room.game?.endsAt?Math.max(0,Math.ceil((res.room.game.endsAt-Math.max(serverTime,res.room.game.startsAt))/1000)):0;
    setLeft(remaining);setInput(res.player.draft||'');setRushHitIds(new Set(res.player.hitLetterIds||[]));setSubmitted(res.player.submitted);setRushNow(serverTime);setRestoring(false);
   });
  };
  socket.on('connect',restore);
  restore();
  return()=>{disposed=true;socket.off('connect',restore)};
 },[]);
 const countdownLabel=useStartCountdown(game);
 const typingField=React.useRef(null);
 React.useEffect(()=>{if(!game?.active)return;const blockClipboard=e=>e.preventDefault();for(const event of ['copy','cut','paste','drop'])window.addEventListener(event,blockClipboard,true);return()=>{for(const event of ['copy','cut','paste','drop'])window.removeEventListener(event,blockClipboard,true)}},[game?.active]);
 React.useEffect(()=>{if(!game?.active)return;const tick=()=>{const now=Date.now()-(game.serverOffset||0);const remaining=Math.max(0,Math.ceil((game.endsAt-Math.max(now,game.startsAt))/1000));setLeft(remaining);if(game.kind==='letters')setRushNow(now);if(game.kind==='final'&&!submitted&&now>=game.startsAt){socket.emit('player:final-progress',{code:form.code,text:input})}};tick();const id=setInterval(tick,game.kind==='letters'?80:400);return()=>clearInterval(id)},[game?.active,game?.kind,game?.endsAt,game?.startsAt,game?.serverOffset,input,form.code,submitted]);
 const join=()=>{setError('');socket.emit('player:join',form,res=>{if(res.ok){const session={code:res.roomCode,playerToken:res.playerToken,name:form.name,gameName:form.gameName,avatar:form.avatar,club:form.club};setPlayerId(res.playerId);setJoined(true);setForm(f=>({...f,code:res.roomCode}));try{localStorage.setItem(PLAYER_SESSION_KEY,JSON.stringify(session))}catch{setError('You joined the arena, but this browser could not save your player session. A refresh may require you to rejoin.')}}else setError(res.error)})};
 const currentPlayer=room?.players?.find(p=>p.id===playerId);
 const myRelay=game?.kind==='team'?game.relay?.find(team=>team.groupId===currentPlayer?.group):null;
 const myRelayLeg=myRelay?.legs.find(leg=>leg.playerId===playerId);
 const myRelayTurn=!!game?.active&&myRelay?.finishedAt===null&&myRelay?.legs[myRelay.currentLeg]?.playerId===playerId;
 const myRelayTimedOutTurn=myRelay?.timedOut===true&&myRelay?.legs[myRelay.currentLeg]?.playerId===playerId;
 const target=game?.kind==='team'?(myRelayLeg?.text||game.text||TEAM_TEXT):game?.text||(game?.kind==='code'?CODE_TEXT:game?.kind==='final'?FINAL_TEXT:TEAM_TEXT);
 React.useEffect(()=>{if(currentPlayer?.approved)setApproved(true)},[currentPlayer?.approved]);
 React.useEffect(()=>{if(myRelayTurn&&!['3','2','1'].includes(countdownLabel))typingField.current?.focus()},[myRelayTurn,countdownLabel]);
 const submit=(typedText=input)=>{if(!game||!game.active||submitted||game.kind==='team')return;socket.emit('player:submit-typing',{code:form.code,round:game.round,text:typedText});setSubmitted(true)};
 const updateTyping=value=>{if(!game?.active||submitted||game.kind==='team'&&!myRelayTurn||['3','2','1'].includes(countdownLabel)||value.length>target.length||!isAllowedTypingEdit(input,value,game.kind==='code'))return;setInput(value);socket.emit('player:typing-progress',{code:form.code,round:game.round,text:value});if(value.length===target.length&&game.kind!=='team')submit(value)};
 const changeTyping=e=>updateTyping(e.target.value);
 const handleTypingKeyDown=e=>{if(e.key!=='Tab'||game?.kind!=='code'||!game.active||submitted||['3','2','1'].includes(countdownLabel))return;e.preventDefault();const textarea=e.currentTarget;if(textarea.selectionStart!==textarea.selectionEnd)return;const cursor=textarea.selectionStart,next=input.slice(0,cursor)+'    '+input.slice(cursor);if(next.length>target.length||!isAllowedTypingEdit(input,next))return;updateTyping(next);window.requestAnimationFrame(()=>textarea.setSelectionRange(cursor+4,cursor+4))};
 React.useEffect(()=>{if(left<=1&&game?.active&&!submitted&&!['letters','team'].includes(game.kind)){submit(input)}},[left,game?.active,game?.kind,submitted]);
 const typeRushCharacters=e=>{const character=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(-1);if(character&&game?.active&&!['3','2','1'].includes(countdownLabel))socket.emit('player:submit-letter',{code:form.code,round:3,character});setLetterDraft('')};
 React.useEffect(()=>{
  if(!game?.active)return;
  const handleKeyDown=e=>{
   if(e.ctrlKey||e.metaKey||e.altKey)return;
   const active=document.activeElement;
   if(active instanceof HTMLElement&&(active.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(active.tagName)))return;
   if(['3','2','1'].includes(countdownLabel)||submitted)return;
   if(game.kind==='letters'){
    if(/^[a-z0-9]$/i.test(e.key)){e.preventDefault();socket.emit('player:submit-letter',{code:form.code,round:3,character:e.key.toUpperCase()})}
    return;
   }
   if(game.kind==='team'&&!myRelayTurn)return;
   if(e.key==='Backspace'){e.preventDefault();const next=input.slice(0,-1);setInput(next);socket.emit('player:typing-progress',{code:form.code,round:game.round,text:next});return}
   if(e.key.length===1){e.preventDefault();if(input.length>=target.length)return;const next=input+e.key;setInput(next);socket.emit('player:typing-progress',{code:form.code,round:game.round,text:next});if(next.length===target.length)submit(next)}
  };
  window.addEventListener('keydown',handleKeyDown);
  return()=>window.removeEventListener('keydown',handleKeyDown);
 },[game?.active,game?.kind,game?.round,game?.startsAt,submitted,form.code,input,target.length,countdownLabel,myRelayTurn]);
 const rushStats=currentPlayer?.stats?.[3]||{};
 const rushLevel=Math.min(5,1+Math.floor(Math.min(game?.duration||0,Math.max(0,rushNow-(game?.startsAt||rushNow))/1000)/6));
 const elapsed=Math.max(1,(Date.now()-(game?.serverOffset||0)-(game?.kind==='team'?(myRelayLeg?.startedAt||game?.startsAt):(game?.startsAt||Date.now())))/1000);
 const liveStats=typingStats(input,target,elapsed);
 const roundNames={1:'Squad Relay',2:'Code Rush',3:'Letter Rush',4:'Final Duel'};
 if(restoring&&!joined)return <Shell><section className="panel waiting"><div className="spinner"/><h2>Restoring player session</h2><p>Reconnecting to your arena. Keep this page open for a moment.</p></section></Shell>;
 if(!joined)return <Shell><div className="page-head"><div><div className="eyebrow">PLAYER PORTAL / 02</div><h1>ENTER THE <em>ARENA</em></h1><p>Register your fighter identity and request access to the live combat.</p></div></div><section className="panel join-panel"><div className="eyebrow">CHALLENGER REGISTRATION</div><h2>Who enters the dojo?</h2><label>Full name<input placeholder="Your real name" value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label><label>Game name / nickname<input placeholder="Your arena identity" value={form.gameName} onChange={e=>setForm({...form,gameName:e.target.value})}/></label><fieldset className="avatar-picker"><legend>CHOOSE YOUR FIGHTER AVATAR</legend><div className="avatar-grid">{PLAYER_AVATARS.map((avatar,index)=><button type="button" key={`${avatar}-${index}`} className={`avatar-choice ${form.avatar===avatar?'selected':''}`} onClick={()=>setForm({...form,avatar})} aria-label={`Choose avatar ${avatar}`} aria-pressed={form.avatar===avatar}>{avatar}</button>)}</div><span className="avatar-selection">SELECTED <b>{form.avatar}</b></span></fieldset><label>Club<select value={form.club} onChange={e=>setForm({...form,club:e.target.value})}><option>Cognex</option><option>Open Source Club (OSC)</option></select></label><label>Combat code<input placeholder="6-digit room code" maxLength="6" value={form.code} onChange={e=>setForm({...form,code:e.target.value.replace(/\D/g,'')})}/></label>{error&&<div className="notice">{error}</div>}<button className="btn primary full" onClick={join}>REQUEST ENTRY →</button><p className="tiny-note">Keep this page open while the host approves your request.</p></section></Shell>;
 if(roomClosed)return <Shell><section className="panel waiting"><div className="eyebrow">ARENA CLOSED</div><h2>The host ended this combat</h2><p>This room has been deleted. You can return to the player portal to join another arena.</p><Link className="btn primary" to="/play" onClick={()=>{setRoomClosed(false);setJoined(false);setForm(f=>({...f,code:''}));setRoom(null)}}>JOIN ANOTHER ARENA</Link></section></Shell>;
 return <Shell><div className="page-head"><div><div className="eyebrow"><span className="player-avatar">{form.avatar}</span> FIGHTER / {form.gameName.toUpperCase()}</div><h1>YOUR <em>COMBAT</em></h1><p>{approved?room?.game?.active?`Round ${room.round} is live. Join in before the timer ends.`:'You are in. Stay ready for the host to launch a round.':'Entry request sent. Waiting for host approval.'}</p></div><div className={`pill ${approved?'good':''}`}>{approved?'✓ APPROVED':'◷ WAITING FOR HOST'}</div></div>
 {!approved?<section className="panel waiting"><div className="spinner"/><h2>Awaiting approval</h2><p>Room <b>{form.code}</b> · Your request is with the host.</p><div className="approval-status">REQUEST STATUS <strong>WAITING FOR HOST</strong></div></section>:<>{error&&<div className="notice">{error}</div>}<section className="player-score"><div><small>YOUR TOTAL SCORE</small><strong>{currentPlayer?.total||0}</strong></div><div><small>YOUR GROUP</small><strong>{currentPlayer?.group?`G${currentPlayer.group}`:'—'}</strong></div><div><small>ROUND</small><strong>{room?.round||'—'}</strong></div></section>
 <section className="panel player-rounds"><div className="section-title"><div><div className="eyebrow">YOUR PROGRESS</div><h2>Round scores</h2></div><span className="pill good">✓ APPROVED · IN LEADERBOARD</span></div><div className="player-round-grid">{[{n:1,title:'Squad Relay'},{n:2,title:'Code Rush'},{n:3,title:'Letter Rush'},{n:4,title:'Final Duel'}].map(r=>{const hasScore=Object.hasOwn(currentPlayer?.scores||{},String(r.n));const stats=currentPlayer?.stats?.[r.n];const status=hasScore?'SCORE RECORDED':r.n===room?.round&&room?.game?.active?'LIVE NOW':r.n===1&&stats?.submitted?'WAITING FOR TEAM':r.n<room?.round?'COMPLETE':'UPCOMING';return <article className={`player-round ${hasScore?'scored':''}`} key={r.n}><small>ROUND 0{r.n}</small><h3>{r.title}</h3><strong>{hasScore?currentPlayer.scores[r.n]:'—'}</strong><span>{status}</span>{stats&&<small className="round-stats">{r.n===3?`${stats.hits||0} hits · ${stats.misses||0} missed · ${stats.wrong||0} wrong`: `${stats.wpm||0} WPM · ${stats.accuracy||0}% ACCURACY`}</small>}</article>})}</div></section>
 {game&&<section className="panel game-panel"><div className="section-title"><div><div className="eyebrow">ROUND 0{game.round} / {game.active?'LIVE':'ENDED'}</div><h2>{roundNames[game.round]}</h2></div><div className="timer">{left}s</div></div>
 {game.kind==='team'?<>
  <p className="muted">A team relay: only the active runner can type. Finish your sentence leg to pass the baton automatically. Your team’s finish time sets the points awarded to every teammate.</p>
  <TeamRelayBoard relay={game.relay} players={room?.players||[]} playerId={playerId} groupId={currentPlayer?.group}/>
  <TypingPrompt text={target} value={input} className="relay-typing-prompt"/>
  <label>{myRelayTurn?'YOUR RELAY LEG · BATON ACTIVE':myRelayLeg?.completedAt?'YOUR RELAY LEG · COMPLETE':myRelayTimedOutTurn?'YOUR RELAY LEG · TIME EXPIRED':myRelay?.timedOut?'YOUR RELAY LEG · NOT REACHED':'YOUR RELAY LEG · ON DECK'}<textarea className="relay-typing-input" rows="1" ref={typingField} disabled={!myRelayTurn} value={input} onChange={changeTyping} maxLength={target.length} placeholder={myRelayTurn?'Type the sentence leg to pass the baton...':'Your leg will unlock when the previous teammate finishes.'} autoFocus={myRelayTurn} spellCheck="false"/></label>
  <div className="typing-meta"><span>Leg: {Math.min((myRelay?.currentLeg||0)+1,myRelay?.legs.length||1)}/{myRelay?.legs.length||1}</span><span>Characters: {input.length}/{target.length}</span><span>{liveStats.wpm} WPM</span><span>{liveStats.accuracy}% accuracy</span><span>{liveStats.errors} errors</span></div>
  <div className="notice">{myRelayTurn?'Baton active — type your leg accurately to unlock your teammate.':myRelayLeg?.completedAt?'Your relay leg is complete. Cheer on your team!':myRelayTimedOutTurn?'The relay timer expired before you completed your leg.':myRelay?.timedOut?'The relay timer expired before your team reached your leg.':'Your teammate is running. Get ready for your leg.'}</div>
 </>:game.kind==='letters'?<><p className="muted">Type the glowing character in order. If one passes the exit, it is marked missed and the next character becomes active. Missed and incorrect characters cost points.</p><LetterRush game={game} now={rushNow} hitIds={rushHitIds}/><label className="rush-entry-label">TYPE THE GLOWING CHARACTER<input className="word-rush-input" type="text" inputMode="text" value={letterDraft} onChange={typeRushCharacters} maxLength="1" autoComplete="off" autoCapitalize="characters" spellCheck="false" placeholder="One character at a time..." aria-label="Type the glowing letter or number" autoFocus disabled={!game.active}/></label><div className="letter-score"><span>POINTS <b>{currentPlayer?.scores?.[3]||0}</b></span><span>HITS <b>{rushStats.hits||0}</b></span><span>MISSED <b>{rushStats.misses||0}</b></span><span>WRONG <b>{rushStats.wrong||0}</b></span><span>COMBO <b>x{rushStats.streak||0}</b></span><span>LEVEL <b>{rushLevel}</b></span></div>{!game.active&&<div className="notice">Round finished — your final Letter Rush score is recorded.</div>}</>:<><TypingPrompt text={target} value={input}/><label>TYPE THE TEXT BELOW<textarea disabled={!game.active||submitted} value={input} onChange={changeTyping} onKeyDown={handleTypingKeyDown} maxLength={target.length} placeholder="Begin typing here..." autoFocus spellCheck="false"/></label><div className="typing-meta"><span>Characters: {input.length}/{target.length}</span><span>{liveStats.wpm} WPM</span><span>{liveStats.accuracy}% accuracy</span><span>{liveStats.errors} errors</span></div>{game.active&&!submitted?<button className="btn primary" onClick={()=>submit()}>SUBMIT RUN ↗</button>:<div className="notice">{submitted?'Run submitted. Waiting for the round to finish.':'Round finished.'}</div>}</>}
 </section>}
 <section className="panel"><div className="section-title"><div><div className="eyebrow">LIVE ARENA</div><h2>Leaderboard</h2></div></div><Leaderboard players={(room?.players||[]).filter(p=>p.approved).sort((a,b)=>b.total-a.total)} showPodium={room?.round===4&&room?.status==='round-finished'}/></section></>}
 {countdownLabel&&<StartCountdown game={game} label={countdownLabel}/>}
 </Shell>
}
function App(){return <BrowserRouter><Routes><Route path="/" element={<Home/>}/><Route path="/host" element={<Host/>}/><Route path="/play" element={<Player/>}/><Route path="*" element={<Navigate to="/"/>}/></Routes></BrowserRouter>}
createRoot(document.getElementById('root')).render(<App/>);
