import express from "express";
import http from "node:http";
import cors from "cors";
import dotenv from "dotenv";
import { Server } from "socket.io";
import { randomInt, randomUUID } from "node:crypto";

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
const PLAYER_AVATARS=["⚔️","🛡️","🗡️","🏹","🥷","🧙","🧛","🧟","🦸‍♂️","🦹‍♀️","🧝‍♂️","👾","👽","🤖","💀","☠️","👻","🔥","⚡","💥","💣","🧨","🎯","🏆","🎮","🕹️","🚀","🛸","🪄","🔮","🪓","🪖"];
const LETTER_RUSH_CHARACTERS="ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const roundKey=r=>String(r);
function newCode(){let c;do{c=String(randomInt(100000,1000000))}while(rooms.has(c));return c}
function approvedPlayers(room){return [...room.players.values()].filter(p=>p.approved)}
function rankPlayers(room){return approvedPlayers(room).sort((a,b)=>b.total-a.total || a.joinedAt-b.joinedAt)}
function serialize(room,includeRequests=false){
 const players=[...room.players.values()].filter(p=>includeRequests||p.approved).map(p=>({id:p.id,name:p.name,gameName:p.gameName,avatar:p.avatar,club:p.club,approved:p.approved,group:p.group,scores:p.scores,total:p.total,connected:p.connected,stats:p.stats,qualified:p.qualified,finalProgress:p.finalProgress,finishOrder:p.finishOrder}));
 const state={code:room.code,status:room.status,round:room.round,settings:room.settings,players,groups:room.groups,game:room.game?{active:room.game.active,kind:room.game.kind,round:room.game.round,duration:room.game.duration,startsAt:room.game.startsAt,endsAt:room.game.endsAt,text:room.game.text,targets:room.game.targets,qualifiers:room.game.qualifiers,relay:serializeRelay(room.game)}:null,finishers:room.finishers};
 if(includeRequests)state.requests=[...room.players.values()].filter(p=>!p.approved).map(p=>({id:p.id,name:p.name,gameName:p.gameName,avatar:p.avatar,club:p.club}));
 return state;
}
function serializeRelay(game){
 return game?.relay?Object.values(game.relay).map(team=>({...team,legs:team.legs.map(leg=>({...leg}))})):null;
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
 socket.emit("game:countdown",{round:game.round,kind:game.kind,duration:game.duration,startsAt:game.startsAt,endsAt:game.endsAt,text:game.text,targets:game.targets,qualifiers:game.qualifiers,relay:serializeRelay(game),serverNow:Date.now()});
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
  legs.push(legText);
  sentenceIndex+=sentencesForLeg;
 }
 return legs;
}
function createTeamRelay(room,startsAt){
 const relay={};
 for(const group of room.groups){
  const members=group.playerIds.map(id=>room.players.get(id)).filter(player=>player?.approved);
  if(!members.length)continue;
  const segments=splitTeamRelayPassage(PASSAGES.team,members.length);
  relay[group.id]={groupId:group.id,currentLeg:0,startedAt:startsAt,finishedAt:null,elapsedMs:null,score:0,place:null,legs:members.map((player,index)=>({playerId:player.id,text:segments[index],progress:0,startedAt:index===0?startsAt:null,completedAt:null}))};
 }
 return relay;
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
function makeLetterRushTargets(duration){
 const durationMs=duration*1000,targets=[];
 let spawnAt=0,index=0;
 while(spawnAt<durationMs){
   const pace=spawnAt/durationMs;
   const travelMs=Math.round(10000-pace*4000);
   targets.push({id:`letter-${index}`,text:LETTER_RUSH_CHARACTERS[randomInt(LETTER_RUSH_CHARACTERS.length)],spawnAt,travelMs});
   spawnAt+=Math.round(1800-pace*450);
   index++;
 }
 return targets;
}
function letterRushStats(p){
 const stats=p.stats["3"]||{hits:0,misses:0,wrong:0,streak:0,bestStreak:0};
 return {...stats};
}
function advanceLetterRushPlayer(p,targets){
 p.letterRushNextIndex??=0;
 while(p.letterRushNextIndex<targets.length){
  const target=targets[p.letterRushNextIndex];
  if(!p.hitLetterIds?.has(target.id)&&!p.missedLetterIds?.has(target.id))break;
  p.letterRushNextIndex++;
 }
}
function publishLetterRushScore(room,p,scoreDelta,stats=letterRushStats(p),broadcast=true){
 const score=Math.max(0,(p.scores["3"]||0)+scoreDelta);
 submitIndividual(room,p,3,score,stats);
 if(broadcast)io.to(room.code).emit("player:score-update",{playerId:p.id,score:p.scores["3"],total:p.total,stats});
}
function expireLetterRushTargets(room,now=Date.now()){
 const game=room.game,missedByPlayer=new Map();
 const players=approvedPlayers(room);
 for(let index=0;index<game.targets.length;index++){
   const target=game.targets[index];
   const expiry=game.startsAt+target.spawnAt+target.travelMs;
   if(expiry>now||expiry>=game.endsAt||game.expiredTargets.has(target.id))continue;
   game.expiredTargets.add(target.id);
   for(const p of players){
     p.missedLetterIds=p.missedLetterIds||new Set();
     p.hitLetterIds=p.hitLetterIds||new Set();
     p.letterRushNextIndex??=0;
     if(index<p.letterRushNextIndex||p.hitLetterIds.has(target.id)||p.missedLetterIds.has(target.id))continue;
     p.missedLetterIds.add(target.id);
     const misses=missedByPlayer.get(p.id)||{player:p,count:0};
     misses.count++;
     missedByPlayer.set(p.id,misses);
   }
 }
 for(const {player,count} of missedByPlayer.values()){
   const stats=letterRushStats(player);
   stats.misses+=count;
   stats.streak=0;
   publishLetterRushScore(room,player,-3*count,stats,false);
 }
 for(const p of players)advanceLetterRushPlayer(p,game.targets);
 if(missedByPlayer.size)emitRoom(room);
}
function scheduleLetterRushExpiry(room){
 if(!room.game?.active||room.game.kind!=="letters")return;
 if(room.letterTimer){clearTimeout(room.letterTimer);room.letterTimer=null;}
 const next=room.game.targets
   .filter(target=>!room.game.expiredTargets.has(target.id))
   .map(target=>room.game.startsAt+target.spawnAt+target.travelMs)
   .filter(expiry=>expiry>Date.now()&&expiry<room.game.endsAt)
   .sort((a,b)=>a-b)[0];
 if(!next)return;
 room.letterTimer=setTimeout(()=>{
   room.letterTimer=null;
   if(!room.game?.active||room.game.kind!=="letters")return;
   expireLetterRushTargets(room);
   scheduleLetterRushExpiry(room);
 },Math.max(0,next-Date.now()));
}
function submitIndividual(room,p,round,score,stats){
 const key=roundKey(round);
 p.scores[key]=Math.max(0,Math.round(score));
 p.stats[key]=stats||p.stats[key]||null;
 p.total=Object.values(p.scores).reduce((a,b)=>a+b,0);
}
function scoreTeamRelay(room){
 const teams=Object.values(room.game?.relay||{}).filter(team=>team.finishedAt!==null).sort((a,b)=>a.elapsedMs-b.elapsedMs||a.groupId-b.groupId);
 if(!teams.length)return;
 const fastestTime=teams[0].elapsedMs;
 teams.forEach((team,index)=>{
  team.place=index>0&&team.elapsedMs===teams[index-1].elapsedMs?teams[index-1].place:index+1;
  team.score=Math.max(1,Math.round(50*fastestTime/team.elapsedMs));
  for(const leg of team.legs){
   const player=room.players.get(leg.playerId);
   if(!player)continue;
   const stats=player.stats["1"]||{};
   player.scores["1"]=team.score;
   player.stats["1"]={...stats,teamScore:team.score,teamPlace:team.place,teamElapsedMs:team.elapsedMs,teamSize:team.legs.length,submitted:true};
   player.total=Object.values(player.scores).reduce((sum,score)=>sum+score,0);
  }
 });
}
function completeTeamRelayLeg(room,player,team,leg,now){
 const stats=computeStats(leg.text,leg.text,Math.max(1,(now-leg.startedAt)/1000));
 leg.progress=1;
 leg.completedAt=now;
 player.roundSubmissions["1"]={score:stats.score,stats};
 player.submittedRounds.add("1");
 player.stats["1"]={...stats,relayLeg:team.currentLeg+1,relayLegs:team.legs.length,submitted:true};
 if(team.currentLeg===team.legs.length-1){
  team.finishedAt=now;
  team.elapsedMs=now-team.startedAt;
  scoreTeamRelay(room);
 }else{
  team.currentLeg++;
  team.legs[team.currentLeg].startedAt=now;
 }
 emitRoom(room);
 if(Object.values(room.game.relay).every(relay=>relay.finishedAt!==null))endGame(room);
}
function finalizeUnfinishedTeamRelay(room){
 for(const team of Object.values(room.game?.relay||{})){
  if(team.finishedAt!==null)continue;
  team.timedOut=true;
  for(const leg of team.legs){
   const player=room.players.get(leg.playerId);
   if(!player)continue;
   const stats=player.stats["1"]||(leg.playerId===team.legs[team.currentLeg]?.playerId
    ?computeStats(player.typingDrafts?.["1"]||"",leg.text,Math.max(1,(Date.now()-(leg.startedAt||room.game.startsAt))/1000))
    :{});
   player.stats["1"]={...stats,relayLeg:team.currentLeg+1,relayLegs:team.legs.length,teamScore:0,teamPlace:null,submitted:leg.completedAt!==null};
   player.scores["1"]=0;
   player.total=Object.values(player.scores).reduce((sum,score)=>sum+score,0);
  }
 }
}
function endGame(room){
 if(!room.game?.active)return;
 for(const timer of room.game.readyTimers||[])clearTimeout(timer);
 const round=room.game.round,key=roundKey(round);
 if(room.game.kind==="team"){
   finalizeUnfinishedTeamRelay(room);
 }else if(room.game.kind!=="letters"){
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
 }
 room.game.active=false;
 if(room.letterTimer){clearTimeout(room.letterTimer);room.letterTimer=null;}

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
 else if(round===3){kind="letters";duration=room.settings.wordfallSeconds;targets=makeLetterRushTargets(duration);}
 else {kind="final";duration=room.settings.finalSeconds;text=PASSAGES.final;}
 const startsAt=Date.now()+3000;
 room.round=round;room.status="playing";room.finishers=[];
 room.game={active:true,kind,round,duration,text,targets,expiredTargets:new Set(),startsAt,endsAt:startsAt+duration*1000,qualifiers:round===4?approved.filter(p=>p.qualified).map(p=>p.id):[]};
 if(round===1)room.game.relay=createTeamRelay(room,startsAt);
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
   if(round===3){p.hitLetterIds=new Set();p.missedLetterIds=new Set();p.letterRushNextIndex=0;p.scores["3"]=0;p.stats["3"]={hits:0,misses:0,wrong:0,streak:0,bestStreak:0};p.total=Object.values(p.scores).reduce((a,b)=>a+b,0);}
 }
 emitRoom(room);
 io.to(room.code).emit("game:countdown",{round,kind,duration,startsAt,endsAt:room.game.endsAt,text,targets,qualifiers:room.game.qualifiers,relay:serializeRelay(room.game),serverNow:Date.now()});
 scheduleReadyCountdown(room);
 if(round===3)scheduleLetterRushExpiry(room);
 room.timer=setTimeout(()=>{const current=getRoom(room.code);if(current?.game?.round===round)endGame(current)},Math.max(0,room.game.endsAt-Date.now()));
 return {ok:true};
}
io.on("connection",socket=>{
 socket.on("host:create",({hostName}={},ack=()=>{})=>{
   const code=newCode(),room={code,hostId:socket.id,hostToken:randomUUID(),hostName:String(hostName||"Cognex Host").slice(0,60),status:"lobby",round:0,players:new Map(),groups:[],game:null,finishers:[],settings:{maxPlayers:100,teamSeconds:180,codeSeconds:60,wordfallSeconds:30,finalSeconds:60,groupSize:3}};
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
   if(room.letterTimer)clearTimeout(room.letterTimer);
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
     io.sockets.sockets.get(previousId)?.disconnect(true);
   }
   p.connected=true;
   socket.join(room.code);
   const game=room.game,key=game?roundKey(game.round):null;
   ack({ok:true,roomCode:room.code,playerId:p.id,approved:p.approved,room:serialize(room),serverNow:Date.now(),player:{draft:key?(p.typingDrafts?.[key]||""):"",hitLetterIds:[...(p.hitLetterIds||[])],submitted:!!(key&&p.submittedRounds?.has(key))}});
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
         if(room.game.kind==="letters"){
           p.hitLetterIds=new Set();
           p.missedLetterIds=new Set();
           p.letterRushNextIndex=room.game.targets.findIndex(target=>room.game.startsAt+target.spawnAt+target.travelMs>Date.now());
           if(p.letterRushNextIndex<0)p.letterRushNextIndex=room.game.targets.length;
           p.scores["3"]=0;
           p.stats["3"]={hits:0,misses:0,wrong:0,streak:0,bestStreak:0};
         }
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
   for(const key of ["teamSeconds","codeSeconds","wordfallSeconds","finalSeconds"]){const n=Number(settings?.[key]);if(Number.isInteger(n)&&n>=15&&n<=180)room.settings[key]=n;}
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
     if(next===leg.text)completeTeamRelayLeg(room,p,team,leg,Date.now());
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
 socket.on("player:submit-letter",({code,character,round}={})=>{
   const room=getRoom(code),p=room?.players.get(socket.id),game=room?.game;
   if(!room||!p||!p.approved||!game?.active||game.kind!=="letters"||Number(round)!==3)return;
   const now=Date.now();if(now<game.startsAt||now>=game.endsAt)return;
   expireLetterRushTargets(room,now);
   scheduleLetterRushExpiry(room);
   const typed=String(character??"").toUpperCase().slice(0,1);
   if(!/^[A-Z0-9]$/.test(typed))return;
   p.hitLetterIds=p.hitLetterIds||new Set();
   p.missedLetterIds=p.missedLetterIds||new Set();
   advanceLetterRushPlayer(p,game.targets);
   const target=game.targets[p.letterRushNextIndex];
   if(!target||game.expiredTargets.has(target.id)||now<game.startsAt+target.spawnAt||now>=game.startsAt+target.spawnAt+target.travelMs)return;
   const stats=letterRushStats(p);
   if(target.text===typed){
     p.hitLetterIds.add(target.id);
     p.letterRushNextIndex++;
     advanceLetterRushPlayer(p,game.targets);
     stats.hits++;
     stats.streak++;
     stats.bestStreak=Math.max(stats.bestStreak,stats.streak);
     const bonus=stats.streak%10===0?5:0;
     publishLetterRushScore(room,p,2+bonus,stats);
     io.to(p.id).emit("letterrush:hit",{letterId:target.id});
   }else{
     stats.wrong++;
     stats.streak=0;
     publishLetterRushScore(room,p,-3,stats);
   }
 });
 socket.on("disconnect",()=>{
   const found=findPlayer(socket.id);if(found){found.player.connected=false;emitRoom(found.room)}
   for(const room of rooms.values())if(room.hostId===socket.id)io.to(room.code).emit("host:disconnected");
 });
});
const port=Number(process.env.PORT)||7001;
server.listen(port,"0.0.0.0",()=>console.log(`Cognex Typing Combat listening on ${port}`));
