// Compare complete sentences, preserving digits, negation, punctuation and case.
export function statements(text){
  const segmenter=new Intl.Segmenter("en",{granularity:"sentence"});
  return text.normalize("NFC").split(/\r?\n/).flatMap(line=>
    Array.from(segmenter.segment(line.replace(/\s+/gu," ").trim()),s=>s.segment.trim()))
    .filter(s=>s.length>=6 && s.length<=600 && !/^https?:\/\//i.test(s));
}
export async function fingerprint(text){
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,"0")).join("");
}
