import snapshot from "../../data/publication-snapshot.json" with {type:"json"};

function recent(timestamp,now,days){
  const age=now-Date.parse(timestamp);
  return age>=0 && age<days*86400000;
}

export function publicationBackup(topic,sources,now=Date.now()){
  const {retrievedAt,topics}=snapshot;
  if(!recent(retrievedAt,now,7)||!Object.hasOwn(topics,topic))return;
  const saved=topics[topic];
  const names=sources.filter(s=>s.status==="unavailable" && s.reason==="http_403" &&
    Object.hasOwn(saved,s.source)).map(s=>s.source);
  if(names.length)return {retrievedAt,sources:names,results:names.flatMap(name=>saved[name])};
}

export function evidenceBackup(id,url,now=Date.now()){
  const {proof}=snapshot;
  if(proof.id===id && proof.url===url && recent(proof.checkedAt,now,30))
    return {...proof,snapshot:true};
}
