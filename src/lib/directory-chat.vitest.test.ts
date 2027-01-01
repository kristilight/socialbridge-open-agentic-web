import {describe,it,expect} from "vitest";
import catalog from "../../data/verified-opportunities.json";
import {searchOpportunities} from "./opportunity-search.mjs";

describe("vocational training relevance",()=>{
  for(const query of ["Employer linked vocational retraining","Профессиональная переподготовка с работодателем"]){
    it(query,()=>{
      const rows=searchOpportunities(catalog.opportunities,query).results;
      expect(rows[0]?.id).toBe("kursuok-uzt");
      expect(rows[0]?.match).toBe("clarify");
      expect(rows[0]?.matchReason).toMatch(/employer/i);
    });
  }
});


import {directoryTurn,localDirectoryChat} from "./directory-chat";
const name="website_search_verified_opportunities";
const model="Qwen3-1.7B-Q8_0";
const user={role:"user",content:"Courses for adults"};
const call={id:"read-123",function:{name,arguments:JSON.stringify({city:"Vilnius",interest:"all",query:user.content})}};
const assistant={role:"assistant",tool_calls:[call]};
const entry={title:"Directory course",provider:"Test school",sourceUrl:"https://example.org/course",checkedAt:"2026-12-27",matchLabel:"Check",matchReason:"Confirm price.",enrollment:"UNKNOWN"};
const receipt=(results:unknown[])=>({role:"tool",tool_call_id:call.id,name,content:JSON.stringify({status:"succeeded",result:{simulated:false,liveWebSearch:false,results,summary:"No matches"}})});
const request=(messages:unknown[])=>new Request("http://127.0.0.1:18089/v1/chat/completions",{method:"POST",
  body:JSON.stringify({model,stream:true,tools:[{function:{name}}],messages})});
const complete=(message:object)=>Response.json({model,id:"completion",choices:[{message,finish_reason:"stop"}]});

describe("one-shot local Scout answers",()=>{
  const scout="website_search_scout_signals";
  const question={role:"user",content:"Search Scout once for language groups. Use no other tools."};
  const lookup={role:"assistant",tool_calls:[{id:"s1",function:{name:scout,arguments:'{"query":"language groups"}'}}]};
  const evidence={role:"tool",name:scout,tool_call_id:"s1",content:JSON.stringify({
    status:"succeeded",result:{liveWebSearch:false,simulated:false,results:[{id:"group",intake:"UNKNOWN",reviewDue:true}]}
  })};
  async function transport(messages:unknown[]) {
    const body={model,stream:true,tool_choice:"auto",messages,tools:[{function:{name}},{function:{name:scout}}]};
    const req=new Request("http://127.0.0.1:18089/v1/chat/completions",{method:"POST",body:JSON.stringify(body)});
    const reply=await localDirectoryChat(req,async(input,init)=>Response.json(await new Request(input,init).json()));
    return {body,wire:await reply.json()};
  }
  it("keeps all tools for selection and ends the lookup on its original linked evidence",async()=>{
    for (const q of [question,{role:"user",content:"Проверь Scout один раз. Не используй другие инструменты."}]) {
      const {body,wire}=await transport([q,lookup,evidence]);
      expect(wire.tools).toBeUndefined();
      expect(wire.tool_choice).toBeUndefined();
      expect(wire.messages).toEqual(body.messages);
      expect(wire.stream).toBe(true);
    }
  });
  it("leaves new turns, comparisons, other tools and incomplete receipts with the runtime",async()=>{
    for(const messages of [[question],[question,lookup,evidence,question],
      ...["Search Scout once and compare with the directory",
        "Search Scout once for careers and once for languages. Use no other tools.",
        "Проверь Scout один раз для карьеры, затем ещё один раз для языка. Не используй другие инструменты.",
        "Search Scout once for each topic. Use no other tools.",
        "Search Scout once, then search again with another filter. Use no other tools.",
        "Проверь Scout один раз по каждому запросу. Не используй другие инструменты."
      ].map(content=>[{role:"user",content},lookup,evidence]),
      [question,assistant,evidence],[question,lookup,{...evidence,tool_call_id:"wrong"}],
      ...["broken",'{"status":"failed"}','{"status":"succeeded","result":{}}'].map(content=>[question,lookup,{...evidence,content}])]){
      const {body,wire}=await transport(messages);
      expect(wire).toEqual(body);
    }
  });
  it("keeps an empty lookup empty and scopes completion to the latest linked call",async()=>{
    const empty={...evidence,content:JSON.stringify({status:"succeeded",result:{liveWebSearch:false,simulated:false,results:[]}})};
    const followup={...lookup,tool_calls:[{id:"s2",function:{name:scout,arguments:'{"query":"careers"}'}}]};
    const history=[question,lookup,evidence,{role:"assistant",content:"First result"},question];
    const next=await transport(history);
    expect(next.wire).toEqual(next.body);
    const {wire,body}=await transport([...history,followup,{...empty,tool_call_id:"s2"}]);
    expect(wire.tools).toBeUndefined();
    expect(wire.messages).toEqual(body.messages);
  });
});

