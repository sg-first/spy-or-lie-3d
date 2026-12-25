(function(G){
'use strict';
const {COUNTS,clone,legalActions,applyAction,scores,groups,DIRS,next,linked,groupAt}=G.SOL;
const pick=(xs,rng)=>xs[Math.floor(rng()*xs.length)];
function shuffle(xs,rng){for(let i=xs.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[xs[i],xs[j]]=[xs[j],xs[i]];}return xs;}
function sampleWorld(view,p,rng=Math.random){const s=clone(view),enemy=1-p;let pool=[];for(const [t,n] of Object.entries(COUNTS))for(let i=0;i<n-(s.publicUsed[enemy][t]||0);i++)pool.push(t);
 // Publicly revealed cards have already been deducted. Own cards are known.
 shuffle(pool,rng);
 for(const c of Object.values(s.board))if(c.type===null){let i=pool.findIndex(t=>t!=='cyber');c.type=i>=0?pool.splice(i,1)[0]:'spy';}
 s.hands[enemy]={spy:0,mole:0,catcher:0,cyber:0};for(const t of pool)s.hands[enemy][t]++;
 return s;
}
function value(s,p){const pts=scores(s);if(s.over)return s.winner===null?0:s.winner===p?10000:-10000;let n=(pts[p]-pts[1-p])*24;for(const g of groups(s.board)){const sign=g.owner===p?1:-1;n+=sign*(g.cells.length*1.5+Math.min(g.liberties.length,5)*1.2-(g.liberties.length===1?g.cells.length*4:0));}n+=(s.hands[p].cyber-s.hands[1-p].cyber)*2;return n;}
function quick(s,a,p,rng){if(a.kind==='pass')return -1000;let v=0;const ghost={...s.board,[a.k]:{rot:a.rot,owner:p}};let open=0;for(let d=0;d<6;d++){if(d%2!==a.rot)continue;const b=s.board[next(a.k,d)];if(!b){open++;continue;}if(linked(ghost,a.k,d)){const g=groupAt(s.board,next(a.k,d));v+=b.owner===p?(g.liberties.length===1?9:1):(g.liberties.length===1?16:g.liberties.length===2?4:1);}}
 v+=open*.9;if(a.type==='mole')v+=open<=1?4:0;if(a.announce)v-=7;return v+rng()*2;}
function chooseMove(view,level='medium',rng=Math.random){const p=view.turn,world=sampleWorld(view,p,rng),actions=legalActions(world);if(actions.length===1)return actions[0];const ranked=actions.map(a=>({a,v:quick(world,a,p,rng)})).sort((a,b)=>b.v-a.v);
 if(level==='easy'){if(rng()<.4)return pick(actions.filter(a=>!a.announce),rng);return pick(ranked.slice(0,Math.max(2,Math.ceil(ranked.length*.22))),rng).a;}
 const shortlist=ranked.slice(0,level==='hard'?24:18);
 // Accusations are evaluated probabilistically, including a few beyond the heuristic cut.
 for(const a of actions.filter(a=>a.announce).slice(0,6))if(!shortlist.some(x=>JSON.stringify(x.a)===JSON.stringify(a)))shortlist.push({a,v:0});
 const count=level==='hard'?7:3,worlds=Array.from({length:count},()=>sampleWorld(view,p,rng));
 const scored=shortlist.map(({a})=>({a,v:worlds.reduce((total,s)=>total+value(applyAction(s,a,false),p),0)/count+(rng()-.5)*(level==='hard'?.5:4)})).sort((a,b)=>b.v-a.v);
 if(level!=='hard')return scored[0].a;
 // Two-ply search over sampled hidden worlds. No privileged board is supplied.
 for(const entry of scored.slice(0,6)){let sum=0;for(const s of worlds){const after=applyAction(s,entry.a,false);if(after.over){sum+=value(after,p);continue;}const replies=legalActions(after).map(a=>({a,v:quick(after,a,1-p,rng)})).sort((a,b)=>b.v-a.v).slice(0,8);let worst=Infinity;for(const {a} of replies)worst=Math.min(worst,value(applyAction(after,a,false),p));sum+=worst;}entry.search=sum/count;}
 return scored.slice(0,6).sort((a,b)=>b.search-a.search)[0].a;
}

Object.assign(G.SOL,{sampleWorld,chooseMove});
})(window);
