// Import adapters and committed review domain. Drafts never enter quality statistics.
const annotationTags = ['运镜错误','光影错误','空间方位错误','主体与动作描述错误','专业术语不规范','冗余描述','文本逻辑矛盾','内容遗漏或幻觉','其他'];
const aiTags = ['误改正常内容','漏检错误内容','过度润色','原始信息丢失','无依据新增信息','专业术语误改','其他'];
const decisions = ['采纳机改','保留原稿','人工修正','退回重标'];
const fields = ['sample_id','batch_id','video_path','original_caption','ai_caption','ai_suggestion','fps','prompt_version','final_caption','review_status','decision','annotation_error_type','ai_error_type','timestamp','review_reason','notes','reviewed_at'];
function fromShots(t) {
  const caption = suffix => t.shots.map(s => '[' + s.label + ' · ' + s.start + '–' + s.end + 's]\n画面：' + s['visual_'+suffix] + '\n音频：' + s['audio_'+suffix]).join('\n\n');
  return {sample_id:t.task_id, batch_id:t.batch, title:t.title, original_caption:caption('raw'),ai_caption:caption('cur'),ai_suggestion:(t.feedbacks||[]).map(f=>f.category+' · '+f.reason).join('\n'),video_path:t.video_path||'',prompt_version:t.prompt_version||'',fps:t.fps||''};
}
function normalize(rows, existing) {
  if (!Array.isArray(rows) || !rows.length) throw Error('文件没有样本行');
  const ids = new Set(existing), issues = [], accepted=[];
  rows.forEach((input,i)=>{
    const r = input?.shots ? fromShots(input) : input;
    const row = {};
    for (const field of ['sample_id','batch_id','original_caption','ai_caption','ai_suggestion','video_path','prompt_version','title','fps']) row[field]=String(r?.[field]??'');
    row.sample_id=row.sample_id.trim(); row.batch_id=row.batch_id.trim();
    const missing=['sample_id','batch_id','original_caption','ai_caption'].filter(k=>!row[k].trim());
    if (missing.length) issues.push('第 '+(i+1)+' 条缺少 '+missing.join('、'));
    if (ids.has(row.sample_id)) issues.push('重复 ID '+row.sample_id);
    if (row.fps && !(Number(row.fps)>0 && Number(row.fps)<=1000)) issues.push(row.sample_id+' 的 fps 无效');
    ids.add(row.sample_id); accepted.push(row);
  });
  if(issues.length) throw Error(issues.join('\n'));
  return accepted;
}
// Complementary columns from separate files may share an ID. Two rows from the
// same file or two sources claiming the same Caption are ambiguous.
function assembleFiles(parts) {
  const joined=new Map(), anonymous=[];
  for(const {name,records} of parts){
    const seen=new Set();
    for(const input of records){
      const r=input?.shots?fromShots(input):input;
      const id=String(r?.sample_id??'').trim();
      if(!id){anonymous.push(r);continue}
      if(seen.has(id))throw Error(name+' · 重复 ID '+id);
      seen.add(id);
      if(!joined.has(id)){joined.set(id,{...r});continue}
      const base=joined.get(id);
      for(const [key,value] of Object.entries(r)){
        if(value===''||value==null)continue;
        const prior=base[key];
        if(prior!==undefined && prior!=='' && (['ai_caption','original_caption'].includes(key)||String(prior)!==String(value)))throw Error(name+' · 重复 ID '+id+' 的 '+key+' 存在重复或冲突');
        base[key]=value;
      }
    }
  }
  return [...joined.values(),...anonymous];
}
async function readRows(file) {
  const ext=file.name.split('.').pop().toLowerCase();
  if(ext==='json') {
    const data=JSON.parse((await file.text()).replace(/^\uFEFF/,''));
    return Array.isArray(data)?data:[data];
  }
  if(!['csv','xlsx','xls'].includes(ext)) throw Error('请选择 CSV、Excel 或 JSON');
  const book=ext==='csv'?XLSX.read((await file.text()).replace(/^\uFEFF/,''),{type:'string',raw:true}):XLSX.read(await file.arrayBuffer(),{type:'array'});
  return XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]],{defval:'',raw:false});
}
function groupDiff(original,ai) {
  const chunks=Diff.diffChars(original,ai), groups=[];
  for (const c of chunks) {
    if (!c.added && !c.removed) groups.push({same:c.value});
    else {
      if (!groups.length || 'same' in groups.at(-1)) groups.push({del:'',add:''});
      groups.at(-1)[c.added?'add':'del']+=c.value;
    }
  }
  return groups;
}
function status(row) {return !row.review?'待复核':row.review.decision==='退回重标'?'退回':'已复核'}
function result(row) {
  const r=row.review||{};
  return Object.fromEntries(fields.map(k=>[k,k==='review_status'?status(row):r[k]??row[k]??(['annotation_error_type','ai_error_type','timestamp'].includes(k)?[]:'')]));
}
function stats(rows) {
  const done=rows.filter(r=>r.review);
  const proposed=done.filter(r=>r.original_caption!==r.ai_caption);
  return {total:rows.length,done:done.length,pending:rows.length-done.length,proposed:proposed.length,
    adopted:proposed.filter(r=>r.review.decision===decisions[0]).length,returned:done.filter(r=>status(r)==='退回').length,
    mis:done.filter(r=>r.review.ai_error_type.includes(aiTags[0])).length,missed:done.filter(r=>r.review.ai_error_type.includes(aiTags[1])).length};
}
function downloadRows(rows,format,name,columns) {
  let blob;
  if(format==='json') blob=new Blob([JSON.stringify(rows,null,2)],{type:'application/json'});
  else {
    const sheet=XLSX.utils.json_to_sheet(rows.map(r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,Array.isArray(v)?JSON.stringify(v):v]))),{header:[...columns]});
    if(format==='csv') {
      // Spreadsheet programs may execute a CSV cell beginning with a formula marker.
      for(const key of Object.keys(sheet)) if(typeof sheet[key]?.v==='string' && /^[\s]*[=+@-]/.test(sheet[key].v)) sheet[key].v="'"+sheet[key].v;
      blob=new Blob(['\uFEFF',XLSX.utils.sheet_to_csv(sheet)],{type:'text/csv;charset=utf-8'});
    } else {
      const book=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(book,sheet,'复核记录');
      blob=new Blob([XLSX.write(book,{type:'array',bookType:'xlsx'})]);
    }
  }
  const a=document.createElement('a'); a.download=name+'.'+format; a.href=URL.createObjectURL(blob); a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
