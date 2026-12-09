'use strict';
const axes = ['交互响应','物理规律','空间记忆','动态表现','画面质量','声音表现'];
const parentAxis = {'交互指令响应':0,'物体穿模检测':1,'空间结构一致性':2,'遮挡重现':2};
const prefix = 'wm-review-v2/';
const byId = new Map(rows.map(row => [row.case_id,row]));
const sources = ['回放观察','实际操作日志','相机轨迹文件'];
const causes = ['待核实','模型生成','引擎或脚本','采集或编码'];
const clockText = seconds => Math.floor(seconds/60).toString().padStart(2,'0')+':'+(seconds%60).toFixed(1).padStart(4,'0');
const opts = values => values.map(v=>'<option>'+esc(v)+'</option>').join('');
function read(key, fallback=null) {
  try {return JSON.parse(localStorage.getItem(prefix+key)) ?? fallback} catch {return fallback}
}
function put(key,value) {localStorage.setItem(prefix+key,JSON.stringify(value))}
function entries(group) {
  return Object.keys(localStorage).filter(k=>k.startsWith(prefix+group)).map(k=>read(k.slice(prefix.length))).filter(Boolean);
}
function downloadFile(name,value) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
}
function attempt(action,status) {
  try {Promise.resolve(action()).catch(e=>{$(status).textContent=e.message||'保存失败。'})} catch(e){$(status).textContent=e.message || '保存失败，请检查浏览器存储。'}
}
function ts(text) {
  const m=String(text||'').match(/^(\d+):(\d+(?:\.\d+)?)/);
  return m ? Number(m[1])*60+Number(m[2]) : null;
}
function seekVideo(video,t) {
  const jump=()=>{
    if(!Number.isFinite(video.duration)||t>video.duration+.2) return;
    video.currentTime=Math.min(t,Math.max(0,video.duration-.05));video.pause();
  };
  if(video.readyState) jump();else video.addEventListener('loadedmetadata',jump,{once:true});
}
const presented=new WeakMap();
function trackFirstFrame(video) {
  const ready=new Promise(resolve=>{
    if(video.requestVideoFrameCallback)video.requestVideoFrameCallback(()=>resolve(true));
    else video.addEventListener('loadeddata',()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))),{once:true});
  });
  presented.set(video,ready);
}
async function frame(video) {
  if(video.readyState<2||video.seeking) throw Error('请等待当前帧加载后再取证。');
  video.pause();
  const source=video.currentSrc, marker=presented.get(video);
  if(marker&&!await Promise.race([marker,new Promise(resolve=>setTimeout(()=>resolve(false),2500))]))throw Error('首帧尚未呈现，请播放或拖动后再钉选。');
  if(video.seeking||video.currentSrc!==source)throw Error('画面已切换，请重新钉选。');
  const canvas=document.createElement('canvas');canvas.width=360;canvas.height=Math.round(360*video.videoHeight/video.videoWidth);
  canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
  return {time:video.currentTime,image:canvas.toDataURL('image/jpeg',.72)};
}
function pins(row){return read('pin/'+row.case_id)}
function caseEvents(row) {
  const list=[];
  if(row.case_id==='WM_001') {
    for(const [time,name] of [[0,'起点 · 展柜初始状态'],[5,'前进（至 00:22）'],[30,'左右换位（至 00:48）'],[56,'转向后回正（至 01:04）'],[68,'后退回入口一带']]) list.push({time,name,source:'原人工记录 · 回放观察'});
  }
  const t=ts(row.timecode);
  if(t!==null) list.push({time:t,name:'原片取证 '+row.timecode,source:'飞书人工记录'});
  return list.concat(entries('event/'+row.case_id+'/')).sort((a,b)=>a.time-b.time);
}
function showCaseTools(row) {
  const p=pins(row);
  $('exportCase').onclick=()=>downloadFile(row.case_id+'-取证.json',{
    sample:row.case_id,sourceProduct:row.source_model,source:row.record_url,video:row.video_url,
    originalKeyScore:row.human_gt??null,originalNote:row.human_note,reference:p,events:caseEvents(row),localAdjudication:override(row)
  });
  $('reference').innerHTML=p?'<img alt="钉选的原片参考帧" src="'+esc(p.image)+'"><div class="framecaption">参考时刻 '+clockText(p.time)+'</div><button id="backRef">回到参考时刻</button>':'<p class="meta">在转身或遮挡前钉选一帧，和返回后的原片并排核对。</p>';
  if(p) $('backRef').onclick=()=>seekVideo($('clip'),p.time);
  const events=caseEvents(row);
  $('timeline').innerHTML=events.length?events.map((e,i)=>'<div class="chips"><button class="chip-link" data-event="'+i+'">'+clockText(e.time)+'　'+esc(e.name)+'</button><span class="meta">'+esc([e.source,e.cause,e.operation,e.logRef,e.inputTime!=null?'操作 '+clockText(e.inputTime):'',e.refTime!=null?'参考 '+clockText(e.refTime):''].filter(Boolean).join(' · '))+'</span></div>').join(''):'<p class="meta">本条暂无时间点，可播放原片后添加。</p>';
  $('timeline').querySelectorAll('button').forEach(b=>b.onclick=()=>{seekVideo($('clip'),events[b.dataset.event].time);$('clip').scrollIntoView({block:'center',behavior:'instant'})});
  $('blindCase').disabled=!partners(row).length;
  $('blindCase').title=$('blindCase').disabled?'暂无同题同核查项的跨产品配对':'';
}
const originalCase=openCase;
openCase=function(id){
  originalCase(id);if(!current)return;trackFirstFrame($('clip'));
  $('markForm').replaceChildren();$('markStatus').textContent='';showCaseTools(current);machineControls();
};
$('pin').onclick=()=>attempt(async()=>{
  const row=current,p=await frame($('clip'));
  if(current!==row||!$('caseModal').open)return;
  put('pin/'+row.case_id,p);showCaseTools(current);
  $('markStatus').textContent='参考帧已保存在此浏览器。';
},'markStatus');
$('mark').onclick=()=>attempt(()=>{
  const v=$('clip');if(v.readyState<2||v.seeking)throw Error('请等待画面就绪。');
  v.pause();const time=v.currentTime,row=current,reference=pins(row);
  $('markForm').innerHTML='<h3>取证时刻 '+clockText(time)+'</h3><div class="form-grid"><label>操作或轨迹<input id="op" placeholder="例如后退回到入口"></label><label>操作证据来源<select id="origin">'+opts(sources)+'</select></label><label>操作发生时刻（秒，可留空）<input id="inputTime" type="number" min="0" step="0.01" placeholder="有对齐依据时填写"></label><label>日志或轨迹凭据（采用时填写）<input id="logRef" placeholder="文件名或对应记录"></label><label>现象<input id="phen" placeholder="哪一处发生了什么变化"></label><label>归因判断<select id="cause">'+opts(causes)+'</select></label></div><button id="saveMark" class="btn-primary">保存时间点</button>';
  $('saveMark').onclick=()=>attempt(()=>{
    const name=$('phen').value.trim();if(!name)throw Error('请填写可观察的具体现象。');
    const source=$('origin').value, logRef=$('logRef').value.trim();
    const inputTime=$('inputTime').value===''?null:Number($('inputTime').value);
    if(inputTime!==null&&(!Number.isFinite(inputTime)||inputTime<0||inputTime>time+.05))throw Error('操作时刻须在本条可见响应之前或同一时刻。');
    if(source!=='回放观察'&&!logRef)throw Error('请填写日志或轨迹的凭据位置。');
    put('event/'+row.case_id+'/'+crypto.randomUUID(),{time,name,source,logRef,inputTime,cause:$('cause').value,operation:$('op').value.trim(),refTime:reference?.time??null});
    $('markForm').replaceChildren();showCaseTools(row);$('markStatus').textContent='时间点已保存，点击现象可回到原片。';
  },'markStatus');
},'markStatus');

