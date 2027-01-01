import { describe, expect, it, vi } from "vitest";
import { createRuntimeGuard, protectRuntimeEngine, type RuntimeEngine } from "./runtime-guard";

const app = "http://127.0.0.1:5173";
const endpoint = "http://127.0.0.1:18089/v1/chat/completions";
const options = {method:"POST", headers:{authorization:"Bearer local-only"}};

it("blocks paid fallbacks and wrong routers before free analysis sends a request",async()=>{
  const send=vi.fn(async()=>new Response("ok"));
  const guard=createRuntimeGuard(send,app,[],false,undefined,()=>true);
  const url="https://openrouter.ai/api/v1/chat/completions";
  const config={model:"openrouter/free",stream:true,messages:[{role:"user",content:"Sample"}]};
  for(const [target,body] of [[endpoint,config],[url,{...config,model:"paid"}],[url,{...config,models:["paid"]}],
    [url,{...config,plugins:[{id:"web"}]}],[url+"?other",config]] as const)
    await expect(guard(target,{...options,body:JSON.stringify(body)})).rejects.toThrow("Blocked");
  expect(send).not.toHaveBeenCalled();
  await guard(url,{...options,body:JSON.stringify(config)});
  expect(send).toHaveBeenCalledWith(expect.any(Request),expect.objectContaining({redirect:"error",credentials:"omit"}));
});

describe("opt-in local inference",()=>{
  it("only sends the local placeholder to the loopback completion endpoint",async()=>{
    const send = vi.fn(async (_input:RequestInfo|URL,_init?:RequestInit)=>Response.json({}));
    const guarded = createRuntimeGuard(send,app,[],true);
    for(const url of ["https://example.org/v1/chat/completions", endpoint+"?forward=1", endpoint+"/other", app+"/v1/chat/completions"]){
      await expect(guarded(url,options)).rejects.toThrow("Only local inference");
    }
    await expect(guarded(endpoint,{...options,headers:{authorization:"Bearer unrelated"}})).rejects.toThrow();
    await expect(guarded("https://example.org/",{headers:options.headers})).rejects.toThrow();
    expect(send).not.toHaveBeenCalled();
    await guarded(endpoint,options);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][1]).toMatchObject({credentials:"omit",redirect:"error",referrerPolicy:"no-referrer"});
  });
  it("keeps the normal provider route available outside local mode",async()=>{
    const send = vi.fn(async()=>Response.json({}));
    const guarded = createRuntimeGuard(send,app,[]);
    await guarded("https://example.org/v1/chat/completions",{method:"POST"});
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe("runtime peer authorization", () => {
  const peer = { origin: "https://northstar.example", name: "language_programs" };
  const target = `${peer.origin}/${peer.name}`;
  const info = { kind: "network", peerOrigin: "northstar.example" };

  it("consumes approval for one resolution and rechecks even a cached session", async () => {
    let allowed = true;
    const resolveRemote = vi.fn(async () => "cached session");
    const engine: RuntimeEngine = {
      requestConsent: async details => engine.onConsent(details),
      onConsent: async () => "allow",
      resolveRemote,
      _makeCtx: () => ({requestConsent: details => engine.requestConsent(details)}),
    };
    protectRuntimeEngine(engine, app, [peer], async () => {
      if (!allowed) throw new Error("Blocked by policy");
    });
    await expect(engine.resolveRemote(target)).rejects.toThrow("without consent");
    await engine.requestConsent(info);
    expect(await engine.resolveRemote(target)).toBe("cached session");
    await expect(engine.resolveRemote(target)).rejects.toThrow("without consent");
    await engine.requestConsent(info);
    allowed = false;
    await expect(engine.resolveRemote(target)).rejects.toThrow("Blocked by policy");
    expect(resolveRemote).toHaveBeenCalledTimes(1);
  });

  it("rejects an immediate caller's deny rule before its SDK consent hook", async () => {
    const show = vi.fn(async () => "allow");
    const engine: RuntimeEngine = {
      requestConsent: async details => engine.onConsent(details),
      onConsent: show,
      resolveRemote: async () => undefined,
      _makeCtx: () => ({requestConsent: details => engine.requestConsent(details)}),
    };
    protectRuntimeEngine(engine, app, [peer], async () => undefined);
    const caller = engine._makeCtx({base:"https://caller.example",manifest:{peer_policy:{mode:"open",deny_origins:[peer.origin]}}});
    await expect(caller.requestConsent(info)).rejects.toThrow("caller policy");
    expect(show).not.toHaveBeenCalled();
  });

  it("blocks a different scheme or network before the top graph can run", async () => {
    const graph = (ref: string) => ({ tools: [{ name: "front", tools: [ref] }] });
    for (const ref of ["http://northstar.example/language_programs", `${peer.origin}/other`, "//northstar.example/language_programs"]) {
      const guarded = createRuntimeGuard(async () => Response.json(graph(ref)), app, [peer]);
      await expect(guarded(`${app}/social_helper.network.json`, {credentials:"omit"})).rejects.toThrow("outside the published bindings");
    }
    const guarded = createRuntimeGuard(async () => Response.json(graph(target)), app, [peer]);
    expect((await guarded(`${app}/social_helper.network.json`, {credentials:"omit"})).ok).toBe(true);
    const alias = "http://northstar.example/language_programs";
    const aliasGraph = {tools: [{name:"front",tools:[alias]}, {name:alias}]};
    const aliasGuard = createRuntimeGuard(async () => Response.json(aliasGraph), app, [peer]);
    await expect(aliasGuard(`${app}/social_helper.network.json`, {credentials:"omit"})).rejects.toThrow("Unsupported peer graph tools");
  });
});
