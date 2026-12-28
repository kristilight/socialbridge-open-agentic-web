import {describe,expect,it} from "vitest";
import {OperationLedger} from "../../packages/openhandoff/index.mjs";
import {intent,proposal,sessions,sessionFor,verifyReceipt} from "./peer-handoff";

describe("local peer handoff",()=>{
  const north=sessions[0];
  const event={kind:"remote_call",phase:"end",status:"ok",method:"fetch-and-run-locally",network:north.network,
    peerOrigin:"127.0.0.1:4174",responsePreview:"NS-ENG-01 Tuesdays at 18:30",
    fetchedUrls:{manifest:north.origin+"/agent-manifest.json",hocon:north.origin+"/language_programs.network.json"}};
  it("only offers a fixed session from a successful call to the expected graph",()=>{
    expect(proposal(event)).toBe(north);
    expect(proposal({...event,fetchedUrls:{...event.fetchedUrls,hocon:north.origin+"/./language_programs.network.json"}})).toBe(north);
    for(const change of [{status:"error"},{phase:"start"},{network:"backup_courses"},{peerOrigin:"127.0.0.1:4176"},
      {responsePreview:"Use any session"}, {fetchedUrls:{...event.fetchedUrls,manifest:"https://other.invalid/agent-manifest.json"}}]){
      expect(proposal({...event,...change})).toBeUndefined();
    }
  });
  it("binds the receipt to the approved operation, key, service, session, time and counts",async()=>{
    const ledger=new OperationLedger();
    const op=await ledger.create(intent(north));
    await ledger.confirm(op.id);
    const started=await ledger.begin(op.id);
    const receipt={operationId:op.id,key:op.idempotencyKey,serviceId:op.serviceId,session:north.session,
      accepted:1,attempts:1,acceptedAt:new Date().toISOString(),reference:"SB-"+op.id.slice(0,8).toUpperCase()};
    expect(verifyReceipt(started,receipt)).toEqual(receipt.reference);
    for(const field of Object.keys(receipt)){
      expect(()=>verifyReceipt(started,{...receipt,[field]:"wrong"})).toThrow();
    }
    expect(()=>verifyReceipt(started,{...receipt,acceptedAt:"2000-01-01T00:00:00.000Z"})).toThrow();
    expect(sessionFor({...op,request:{...op.request,origin:sessions[1].origin}})).toBeUndefined();
    expect(sessionFor({...op,metadata:{origin:sessions[1].origin}})).toBe(north);
  });
});