function partners(row) {
  return !row?.dim?[]:rows.filter(r=>r.card===row.card&&r.dim===row.dim&&r.source_model!==row.source_model&&r.video_url!==row.video_url);
}
function allowedPair(ids) {
  return Array.isArray(ids)&&ids.length===2&&partners(byId.get(ids[0])).some(r=>r.case_id===ids[1]);
}
const rule='试行 v1 · 0–3 分';
const optionScores='<option value="">请选择</option><option value="na">题目不适用</option><option value="?">证据不足</option>'+[0,1,2,3].map(x=>'<option value="'+x+'">'+x+' 分</option>').join('');
const p0s=['无','核心交互失效','严重穿模','空间结构塌缩'];
const prefLabels={A:'A 更好',tie:'持平',B:'B 更好'};
function statsFor(side) {
  const validScores=side.scores.filter(Number.isInteger);
  if(!validScores.length||side.scores.includes('?'))return {raw:null,total:null,why:'证据不足，暂缓总分'};
  const raw=validScores.reduce((a,b)=>a+b,0)/validScores.length;
  const reasons=[];
  if(side.p0!=='无')reasons.push(side.p0);
  side.scores.slice(0,3).forEach((s,i)=>{if(s===0)reasons.push(axes[i]+' 0 分')});
  const coreLow=side.scores.slice(0,3).some(s=>s===1);
  const cap=reasons.length?1:coreLow?2:3;
  return {raw,total:Math.min(raw,cap),why:reasons.length?reasons.join('、')+'，上限 1':coreLow?'核心维度 1 分，上限 2':'未触发封顶'};
}
function comparable(x,y) {
  return x.scores.every((v,i)=>(v==='na')===(y.scores[i]==='na'))&&statsFor(x).total!==null&&statsFor(y).total!==null;
}
function direction(a,b){return a>b?'A':a<b?'B':'tie'}
function reasonsFor(ballots){
  if(ballots.some(b=>!b))return [];
  const [one,two]=ballots,flags=new Set();
  if(one.pref!==two.pref) flags.add('两位评审整体偏好不同');
  for(const [index,b] of ballots.entries()){
    const [a,z]=b.sides;
    if(!comparable(a,z))flags.add('可评范围或证据需复核');
    else if(direction(statsFor(a).total,statsFor(z).total)!==b.pref)flags.add('评审 '+(index+1)+' 的整体偏好与量化方向不同');
  }
  for(let i=0;i<2;i++){
    const a=one.sides[i],b=two.sides[i];
    if(a.p0!==b.p0)flags.add('P0 判定不同');
    if(a.scores.some((v,j)=>v!==b.scores[j]))flags.add('维度评分不同');
  }
  return [...flags];
}
function ballotsFor(s){return [1,2].map(n=>read('ballot/'+s.id+'/'+n))}
let activeSession,seat=1;
function sessionUrl(s,n){
  const u=new URL(location.href);u.hash='';u.search='';u.searchParams.set('review',[s.id,...s.ids,n].join('.'));return u.href;
}
function showBlind(){
  if($('caseModal').open)$('caseModal').close();
  if(!$('blind').open)$('blind').showModal();
  $('blind').scrollTop=0;
}
function setup(anchor) {
  showBlind();
  const start=anchor?.case_id||'WM_001';
  const pool=rows.filter(r=>partners(r).length);
  $('blindBody').innerHTML='<p class="report-intro">组织者选同题、同核查项的两条原片。生成后，两位评审分别打开自己的匿名入口。</p><div class="form-grid"><label>基准样本<select id="pairLeft">'+pool.map(r=>'<option value="'+r.case_id+'">'+esc(r.case_id+' · '+r.card+' · '+r.model)+'</option>').join('')+'</select></label><label>同题对照<select id="pairRight"></select></label></div><p class="meta">按同题和核查项匹配。请在原片与输入记录中确认动作和观察机会可比。</p><div class="tools"><button id="makePair" class="btn-primary">生成匿名评审入口</button></div><p id="blindStatus" role="status"></p>';
  function update(){
    $('pairRight').innerHTML=partners(byId.get($('pairLeft').value)).map(r=>'<option value="'+r.case_id+'">'+esc(r.case_id+' · '+r.model+' · '+r.attempt)+'</option>').join('');
  }
  $('pairLeft').value=start;update();$('pairLeft').onchange=update;
  $('makePair').onclick=()=>attempt(()=>{
    const ids=[$('pairLeft').value,$('pairRight').value];
    if(!allowedPair(ids))throw Error('请选择同题、同核查项且来源不同的样本。');
    if(crypto.getRandomValues(new Uint8Array(1))[0]%2)ids.reverse();
    const s={id:crypto.randomUUID(),ids};put('session/'+s.id,s);lobby(s);
  },'blindStatus');
}
function lobby(s){
  activeSession=s;showBlind();
  const votes=ballotsFor(s);
  $('blindBody').innerHTML='<p>'+esc(byId.get(s.ids[0]).card)+'</p><p class="meta">分发两条独立链接。各自提交后下载评审单，交给组织者在此合并。共用浏览器时分别进入两个席位。</p><div class="tools">'+[1,2].map(n=>'<a class="chip-link" target="_blank" rel="noopener" href="'+esc(sessionUrl(s,n))+'">评审 '+n+' 独立链接 ↗</a><button data-seat="'+n+'">本机进入席位 '+n+'</button>').join('')+'</div><label class="field">导入同配对评审单<input type="file" accept=".json" id="loadBallot"></label><p id="blindStatus" role="status"></p><div id="pairResult"></div>';
  $('blindBody').querySelectorAll('[data-seat]').forEach(b=>b.onclick=()=>ballotView(s,Number(b.dataset.seat)));
  $('loadBallot').onchange=async e=>{
    try{
      const f=e.target.files[0];if(!f)return;
      const b=JSON.parse(await f.text());validateBallot(b,s);
      const key='ballot/'+s.id+'/'+b.seat,old=read(key);
      if(old&&JSON.stringify(old)!==JSON.stringify(b))throw Error('该席位已有不同提交，请核对配对及文件。');
      put(key,b);lobby(s);renderQueue();$('blindStatus').textContent='评审单已合并。';
    }catch(err){$('blindStatus').textContent=err.message}
  };
  if(votes.every(Boolean)) results(s,votes);
  else $('pairResult').textContent='已收到 '+votes.filter(Boolean).length+' / 2 份评审单。';
}
function sideForm(row,i) {
  return '<section class="blind-side"><h3>样本 '+('AB'[i])+'</h3><video controls playsinline preload="metadata" src="'+esc(row.video_url)+ '"></video><button class="pinBlind">钉选本侧参考帧</button><div class="blindRef"></div><div class="score-fields">'+axes.map((name,j)=>'<label>'+name+(j===parentAxis[row.dim]?' · 主测':'')+'<select class="score">'+optionScores+'</select></label>').join('')+'</div><label>严重失效<select class="p0">'+opts(p0s)+'</select></label><div class="tools"><button class="stamp">抓取当前时刻</button><span class="stampText meta">待打点</span></div><label>时间点现象与归因<textarea class="note" rows="2" placeholder="写观察到的变化；归因未确定可写待核实"></textarea></label></section>';
}
function validateBallot(b,s){
  if(!b||b.schema!==1||b.session!==s.id||!Array.isArray(b.ids)||b.ids.join()!==s.ids.join()||![1,2].includes(b.seat)||!Object.hasOwn(prefLabels,b.pref)||!Array.isArray(b.sides)||b.sides.length!==2)throw Error('评审单与当前配对或格式不符。');
  b.sides.forEach((side,i)=>{
    if(!Array.isArray(side.scores)||side.scores.length!==6||!side.scores.every(v=>valid(v)||v==='na'||v==='?')||side.scores[parentAxis[byId.get(s.ids[i]).dim]]==='na')throw Error('请填写六项状态；本题主测维度须打分或标记证据不足。');
    if(side.refTime!=null&&(!Number.isFinite(side.refTime)||side.refTime<0))throw Error('参考时刻无效。');
    if(!p0s.includes(side.p0)||typeof side.note!=='string'||!side.note.trim()||!Number.isFinite(side.time)||side.time<0)throw Error('两侧均需抓取当前时刻并记录现象和归因。');
  });
}
function ballotView(s,n) {
  activeSession=s;seat=n;showBlind();
  const old=read('ballot/'+s.id+'/'+n);
  if(old){
    $('blindBody').innerHTML='<h3>席位 '+n+' 已提交</h3><p>评审单已保存在当前浏览器，可下载给组织者合并。</p><button id="outBallot">下载本席评审单</button>';
    $('outBallot').onclick=()=>downloadFile('世界模型评审单-'+s.id+'-'+n+'.json',old);
    if(!new URLSearchParams(location.search).has('review')){
      const back=document.createElement('button');back.textContent='回组织者视图';back.onclick=()=>lobby(s);$('blindBody').append(back);
    }
    return;
  }
  const pair=s.ids.map(id=>byId.get(id));
  $('blindBody').innerHTML='<p><b>'+esc(pair[0].card)+'</b>　席位 '+n+' · 主测 '+esc(pair[0].dim)+'</p><p class="meta">先看完整操作，再分项取证。3 分达成目标，2 分有局部瑕疵，1 分明显影响任务，0 分关键任务失败。只评同题可观察的维度。</p><details><summary>'+rule+' 算分规则</summary>适用维度等权。任一核心维度 0 分或 P0 时总分最高 1；任一核心维度 1 分时最高 2。不适用项退出分母，证据不足暂缓总分。仅在两侧适用项一致时对比总分。</details><div class="blind-grid">'+pair.map(sideForm).join('')+'</div><label class="field">独立整体 GSB<select id="overall"><option value="">请选择</option><option value="A">A 更好</option><option value="tie">持平</option><option value="B">B 更好</option></select></label><button id="submitVote" class="btn-primary">提交本席评审</button><p class="notice" id="blindStatus" role="status"></p>';
  const sides=[...$('blindBody').querySelectorAll('.blind-side')];
  for(const el of sides)trackFirstFrame(el.querySelector('video'));
  for(const el of sides) el.querySelector('.pinBlind').onclick=()=>attempt(async()=>{
    const p=await frame(el.querySelector('video'));el.dataset.refTime=p.time;
    el.querySelector('.blindRef').innerHTML='<img alt="匿名样本参考帧" src="'+p.image+'"><span>参考 '+clockText(p.time)+'</span>';
  },'blindStatus');
  for(const el of sides) el.querySelector('.stamp').onclick=()=>{
    const v=el.querySelector('video');if(v.readyState<2||v.seeking){$('blindStatus').textContent='请等待当前帧就绪。';return}
    v.pause();el.dataset.time=v.currentTime;el.querySelector('.stampText').textContent=clockText(v.currentTime);
  };
  $('submitVote').onclick=()=>attempt(()=>{
    const b={schema:1,session:s.id,ids:s.ids,seat:n,pref:$('overall').value,sides:sides.map(el=>({
      scores:[...el.querySelectorAll('.score')].map(x=>/^\d$/.test(x.value)?Number(x.value):x.value),
      p0:el.querySelector('.p0').value,note:el.querySelector('.note').value.trim(),time:Number(el.dataset.time),refTime:el.dataset.refTime===undefined?null:Number(el.dataset.refTime)
    }))};
    if(!b.pref)throw Error('请先独立选择整体 GSB。');
    validateBallot(b,s);if(read('ballot/'+s.id+'/'+n))throw Error('本席位已有提交，请刷新。');
    put('ballot/'+s.id+'/'+n,b);ballotView(s,n);renderQueue();
  },'blindStatus');
}
function revealClip(id,time){
  $('blind').close();openCase(id);seekVideo($('clip'),time);
}
function results(s,votes) {
  const flags=reasonsFor(votes),decision=read('result/'+s.id);
  const names=s.ids.map(id=>byId.get(id).source_model);
  let html='<div class="results"><h3>揭盲与仲裁</h3><p>A · '+esc(names[0])+'　 B · '+esc(names[1])+'</p><p>'+rule+'。各维度 GSB 由符号方向计算，同分持平。</p></div>';
  votes.forEach((b,n)=>{
    html+='<section class="subpanel"><h3>评审 '+(n+1)+'　整体 GSB · '+prefLabels[b.pref]+'</h3><div class="table-scroll"><table><thead><tr><th>维度</th><th>A</th><th>B</th><th>维度 GSB</th></tr></thead><tbody>';
    axes.forEach((axis,j)=>{
      const a=b.sides[0].scores[j],z=b.sides[1].scores[j];
      const label=v=>v==='na'?'不适用':v==='?'?'证据不足':v;
      html+='<tr><td>'+axis+'</td><td>'+label(a)+'</td><td>'+label(z)+'</td><td>'+(valid(a)&&valid(z)?prefLabels[direction(a,z)]:'—')+'</td></tr>';
    });
    html+='</tbody></table></div>';
    b.sides.forEach((side,i)=>{
      const v=statsFor(side);
      html+='<p><b>'+('AB'[i])+'</b>　均分 '+(v.raw?.toFixed(2)??'—')+' → 最终 '+(v.total?.toFixed(2)??'—')+' · '+esc(v.why)+'</p><button class="chip-link" data-replay="'+i+'" data-time="'+side.time+'">'+clockText(side.time)+'　'+esc(side.note)+'</button>';
      if(side.refTime!=null)html+=' <button data-replay="'+i+'" data-time="'+side.refTime+'">参考 '+clockText(side.refTime)+'</button>';
    });
    html+='</section>';
  });
  html+='<p class="'+(flags.length?'warn':'results')+'">'+(flags.length?esc(flags.join(' · ')):'两席评分和偏好一致')+'</p>';
  if(decision) html+='<p class="results">已仲裁 · '+esc(decision.verdict)+' · '+esc(decision.note)+'</p>';
  else if(flags.length) html+='<label class="field">终审结论<select id="verdict">'+opts(['A 更好','持平','B 更好','证据不足，暂缓定论'])+'</select></label><label class="field">仲裁依据<input id="verdictNote" placeholder="说明采用的时间点、锚点和结论"></label><button id="finishPair">保存仲裁结论</button>';
  $('pairResult').innerHTML=html;
  $('pairResult').querySelectorAll('[data-replay]').forEach(b=>b.onclick=()=>revealClip(s.ids[Number(b.dataset.replay)],Number(b.dataset.time)));
  if($('finishPair'))$('finishPair').onclick=()=>attempt(()=>{
    const note=$('verdictNote').value.trim();if(!note)throw Error('请填写仲裁依据。');
    put('result/'+s.id,{verdict:$('verdict').value,note});lobby(s);renderQueue();
  },'blindStatus');
}
function renderQueue() {
  const last=$('queueType')?.value||'pairs';
  const sessions=entries('session/');
  const mode=$('mode').value;
  const diffs=rows.filter(r=>['yellow','red'].includes(alertFor(r,mode))&&!read('machine/'+mode+'/'+r.record_id));
  const pending=sessions.filter(s=>ballotsFor(s).every(Boolean)&&reasonsFor(ballotsFor(s)).length&&!read('result/'+s.id));
  $('queueBody').innerHTML='<div class="queue-summary"><select id="queueType" aria-label="队列类型"><option value="pairs">双人盲评</option><option value="machine">人机分歧（模拟）</option></select><span class="meta">'+pending.length+' 组双人待仲裁 · '+diffs.length+' 条当前机评待复核</span></div><div id="queueList"></div>';
  function list(){
    if($('queueType').value==='machine'){
      $('queueList').innerHTML='<p class="meta">使用明细区所选机评器 · '+esc(modeNames[mode==='spec'?1:0])+'。时间码来自人工证据。</p><ul class="pending-list">'+diffs.map(r=>'<li>'+chip(alertFor(r,mode))+' '+esc(r.case_id)+' · '+esc(r.dim)+' <button data-id="'+r.case_id+'">'+esc(r.timecode||'打开原片')+' 复核</button></li>').join('')+'</ul>';
      $('queueList').querySelectorAll('button').forEach(b=>b.onclick=()=>{
        const r=byId.get(b.dataset.id);openCase(r.case_id);if(ts(r.timecode)!==null)seekVideo($('clip'),ts(r.timecode));
      });
    }else{
      $('queueList').innerHTML=sessions.length?'<ul class="pending-list">'+sessions.slice().reverse().map(s=>{
        const b=ballotsFor(s),n=b.filter(Boolean).length;
        const status=n<2?'已收 '+n+'/2':read('result/'+s.id)?'已仲裁':reasonsFor(b).length?'待仲裁':'已一致';
        return '<li>'+esc(byId.get(s.ids[0]).card)+' · '+status+' <button data-session="'+s.id+'">查看配对</button></li>';
      }).join('')+'</ul>':'<p class="meta">本浏览器尚无配对。创建同题盲评后可在此查看进度和分歧。</p>';
      $('queueList').querySelectorAll('button').forEach(b=>b.onclick=()=>lobby(read('session/'+b.dataset.session)));
    }
  }
  $('queueType').value=last;$('queueType').onchange=list;list();
}
function machineControls() {
  document.getElementById('machineReview')?.remove();
  const mode=$('mode').value,status=alertFor(current,mode),key='machine/'+mode+'/'+current.record_id,old=read(key);
  if(!old&&!['red','yellow'].includes(status))return;
  const box=document.createElement('div');box.id='machineReview';box.className='subpanel';
  box.innerHTML=old?'<strong>人机分歧已复核（模拟）</strong><p>'+esc(old.note)+'</p>':'<strong>人机分歧复核 · '+esc(modeNames[mode==='spec'?1:0])+'</strong><label class="field">复核依据<input id="machineNote" placeholder="依据哪一帧，采纳或驳回哪项判断"></label><button id="resolveMachine">完成该机评器的复核</button>';
  $('caseModal').querySelector('.decision').after(box);
  if(!old)$('resolveMachine').onclick=()=>attempt(()=>{
    const note=$('machineNote').value.trim();if(!note)throw Error('请填写复核依据。');
    put(key,{note,time:$('clip').currentTime,score:gt(current),mode});machineControls();renderQueue();
  },'markStatus');
}

