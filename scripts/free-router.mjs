import {freeCloud} from "./model-profile.mjs";
// Shared by the free-only browser session and the contest smoke test.
export const router = freeCloud.router;
export const freeModel = freeCloud.model;

export function freeRequestAllowed(body) {
  return body?.model === freeModel && body.stream === true &&
    Object.keys(body).every(key=>["model","stream","messages","tools","tool_choice"].includes(key)) &&
    Array.isArray(body.messages) && body.messages.length>0 &&
    body.messages.every(m=>typeof m?.content==="string" || (m?.role==="assistant" && m.content===null)) &&
    (!body.tools || (Array.isArray(body.tools) && body.tools.every(t=>t?.type==="function"))) &&
    (!body.tool_choice || body.tool_choice==="auto");
}