describe("local chat directory transport",()=>{
  it("rejects a model call that dropped a mandatory exclusion",async()=>{
    const constrained={...user,content:user.content+" without mandatory UZT registration"};
    await expect(localDirectoryChat(request([constrained]),async()=>complete({tool_calls:[call]})))
      .rejects.toThrow("Invalid local directory arguments.");
  });
  it("preserves the real tool identity in the runtime event stream",async()=>{
    const r=await localDirectoryChat(request([user]),async()=>complete({tool_calls:[call]}));
    const event=JSON.parse((await r.text()).split("\n")[0].slice(6));
    expect(event.choices[0].delta.tool_calls).toEqual([call]);
  });
  it("does not allow another action through the directory adapter",async()=>{
    await expect(localDirectoryChat(request([user]),async()=>complete({tool_calls:[{...call,function:{name:"other"}}]}))).rejects.toThrow();
  });
  it("keeps peer, consent and scout workflows with the runtime",()=>{
    for(const text of ["Please contact the partner","Northstar", "OpenHandoff status", "Scout career", "Нет","Согласен", "Отмени бронь"])expect(directoryTurn(text)).toBe(false);
  });
  it("preserves conversation history on ordinary follow-up turns",async()=>{
    const original=request([user,assistant,receipt([entry]),{role:"user",content:"What about the second one?"}]);
    await localDirectoryChat(original,async input=>{expect(input).toBe(original);return Response.json({})});
  });
  it("rejects out-of-list selection and never invents an entry",async()=>{
    for(const answer of ["B","A and B","", "X."]){
      await expect(localDirectoryChat(request([user,assistant,receipt([entry])]),async()=>complete({content:answer}))).rejects.toThrow();
    }
    const result=await localDirectoryChat(request([user,assistant,receipt([])]),async(_,init)=>{
      expect(JSON.parse(String(init?.body)).grammar).toBe("root ::= [X]");
      return complete({content:"X"});
    });
    expect(await result.text()).toContain("No matches");
  });
  it("keeps conditions and the source while limiting the model context",async()=>{
    const result=await localDirectoryChat(request([user,assistant,receipt([entry])]),async(_,init)=>{
      const payload=JSON.parse(String(init?.body));
      expect(payload.grammar).toBe("root ::= [AX]");
      expect(payload.messages[1].content).not.toContain(entry.sourceUrl);
      expect(payload.metadata.tool_call_id).toBe(call.id);
      return complete({content:"A"});
    });
    const text=await result.text();
    for(const value of [entry.sourceUrl,entry.title,entry.matchReason,entry.checkedAt]) expect(text).toContain(value);
  });
});
