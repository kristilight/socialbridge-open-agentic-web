function profile(model,router) {
  return Object.freeze({model,router,endpoint:router+"/chat/completions",origin:new URL(router).origin});
}

// The host is deliberately fixed. Only offline evaluation varies the port.
export function loopbackModel(name,port=18089) {
  if(typeof name!=="string" || !/^[\w][\w./:-]{0,119}$/.test(name) ||
     !Number.isInteger(port) || port<1 || port>65535)
    throw Error("Expected a loopback port and model name");
  return profile(name,"http://127.0.0.1:"+port+"/v1");
}
export const bundled=loopbackModel("Qwen3-1.7B-Q8_0");
export const freeCloud=profile("openrouter/free","https://openrouter.ai/api/v1");

export async function checkLocalModel(name,send=fetch) {
  const local=loopbackModel(name);
  const response=await send(local.router+"/models",{
    redirect:"error",credentials:"omit",signal:AbortSignal.timeout(2500)
  });
  if(!response.ok || !(await response.json()).data?.some(row=>row.id===name))
    throw Error("Configured local model unavailable");
  return local;
}
