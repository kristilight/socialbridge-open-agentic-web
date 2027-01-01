// A matching URL corroborates an editorial ID. It cannot establish a link alone.
export function catalogProof(signal,offers) {
  if(!signal.catalogId) return null;
  const offer=offers.find(row=>row.id===signal.catalogId && row.isSimulation===false);
  if(!offer) return null;
  const evidence=signal.evidence.find(e=>e.url===offer.sourceUrl &&
    (e.kind==="provider" || e.kind==="announcement") && e.fact?.en && e.fact?.ru);
  if(!evidence) return null;
  try {
    const url=new URL(evidence.url);
    if(url.protocol!=="https:" || url.username || url.password) return null;
  } catch {return null}
  return {id:offer.id,url:evidence.url,kind:evidence.kind,checkedAt:offer.checkedAt};
}

export const stages=["funding","procurement","contractor","program","registration","participation"];
export function evidenceStages(signal) {
  const rows=[];
  for(const entry of signal.evidence) {
    const stage=({funding:"funding",procurement:"procurement",award:"contractor",
      provider:"program",announcement:"program",form:"registration"})[entry.kind];
    if(!stages.includes(stage)) continue;
    rows.push({stage,...entry});
    if(entry.kind==="funding" && signal.projectId && signal.executor && fundingReference(signal))
      rows.push({...entry,stage:"contractor",fact:{en:signal.executor,ru:signal.executor}});
  }
  return rows;
}

// Codes are scoped to one reviewed funding reference. A parent programme
// never transfers an award, provider or intake to its other activities.
export const projectPattern=/(?<![\p{L}\d-])(?:PMIF-\d+\.\d+-[A-Z]-\d+-\d+|\d\d-\d{3}-[A-Z]-\d{4})(?![\p{L}\d-])/giu;
export function fundingReference(signal){
  const funding=signal.evidence.filter(e=>e.kind==="funding");
  if(funding.length!==1)return null;
  const {url,fact}=funding[0];
  try{
    const u=new URL(url);
    if(u.protocol!=="https:"||u.username||u.password)return null;
  }catch{return null;}
  const ids=new Set([signal.projectId,fact.en,fact.ru].flatMap(value=>value?.toUpperCase().match(projectPattern)??[]));
  if(ids.size!==1)return null;
  const [id]=ids;
  if(signal.projectId && signal.projectId.toUpperCase()!==id)return null;
  return {id,url};
}

export function projectRoutes(signal,records){
  const ref=fundingReference(signal);
  if(!ref)return [];
  return records.flatMap(other=>{
    const linked=fundingReference(other);
    if(linked?.id!==ref.id || linked.url!==ref.url || other.id===signal.id)return [];
    return [{id:other.id,title:other.title}];
  });
}

export function procurementKeys(signal){
  const keys=new Set();
  for(const entry of signal.evidence){
    if(!["procurement","award"].includes(entry.kind))continue;
    let url;
    try{url=new URL(entry.url);}catch{continue;}
    if(url.origin!=="https://viesiejipirkimai.lt"||url.username||url.password)continue;
    const endpoint=entry.kind==="award"?"downloadNoticeForES":"viewPublishedContractNotice";
    if(url.pathname!=="/epps/notices/"+endpoint+".do")continue;
    for(const field of ["noticeId","documentId","resourceId"]){
      const ids=url.searchParams.getAll(field);
      if(ids.length===1 && /^\d{6,12}$/.test(ids[0]))keys.add(field+"="+ids[0]);
    }
  }
  return [...keys];
}
