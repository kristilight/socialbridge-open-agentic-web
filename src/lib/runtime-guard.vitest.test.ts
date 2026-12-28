import { describe, expect, it, vi } from "vitest";
import { createRuntimeGuard } from "./runtime-guard";

const app = "http://127.0.0.1:5173";
const endpoint = "http://127.0.0.1:18089/v1/chat/completions";
const options = {method:"POST", headers:{authorization:"Bearer local-only"}};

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
