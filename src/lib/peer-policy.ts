type PolicyManifest = {
  allowed_peers?: unknown;
  peer_policy?: {mode?:unknown;deny_origins?:unknown;denied_origins?:unknown};
};

export function permitsPeer(manifest:PolicyManifest, origin:string):boolean {
  const policy=manifest?.peer_policy;
  if(policy?.mode!=="closed" || !Array.isArray(manifest.allowed_peers) ||
      !manifest.allowed_peers.includes(origin)) return false;
  for(const rules of [policy.deny_origins,policy.denied_origins]){
    if(rules===undefined) continue;
    if(!Array.isArray(rules)) return false;
    for(const entry of rules){
      if(typeof entry!=="string") return false;
      try{
        const url=new URL(entry);
        if(!["https:","http:"].includes(url.protocol) || url.origin===origin) return false;
      }catch{return false;}
    }
  }
  return true;
}
