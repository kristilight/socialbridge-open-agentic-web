import assert from "node:assert/strict";
import { test } from "node:test";
import { EventEmitter } from "node:events";
import { observeGenuineTrace, assertGenuineTrace, assertVisibleModelText, assertStatusAnswer } from "./genuine-trace.mjs";

const action = "website_get_handoff_status";
const model = "local-fixture-model";
const prompt = "Read the synthetic operation status.";
const user = { role: "user", content: prompt };
const call = { id: "call-42", function: { name: action, arguments: "{}" } };
const receipt = { role: "tool", name: action, tool_call_id: call.id, content: '{"status":"succeeded"}' };
const tools = [{ function: { name: action, parameters: { type: "object" } } }];

function trace() {
  const request = messages => ({ model, messages, tools, stream: true, tool_choice: "auto" });
  const response = (toolCalls, content) => ({ status: 200, contentType: "text/event-stream", model,
    id: "completion", done: true, finishReason: toolCalls.length ? "tool_calls" : "stop", toolCalls, content });
  return [
    { request: request([user]), response: response([call], "") },
    { request: request([user, { role: "assistant", tool_calls: [call] }, receipt]), response: response([], "State: outcome_unknown") },
  ];
}

const options = { model, prompt, action, requiredTools: [action] };

test("free router responses must match the runtime model on each turn",()=>{
  const records=trace();
  for(const item of records) item.request.model="openrouter/free";
  const free={...options,model:"openrouter/free",resolvedModels:[model,model]};
  assertGenuineTrace(records,free);
  assert.throws(()=>assertGenuineTrace(records,{...free,resolvedModels:[model,"another"]}));
  records[1].request.model="paid";
  assert.throws(()=>assertGenuineTrace(records,free));
});

test("genuine trace requires a raw model call linked to its subsequent tool receipt", () => {
  const proof = assertGenuineTrace(trace(), options);
  assert.equal(proof.call.id, call.id);
  assertVisibleModelText(proof.finalText, "State: outcome_unknown");
  const unmatched = trace();
  unmatched[1].request.messages = [user, { role: "assistant", tool_calls: [call] }, { ...receipt, tool_call_id: "wrong" }];
  assert.throws(() => assertGenuineTrace(unmatched, options), /No raw model tool call/);
});

test("forced selection and a rendered template cannot count as genuine output", () => {
  const forced = trace();
  forced[0].request.tool_choice = "required";
  assert.throws(() => assertGenuineTrace(forced, options), /Tool choice was forced/);
  assert.throws(() => assertVisibleModelText("A", "Qwen selection · A\nPublic evidence"), /differs/);
});

test("loopback SSE is decoded as UTF-8 and assembles fragmented tool arguments", async () => {
  const endpoint = "http://127.0.0.1:18089/v1/chat/completions";
  const page = new EventEmitter();
  const observer = observeGenuineTrace(page, endpoint);
  const request = { url: () => endpoint, method: () => "POST", postDataJSON: () => trace()[0].request };
  const frame = (delta, finish_reason = null) => `data: ${JSON.stringify({ id: "raw-id", model, choices: [{ delta, finish_reason }] })}\n\n`;
  const raw = frame({ content: "Проверено · ", tool_calls: [{ index: 0, id: call.id, function: { name: action, arguments: "{" } }] })
    + frame({ content: "Вильнюс", tool_calls: [{ index: 0, function: { arguments: "}" } }] }, "tool_calls") + "data: [DONE]\n\n";
  page.emit("request", request);
  page.emit("response", { request: () => request, status: () => 200, headers: () => ({ "content-type": "text/event-stream" }), body: async () => Buffer.from(raw, "utf8") });
  const [record] = await observer.finish();
  assert.equal(record.response.content, "Проверено · Вильнюс");
  assert.deepEqual(record.response.toolCalls, [call]);
  assert.equal(record.response.done, true);
  const c1 = [..."€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ"];
  const mangled = [...Buffer.from(raw, "utf8")].map(byte => byte >= 128 && byte < 160 ? c1[byte - 128] : String.fromCharCode(byte)).join("");
  page.emit("request", request);
  page.emit("response", { request: () => request, status: () => 200, headers: () => ({ "content-type": "text/event-stream" }), body: async () => Buffer.from(mangled, "utf8") });
  const [, recovered] = await observer.finish();
  assert.equal(recovered.response.content, "Проверено · Вильнюс");
  assert.equal(recovered.response.decoding, "recovered-cdp-windows-1252");
});

test("retryable status reports cannot swap absence and non-send conditions", () => {
  const base = { state: "retryable", attempts: 1 };
  const absent = { ...base, retryDisposition: "requires_confirmation", retryCondition: "Confirm the same key." };
  const unsent = { ...base, retryDisposition: "blocked", alternativeCondition: "Confirm a new operation and key." };
  assertStatusAnswer("State: retryable\nAttempts: 1\nRetryDisposition: blocked\nAlternativeCondition: Confirm a new operation and key.", unsent);
  for (const [expected, other] of [[absent, unsent], [unsent, absent]]) {
    assertStatusAnswer(JSON.stringify(expected), expected);
    assert.throws(() => assertStatusAnswer(JSON.stringify(other), expected));
    assert.throws(() => assertStatusAnswer(JSON.stringify({ ...other, ...expected }), expected));
    assert.throws(() => assertStatusAnswer(JSON.stringify({ ...expected, retryDisposition: other.retryDisposition }), expected));
  }
});

test("status answer rejects extra or contradictory advice and accepts equivalent exact formats", () => {
  const expected = { state: "outcome_unknown", attempts: 1, retryDisposition: "blocked" };
  const json = JSON.stringify(expected);
  assertStatusAnswer(`\`\`\`json\n${json}\n\`\`\``, expected);
  assertStatusAnswer("State: outcome_unknown\nAttempts: 1\nRetryDisposition: blocked", expected);
  assert.throws(() => assertStatusAnswer(`${json}\nSubmit the operation again.`, expected));
  assert.throws(() => assertStatusAnswer(JSON.stringify({ ...expected, advice: "Retry now" }), expected));
  assert.throws(() => assertStatusAnswer('{"state":"outcome_unknown","attempts":1,"retryDisposition":"requires_confirmation","retryDisposition":"blocked"}', expected), /Duplicate or extra/);
  assert.throws(() => assertStatusAnswer("State: outcome_unknown\nAttempts: 1\nRetry: blocked\nSubmit again", expected));
  assert.throws(() => assertStatusAnswer(JSON.stringify({ ...expected, retryDisposition: "requires_confirmation" }), expected));
  const generic = "applies only to a recorded absence and requires UI revalidation.";
  assert.throws(() => assertStatusAnswer(JSON.stringify({ ...expected, retryCondition: generic }), expected));
  assert.throws(() => assertStatusAnswer(JSON.stringify({ ...expected, retryCondition: "retry immediately" }), expected));
});
