(function(G){
'use strict';
const {TYPES,COUNTS,newGame,legalActions,applyAction,observation,scores,groupAt,coord,immune,chooseMove,makeScene,pos}=G.SOL;
const $=id=>document.getElementById(id), text=(id,str)=>{$(id).textContent=str;};
const names={spy:'特工',mole:'内鬼',catcher:'抓内鬼专家',cyber:'网络突袭'}, short={spy:'普通部署',mole:'被抓时反击',catcher:'可主动指认',cyber:'立即夺取目标'};
const help={spy:'用亮边连上任一阵营的棋子。堵住敌方一组的最后一个出口，就可能夺取据点。',mole:'与普通特工一样落子，但被普通围堵夺取时，能反转直接夺取它的棋子。',catcher:'当前为潜伏部署，作用和特工一样。想查身份，勾选牌库上方的「主动指认」。',cyber:'先选能与敌方连接的青色格，再点一个橙色敌方目标。立即夺取，不必先围堵。'};
const icons={spy:'M12 3l7 3v5c0 4-3 7-7 9-4-2-7-5-7-9V6z M9 11l2 2 4-4',mole:'M3 5l3 2m15-2-3 2M8 15l-3 3m11-3 3 3M6 11c3-5 9-5 12 0-3 6-9 6-12 0zM11 11h2m-1-1v2',catcher:'M9 3H4v5m11-5h5v5m0 7v5h-5m-11-5v5h5m6-8a3 3 0 1 0-6 0 3 3 0 1 0 6 0z',cyber:'M13 2L5 13h6l-1 9 9-12h-6z'};
const levelNames={easy:'新兵',medium:'特勤探员',hard:'情报总监'};
const labels={place:'完成部署',capture:'据点夺取',mole:'内鬼反转',catcher:'指认成功',miss:'指认落空',cyber:'网络突袭',pass:'跳过回合',end:'行动结束'};
const themes={capture:'封锁成功',mole:'身份翻转',catcher:'身份确认',miss:'指认失败',cyber:'远程接管'};
const special=new Set(Object.keys(themes));
const team=p=>p===0?'蓝方':'红方';
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const card=(owner,type='spy',rot=0,point=false,revealed=false)=>({owner,origin:owner,type,rot,point,revealed,announced:false});
const center=(type='spy',point=false,revealed=point)=>({'0,0':card(1,type,0,point,revealed)});
const closeBoard=(type,known=false)=>({...center(type,false,known),'1,0':card(0,'spy',1),'-1,1':card(0,'spy',1)});
const lessons=[
 {title:'部署第一张牌',type:'spy',spot:'0,0',hint:'选「特工」，再点中央青色格。只有第一张牌不需要连接到别的棋子。',done:'第一张牌固定放在中央。以后，青色格会告诉你哪里能放。',prepare:()=>({})},
 {title:'把亮边接起来',type:'spy',spot:'1,0',hint:'红方已在中央。选「特工」，点击青色格，看看蓝、红亮边之间出现的连线。你可以接任一阵营。',done:'亮边对亮边，暗边对暗边。系统自动匹配朝向；连接并不等于得分。',prepare:()=>center()},
 {title:'封死最后一个出口',type:'spy',spot:'0,-1',hint:'中央红方已有两个方向被堵，只剩一个亮边出口。选「特工」堵上青色格。',done:'红方没有出口，中央格翻成蓝方旗帜。旗帜代表你拿到 1 分，外围新放的特工不计分。',prepare:()=>closeBoard('spy')},
 {title:'小心内鬼反转',type:'spy',spot:'0,-1',hint:'这次中央是已公开的红方内鬼。用「特工」封它的最后一个出口，看看旗帜归谁。',done:'普通围堵触发了内鬼陷阱：内鬼和它直接反转的蓝方特工都变成红方据点。',prepare:()=>closeBoard('mole',true)},
 {title:'抓住真正的内鬼',type:'catcher',spot:'1,0',target:'0,0',hint:'中央红方内鬼已公开。选「抓内鬼专家」、勾选「主动指认」，点青色格，再点橙色目标。',done:'即使内鬼还有出口，指认正确也能直接夺取它。专家在敌方下一回合受保护。',prepare:()=>center('mole',false,true)},
 {title:'网络突袭直接夺旗',type:'cyber',spot:'1,0',target:'0,0',hint:'现在模拟第 6 轮的局面。选「网络突袭」，点青色格，再点橙色敌方据点。',done:'网络突袭不依赖围堵，可以直接抢走对手已占领的据点。训练完成，可以返回正式对局。',prepare:()=>center('spy',true),turns:[5,5]}
];
let state=newGame(), shown=null, selected='spy', rotation=0, pending=null, currentLevel='medium', busy=false, epoch=0, worker=null, workerTimer=null, training=null, saved=null, recent=[], logs=[], navIndex=-1, sound=false, audio=null, activeBanner=0;
const scene=makeScene($('viewport'),{click:cell,hover:inspect});
$('viewport').tabIndex=0;
$('viewport').setAttribute('aria-label','战场。聚焦后使用方向键选择高亮格，回车确认。');
if(!scene.is3D){$('view').disabled=true;text('view','平面模式');text('fieldHint','当前环境不支持 3D · 已切换平面战场');}
const controls={};
for(const type of TYPES){const button=document.createElement('button');button.className='card';button.dataset.type=type;button.innerHTML=`<span class="icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="${icons[type]}"/></svg></span><span class="cardcopy"><strong>${names[type]}</strong><small></small></span><span class="count"></span>`;button.onclick=()=>selectCard(type);controls[type]=button;$('hand').append(button);}
const round=()=>Math.min(...state.turns)+1;
const count=hand=>Object.values(hand).reduce((a,b)=>a+b,0);
const isPlayer=()=>state.turn===0&&!busy&&!state.over&&!training?.done;
const rmode=()=>reduce&&$('fx').value==='full'?'quick':$('fx').value;
const unlock=()=>Math.min(...state.turns)>=5;
const chapter=()=>training?lessons[training.index]:null;
let legalState=null,legalCache=[];
function legal(){if(legalState!==state){legalState=state;legalCache=legalActions(state);}return legalCache;}
const actionable=()=>isPlayer()?legal():[];
const powerMode=()=>selected==='cyber'?'target':selected==='catcher'&&$('announce').checked?'announce':null;
function choices(){if(!selected||pending)return [];const power=powerMode();return actionable().filter(a=>a.kind==='place'&&a.type===selected&&(power?!!a[power]:!a.announce)&&(!chapter()||chapter().spot===a.k&&(!chapter().target||a[power]===chapter().target)));}
function spots(){return [...new Set(choices().map(a=>a.k))];}
function targets(){return pending?Object.keys(pending.actions):[];}
const cellName=k=>{const [q,r]=coord(k);return k==='0,0'?'中央格':`坐标 ${q+6}·${r+6}`;};
const options=()=>pending?targets():isPlayer()?spots():[];
function nav(to){const list=options();navIndex=to;scene.focus(list[to]||null);if(list[to])inspect(list[to]);}
function inspect(k){const o=$('inspect'),board=shown||state.board;
 if(!k||!board[k]){o.hidden=true;return;}const c=board[k],g=groupAt(board,k);o.hidden=false;
 const identity=c.point?'据点 · 1 分':(!c.revealed&&c.owner!==0&&!state.over)?'身份未公开':names[c.type]||'身份未公开';
 o.textContent=`${cellName(k)} · ${team(c.owner)}${identity} · ${g.cells.length} 格相连 · ${g.liberties.length} 个出口${immune(state,c)?' · 受保护':''}`;
}
function log(str,accent=false){logs.unshift({str,accent});if(logs.length>60)logs.pop();drawLog();}
function drawLog(){const list=$('log');list.replaceChildren();for(const {str,accent} of logs){const item=document.createElement('li');item.textContent=str;if(accent)item.className='special';list.append(item);}text('logCount',String(logs.length).padStart(2,'0'));}
function status(title,desc,step=null){text('instruction',title);text('explanation',desc);text('stepBadge',step===1?'01 / 选牌':step===2?'02 / 部署':step===3?'03 / 目标':training?'教学':'行动状态');for(let i=1;i<=3;i++){const el=$(`s${i}`);el.classList.toggle('active',step===i);el.classList.toggle('done',step>i);if(step===i)el.setAttribute('aria-current','step');else el.removeAttribute('aria-current');}}
function draw(){
 const current=shown||state.board,phase=state.over?'对局已结束':busy?(shown?'结算行动':state.turn===1?'红方思考中':'结算行动'):state.turn===0?'轮到你':'红方行动';
 const pts=scores({...state,board:current});text('blueScore',pts[0]);text('redScore',pts[1]);text('roundNo',`第 ${String(round()).padStart(2,'0')} 轮`);text('turnStatus',training?'训练模式':phase);text('rival',training?'训练目标':levelNames[currentLevel]);text('mapMode',training?`新手训练 ${training.index+1} / ${lessons.length}`:'实战推演');text('remaining',`剩余 ${count(state.hands[0])} 张`);
 $('intro').hidden=Object.keys(current).length>0||!isPlayer()||pending;
 if(!Object.keys(current).length&&isPlayer())$('intro').querySelector('b').textContent=selected?'点击中央青色六边形':'先从下方选择一张牌';
 $('announceRow').hidden=selected!=='catcher';$('announce').disabled=!isPlayer()||!!pending;
 $('rotate').disabled=!isPlayer()||!!pending||!selected||!spots().length;
 $('cancel').hidden=!pending;$('pass').hidden=!(isPlayer()&&!training&&legal()[0]?.kind==='pass');
 $('trainingFooter').hidden=!training;$('lessonDone').hidden=!training?.done;$('nextLesson').textContent=training?.index===lessons.length-1?'返回正式对局':'下一关 →';
 $('actionLabel').textContent=training?'训练指令':'行动指令';$('level').disabled=!!training||busy;
 for(const type of TYPES){const b=controls[type],n=state.hands[0][type],locked=type==='cyber'&&!unlock();b.setAttribute('aria-pressed',String(selected===type));b.disabled=!isPlayer()||!n||locked||!!(training&&chapter().type!==type);b.title=locked?'双方各行动五次后解锁':help[type];b.querySelector('.cardcopy small').textContent=locked?'第 6 轮解锁':short[type];b.querySelector('.count').textContent=locked?'未解锁':`×${n}`;}
 const targetKeys=targets(),buttons=$('targetList');buttons.replaceChildren();for(const k of targetKeys){const b=document.createElement('button');b.textContent=`选择${cellName(k)}`;b.onclick=()=>cell(k);buttons.append(b);}
 scene.update({board:current,moves:spots(),targets:targetKeys,recent,over:state.over,ply:state.ply,pending:pending?.spot});navIndex=-1;scene.focus(null);
 if(training?.done){status('训练目标完成',chapter().done);return;}
 if(state.over){status('对局结束','可留在战场复盘，或点击「新对局」重新开始。');return;}
 if(busy){status(shown?'正在结算行动':'红方正在推演',shown?'留意战场标记与行动简报。':'电脑只能看见公开信息，不会偷看你的暗牌。');return;}
 if(pending){status(pending.power==='target'?'选择要夺取的敌方目标':'选择你怀疑的敌方棋子','点击战场橙色目标，或直接点下面的目标按钮。此时尚未用牌。',3);return;}
 if(training){const l=chapter(),n=training.index+1;
  const step=selected?2:1;status(`第 ${n} 关 · ${l.title}`,l.hint,step);return;}
 if(legal()[0]?.kind==='pass'){status('没有可用行动','没有可合法部署的牌。点击「跳过回合」继续。');return;}
 if(!selected){status('先选一张行动牌','第一次玩，建议先用特工。特殊牌的用途会在选中后显示。',1);return;}
 const n=spots().length;if(!Object.keys(state.board).length){status('部署你的第一张牌','点击战场中央的青色六边形。开局只允许放在中央。',2);return;}
 if(!n){status('这张牌没有合法落点',powerMode()==='announce'?'无法主动指认。可取消勾选，改用潜伏部署。':'请改用另一张牌；只有所有牌都不能行动才可跳过。',2);return;}
 status(`部署${names[selected]} · ${n} 个落点`,powerMode()==='announce'?'选一个能连接嫌疑目标的青色格。猜中立刻夺取，猜错专家的位置归对方。':help[selected],2);
}
function selectCard(type){if(!isPlayer()||controls[type].disabled)return;selected=type;pending=null;$('announce').checked=false;draw();}
function cell(k){if(!isPlayer())return;
 if(pending){const a=pending.actions[k];if(a){pending=null;void play(a);}return;}
 const matches=choices().filter(a=>a.k===k);if(!matches.length){if(state.board[k])inspect(k);return;}
 const desired=matches.some(a=>a.rot===rotation)?rotation:matches[0].rot;const possible=matches.filter(a=>a.rot===desired);
 const power=powerMode();if(power){pending={spot:k,power,actions:Object.fromEntries(possible.map(a=>[a[power],a]))};draw();return;}
 void play(possible[0]);
}
function cancel(){if(pending){pending=null;draw();}}
function soundFor(kind){if(!sound||!audio)return;const frequencies=({place:[178,283],capture:[260,390,580],mole:[440,195,106],catcher:[330,550,760],miss:[350,206],cyber:[220,730,990]})[kind];if(!frequencies)return;const now=audio.currentTime;
 frequencies.forEach((f,i)=>{const t=now+i*.057,osc=audio.createOscillator(),gain=audio.createGain();osc.type=kind==='cyber'?'triangle':'sine';osc.frequency.setValueAtTime(f,t);osc.frequency.exponentialRampToValueAtTime(f*.74,t+.18);gain.gain.setValueAtTime(.001,t);gain.gain.exponentialRampToValueAtTime(.085,t+.02);gain.gain.exponentialRampToValueAtTime(.001,t+.22);osc.connect(gain).connect(audio.destination);osc.start(t);osc.stop(t+.235);});}
function eventText(ev,a,p,before,nxt){const current=team(p);switch(ev.kind){
 case 'place':return `${current}在${cellName(a.k)}部署${p===0||a.type==='cyber'||a.announce?names[a.type]:'一张暗牌'}。`;
 case 'pass':return `${current}没有合法行动，跳过回合。`;
 case 'capture':return `失去最后一个出口，${ev.keys.length} 个位置被夺取。`;
 case 'mole':return '内鬼身份揭晓，反转直接攻占它的棋子，这条夺取链中断。';
 case 'catcher':return `${current}抓到内鬼并夺取它的位置，专家抵御对手下一回合的直接攻击与夺取。`;
 case 'miss':return `目标并非内鬼，专家所在的位置归${team(1-p)}。`;
 case 'cyber':return `${current}用网络突袭直接接管${cellName(a.target)}。`;
 case 'end':return nxt.winner===null?'双方平局。':`${team(nxt.winner)}获胜。`;
 default:return '行动结算完毕。';
 }}
function banner(ev,str){const n=++activeBanner;const el=$('banner');el.dataset.kind=ev.kind;text('battleTag',themes[ev.kind]);text('battleTitle',labels[ev.kind]);text('battleNote',str);el.hidden=false;return n;}
function unbanner(n){if(n===activeBanner)$('banner').hidden=true;}
async function play(a){if(busy||state.over)return;const id=epoch,p=state.turn,mode=rmode();let nxt;
 try{nxt=applyAction(state,a);}catch{pending=null;draw();status('这一步不能执行','请选择另一个高亮格或切换行动牌。');return;}
 busy=true;pending=null;shown=state.board;recent=[];draw();
 for(const ev of nxt.events){if(id!==epoch)return;const str=eventText(ev,a,p,shown,nxt);log(str,special.has(ev.kind));soundFor(ev.kind);
  const useFx=mode!=='off';const important=special.has(ev.kind),n=important&&useFx?banner(ev,str):null;
  shown=ev.board;recent=ev.keys;draw();
  if(useFx){const ms=ev.kind==='place'?(mode==='full'?460:205):important?(mode==='full'?1130:420):0;
   if(ms){const source=ev.kind==='cyber'||ev.kind==='catcher'||ev.kind==='miss'?a.k:ev.kind==='mole'?ev.keys[0]:ev.kind==='capture'&&!ev.keys.includes(a.k)?a.k:null;scene.effect(ev.kind,ev.keys,{duration:ms,source});await delay(ms);if(id!==epoch)return;}}
  if(n)unbanner(n);
 }
 state=nxt;shown=null;busy=false;if(!state.hands[0][selected]||(selected==='cyber'&&!unlock())){selected=null;$('announce').checked=false;}
 if(training){training.done=true;draw();return;}draw();
 if(state.over){const [blue,red]=scores(state);text('endTitle',state.winner===null?'势均力敌 · 平局':state.winner===0?'行动成功 · 蓝方获胜':'对手领先 · 红方获胜');text('endText',`最终得分：蓝方 ${blue} 分，红方 ${red} 分。现在可以复盘全部棋子的身份。`);if(!$('endDialog').open)$('endDialog').showModal();}
 else if(state.turn===1)startAI();
}
function stopWorker(){if(worker){worker.terminate();worker=null;}clearTimeout(workerTimer);}
function startAI(){const id=epoch;if(state.turn!==1||state.over||training)return;busy=true;draw();const view=observation(state,1),level=currentLevel;const think=()=>{if(id!==epoch||state.turn!==1||!busy)return;let a;try{a=chooseMove(view,level);}catch{}const legal=legalActions(state);const move=legal.find(b=>JSON.stringify(b)===JSON.stringify(a))||legal.find(b=>!b.announce)||legal[0];busy=false;void play(move);};setTimeout(think,rmode()==='off'?90:310);}

function invalidate(){epoch++;busy=false;shown=null;pending=null;activeBanner++;$('banner').hidden=true;scene.clearFx();$('inspect').hidden=true;recent=[];}
function start(first=0){invalidate();training=null;saved=null;state=newGame(first);selected='spy';rotation=0;$('announce').checked=false;logs=[];log(`新对局：${team(first)}先行动。`);draw();if(first===1)startAI();}
function train(index=0){if(!training)saved={state,selected,rotation,logs,announce:$('announce').checked};invalidate();training={index,done:false};const l=chapter();state=newGame();state.board=l.prepare();if(l.turns){state.turns=[...l.turns];state.ply=state.turns[0]+state.turns[1];}selected=null;rotation=0;$('announce').checked=false;logs=[];log(`第 ${index+1} 关：${l.title}。`);draw();}
function leave(){if(!training||!saved)return;const s=saved;invalidate();training=null;saved=null;state=s.state;selected=s.selected;rotation=s.rotation;logs=s.logs;$('announce').checked=s.announce;drawLog();draw();if(state.turn===1&&!state.over)startAI();}
function camera(a){const top=scene.camera(a);if(scene.is3D){text('view',top?'俯视视角':'3D 视角');$('view').classList.toggle('active',!top);}}
function rotate(){if(!$('rotate').disabled){rotation=1-rotation;draw();$('rotate').title=`当前优先朝向 ${rotation+1}；如果两种朝向都合法，优先使用这个朝向。`;}}
$('rules').onclick=()=>$('rulesDialog').showModal();$('new').onclick=()=>$('newDialog').showModal();$('confirmNew').onclick=()=>start(Number($('first').value));$('playAgain').onclick=()=>start(Number($('first').value));
$('level').onchange=e=>{currentLevel=e.target.value;draw();};$('fx').value=reduce?'off':'full';
$('sound').onclick=()=>{if(!sound){try{audio||=new AudioContext();audio.resume().catch(()=>{});}catch{return;}}sound=!sound;$('sound').setAttribute('aria-pressed',String(sound));text('sound',sound?'开启':'关闭');if(sound)soundFor('place');};
$('view').onclick=()=>camera('top');$('zin').onclick=()=>camera('in');$('zout').onclick=()=>camera('out');$('resetCam').onclick=()=>camera('reset');$('rotate').onclick=rotate;$('announce').onchange=()=>{pending=null;draw();};$('cancel').onclick=cancel;$('pass').onclick=()=>void play({kind:'pass'});
$('guide').onclick=$('inlineGuide').onclick=()=>train(0);$('leaveTraining').onclick=leave;$('repeatLesson').onclick=()=>train(training.index);$('nextLesson').onclick=()=>training.index===lessons.length-1?leave():train(training.index+1);
$('viewport').onkeydown=e=>{const list=options();if(!list.length)return;if(e.key==='Enter'||e.key===' '){e.preventDefault();cell(list[Math.max(0,navIndex)]);return;}if(e.key.startsWith('Arrow')){e.preventDefault();const step=e.key==='ArrowRight'||e.key==='ArrowDown'?1:-1;nav(navIndex<0?(step===1?0:list.length-1):(navIndex+step+list.length)%list.length);}};
window.addEventListener('keydown',e=>{if(document.querySelector('dialog[open]'))return;if(e.key==='Escape')cancel();if(e.key.toLowerCase()==='r'&&!e.target.matches('input,select'))rotate();});
log('新对局：蓝方先行动。');draw();

})(window);
