'use strict';
const $=id=>document.getElementById(id);
const node=(tag,txt,cls)=>{const el=document.createElement(tag);el.textContent=txt;if(cls)el.className=cls;return el};
const opt=(value,label=value)=>new Option(label,value);
const msg=text=>{ $('message').textContent=text; $('message').hidden=!text };
const fail=e=>msg('操作未完成 · '+(e.message||e));
function safe(fn){return async(...args)=>{try{await fn(...args)}catch(e){fail(e)}}}
let rows=[],active='',view='review',loaded='',loadToken=0,url='',diffIndex=-1,changes=0;
const row=()=>rows.find(r=>r.sample_id===active);
const tags=r=>[...(r.review?.annotation_error_type||[]).map(t=>'原标注 / '+t),...(r.review?.ai_error_type||[]).map(t=>'AI / '+t)];
const batchRows=()=>rows.filter(r=>!$('batch').value||r.batch_id===$('batch').value);
const visible=()=>batchRows().filter(r=>(!$('state').value||status(r)===$('state').value)&&(!$('tag').value||tags(r).includes($('tag').value)));
const bad=r=>Boolean(r.review?.ai_error_type.length);
function draft(r) {
  return r.draft ||= {decision:'',final_caption:'',annotation_error_type:[],ai_error_type:[],timestamp:[],review_reason:'',notes:'',checked:false,...structuredClone(r.review||{})};
}
function save(r) {
  $('saveState').textContent='正在保存…';
  return writeRows([structuredClone(r)]).then(()=>{$('saveState').textContent='已自动保存至本机'}).catch(e=>{$('saveState').textContent='保存失败，请检查浏览器存储';fail(e);throw e});
}
const time=t=>{const ms=Math.floor(Math.max(0,t||0)*1000+0.001);return String(Math.floor(ms/60000)).padStart(2,'0')+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0')};
function updateClock() {const v=$('video');$('clock').textContent=time(v.currentTime)+' / '+(Number.isFinite(v.duration)?time(v.duration):'—')}
function mediaUI(ready,text) {
  $('videoState').textContent=text;
  for(const id of ['commit','checkedVideo','stamp','rate']) $(id).disabled=!ready;
  for(const id of ['frameBack','frameNext']) $(id).disabled=!ready||!(Number(row()?.fps)>0);
}
async function loadVideo(r) {
  const ticket=++loadToken;
  loaded=r?.sample_id||'';
  const v=$('video'); v.onloadeddata=v.onerror=null;v.pause();v.removeAttribute('src');v.load();
  if(url) URL.revokeObjectURL(url);url='';
  mediaUI(false,'正在匹配视频…'); updateClock();
  if(!r)return;
  const file=r.local_name?await readStore('media',r.sample_id):null;
  if(ticket!==loadToken)return;
  const src=file?(url=URL.createObjectURL(file)):sourceUrl(r);
  if(!src){mediaUI(false,'未匹配视频，请选择与 Sample ID 或 video_path 文件名一致的视频。');return}
  v.onloadeddata=()=>{if(ticket===loadToken){mediaUI(true,'已关联 · '+(r.local_name||r.video_path));v.playbackRate=Number($('rate').value);updateClock()}};
  v.onerror=()=>{if(ticket===loadToken){mediaUI(false,'视频加载失败，请重新匹配。');$('checkedVideo').checked=false;draft(r).checked=false;save(r).catch(fail)}};
  v.src=src;v.load();
}
function diffRender(r) {
  const panels=[$('original'),$('modified')];panels.forEach(p=>p.replaceChildren());
  changes=0;diffIndex=-1;
  for(const part of groupDiff(r.original_caption,r.ai_caption)){
    if('same' in part){panels.forEach(p=>p.append(document.createTextNode(part.same)));continue}
    for(const [i,key] of ['del','add'].entries()){
      const span=node('span',part[key],'marker '+key);span.dataset.pos=changes;panels[i].append(span);
    }
    changes++;
  }
  $('diffCount').textContent=changes?changes+' 处修改':'未发生文本修改 · 待人工核对完整内容';
  $('backDiff').disabled=$('nextDiff').disabled=!changes;
  document.body.classList.toggle('on',$('highlight').checked);
}
function jumpDiff(dir) {
  diffIndex=diffIndex<0?(dir>0?0:changes-1):(diffIndex+dir+changes)%changes;
  document.querySelectorAll('.focusDiff').forEach(s=>s.classList.remove('focusDiff'));
  document.querySelectorAll('[data-pos="'+diffIndex+'"]').forEach(s=>{s.classList.add('focusDiff');const p=s.parentElement;p.scrollTop+=s.getBoundingClientRect().top-p.getBoundingClientRect().top-p.clientHeight/3});
  $('diffCount').textContent='第 '+(diffIndex+1)+' / '+changes+' 处修改';
}
function showDraft(r) {
  const d=draft(r);
  [...$('choices').children].forEach(el=>el.classList.toggle('chosen',el.textContent===d.decision));
  $('final').value=d.decision===decisions[0]?r.ai_caption:d.decision===decisions[1]?r.original_caption:d.decision===decisions[2]?d.final_caption:'';
  $('final').readOnly=d.decision!==decisions[2];$('reason').value=d.review_reason;$('notes').value=d.notes;
  $('checkedVideo').checked=d.checked;
  for(const [id,k] of [['annotation','annotation_error_type'],['ai','ai_error_type']]) $(id).querySelectorAll('input').forEach(c=>c.checked=d[k].includes(c.value));
  $('stamps').replaceChildren(...d.timestamp.map(t=>{const b=node('button',t+' ×');b.title='移除此时间码';b.onclick=safe(async()=>{d.timestamp=d.timestamp.filter(x=>x!==t);showDraft(r);await save(r)});return b}));
}
function selectDecision(value) {
  const r=row(),d=draft(r);d.decision=value;
  if(value===decisions[2]&&!d.final_caption)d.final_caption=r.ai_caption;
  showDraft(r);return save(r);
}
function choose(id) {
  active=id||'';localStorage.setItem('caption-review-active',active);
  render();
}
function step(dir){const list=visible(),i=list.findIndex(r=>r.sample_id===active);if(list[i+dir])choose(list[i+dir].sample_id)}
function render(force=false) {
  const list=visible(),r=list.find(r=>r.sample_id===active)||list[0];active=r?.sample_id||'';
  for(const id of ['review','cases','stats']) $(id).hidden=id!==view;
  document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
  $('state').disabled=view==='stats';$('tag').disabled=view==='stats';
  const s=stats(batchRows());$('overview').hidden=view==='stats';
  $('overview').replaceChildren(...[['待复核',s.pending],['已复核（含退回）',s.done],['机改采纳率',rate(s.adopted,s.proposed)]].map(([name,value])=>{const el=node('span',name);el.append(node('b',value));return el}));
  $('overview').title='采纳率：直接采纳机改的条数 / 已复核且两稿有差异的条数';
  if(view==='stats'){dashboard();return}if(view==='cases'){caseList();return}
  $('count').textContent=list.length;$('detail').hidden=!r;$('empty').hidden=!!r;
  $('queue').replaceChildren(...list.map(item=>{
    const b=node('button',item.title||item.sample_id,item===r?'selected':'');b.append(node('small',item.sample_id+' · '+status(item)+(!item.local_name&&!sourceUrl(item)?' · 待匹配视频':'')));b.onclick=()=>choose(item.sample_id);return b;
  }));
  if(!r){if(loaded)loadVideo(null).catch(fail);return}
  $('sid').textContent=r.batch_id+' / '+r.sample_id;$('title').textContent=r.title||r.sample_id;
  $('committed').textContent=r.review?'已确认 · '+r.review.decision:'待人工确认';
  $('prev').disabled=r===list[0];$('next').disabled=r===list.at(-1);
  $('suggestion').textContent=r.ai_suggestion||'未提供建议';$('fps').value=r.fps;
  if(loaded!==active||force){diffRender(r);loadVideo(r).catch(fail)}
  showDraft(r);
}
async function commit() {
  const r=row(), d=draft(r),v=$('video');
  if(loaded!==active||v.error||v.readyState<2||!d.checked)throw Error('请回看视频并勾选完整 Caption 核对项');
  if(!d.decision)throw Error('请选择人工复核结果');
  if(d.decision===decisions[2]&&!d.final_caption.trim())throw Error('请输入人工修正后的 Caption');
  if((d.ai_error_type.length||d.annotation_error_type.length||d.decision===decisions[3])&&!d.review_reason.trim())throw Error('请填写判定依据，用于后续回查');
  const review={...structuredClone(d),final_caption:$('final').value,reviewed_at:new Date().toISOString()};
  const updated={...r,review};
  await writeRows([updated]);r.review=review;
  msg(r.sample_id+' · 已确认'+review.decision);render();
}
function batches() {
  const previous=$('batch').value;
  $('batch').replaceChildren(opt('','全部批次'),...[...new Set(rows.map(r=>r.batch_id))].map(b=>opt(b)));
  $('batch').value=previous;
}
function caseList() {
  const panel=$('cases'),items=visible().filter(bad);panel.replaceChildren(node('h2','Badcase 档案 · '+items.length));
  if(!items.length)panel.append(node('p','当前筛选下暂无人工确认的 AI 错误。'));
  for(const r of items){
    const box=node('section','','case'),b=node('button','打开样本');b.onclick=()=>{view='review';choose(r.sample_id)};
    box.append(node('h3',r.sample_id+' · '+r.review.ai_error_type.join('、')),node('p',r.review.review_reason,'caseText'),node('small',r.review.timestamp.join('、')+'  '+(r.prompt_version||'')),b);
    const evidence=node('details','');evidence.append(node('summary','查看已确认的三稿与证据'));
    for(const [label,text] of [['原始 Caption',r.original_caption],['AI 修改稿',r.ai_caption],['人工确认稿',r.review.final_caption||'已退回，待重标'],['错误分类',tags(r).join('、')],['备注',r.review.notes||'—']]) evidence.append(node('h3',label),node('p',text,'caseText'));
    box.append(evidence);panel.append(box);
  }
}
const rate=(a,b)=>b?(100*a/b).toFixed(1)+'%':'—';
function dashboard(){
  const panel=$('stats'),scope=batchRows(),s=stats(scope);
  panel.replaceChildren(node('h2','批次质量看板'));const grid=node('div','','metrics');
  for(const [label,value,base] of [['样本总量',s.total,'当前批次范围'],['已复核',s.done,'含退回'],['待复核',s.pending,'尚无人工判定'],['完成率',rate(s.done,s.total),s.done+' / '+s.total+' 条'],['机改采纳率',rate(s.adopted,s.proposed),s.adopted+' / '+s.proposed+' 条已复核有改动样本'],['退回率',rate(s.returned,s.done),s.returned+' / '+s.done+' 条已复核'],['AI 误改',s.mis,'误改正常内容 / 已复核 '+s.done],['AI 漏检',s.missed,'漏检错误内容 / 已复核 '+s.done]]){
    const el=node('div','','metric');el.append(node('span',label),node('strong',value),node('small',base));grid.append(el);
  }
  panel.append(grid,node('small','采纳率衡量人工对整份机改稿的直接采纳。模型准确率需另行评测。'),node('h3','错因分布'));
  const counts=new Map();scope.forEach(r=>tags(r).forEach(t=>counts.set(t,(counts.get(t)||0)+1)));
  panel.append(node('p',counts.size?[...counts].sort((a,b)=>b[1]-a[1]).map(([t,n])=>t+' '+n+' 条（'+rate(n,s.done)+'）').join('　'):'暂无已确认错因'));
  panel.append(node('small','按已复核样本计数，每条可有多个错因。'),node('h3','批次质量变化 · 按批次 ID 自然排序'));
  const table=node('table',''); const line=(cells,tag)=>{const tr=node('tr','');cells.forEach(c=>tr.append(node(tag,c)));table.append(tr)};
  line(['批次','已复核 / 总量','采纳 / 有改动','退回 / 已复核','误改 / 漏检'], 'th');
  for(const b of [...new Set(scope.map(r=>r.batch_id))].sort((a,b)=>a.localeCompare(b,'zh',{numeric:true}))){const v=stats(scope.filter(r=>r.batch_id===b));line([b,v.done+' / '+v.total,rate(v.adopted,v.proposed)+' · '+v.adopted+'/'+v.proposed,rate(v.returned,v.done)+' · '+v.returned+'/'+v.done,v.mis+' / '+v.missed],'td')}
  panel.append(table);
}
async function importFiles(files) {
  const parts=[];
  for(const f of files){try{parts.push({name:f.name,records:await readRows(f)})}catch(e){throw Error(f.name+' · '+e.message)}}
  const all=normalize(assembleFiles(parts),rows.map(r=>r.sample_id));
  await writeRows(all,[],true);rows.push(...all);batches();
  $('batch').value=$('state').value=$('tag').value='';view='review';choose(all[0].sample_id);rememberFilters();
  const missing=all.filter(r=>!sourceUrl(r));
  msg('已导入 '+all.length+' 条。'+(missing.length?'待匹配本地视频 '+missing.length+' 条：'+missing.map(r=>r.sample_id).join('、'):'视频地址将在打开样本时校验。'));
}
async function attach(files) {
  const links=new Map(),issues=[];
  for(const file of files){
    const found=matchVideo(file,rows);
    if(found.length!==1){issues.push(file.name+' · '+(found.length?'对应多个样本':'无匹配样本'));continue}
    const id=found[0].sample_id;
    if(links.has(id))throw Error(id+' 匹配了多个文件，请一次选择一个对应视频');
    links.set(id,file);
  }
  const updates=[];
  for(const [id,file] of links){
    const old=rows.find(r=>r.sample_id===id);
    if(old.review){issues.push(id+' 已确认；请使用新 Sample ID 导入替换素材以保留原判定');links.delete(id);continue}
    updates.push({...old,local_name:file.name,video_path:old.video_path||file.name,draft:{...draft(old),checked:false,timestamp:[]}});
  }
  await writeRows(updates,[...links]);updates.forEach(r=>Object.assign(rows.find(x=>x.sample_id===r.sample_id),r));
  render(true);msg('已关联 '+updates.length+' 个本地视频。'+issues.join('\n'));
}
function exportData() {
  const label=$('scope').value;
  let list=batchRows(),columns=fields;
  if(label==='退回样本清单')list=list.filter(r=>status(r)==='退回');
  if(label==='Badcase 清单'||label==='PE 正反例')list=list.filter(r=>bad(r)&&(!$('tag').value||tags(r).includes($('tag').value)));
  let data=list.map(result);
  if(label==='PE 正反例'){
    columns=['sample_id','batch_id','prompt_version','input_caption','negative','positive','ai_error_type','review_reason','timestamp','video_path'];
    data=list.filter(r=>status(r)!=='退回'&&r.review.final_caption&&r.ai_caption!==r.review.final_caption).map(r=>({sample_id:r.sample_id,batch_id:r.batch_id,prompt_version:r.prompt_version,input_caption:r.original_caption,negative:r.ai_caption,positive:r.review.final_caption,ai_error_type:r.review.ai_error_type,review_reason:r.review.review_reason,timestamp:r.review.timestamp,video_path:r.video_path}));
  }
  downloadRows(data,$('format').value,label,columns);$('exportBox').close();msg('已导出 '+data.length+' 条 · '+label);
}
function bind(){
  for(const [id,values,key,prefix] of [['annotation',annotationTags,'annotation_error_type','原标注'],['ai',aiTags,'ai_error_type','AI']]){
    for(const t of values){const l=node('label',''),c=document.createElement('input');c.type='checkbox';c.value=t;l.append(c,document.createTextNode(t));$(id).append(l);
      c.onchange=safe(async()=>{const r=row();draft(r)[key]=[...$(id).querySelectorAll(':checked')].map(x=>x.value);await save(r)});
    }
  }
  $('tag').append(opt('','全部错因'),...[...annotationTags.map(t=>'原标注 / '+t),...aiTags.map(t=>'AI / '+t)].map(t=>opt(t)));
  for(const d of decisions){const b=node('button',d);b.onclick=safe(()=>selectDecision(d));$('choices').append(b)}
  for(const id of ['batch','state','tag']) $(id).onchange=()=>{render();rememberFilters()};
  for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>{view=b.dataset.view;if(view!=='review')$('video').pause();render()};
  for(const [id,key] of [['final','final_caption'],['reason','review_reason'],['notes','notes'],['checkedVideo','checked']]) $(id).oninput=safe(async()=>{const r=row();draft(r)[key]=id==='checkedVideo'?$(id).checked:$(id).value;await save(r)});
  $('files').onchange=safe(async e=>{const f=[...e.target.files];e.target.value='';if(f.length)await importFiles(f)});
  $('videos').onchange=safe(async e=>{const f=[...e.target.files];e.target.value='';if(f.length)await attach(f)});
  $('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
  $('commit').onclick=safe(commit);$('openExport').onclick=()=>$('exportBox').showModal();$('cancel').onclick=()=>$('exportBox').close();$('download').onclick=safe(exportData);
  $('backDiff').onclick=()=>jumpDiff(-1);$('nextDiff').onclick=()=>jumpDiff(1);
  $('highlight').onchange=()=>document.body.classList.toggle('on',$('highlight').checked);
  for(const [a,b] of [['original','modified'],['modified','original']])$(a).onscroll=()=>{
    if(!$('sync').checked)return;
    const max=$(a).scrollHeight-$(a).clientHeight;if(max<=0)return;
    const to=$(a).scrollTop/max*($(b).scrollHeight-$(b).clientHeight);
    if(Math.abs($(b).scrollTop-to)>1)$(b).scrollTop=to;
  };
  const v=$('video');v.ontimeupdate=v.ondurationchange=v.onseeked=updateClock;
  $('rate').onchange=()=>v.playbackRate=Number($('rate').value);
  $('fps').onchange=safe(async()=>{const r=row(),n=Number($('fps').value);if(!(n>0&&n<=1000)){ $('fps').value=r.fps;throw Error('请输入 0 至 1000 之间的有效帧率')}r.fps=n;await save(r);$('frameBack').disabled=$('frameNext').disabled=v.readyState<2});
  for(const [id,dir] of [['frameBack',-1],['frameNext',1]])$(id).onclick=()=>{v.pause();v.currentTime=Math.max(0,Math.min(v.duration,v.currentTime+dir/Number(row().fps)))};
  $('stamp').onclick=safe(async()=>{if(v.readyState<2)return;const r=row(),d=draft(r),t=time(v.currentTime);if(!d.timestamp.includes(t))d.timestamp.push(t);showDraft(r);await save(r)});
  document.addEventListener('keydown',safe(async e=>{
    if(!e.altKey||e.repeat||view!=='review'||!row()||$('exportBox').open)return;
    const keys=['Digit1','Digit2','Digit3','Digit4'];if(![...keys,'ArrowLeft','ArrowRight','Enter'].includes(e.code))return;e.preventDefault();
    if(keys.includes(e.code))await selectDecision(decisions[keys.indexOf(e.code)]);else if(e.code==='Enter')await commit();else step(e.code==='ArrowLeft'?-1:1);
  }));
}
function rememberFilters() {
  localStorage.setItem('caption-review-filters',JSON.stringify(['batch','state','tag'].map(id=>$(id).value)));
  localStorage.setItem('caption-review-active',active);
}
async function init() {
  rows=await readStore('samples');
  if(!rows.length){
    rows=DEFAULT_TASKS.map(t=>({...fromShots(t),builtin:true,video_path:demoSources[t.task_id],fps:t.task_id==='CAP_DEMO_002'?24:25}));
    await writeRows(rows,[],true);
  }
  active=localStorage.getItem('caption-review-active')||rows[0].sample_id;
  view=location.hash==='#cases'?'cases':'review';bind();batches();
  const previous=JSON.parse(localStorage.getItem('caption-review-filters')||'[]');
  ['batch','state','tag'].forEach((id,i)=>{if([...$(id).options].some(o=>o.value===previous[i]))$(id).value=previous[i]});
  render();$('saveState').textContent='本机自动保存 · 示例判定由复核人员填写';
}
init().catch(fail);
