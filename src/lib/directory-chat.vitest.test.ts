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

describe("local chat directory transport",()=>{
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
