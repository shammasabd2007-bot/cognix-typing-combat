import express from "express";
import http from "node:http";
import cors from "cors";
import dotenv from "dotenv";
import { Server } from "socket.io";
import { randomInt, randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";

dotenv.config();
const app=express();
const production=process.env.NODE_ENV==="production";
const allowedOrigins=(process.env.CLIENT_ORIGIN||"").split(",").map(origin=>origin.trim()).filter(Boolean);
if(production&&(!allowedOrigins.length||allowedOrigins.includes("*")))throw new Error("Set CLIENT_ORIGIN to the exact frontend origin(s) before running in production.");
const corsOrigin=allowedOrigins.length?allowedOrigins:true;
app.use(cors({origin:corsOrigin}));
app.get("/",(_req,res)=>res.json({ok:true,name:"Cognex Typing Combat API",message:"The game is hosted separately. Open the Vercel frontend to play.",health:"/api/health",frontend:allowedOrigins.find(origin=>origin.startsWith("https://")&&!origin.includes("pending.invalid"))||null}));
app.get("/api/health",(_req,res)=>res.json({ok:true,name:"Cognex Typing Combat"}));
const server=http.createServer(app);
const io=new Server(server,{cors:{origin:corsOrigin},allowRequest:(req,callback)=>callback(null,!production||(typeof req.headers.origin==="string"&&allowedOrigins.includes(req.headers.origin))),pingInterval:20000,pingTimeout:25000});

const rooms=new Map();
const PASSAGES={
 team:"Stay sharp. Type fast. Pass it on. Win big. Focus up. Finish well. Trust your team. Win now.",
 final:"Extraordinary perseverance transforms difficult challenges into memorable achievements. Precision, concentration, consistency, and calm decision making separate a good attempt from a great performance. Every deliberate keystroke demonstrates discipline, resilience, and the ability to maintain accuracy under pressure.",
 code:`#include <stdio.h>\n\nint main(void) {\n    int number;\n    printf("Enter a number: ");\n    scanf("%d", &number);\n\n    if (number % 2 == 0) {\n        printf("Even number\\n");\n    } else {\n        printf("Odd number\\n");\n    }\n    return 0;\n}`
};
const RELAY_BONUS_WORDS="Stay focused, type carefully, and help your squad finish strong.";
const PLAYER_AVATARS=["⚔️","🛡️","🗡️","🏹","🥷","🧙","🧛","🧟","🦸‍♂️","🦹‍♀️","🧝‍♂️","👾","👽","🤖","💀","☠️","👻","🔥","⚡","💥","💣","🧨","🎯","🏆","🎮","🕹️","🚀","🛸","🪄","🔮","🪓","🪖"];
const ARENA_WORLD={w:1800,h:1800};
const ARENA_VIEW_RADIUS=230;
const ARENA_SNAPSHOT_INTERVAL_MS=125;
const ARENA_BOT_COUNT=20;
const ARENA_EMOJIS=["🦊","🐼","🐸","🐯","🐨","🐙","🦄","🐲","🐵","🐻","🐧","🦉","🐺","🐹","🦁","🐰","🐝","🦋","🐢","🐬","🦖","🐳","🦝","🐱","🐶","🐮","🐤","🦈","🦩","🦔","🦜","🐴","🐊","🦦"];
const ARENA_NAMES=["PixelPilot","NovaType","KeyNinja","MintFox","RapidByte","CloudDash","EchoKeys","LunaTap","WordWizard","TinyComet","NeonOtter","QuickQuill","MellowPanda","TurboTurtle","DashKit","SyntaxCat","MoonMouse","ByteBard","VelvetBee","CometKid","RogueKoala","FrostByte","KiteRunner","JellyType"];
const ARENA_WORDS="amber orbit pixel velvet comet ripple prism lantern meadow swift breeze puzzle rhythm galaxy copper forest silver rocket marble feather candle pocket thunder whisper planet window jungle button magnet shadow sparkle sunrise signal wonder crystal canyon maple river focus motion gentle violet mirror pebble blossom starlight compass bubble lemon cactus echo rapid typing challenge smooth drift keyboard lightning speed tap turbo".split(" ");
const ARENA_MAX_WORD_LENGTH=Math.max(...ARENA_WORDS.map(word=>word.length));
const randomFrom=items=>items[randomInt(items.length)];
const nextArenaWord=previous=>randomFrom(ARENA_WORDS.filter(word=>word!==previous));
const roundKey=r=>String(r);
function newCode(){let c;do{c=String(randomInt(100000,1000000))}while(rooms.has(c));return c}
function approvedPlayers(room){return [...room.players.values()].filter(p=>p.approved)}
function rankPlayers(room){return approvedPlayers(room).sort((a,b)=>b.total-a.total || a.joinedAt-b.joinedAt)}
function serialize(room,includeRequests=false,playerId=null){
 const players=[...room.players.values()].filter(p=>includeRequests||p.approved).map(p=>({id:p.id,name:p.name,gameName:p.gameName,avatar:p.avatar,club:p.club,approved:p.approved,group:p.group,scores:p.scores,total:p.total,connected:p.connected,stats:p.stats,qualified:p.qualified,finalProgress:p.finalProgress,finishOrder:p.finishOrder}));
 const state={code:room.code,status:room.status,round:room.round,settings:room.settings,players,groups:room.groups,game:room.game?{active:room.game.active,kind:room.game.kind,round:room.game.round,duration:room.game.duration,startsAt:room.game.startsAt,endsAt:room.game.endsAt,text:room.game.text,targets:room.game.targets,qualifiers:room.game.qualifiers,relay:serializeRelay(room.game),arena:serializeArena(room.game.arena,playerId)}:null,finishers:room.finishers};
 if(includeRequests)state.requests=[...room.players.values()].filter(p=>!p.approved).map(p=>({id:p.id,name:p.name,gameName:p.gameName,avatar:p.avatar,club:p.club}));
 return state;
}
function serializeRelay(game){
 return game?.relay?Object.values(game.relay).map(({preciseStartedAt,...team})=>({...team,legs:team.legs.map(({preciseStartedAt,...leg})=>({...leg}))})):null;
}
function arenaRankings(arena){
 if(arena.rankings)return arena.rankings;
 arena.rankings=arena.entities.map(({id,name,emoji,score,isBot})=>({id,name,emoji,score,isBot})).sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name)).slice(0,5);
 return arena.rankings;
}
function buildArenaSpatialIndex(arena){
 const cells=new Map(),entitiesById=new Map();
 for(const entity of arena.entities){
  entitiesById.set(entity.id,entity);
  if(!entity.connected)continue;
  const key=`${Math.floor(entity.x/ARENA_VIEW_RADIUS)}:${Math.floor(entity.y/ARENA_VIEW_RADIUS)}`;
  const cell=cells.get(key);if(cell)cell.push(entity);else cells.set(key,[entity]);
 }
 return {cells,entitiesById};
}
function nearbyArenaEntities(arena,entity,index=arena.spatialIndex){
 if(!index)return arena.entities;
 const cellX=Math.floor(entity.x/ARENA_VIEW_RADIUS),cellY=Math.floor(entity.y/ARENA_VIEW_RADIUS),nearby=[];
 for(let x=cellX-2;x<=cellX+2;x++)for(let y=cellY-2;y<=cellY+2;y++)nearby.push(...(index.cells.get(`${x}:${y}`)||[]));
 return nearby;
}
function serializeArena(arena,playerId=null,rankings=null,spatialIndex=null){
 if(!arena)return null;
 const own=playerId?(spatialIndex?.entitiesById.get(playerId)||arena.entities.find(entity=>entity.id===playerId)):null;
 let entities=[];
 if(own){
  if(spatialIndex){
   const radiusSquared=ARENA_VIEW_RADIUS**2;
   for(const entity of nearbyArenaEntities(arena,own,spatialIndex))if(entity.id===playerId||(entity.x-own.x)**2+(entity.y-own.y)**2<=radiusSquared)entities.push(entity);
  }else entities=arena.entities.filter(entity=>entity.id===playerId||entity.connected&&((entity.x-own.x)**2+(entity.y-own.y)**2)<=ARENA_VIEW_RADIUS**2);
 }
 return {world:arena.world,entities:entities.map(({id,name,emoji,word,x,y,score,isBot,connected,flashUntil})=>({id,name,emoji,word,x,y,score,isBot,connected,flashUntil})),rankings:rankings||arenaRankings(arena),serverNow:Date.now()};
}
function emitRoom(room){
 io.to(room.code).emit("room:update",serialize(room));
 if(room.hostId)io.to(room.hostId).emit("host:room-update",serialize(room,true));
}
function readyCountdownLabel(game,now=Date.now()){
 if(now<game.startsAt-2000)return "3";
 if(now<game.startsAt-1000)return "2";
 if(now<game.startsAt)return "1";
 if(now<game.startsAt+700)return "GO";
 return null;
}
function sendReadyCountdown(socket,room){
 const game=room.game,label=game?.active?readyCountdownLabel(game):null;
 if(socket&&game?.active)socket.emit("game:ready-countdown",{round:game.round,label});
}
function scheduleReadyCountdown(room){
 const game=room.game;
 const emit=(label,at=Date.now())=>{
  const timer=setTimeout(()=>{
   if(room.game!==game||!game.active)return;
   io.to(room.code).emit("game:ready-countdown",{round:game.round,label});
  },Math.max(0,at-Date.now()));
  game.readyTimers.push(timer);
 };
 emit("3");
 emit("2",game.startsAt-2000);
 emit("1",game.startsAt-1000);
 emit("GO",game.startsAt);
 emit(null,game.startsAt+700);
}
function sendCurrentGame(socket,room){
 const game=room.game;
 if(!socket||!game?.active||Date.now()>=game.endsAt)return;
 socket.emit("game:countdown",{round:game.round,kind:game.kind,duration:game.duration,startsAt:game.startsAt,endsAt:game.endsAt,text:game.text,targets:game.targets,qualifiers:game.qualifiers,relay:serializeRelay(game),arena:serializeArena(game.arena,room.players.get(socket.id)?.id),serverNow:Date.now()});
 sendReadyCountdown(socket,room);
}
function findPlayer(socketId){for(const room of rooms.values()){const p=room.players.get(socketId);if(p)return{room,player:p}}return null}
function getRoom(code){return rooms.get(String(code||"").trim())}
function clamp(n,min,max){return Math.max(min,Math.min(max,n))}
function isAllowedTypingEdit(previous,next,allowIndent=false){
 let prefix=0;
 while(prefix<previous.length&&prefix<next.length&&previous[prefix]===next[prefix])prefix++;
 let suffix=0;
 while(suffix<previous.length-prefix&&suffix<next.length-prefix&&previous[previous.length-1-suffix]===next[next.length-1-suffix])suffix++;
 const removed=previous.length-prefix-suffix,added=next.length-prefix-suffix;
 return removed===1&&added===0||removed===0&&(added===1||allowIndent&&added===4&&next.slice(prefix,prefix+added)==="    ");
}
function gameElapsed(room){return clamp((Date.now()-room.game.startsAt)/1000,1,room.game.duration)}
function splitTeamRelayPassage(text,memberCount){
 const sentences=text.match(/[^.!?]+[.!?]+/g)||[text];
 const legs=[];
 let sentenceIndex=0;
 for(let legIndex=0;legIndex<memberCount;legIndex++){
  const legsLeft=memberCount-legIndex,sentencesLeft=sentences.length-sentenceIndex;
  const sentencesForLeg=legIndex===memberCount-1?sentencesLeft:Math.max(1,Math.round(sentencesLeft/legsLeft));
  const selected=sentences.slice(sentenceIndex,sentenceIndex+sentencesForLeg);
  const legText=selected.join("").trim();
  legs.push(`${legText?`${legText} `:""}${RELAY_BONUS_WORDS}`);
  sentenceIndex+=sentencesForLeg;
 }
 return legs;
}
function createTeamRelay(room,startsAt,preciseStartsAt){
 const relay={};
 for(const group of room.groups){
  const members=group.playerIds.map(id=>room.players.get(id)).filter(player=>player?.approved);
  if(!members.length)continue;
  const segments=splitTeamRelayPassage(PASSAGES.team,members.length);
  relay[group.id]={groupId:group.id,currentLeg:0,startedAt:startsAt,preciseStartedAt:preciseStartsAt,finishedAt:null,elapsedMs:null,score:0,place:null,legs:members.map((player,index)=>({playerId:player.id,text:segments[index],progress:0,startedAt:index===0?startsAt:null,preciseStartedAt:index===0?preciseStartsAt:null,completedAt:null}))};
 }
 return relay;
}
function createArena(room,startsAt){
 const now=performance.now(),entities=[],usedNames=new Set(approvedPlayers(room).map(player=>player.gameName.toLowerCase()));
 const place=(id,name,emoji,isBot)=>{
  const angle=Math.random()*Math.PI*2,distance=isBot?100+Math.random()*650:200+Math.random()*450;
  const x=ARENA_WORLD.w/2+Math.cos(angle)*distance,y=ARENA_WORLD.h/2+Math.sin(angle)*distance;
  entities.push({id,name,emoji,word:nextArenaWord(""),x,y,angle:Math.random()*Math.PI*2,speed:isBot?28+Math.random()*20:34,score:0,isBot,connected:true,turnAt:now+900+Math.random()*2600,nextBotHit:now+2600+Math.random()*5000});
 };
 for(const player of approvedPlayers(room))place(player.id,player.gameName,player.avatar,false);
 for(let index=0;index<ARENA_BOT_COUNT;index++){
  const availableNames=ARENA_NAMES.filter(candidate=>!usedNames.has(candidate.toLowerCase()));
  const name=availableNames.length?randomFrom(availableNames):`Dojo Rival ${index+1}`;
  usedNames.add(name.toLowerCase());place(`arena-bot-${index+1}`,name,randomFrom(ARENA_EMOJIS),true);
 }
 return {world:ARENA_WORLD,entities,preciseStartsAt:now+(startsAt-Date.now()),lastTickAt:now,lastBroadcastAt:now,pendingScoreUpdates:new Map()};
}
function addArenaPlayer(room,player){
 const arena=room.game?.arena;if(!arena||arena.entities.some(entity=>entity.id===player.id))return;
 const now=performance.now(),angle=Math.random()*Math.PI*2,distance=200+Math.random()*450;
 arena.entities.push({id:player.id,name:player.gameName,emoji:player.avatar,word:nextArenaWord(""),x:ARENA_WORLD.w/2+Math.cos(angle)*distance,y:ARENA_WORLD.h/2+Math.sin(angle)*distance,angle:Math.random()*Math.PI*2,speed:34,score:0,isBot:false,connected:true,turnAt:now+1200,nextBotHit:Infinity});
 arena.rankings=null;
 player.arenaInput="";
 player.scores["3"]=0;
 player.stats["3"]={hits:0,streak:0,bestStreak:0,errors:0,chars:0,accuracy:100,wpm:0,submitted:false};
 player.total=Object.values(player.scores).reduce((sum,score)=>sum+score,0);
}
function emitArenaState(room){
 const arena=room.game?.arena;if(!arena)return;
 if(arena.pendingScoreUpdates?.size){
  io.to(room.code).emit("player:scores-update",[...arena.pendingScoreUpdates.values()]);
  arena.pendingScoreUpdates.clear();
 }
 const rankings=arenaRankings(arena),spatialIndex=buildArenaSpatialIndex(arena);arena.spatialIndex=spatialIndex;
 for(const player of approvedPlayers(room))if(player.connected)io.to(player.id).emit("arena:state",serializeArena(arena,player.id,rankings,spatialIndex));
 if(room.hostId)io.to(room.hostId).emit("arena:state",serializeArena(arena,null,rankings,spatialIndex));
}
function emitArenaScore(room,player){
 const updates=room.game?.arena?.pendingScoreUpdates;
 if(updates)updates.set(player.id,{round:3,playerId:player.id,score:player.scores["3"],total:player.total,stats:player.stats["3"]});
}
function updateArena(room){
 const game=room.game,arena=game?.arena;if(!game?.active||!arena)return;
 const now=performance.now();if(now<arena.preciseStartsAt)return;
 const dt=Math.min(50,now-arena.lastTickAt)/1000;arena.lastTickAt=now;
 for(const entity of arena.entities){
  if(!entity.isBot&&!entity.connected)continue;
  if(now>=entity.turnAt){entity.angle+=(Math.random()-.5)*(entity.isBot?1.8:1.25);entity.turnAt=now+(entity.isBot?900+Math.random()*2600:1100+Math.random()*2200);}
  entity.x+=Math.cos(entity.angle)*entity.speed*dt;entity.y+=Math.sin(entity.angle)*entity.speed*dt;
  if(entity.x<50||entity.x>ARENA_WORLD.w-50)entity.angle=Math.PI-entity.angle;
  if(entity.y<50||entity.y>ARENA_WORLD.h-50)entity.angle=-entity.angle;
  entity.x=clamp(entity.x,50,ARENA_WORLD.w-50);entity.y=clamp(entity.y,50,ARENA_WORLD.h-50);
  if(entity.isBot&&now>=entity.nextBotHit){entity.score++;arena.rankings=null;entity.word=nextArenaWord(entity.word);entity.nextBotHit=now+3500+Math.random()*6500;entity.flashUntil=Date.now()+260;}
 }
 if(now-arena.lastBroadcastAt>=ARENA_SNAPSHOT_INTERVAL_MS){arena.lastBroadcastAt=now;emitArenaState(room);}
}
function arenaTargetVisible(player,target){
 const dx=target.x-player.x,dy=target.y-player.y;
 return target.id!==player.id&&target.connected&&dx*dx+dy*dy<=ARENA_VIEW_RADIUS*ARENA_VIEW_RADIUS;
}
function handleArenaKey(socket,room,player,key){
 const game=room.game,arena=game?.arena;if(!game?.active||game.kind!=="arena"||Date.now()<game.startsAt||Date.now()>=game.endsAt)return;
 const fighter=arena.entities.find(entity=>entity.id===player.id&&entity.connected);if(!fighter)return;
 const respond=(feedback,hit=null)=>socket.emit("arena:input-result",{draft:player.arenaInput||"",stats:player.stats["3"],feedback,hit});
 if(key==="Backspace"){
  player.arenaInput=(player.arenaInput||"").slice(0,-1);respond("Backspace");return;
 }
 if(key===" "||key==="Enter"){
  player.arenaInput="";
  const stats=player.stats["3"];
  if(stats)stats.streak=0;
  respond("Attempt cleared. Find a visible rival word.");return;
 }
 const character=String(key||"").toLowerCase();if(!/^[a-z]$/.test(character))return;
 if((player.arenaInput||"").length>=ARENA_MAX_WORD_LENGTH)player.arenaInput="";
 const stats=player.stats["3"]||{hits:0,streak:0,bestStreak:0,errors:0,chars:0,accuracy:100,wpm:0,submitted:false};
 stats.chars++;
 player.arenaInput=(player.arenaInput||"")+character;
 const visible=nearbyArenaEntities(arena,fighter).filter(entity=>arenaTargetVisible(fighter,entity));
 const target=visible.find(entity=>entity.word.toLowerCase()===player.arenaInput);
 const prefix=target||visible.some(entity=>entity.word.toLowerCase().startsWith(player.arenaInput));
 const elapsedMinutes=Math.max((Date.now()-game.startsAt)/60000,1/60);
 stats.accuracy=stats.chars?Math.round(Math.max(0,stats.chars-stats.errors)/stats.chars*100):100;
 stats.wpm=Math.round(stats.chars/5/elapsedMinutes);
 if(target){
  const award=10+Math.min(stats.streak+1,10)*2;
  stats.hits++;stats.streak++;stats.bestStreak=Math.max(stats.bestStreak,stats.streak);
  player.arenaInput="";target.word=nextArenaWord(target.word);target.flashUntil=Date.now()+260;
  submitIndividual(room,player,3,(player.scores["3"]||0)+award,stats);
  const entity=arena.entities.find(candidate=>candidate.id===player.id);if(entity){entity.score=player.scores["3"];arena.rankings=null;}
  const hit={attackerId:player.id,targetId:target.id,targetName:target.name,award,streak:stats.streak};
  socket.emit("arena:input-result",{draft:"",stats,feedback:`Clean hit · +${award} points`,hit});
  emitArenaScore(room,player);return;
 }
 if(!prefix){stats.errors++;stats.streak=0;stats.accuracy=Math.round(Math.max(0,stats.chars-stats.errors)/stats.chars*100);if(player.arenaInput.length>=ARENA_MAX_WORD_LENGTH)player.arenaInput="";}
 player.stats["3"]=stats;
 respond(prefix?"Matching a nearby rival…":player.arenaInput?"No matching word yet. Backspace to correct or press Space to clear.":"Miss! Find another visible rival word.");
}
function computeStats(text,target,elapsedSeconds){
 const typed=String(text??"").slice(0,Math.max(target.length,1));
 let correctChars=0;
 for(let i=0;i<typed.length;i++)if(typed[i]===target[i])correctChars++;
 const minutes=Math.max(elapsedSeconds,1)/60;
 const rawWpm=Math.round(typed.length/5/minutes);
 const wpm=Math.round(correctChars/5/minutes);
 const accuracy=typed.length?Math.round(correctChars/typed.length*100):0;
 const errors=typed.length-correctChars;
 const score=Math.round(clamp(wpm,0,200)*(0.7+0.3*accuracy/100));
 return {wpm,rawWpm,accuracy,correctChars,typedChars:typed.length,errors,score};
}
function submitIndividual(room,p,round,score,stats){
 const key=roundKey(round);
 const roundScore=round===4?Math.round(score/2):round===1?Number(score.toFixed(9)):Math.round(score);
 p.scores[key]=Math.max(0,roundScore);
 p.stats[key]=stats||p.stats[key]||null;
 p.total=Number(Object.values(p.scores).reduce((a,b)=>a+b,0).toFixed(9));
}
function scoreTeamRelay(room){
 const teams=Object.values(room.game?.relay||{}).filter(team=>team.finishedAt!==null).sort((a,b)=>a.elapsedMs-b.elapsedMs||a.groupId-b.groupId);
 if(!teams.length)return;
 const fastestTime=teams[0].elapsedMs;
 teams.forEach((team,index)=>{
  team.place=index>0&&team.elapsedMs===teams[index-1].elapsedMs?teams[index-1].place:index+1;
  team.score=Math.max(1,Number((100*fastestTime/team.elapsedMs).toFixed(9)));
  for(const leg of team.legs){
   const player=room.players.get(leg.playerId);
   if(!player)continue;
   const stats=player.stats["1"]||{};
   player.scores["1"]=team.score;
   player.stats["1"]={...stats,teamScore:team.score,teamPlace:team.place,teamElapsedMs:team.elapsedMs,teamSize:team.legs.length,submitted:true};
   player.total=Number(Object.values(player.scores).reduce((sum,score)=>sum+score,0).toFixed(9));
  }
 });
}
function normalizeCodeRushScores(room){
 const players=approvedPlayers(room).filter(player=>player.stats?.["2"]);
 const highestScore=Math.max(0,...players.map(player=>player.stats["2"].score||0));
 for(const player of players){
  const performanceScore=player.stats["2"].score||0;
  player.scores["2"]=highestScore?Math.round(performanceScore*100/highestScore):0;
  player.stats["2"]={...player.stats["2"],performanceScore,submitted:true};
  player.total=Number(Object.values(player.scores).reduce((sum,score)=>sum+score,0).toFixed(9));
 }
}
function completeTeamRelayLeg(room,player,team,leg,now,preciseNow){
 const stats=computeStats(leg.text,leg.text,Math.max(1,(now-leg.startedAt)/1000));
 leg.progress=1;
 leg.completedAt=now;
 player.roundSubmissions["1"]={score:stats.score,stats};
 player.submittedRounds.add("1");
 player.stats["1"]={...stats,relayLeg:team.currentLeg+1,relayLegs:team.legs.length,submitted:true};
 if(team.currentLeg===team.legs.length-1){
  team.finishedAt=now;
  team.elapsedMs=preciseNow-team.preciseStartedAt;
  scoreTeamRelay(room);
 }else{
  team.currentLeg++;
  team.legs[team.currentLeg].startedAt=now;
  team.legs[team.currentLeg].preciseStartedAt=preciseNow;
 }
 emitRoom(room);
 if(Object.values(room.game.relay).every(relay=>relay.finishedAt!==null))endGame(room);
}
function finalizeUnfinishedTeamRelay(room){
 for(const team of Object.values(room.game?.relay||{})){
  if(team.finishedAt!==null)continue;
  team.timedOut=true;
  const totalCharacters=team.legs.reduce((sum,leg)=>sum+leg.text.length,0);
  let correctCharacters=0;
  for(const [index,leg] of team.legs.entries()){
   if(leg.completedAt!==null){correctCharacters+=leg.text.length;continue;}
   if(index!==team.currentLeg)continue;
   const player=room.players.get(leg.playerId),draft=player?.typingDrafts?.["1"]||"";
   for(let charIndex=0;charIndex<Math.min(draft.length,leg.text.length);charIndex++)if(draft[charIndex]===leg.text[charIndex])correctCharacters++;
  }
  team.score=totalCharacters?Number((100*correctCharacters/totalCharacters).toFixed(9)):0;
  for(const leg of team.legs){
   const player=room.players.get(leg.playerId);
   if(!player)continue;
   const stats=player.stats["1"]||(leg.playerId===team.legs[team.currentLeg]?.playerId
    ?computeStats(player.typingDrafts?.["1"]||"",leg.text,Math.max(1,(Date.now()-(leg.startedAt||room.game.startsAt))/1000))
    :{});
   player.stats["1"]={...stats,relayLeg:team.currentLeg+1,relayLegs:team.legs.length,teamScore:team.score,teamProgressPercent:team.score,teamPlace:null,submitted:leg.completedAt!==null};
   player.scores["1"]=team.score;
   player.total=Number(Object.values(player.scores).reduce((sum,score)=>sum+score,0).toFixed(9));
  }
 }
}
function finalizeArenaScores(room){
 const arena=room.game?.arena;
 if(!arena)return;
 const fighters=approvedPlayers(room).map(player=>({player,entity:arena.entities.find(entity=>entity.id===player.id)}));
 const highestScore=Math.max(0,...fighters.map(({entity})=>entity?.score||0));
 for(const {player,entity} of fighters){
  const rawScore=entity?.score||0;
  player.scores["3"]=highestScore?Math.round(rawScore*100/highestScore):0;
  player.stats["3"]={...(player.stats["3"]||{}),combatScore:rawScore,submitted:true};
  player.submittedRounds.add("3");
  player.total=Number(Object.values(player.scores).reduce((sum,score)=>sum+score,0).toFixed(9));
 }
}
function endGame(room){
 if(!room.game?.active)return;
 for(const timer of room.game.readyTimers||[])clearTimeout(timer);
 if(room.game.arenaTimer){clearInterval(room.game.arenaTimer);room.game.arenaTimer=null;}
 const round=room.game.round,key=roundKey(round);
 if(room.game.kind==="team"){
   finalizeUnfinishedTeamRelay(room);
 }else if(room.game.kind==="arena"){
   finalizeArenaScores(room);
 }else{
   for(const p of approvedPlayers(room)){
     if(round===4&&!p.qualified)continue;
     p.submittedRounds=p.submittedRounds||new Set();
     if(p.submittedRounds.has(key))continue;
     const text=p.typingDrafts?.[key]||"";
     const stats=computeStats(text,room.game.text,gameElapsed(room));
     p.submittedRounds.add(key);
     if(round===1){
       p.roundSubmissions["1"]={score:stats.score,stats};
       p.stats["1"]={...stats,submitted:true};
     }else{
       submitIndividual(room,p,round,stats.score,stats);
       if(round===4){
         p.finalProgress=Math.min(100,Math.floor(text.length/room.game.text.length*100));
         if(text.length>=room.game.text.length&&!room.finishers.includes(p.id)){room.finishers.push(p.id);p.finishOrder=room.finishers.length;p.finalProgress=100;}
         io.to(room.code).emit("final:progress",{playerId:p.id,progress:p.finalProgress,finishOrder:p.finishOrder,gameName:p.gameName,stats});
       }
     }
   }
   if(round===2)normalizeCodeRushScores(room);
 }
 room.game.active=false;

 room.status="round-finished";
 emitRoom(room);
 io.to(room.code).emit("game:ended",{round:room.round});
}
function startGame(room,round){
 const approved=approvedPlayers(room);
 if(!approved.length)return {ok:false,error:"Approve at least one player first."};
 let kind,duration,text=null,targets=null;
 if(round===1){
   kind="team";duration=room.settings.teamSeconds;text=PASSAGES.team;
   for(const p of approved){p.roundSubmissions["1"]=null;delete p.scores["1"];delete p.stats["1"];p.total=Object.values(p.scores).reduce((a,b)=>a+b,0);}
 }
 else if(round===2){kind="code";duration=room.settings.codeSeconds;text=PASSAGES.code;}
 else if(round===3){kind="arena";duration=room.settings.arenaSeconds;}
 else {kind="final";duration=room.settings.finalSeconds;text=PASSAGES.final;}
 const startsAt=Date.now()+3000;
 room.round=round;room.status="playing";room.finishers=[];
 room.game={active:true,kind,round,duration,text,targets,startsAt,endsAt:startsAt+duration*1000,qualifiers:round===4?approved.filter(p=>p.qualified).map(p=>p.id):[],arena:null,arenaTimer:null};
 if(round===1){
   const preciseStartsAt=performance.now()+(startsAt-Date.now());
   room.game.relay=createTeamRelay(room,startsAt,preciseStartsAt);
 }
 room.game.readyTimers=[];
 for(const p of approved){
   p.roundSubmissions=p.roundSubmissions||{};
   p.submittedRounds=p.submittedRounds||new Set();
   p.submittedRounds.delete(roundKey(round));
   p.typingDrafts=p.typingDrafts||{};
   p.typingDrafts[roundKey(round)]="";
   if(round===4 && !p.qualified)continue;
   p.finalProgress=round===4?0:p.finalProgress;
   p.finishOrder=null;
   if(round===3){p.arenaInput="";p.scores["3"]=0;p.stats["3"]={hits:0,streak:0,bestStreak:0,errors:0,chars:0,accuracy:100,wpm:0,submitted:false};p.total=Object.values(p.scores).reduce((a,b)=>a+b,0);}
 }
 if(round===3){room.game.arena=createArena(room,startsAt);room.game.arenaTimer=setInterval(()=>updateArena(room),50);}
 emitRoom(room);
   io.to(room.code).emit("game:countdown",{round,kind,duration,startsAt,endsAt:room.game.endsAt,text,targets,qualifiers:room.game.qualifiers,relay:serializeRelay(room.game),arena:serializeArena(room.game.arena),serverNow:Date.now()});
 if(round===3)emitArenaState(room);
 scheduleReadyCountdown(room);
 room.timer=setTimeout(()=>{const current=getRoom(room.code);if(current?.game?.round===round)endGame(current)},Math.max(0,room.game.endsAt-Date.now()));
 return {ok:true};
}
io.on("connection",socket=>{
 socket.on("host:create",({hostName}={},ack=()=>{})=>{
   const code=newCode(),room={code,hostId:socket.id,hostToken:randomUUID(),hostName:String(hostName||"Cognex Host").slice(0,60),status:"lobby",round:0,players:new Map(),groups:[],game:null,finishers:[],settings:{maxPlayers:100,teamSeconds:180,codeSeconds:60,arenaSeconds:180,finalSeconds:60,groupSize:3}};
   rooms.set(code,room);socket.join(code);ack({ok:true,code,hostToken:room.hostToken,room:serialize(room,true)});emitRoom(room);
 });
 socket.on("host:reconnect",({code,hostToken}={},ack=()=>{})=>{
   const room=getRoom(code);if(!room||room.hostToken!==hostToken)return ack({ok:false,error:"Host session not found. Create a new room."});
   room.hostId=socket.id;socket.join(room.code);ack({ok:true,room:serialize(room,true)});sendReadyCountdown(socket,room);emitRoom(room);
 });
 socket.on("host:delete-room",({code}={},ack=()=>{})=>{
   const room=getRoom(code);if(!room)return ack({ok:false,error:"Arena not found; it may already have been deleted."});
   if(room.hostId!==socket.id)return ack({ok:false,error:"Only the current host can delete this arena."});
   if(room.timer)clearTimeout(room.timer);
   if(room.game?.arenaTimer)clearInterval(room.game.arenaTimer);
   for(const timer of room.game?.readyTimers||[])clearTimeout(timer);
   io.to(room.code).emit("room:closed");
   for(const player of room.players.values())io.sockets.sockets.get(player.id)?.leave(room.code);
   socket.leave(room.code);
   rooms.delete(room.code);
   ack({ok:true});
 });
 socket.on("player:join",({code,name,gameName,club,avatar}={},ack=()=>{})=>{
   const room=getRoom(code);if(!room)return ack({ok:false,error:"Room code not found."});
   if(room.round===4&&room.status==="round-finished")return ack({ok:false,error:"This competition has finished and is no longer accepting players."});
   if(room.players.size>=room.settings.maxPlayers)return ack({ok:false,error:"Room is full."});
   name=String(name||"").trim().slice(0,50);gameName=String(gameName||"").trim().slice(0,30);
   if(!name||!gameName||!["Cognex","Open Source Club (OSC)"].includes(club)||!PLAYER_AVATARS.includes(avatar))return ack({ok:false,error:"Enter your name, game name, choose an avatar, and select your club."});
   if([...room.players.values()].some(p=>p.gameName.toLowerCase()===gameName.toLowerCase()))return ack({ok:false,error:"That game name is already in use."});
   const p={id:socket.id,playerToken:randomUUID(),name,gameName,avatar,club,approved:false,group:null,scores:{},total:0,stats:{},connected:true,joinedAt:Date.now(),roundSubmissions:{},qualified:false,finalProgress:0,finishOrder:null};
   room.players.set(socket.id,p);socket.join(room.code);ack({ok:true,roomCode:room.code,playerId:p.id,playerToken:p.playerToken});
   io.to(room.hostId).emit("player:request",{id:p.id,name:p.name,gameName:p.gameName,avatar:p.avatar,club:p.club});emitRoom(room);
 });
 socket.on("player:reconnect",({code,playerToken}={},ack=()=>{})=>{
   const room=getRoom(code);
   const entry=room&&[...room.players.entries()].find(([,p])=>p.playerToken===playerToken);
   if(!room||!entry)return ack({ok:false,error:"Player session not found. Rejoin using the room link and code."});
   const [previousId,p]=entry;
   if(previousId!==socket.id){
     room.players.delete(previousId);
     p.id=socket.id;
     room.players.set(socket.id,p);
     for(const group of room.groups)group.playerIds=group.playerIds.map(id=>id===previousId?socket.id:id);
     room.finishers=room.finishers.map(id=>id===previousId?socket.id:id);
     if(room.game?.qualifiers)room.game.qualifiers=room.game.qualifiers.map(id=>id===previousId?socket.id:id);
     for(const team of Object.values(room.game?.relay||{})){
       for(const leg of team.legs)if(leg.playerId===previousId)leg.playerId=socket.id;
     }
     for(const entity of room.game?.arena?.entities||[])if(entity.id===previousId)entity.id=socket.id;
     io.sockets.sockets.get(previousId)?.disconnect(true);
   }
   p.connected=true;
   const arenaEntity=room.game?.arena?.entities.find(entity=>entity.id===p.id);if(arenaEntity)arenaEntity.connected=true;
   socket.join(room.code);
   const game=room.game,key=game?roundKey(game.round):null;
   ack({ok:true,roomCode:room.code,playerId:p.id,approved:p.approved,room:serialize(room,false,p.id),serverNow:Date.now(),player:{draft:key?(p.typingDrafts?.[key]||""):"",arenaInput:p.arenaInput||"",submitted:!!(key&&p.submittedRounds?.has(key))}});
   sendReadyCountdown(socket,room);
   emitRoom(room);
 });
 socket.on("host:decision",({code,playerId,approved}={})=>{
   const room=getRoom(code);if(!room||room.hostId!==socket.id)return;
   const p=room.players.get(playerId);if(!p)return;
   if(approved&&room.game?.active&&room.game.round===1&&Date.now()<room.game.endsAt)return socket.emit("host:error",{message:"Wait for the Round 1 relay to finish before approving late players. They can join the next round."});
   if(approved){
     if(room.game?.active&&Date.now()>=room.game.endsAt)endGame(room);
     p.approved=true;
     if(room.round>0){
       const groupId=Math.max(0,...room.groups.map(group=>group.id))+1;
       p.group=groupId;
       room.groups.push({id:groupId,playerIds:[p.id]});
       p.qualified=true;
       if(room.game?.active){
         const key=roundKey(room.game.round);
         p.roundSubmissions[key]=null;
         p.submittedRounds=new Set();
         p.typingDrafts={[key]:""};
       if(room.game.kind==="arena")addArenaPlayer(room,p);
         if(room.game.round===4){
           p.finalProgress=0;
           p.finishOrder=null;
           room.game.qualifiers.push(p.id);
         }
       }
     }
   }else{io.to(playerId).emit("player:rejected");room.players.delete(playerId);}
   io.to(playerId).emit("player:approval",{approved:!!approved});emitRoom(room);
   if(approved)sendCurrentGame(io.sockets.sockets.get(p.id),room);
 });
 socket.on("host:settings",({code,settings}={})=>{
   const room=getRoom(code);if(!room||room.hostId!==socket.id)return;
   for(const key of ["teamSeconds","codeSeconds","finalSeconds"]){const n=Number(settings?.[key]);if(Number.isInteger(n)&&n>=15&&n<=180)room.settings[key]=n;}
   const arenaSeconds=Number(settings?.arenaSeconds);if(Number.isInteger(arenaSeconds)&&arenaSeconds>=60&&arenaSeconds<=600)room.settings.arenaSeconds=arenaSeconds;
   const size=Number(settings?.groupSize);if(Number.isInteger(size)&&size>=2&&size<=8)room.settings.groupSize=size;
   emitRoom(room);
 });
 socket.on("host:groups",({code,groupSize}={})=>{
   const room=getRoom(code);if(!room||room.hostId!==socket.id)return;
   if(room.status==="playing")return socket.emit("host:error",{message:"Finish the current round before changing groups."});
   if(room.round>0)return socket.emit("host:error",{message:"Groups cannot be changed after Round 1 has started."});
   const players=approvedPlayers(room);if(players.length<2)return socket.emit("host:error",{message:"Approve at least two players before creating groups."});
   const size=clamp(Number(groupSize)||room.settings.groupSize,2,8);
   for(let i=players.length-1;i>0;i--){const j=randomInt(i+1);[players[i],players[j]]=[players[j],players[i]];}
   const groupCount=Math.ceil(players.length/size),baseSize=Math.floor(players.length/groupCount),extraPlayers=players.length%groupCount;
   room.groups=[];let playerIndex=0;
   for(let index=0;index<groupCount;index++){
     const memberCount=baseSize+(index<extraPlayers?1:0),members=players.slice(playerIndex,playerIndex+memberCount);
     members.forEach(player=>{player.group=index+1});
     room.groups.push({id:index+1,playerIds:members.map(player=>player.id)});
     playerIndex+=memberCount;
   }
   room.settings.groupSize=size;room.status="grouped";emitRoom(room);
 });
 socket.on("host:start-round",({code,round}={})=>{
   const room=getRoom(code);if(!room||room.hostId!==socket.id)return;
   if(room.game?.active)return socket.emit("host:error",{message:"A round is already running."});
   const r=Number(round);if(![1,2,3,4].includes(r))return;
   if(r!==room.round+1)return socket.emit("host:error",{message:`Rounds must be played in order. The next round is Round ${room.round+1}.`});
   if(room.round>0&&room.status!=="round-finished")return socket.emit("host:error",{message:"The current round must finish before the next round can start."});
   const players=rankPlayers(room);
   if(r===1&&!room.groups.length)return socket.emit("host:error",{message:"Create groups before starting Round 1."});
   if(r===4){
     const top=players.slice(0,10);if(!top.length)return socket.emit("host:error",{message:"No approved players."});
     const ids=new Set(top.map(p=>p.id));for(const p of players)p.qualified=ids.has(p.id);
   }else for(const p of players)p.qualified=true;
   const result=startGame(room,r);if(!result.ok)socket.emit("host:error",{message:result.error});
 });
 socket.on("player:submit-typing",({code,round,text}={})=>{
   const room=getRoom(code),p=room?.players.get(socket.id);if(!room||!p||!p.approved||!room.game?.active)return;
   const r=room.game.round;if(Number(round)!==r||!["team","code","final"].includes(room.game.kind))return;
   if(r===1)return;
   if(r===4&&!p.qualified)return;
   if(Date.now()<room.game.startsAt)return;
   const typed=String(text??""),draft=p.typingDrafts?.[roundKey(r)]||"";
   if(typed!==draft)return;
   p.submittedRounds=p.submittedRounds||new Set();
   if(p.submittedRounds.has(roundKey(r)))return;
   p.submittedRounds.add(roundKey(r));
   const stats=computeStats(draft,room.game.text,gameElapsed(room));
   const score=stats.score;
   submitIndividual(room,p,r,score,stats);
   if(r===2)normalizeCodeRushScores(room);
   if(r===4){
     p.finalProgress=Math.min(100,Math.floor(draft.length/room.game.text.length*100));
     if(draft.length>=room.game.text.length&&!room.finishers.includes(p.id)){room.finishers.push(p.id);p.finishOrder=room.finishers.length;p.finalProgress=100;}
     io.to(room.code).emit("final:progress",{playerId:p.id,progress:p.finalProgress,finishOrder:p.finishOrder,gameName:p.gameName,stats});
   }
   emitRoom(room);
 });
 socket.on("player:typing-progress",({code,round,text}={})=>{
   const room=getRoom(code),p=room?.players.get(socket.id),game=room?.game;
   if(!room||!p||!p.approved||!game?.active||!["team","code","final"].includes(game.kind)||Number(round)!==game.round)return;
   if(game.round===4&&!p.qualified)return;
   if(Date.now()<game.startsAt)return;
   if(Date.now()>=game.endsAt){endGame(room);return}
   p.typingDrafts=p.typingDrafts||{};
   const previous=p.typingDrafts[roundKey(game.round)]||"",next=String(text??"");
   if(game.round===1){
     const team=game.relay?.[p.group];
     if(!team||team.finishedAt!==null)return;
     const leg=team.legs[team.currentLeg];
     if(!leg||leg.playerId!==p.id||Date.now()<leg.startedAt)return;
     if(next.length>leg.text.length||!isAllowedTypingEdit(previous,next))return;
     p.typingDrafts["1"]=next;
     const previousProgress=leg.progress;
     leg.progress=next.length/leg.text.length;
     if(Math.floor(leg.progress*10)>Math.floor(previousProgress*10)||next===leg.text){
       io.to(room.code).emit("relay:progress",{groupId:team.groupId,playerId:p.id,legIndex:team.currentLeg,progress:leg.progress});
     }
     if(next===leg.text)completeTeamRelayLeg(room,p,team,leg,Date.now(),performance.now());
     return;
   }
   if(next.length>game.text.length||!isAllowedTypingEdit(previous,next,game.kind==="code"))return;
   p.typingDrafts[roundKey(game.round)]=next;
 });
 socket.on("player:final-progress",({code,text}={})=>{
   const room=getRoom(code),p=room?.players.get(socket.id);if(!room||!p||!p.approved||room.round!==4||!room.game?.active||!p.qualified)return;
   if(Date.now()<room.game.startsAt)return;
   const typed=String(text??"");
   if(typed!==(p.typingDrafts?.["4"]||""))return;
   p.finalProgress=Math.min(99,Math.floor(typed.length/room.game.text.length*100));
   const stats=computeStats(typed,room.game.text,gameElapsed(room));
   io.to(room.code).emit("final:progress",{playerId:p.id,progress:p.finalProgress,gameName:p.gameName,stats});
 });
 socket.on("player:arena-key",({code,round,key}={})=>{
   const room=getRoom(code),player=room?.players.get(socket.id);
   if(!room||!player?.approved||Number(round)!==3)return;
   handleArenaKey(socket,room,player,key);
 });
 socket.on("disconnect",()=>{
   const found=findPlayer(socket.id);if(found){found.player.connected=false;const entity=found.room.game?.arena?.entities.find(item=>item.id===socket.id);if(entity)entity.connected=false;emitRoom(found.room);emitArenaState(found.room)}
   for(const room of rooms.values())if(room.hostId===socket.id)io.to(room.code).emit("host:disconnected");
 });
});
const port=Number(process.env.PORT)||7001;
server.listen(port,"0.0.0.0",()=>console.log(`Cognex Typing Combat listening on ${port}`));
