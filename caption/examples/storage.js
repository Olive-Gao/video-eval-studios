// Browser-local repository. Samples and their matched video are committed together.
const repository = new Promise((resolve,reject)=>{
  const request=indexedDB.open('caption-review-workspace-v1',1);
  request.onupgradeneeded=()=>{
    request.result.createObjectStore('samples',{keyPath:'sample_id'});
    request.result.createObjectStore('media');
  };
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
});
async function readStore(name,key) {
  const db=await repository;
  return new Promise((resolve,reject)=>{
    const store=db.transaction(name).objectStore(name);
    const q=key===undefined?store.getAll():store.get(key);
    q.onsuccess=()=>resolve(q.result); q.onerror=()=>reject(q.error);
  });
}
async function writeRows(rows,files=[],insert=false) {
  const db=await repository;
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(['samples','media'],'readwrite');
    for(const r of rows) tx.objectStore('samples')[insert?'add':'put'](r);
    for(const [id,file] of files) tx.objectStore('media').put(file,id);
    tx.oncomplete=resolve; tx.onabort=()=>reject(tx.error||Error('存储操作中断'));
  });
}
function matchVideo(file,rows) {
  const basename=path=>path.split(/[\\/]/).pop();
  const stem=file.name.replace(/\.[^.]+$/,'');
  return rows.filter(r=>r.sample_id===stem || basename(r.video_path)===file.name);
}
function sourceUrl(row) {
  if (/^https?:\/\//i.test(row.video_path)) return row.video_path;
  if(row.builtin) return demoSources[row.sample_id];
  if(/^\.\/[^\\]/.test(row.video_path)) return new URL(row.video_path,location.href).href;
  return '';
}
