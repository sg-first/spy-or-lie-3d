(function(G){
'use strict';
// Spy or Lie: deterministic rules engine. No DOM or AI dependencies.
const TYPES=['spy','mole','catcher','cyber'];
const COUNTS={spy:11,mole:4,catcher:3,cyber:2};
const DIRS=[[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]];
const RADIUS=5;
const key=(q,r)=>`${q},${r}`;
const coord=k=>k.split(',').map(Number);
const inside=(q,r)=>Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r))<=RADIUS;
const hasPort=(c,d)=>d%2===c.rot;
const next=(k,d)=>{const [q,r]=coord(k);return key(q+DIRS[d][0],r+DIRS[d][1]);};
function linked(board,k,d){const a=board[k],b=board[next(k,d)];return !!(a&&b&&hasPort(a,d)&&hasPort(b,(d+3)%6));}
const clone=s=>structuredClone(s);
function newGame(first=0){return {board:{},hands:[{...COUNTS},{...COUNTS}],publicUsed:[{spy:0,mole:0,catcher:0,cyber:0},{spy:0,mole:0,catcher:0,cyber:0}],turn:first,ply:0,turns:[0,0],passes:0,over:false,winner:null,events:[],last:null,koPosition:null};}
function groupAt(board,start){const owner=board[start].owner,seen=new Set([start]),queue=[start],lib=new Set();for(let i=0;i<queue.length;i++){const k=queue[i],c=board[k];for(let d=0;d<6;d++){if(!hasPort(c,d))continue;const n=next(k,d),[q,r]=coord(n);if(!inside(q,r))continue;if(!board[n])lib.add(n);else if(linked(board,k,d)&&board[n].owner===owner&&!seen.has(n)){seen.add(n);queue.push(n);}}}return {cells:queue,liberties:[...lib],owner};}
function groups(board){const done=new Set(),out=[];for(const k of Object.keys(board).sort()){if(done.has(k))continue;const g=groupAt(board,k);g.cells.forEach(x=>done.add(x));out.push(g);}return out;}
function placements(s){if(!Object.keys(s.board).length)return [{k:'0,0',rot:0},{k:'0,0',rot:1}];const candidates=new Set();for(const [k,c] of Object.entries(s.board))for(let d=0;d<6;d++){const n=next(k,d),[q,r]=coord(n);if(hasPort(c,d)&&inside(q,r)&&!s.board[n])candidates.add(n);}const out=[];for(const k of [...candidates].sort())for(let rot=0;rot<2;rot++){let matches=false,compatible=true;for(let d=0;d<6;d++){const b=s.board[next(k,d)];if(!b)continue;const own=d%2===rot,other=hasPort(b,(d+3)%6);if(own!==other)compatible=false;if(own&&other)matches=true;}if(matches&&compatible)out.push({k,rot});}return out;}
// Pick a matching rotation without hiding playable edges on either team.
function placementAt(s,k,preferred=0,announce=false){const options=placements(s).filter(p=>p.k===k&&(!announce||accusations(s,p).length));return options.find(p=>p.rot===preferred)||options[0]||null;}
const immune=(s,c)=>c.immuneUntil!=null&&s.ply<=c.immuneUntil;
function powerTargets(s,place,p=s.turn,includePoints=false){return DIRS.flatMap((_,d)=>{const k=next(place.k,d),c=s.board[k];return c&&c.owner!==p&&(includePoints||!c.point)&&!immune(s,c)&&hasPort(place,d)&&hasPort(c,(d+3)%6)?[k]:[];});}
function accusations(s,place,p=s.turn){return powerTargets(s,place,p);}
// Public board state suffices for repetition: hidden powers never change in place.
function positionKey(s){return JSON.stringify(Object.keys(s.board).sort().map(k=>{const c=s.board[k];return [k,c.owner,c.rot,c.point,c.revealed?c.type:'hidden',immune(s,c)];}));}
function legalActions(s){if(s.over)return [];const p=s.turn,out=[];for(const place of placements(s))for(const type of TYPES)if(s.hands[p][type]&&(type!=='cyber'||Math.min(...s.turns)>=5)){if(type==='cyber'){for(const target of powerTargets(s,place,p,true))out.push({kind:'place',...place,type,target});}else out.push({kind:'place',...place,type});if(type==='catcher')for(const target of accusations(s,place))out.push({kind:'place',...place,type,announce:target});}return out.length?out:[{kind:'pass'}];}
function scores(s){const points=[0,0];for(const c of Object.values(s.board))if(c.point)points[c.owner]++;return points;}
function reveal(s,k){const c=s.board[k];if(!c.revealed){c.revealed=true;s.publicUsed[c.origin][c.type]++;}}
function convert(s,k,owner){reveal(s,k);Object.assign(s.board[k],{owner,type:'spy',point:true,announced:false});}
function event(s,kind,text,keys){s.events.push({kind,text,keys,board:clone(s.board)});}
const team=p=>p===0?'Blue':'Red';
// Each wave uses a snapshot. A Mole reversal wins over a simultaneous capture
// of the same source. Competing sources use axial-coordinate order.
function captureChain(s,roots,eligible,resolved=new Set()){
 let frontier=roots,steps=0;
 while(frontier.length&&steps++<100){
  const before=clone(s.board),proposals=new Map();
  for(const {from,to} of frontier){const a=before[from],b=before[to];if(!a||!b||a.owner===b.owner||resolved.has(to)||!eligible.has(to)||immune(s,b))continue;
   if(!proposals.has(to))proposals.set(to,[]);proposals.get(to).push(from);
  }
  if(!proposals.size)break;
  const flips=new Map(),reversals=new Map(),captured=[],moles=[];
  for(const [to,froms] of [...proposals].sort(([a],[b])=>a.localeCompare(b))){
   const from=froms.sort()[0],a=before[from],b=before[to];resolved.add(to);
   if(b.type==='mole'&&!b.point&&!a.announced&&a.type!=='cyber'){
    moles.push(to);flips.set(to,b.owner);
    if(!immune(s,a)){reversals.set(from,b.owner);resolved.add(from);}
   }else{flips.set(to,a.owner);captured.push(to);}
  }
  for(const [k,owner] of flips)convert(s,k,owner);
  for(const [k,owner] of reversals)convert(s,k,owner);
  const changed=[...new Set([...flips.keys(),...reversals.keys()])];
  if(moles.length)event(s,'mole',`Mole trap! ${reversals.size?`${reversals.size} captor reversed. `:''}This branch stops.`,changed);
  else event(s,'capture',`${captured.length} ${captured.length===1?'position captured':'positions captured'}.`,changed);
  frontier=[];
  for(const from of captured){if(reversals.has(from))continue;const c=s.board[from];for(let d=0;d<6;d++){const to=next(from,d);if(linked(s.board,from,d)&&s.board[to].owner!==c.owner&&eligible.has(to)&&!resolved.has(to))frontier.push({from,to});}}
 }
 return resolved;
}
function resolveEnclosed(s,source,resolved){
 // The acting side resolves first. Reversed sources cannot immediately attack again.
 const closed=groups(s.board).filter(g=>!g.liberties.length);
 closed.sort((a,b)=>(a.owner===s.turn)-(b.owner===s.turn));
 for(const old of closed){
  const g=groupAt(s.board,old.cells[0]);if(g.liberties.length||g.cells.every(k=>resolved.has(k)))continue;
  const eligible=new Set(g.cells.filter(k=>!resolved.has(k)));if(!eligible.size)continue;
  let roots=[];
  if(s.board[source]&&!resolved.has(source))for(let d=0;d<6;d++){const to=next(source,d);if(eligible.has(to)&&linked(s.board,source,d)&&s.board[to].owner!==s.board[source].owner)roots.push({from:source,to});}
  if(!roots.length){for(const to of g.cells)for(let d=0;d<6;d++){const from=next(to,d);if(linked(s.board,to,d)&&s.board[from].owner!==s.board[to].owner&&!resolved.has(from))roots.push({from,to});}roots.sort((a,b)=>(a.from+a.to).localeCompare(b.from+b.to));roots=roots.slice(0,1);}
  captureChain(s,roots,eligible,resolved);
 }
}
function applyAction(state,action,validate=true){
 const beforePosition=positionKey(state);const s=clone(state);if(s.over)throw Error('Game is over.');
 if(validate&&!legalActions(s).some(a=>JSON.stringify(a)===JSON.stringify(action)))throw Error('Illegal move.');
 s.events=[];const p=s.turn,resolved=new Set();let source=null;
 if(action.kind==='pass'){s.passes++;event(s,'pass',`${team(p)} has no legal action and passes.`,[]);}
 else{
  s.passes=0;
  {
   if(action.kind!=='place'||!TYPES.includes(action.type))throw Error('Illegal card placement.');
   if(action.type==='cyber'&&Math.min(...s.turns)<5)throw Error('Cyber Attack unlocks after round 5.');
   s.hands[p][action.type]--;source=action.k;
   s.board[source]={owner:p,origin:p,type:action.type,rot:action.rot,point:false,revealed:false,announced:false};
   if(action.type==='cyber'){if(!powerTargets(state,action,p,true).includes(action.target))throw Error('Choose a connected enemy target.');reveal(s,source);}
   event(s,'place',`${team(p)} places ${action.type==='cyber'?'a face-up Cyber Attack':action.announce?'an announced Mole Catcher':'a hidden card'}.`,[source]);
   if(action.type==='cyber'){convert(s,action.target,p);resolved.add(action.target);event(s,'cyber',`${team(p)} wins the targeted card with Cyber Attack.`,[source,action.target]);}
   if(action.announce){
    if(!accusations(state,action,p).includes(action.announce))throw Error('Choose a connected enemy target.');
    reveal(s,source);const t=action.announce;s.board[source].announced=true;reveal(s,t);resolved.add(t);
    if(s.board[t].type==='mole'&&!s.board[t].point){convert(s,t,p);s.board[source].immuneUntil=s.ply+1;event(s,'catcher',`${team(p)} exposes a Mole. Catcher protected for one reply.`,[source,t]);}
    else{convert(s,source,1-p);resolved.add(source);event(s,'miss',`False accusation. ${team(1-p)} gains the Mole Catcher's position.`,[source,t]);}
   }
  }
  resolveEnclosed(s,source,resolved);
 }
 s.last=action;s.turns[p]++;s.ply++;s.turn=1-p;
 // Announced powers apply only to the announcement turn; immunity lasts one reply.
 for(const c of Object.values(s.board))c.announced=false;
 if(action.kind!=='pass'&&state.koPosition===positionKey(s))throw Error('Ko: choose a different move.');
 s.koPosition=beforePosition;
 const exhausted=s.hands.every(h=>Object.values(h).every(n=>n===0));
 if(exhausted||s.passes>=2){s.over=true;const pts=scores(s);s.winner=pts[0]===pts[1]?null:pts[0]>pts[1]?0:1;event(s,'end',s.winner===null?'Draw.':`${team(s.winner)} wins.`,[]);}
 return s;
}
// Deliberately strips opposing hidden identities AND opposing hand composition.
function observation(s,p){const v=clone(s);v.events=[];if(v.last?.kind==='place'&&!v.last.announce&&1-s.turn!==p)v.last.type=null;for(const c of Object.values(v.board))if(c.owner!==p&&!c.revealed)c.type=null;v.hands[1-p]={unknown:Object.values(s.hands[1-p]).reduce((a,b)=>a+b,0)};return v;}

G.SOL={TYPES,COUNTS,DIRS,RADIUS,key,coord,inside,hasPort,next,linked,clone,newGame,groupAt,groups,placements,placementAt,immune,powerTargets,accusations,positionKey,legalActions,scores,captureChain,applyAction,observation};
})(window);
