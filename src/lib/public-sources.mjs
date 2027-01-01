import {failureCode} from "./source-failure.mjs";
import {parseDocument,DomUtils as dom} from "htmlparser2";

const sources=[
 ["Vilnius","https://vilnius.lt/naujienos",/^\/naujienos\/[^/]+\/?$/,"lt"],
 ["Socialinės apsaugos ir darbo ministerija","https://socmin.lrv.lt/lt/naujienos/",/^\/lt\/naujienos\/[^/]+\/?$/,"lt"],
 ["Užimtumo tarnyba","https://uzt.lt/",/^\/darbo-ieskantiems\/[\w/-]+$/,"lt",["career","learning","support"]],
 ["EURES","https://eures.europa.eu/news_en",/^\/[\w-]+-\d{4}-\d\d-\d\d_en$/,"en",["career","learning","support"]],
 ...[49168,53270,47429,46503].map(id=>["European Youth Portal "+id,"https://youth.europa.eu/solidarity/opportunity/"+id+"_en",null,"en",["volunteering"]])
];
const clean=node=>dom.textContent(node).replace(/\s+/gu," ").trim();
const hasClass=(node,value)=>node.attribs.class?.split(/\s+/).includes(value);
const only=list=>list.length===1?list[0]:undefined;

// Keep all stages inside one project record. Never join beneficiaries by name.
export function extractPathway(doc,now=new Date()){
  const card=only(dom.findAll(n=>hasClass(n,"opportunity-detail"),doc.children));
  if(!card)return;
  const tags=name=>dom.findAll(n=>n.name===name,card.children);
  const title=only(tags("h1").filter(n=>hasClass(n,"od-title")).map(clean));
  const organisation=only(tags("h3").map(clean).filter(Boolean));
  const field=name=>{
    const heading=only(tags("h6").filter(n=>clean(n)===name));
    const next=heading&&dom.nextElementSibling(heading);
    return next?.name==="p"?clean(next):"";
  };
  const project=field("Project code");
  if(!title||title.length>220||!organisation||organisation.length>160||
     !/^20\d\d-\d-LT\d\d-ESC51-VTJ-\d{9}$/.test(project))return;
  const funding=tags("p").some(n=>/^project provides a travel costs reimbursement\b/i.test(clean(n)))?"travel":"unknown";
  const apply=tags("a").some(n=>n.attribs.href==="#modal_box"&&hasClass(n,"modal-trigger")&&clean(n)==="Apply");
  const closed=/applications? (?:are |is )?(?:now )?closed|no longer accepting|fully booked|cancelled|no (?:more )?(?:places|vacancies)|deadline has passed/i.test(clean(card));
  const date=/^Application deadline: (\d\d)\/(\d\d)\/(20\d\d) ([01]\d|2[0-3]):([0-5]\d)$/.exec(field("Deadline for applications"));
  let deadline="",window=closed?"closed":"unknown";
  if(date){
    const iso=[date[3],date[2],date[1]].join("-");
    const end=Date.parse(iso+"T00:00:00Z");
    if(Number.isFinite(end)&&new Date(end).toISOString().startsWith(iso)){
      deadline=iso;
      // The portal omits a time zone. Leave the entire boundary uncertain.
      if(end+36*3600000<now.getTime())window="closed";
      else if(!closed&&apply&&end-now.getTime()>14*3600000)window="published";
    }
  }
  return {title,pathway:{project,organisation,funding,window,deadline}};
}

export function parseInstitution(html,source,url,pattern,sourceLanguage,match,now){
  const doc=parseDocument(html);
  const base={source,sourceLanguage,status:"lead"};
  if(!pattern){
    const item=extractPathway(doc,now);
    if(!item)throw Error("Ambiguous opportunity");
    return [{...base,...item,url}];
  }
  const links=dom.findAll(n=>n.name==="a"&&!!n.attribs.href,doc.children);
  if(!links.length)throw Error("Invalid index");
  const results=new Map();
  for(const node of links){
    let target;
    try{target=new URL(node.attribs.href,url);}catch{continue;}
    if(target.origin!==new URL(url).origin||target.username||target.password||target.search||target.hash||!pattern.test(target.pathname))continue;
    const title=clean(node).replace(/^\d{4}-\d\d-\d\d\s*/,"");
    if(title.length<5||title.length>220||!match.test(title))continue;
    results.set(target.href,{...base,title,url:target.href});
    if(results.size===4)break;
  }
  return [...results.values()];
}

export async function searchInstitutions(topic,match,read,options){
  return Promise.all(sources.filter(([, , , ,topics])=>!topics||topics.includes(topic)).map(async ([source,url,pattern,lang])=>{
    try{
      const response=await (options.fetchImpl??fetch)(url,{redirect:"error",credentials:"omit",referrerPolicy:"no-referrer",
        signal:AbortSignal.timeout(options.timeoutMs??6500),headers:{Accept:"text/html"}});
      if(response.redirected||(response.url&&response.url!==url))throw Error("Unexpected origin");
      const html=await read(response,options.maxBytes??524288,"text/html");
      const results=parseInstitution(html,source,url,pattern,lang,match,options.now);
      return {results,source:{source,status:"ok",count:results.length}};
    }catch(error){return {results:[],source:{source,status:"unavailable",reason:failureCode(error),count:0}};}
  }));
}