for(const id of ['mode','reset','save','undo'])$(id).addEventListener(id==='mode'?'change':'click',()=>{renderQueue();if(current&&$('caseModal').open)machineControls()});
function report() {
  const logs=entries('engineering/'),batches=entries('batch/');
  $('reportBody').innerHTML='<p class="report-intro">公开原片可用于观察交互与空间表现。工程判断另存实测凭据，固定集和增量集分别登记。以下记录仅保存在此浏览器。</p><div class="form-grid"><section class="subpanel"><h3>工程接入实测</h3><form id="engForm"><label class="field">产品<select name="product">'+opts([...new Set(rows.map(r=>r.source_model))])+'</select></label><label class="field">版本或训练节点<input name="version" required></label><label class="field">实测日期<input type="date" name="date" required></label><label class="field">业务场景<select name="scene">'+opts(['影视预演','空间设计','游戏交互','工业/驾驶仿真'])+'</select></label><label class="field">导出和编辑结果<select name="status">'+opts(['完成导出及编辑','可导出，编辑待验证','本次入口未找到导出','测试失败','证据不足'])+'</select></label><label class="field">资产格式、目标软件、编辑动作与证据位置<textarea name="evidence" required></textarea></label><button>保存工程记录</button></form></section><section class="subpanel"><h3>批次回归</h3><form id="batchForm"><label class="field">批次及版本<input name="batch" required></label><label class="field">样本集<select name="kind">'+opts(['固定核心集','动态增量集'])+'</select></label><label class="field">本批样本编号（空格或逗号隔开）<textarea name="ids" required placeholder="WM_001 WM_002"></textarea></label><label class="field">入选依据或变更说明<textarea name="note" required></textarea></label><button>保存批次</button></form></section></div><div id="reportList"></div><p id="reportStatus" role="status"></p><button id="exportReport">导出本机选型与回归记录</button>';
  $('reportList').innerHTML=logs.map(x=>'<p>'+esc([x.product,x.version,x.date,x.scene,x.status,x.evidence].join(' · '))+'</p>').join('')+batches.map(x=>'<p>'+esc(x.kind+' · '+x.batch+' · '+x.ids.length+' 条 / '+new Set(x.ids.map(id=>byId.get(id).card)).size+' 题 · '+x.note)+'</p>').join('');
  $('engForm').onsubmit=e=>{e.preventDefault();attempt(()=>{
    const data=Object.fromEntries(new FormData(e.target));put('engineering/'+crypto.randomUUID(),data);report();$('reportStatus').textContent='工程实测已保存。';
  },'reportStatus')};
  $('batchForm').onsubmit=e=>{e.preventDefault();attempt(()=>{
    const data=Object.fromEntries(new FormData(e.target)),ids=[...new Set(data.ids.toUpperCase().trim().split(/[\s,，、]+/))];
    if(!ids.every(id=>byId.has(id)))throw Error('请核对样本编号，批次只能引用本页可追溯记录。');
    put('batch/'+crypto.randomUUID(),{...data,ids});report();$('reportStatus').textContent='批次已保存。';
  },'reportStatus')};
  $('exportReport').onclick=()=>downloadFile('世界模型选型与回归.json',{scope:'当前浏览器',engineering:logs,batches});
}
$('blindCase').onclick=()=>setup(current);
$('blindHome').onclick=()=>setup(byId.get('WM_001'));
$('blindClose').onclick=()=>$('blind').close();
$('blind').onclose=()=>{$('blindBody').querySelectorAll('video').forEach(v=>{v.pause();v.removeAttribute('src');v.load()});renderQueue()};
window.addEventListener('storage',e=>{if(!e.key||e.key.startsWith(prefix)){renderQueue();if($('pairResult')&&$('blind').open)lobby(activeSession)}});
renderQueue();report();
$('caseModal').addEventListener('close',()=>{
  if(location.hash.startsWith('#WM_'))history.replaceState(null,'',location.pathname+location.search);
});
window.addEventListener('hashchange',()=>{
  if(!new URLSearchParams(location.search).has('review')&&byId.has(location.hash.slice(1)))openCase(location.hash.slice(1));
});
const requested=new URLSearchParams(location.search).get('review');
if(requested){
  const [id,a,b,n]=requested.split('.');
  document.querySelector('main').hidden=true;
  if(/^[\da-f-]{36}$/i.test(id)&&allowedPair([a,b])&&['1','2'].includes(n)){
    const s={id,ids:[a,b]};ballotView(s,Number(n));
    $('blindClose').textContent='结束查看';
    $('blind').addEventListener('close',()=>{const msg=document.createElement('p');msg.textContent='本席评审已关闭，刷新链接可重新进入。';document.body.append(msg)},{once:true});
  }else document.body.append('评审链接无效，请向组织者核对。');
}else if(location.hash.startsWith('#WM_')&&byId.has(location.hash.slice(1)))openCase(location.hash.slice(1));
