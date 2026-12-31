import assert from "node:assert/strict";

// Test-only observation of the loopback transport. No request or response is
// replaced here, and headers (including Authorization) are never recorded.
export function observeGenuineTrace(page, endpoint) {
  const records = [];
  const requests = new Map();
  const pending = [];
  const matches = request => request.url() === endpoint && request.method() === "POST";

  page.on("request", request => {
    if (!matches(request)) return;
    const body = request.postDataJSON();
    const record = {
      at: new Date().toISOString(),
      request: {
        model: body.model, messages: body.messages, tools: body.tools,
        stream: body.stream, tool_choice: body.tool_choice,
        hasGrammar: body.grammar !== undefined,
        hasMetadata: body.metadata !== undefined,
      },
    };
    records.push(record);
    requests.set(request, record);
  });
  page.on("response", response => {
    const record = requests.get(response.request());
    if (!record) return;
    const started = Date.now();
    record.response = { status: response.status(), contentType: response.headers()["content-type"] || "" };
    pending.push(response.body().then(bytes => {
      const { text, decoding } = decodeStream(bytes);
      Object.assign(record.response, readCompletion(text), { decoding, readMs: Date.now() - started });
    }).catch(error => { record.error = error.message; }));
  });
  return {
    records,
    async finish() { await Promise.all(pending); return records; },
  };
}

// Chrome's DevTools text body can already be decoded as Windows-1252
// when llama.cpp omits a charset. SSE itself is UTF-8. Recover the exact
// original bytes only when the conversion is lossless and valid UTF-8.
function decodeStream(bytes) {
  const text = bytes.toString("utf8");
  // Node's ICU may map the C1 range to Latin-1 controls instead of the
  // browser's Windows-1252 characters. Use the actual browser mapping.
  const c1 = [..."€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ"];
  const chars = Array.from({ length: 256 }, (_, byte) => byte >= 128 && byte < 160 ? c1[byte - 128] : String.fromCharCode(byte));
  const inverse = new Map(chars.map((char, byte) => [char, byte]));
  const latin = [...text].map(char => inverse.get(char));
  if (latin.every(byte => byte !== undefined) && latin.some(byte => byte >= 128)) {
    try {
      const recovered = new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(latin));
      if ([...Buffer.from(recovered, "utf8")].map(byte => chars[byte]).join("") === text) return { text: recovered, decoding: "recovered-cdp-windows-1252" };
    } catch { /* The original text was already UTF-8. */ }
  }
  return { text, decoding: "utf-8" };
}

function readCompletion(text) {
  const calls = new Map();
  const result = { id: null, model: null, content: "", finishReason: null, toolCalls: [], done: false };
  for (const line of text.split(/\r?\n/)) {
    if (!line.startsWith("data:")) continue;
    const data = line.slice(5).trim();
    if (data === "[DONE]") { result.done = true; continue; }
    if (!data) continue;
    const frame = JSON.parse(data);
    if (frame.id) result.id = frame.id;
    if (frame.model) result.model = frame.model;
    const choice = frame.choices?.[0];
    if (!choice) continue;
    const delta = choice.delta || {};
    result.content += delta.content || "";
    if (choice.finish_reason) result.finishReason = choice.finish_reason;
    for (const part of delta.tool_calls || []) {
      const index = part.index ?? 0;
      const call = calls.get(index) || { id: "", function: { name: "", arguments: "" } };
      if (part.id) call.id = part.id;
      call.function.name += part.function?.name || "";
      call.function.arguments += part.function?.arguments || "";
      calls.set(index, call);
    }
  }
  result.toolCalls = [...calls.values()];
  return result;
}

export function assertGenuineTrace(records, { model, prompt, action, requiredTools, resolvedModels }) {
  assert(records.length >= 2, "Expected a model call and a subsequent response to tool evidence");
  const first = records[0].request;
  assert.equal(first.messages.filter(message => message.role === "user").at(-1)?.content, prompt,
    "The model did not receive the original user prompt");
  for (const name of requiredTools) {
    const tool = first.tools?.find(item => item.function?.name === name);
    assert(tool?.function.parameters?.type === "object", `Missing full tool schema: ${name}`);
  }
  for (const [index,{ request, response, error }] of records.entries()) {
    assert.equal(request.model, model);
    assert.equal(request.stream, true, "The model request was rewritten to a non-streaming adapter call");
    assert(!request.hasGrammar && !request.hasMetadata, "Unexpected constrained adapter request");
    assert(request.tool_choice === undefined || request.tool_choice === "auto", "Tool choice was forced");
    assert(!error && response, `Missing raw model response: ${error || "no response"}`);
    assert.equal(response.status, 200);
    assert.match(response.contentType, /text\/event-stream/i);
    if (model==="openrouter/free") {
      assert(resolvedModels?.[index] && !/mock/i.test(resolvedModels[index]));
      assert.equal(response.model,resolvedModels[index]);
    } else assert.equal(response.model, model);
    assert(response.id && response.done && response.finishReason, "Incomplete model completion stream");
  }
  let call, receipt;
  for (let index = 0; index < records.length - 1; index++) {
    for (const rawCall of records[index].response.toolCalls.filter(item => item.function.name === action)) {
      assert(rawCall.id, "Model tool call lacks an ID");
      for (const next of records.slice(index + 1)) {
        const messages = next.request.messages;
        const linkedReceipt = messages.find(message => message.role === "tool" && message.name === action && message.tool_call_id === rawCall.id);
        if (!linkedReceipt) continue;
        const linkedCall = messages.flatMap(message => message.tool_calls || []).find(item => item.id === rawCall.id && item.function.name === action);
        assert(linkedCall, "Model tool call was not carried forward alongside its receipt");
        assert.deepEqual(JSON.parse(linkedCall.function.arguments || "{}"), JSON.parse(rawCall.function.arguments || "{}"));
        call = rawCall;
        receipt = linkedReceipt;
        break;
      }
      if (call) break;
    }
    if (call) break;
  }
  assert(call && receipt, `No raw model tool call followed by its actual receipt: ${action}`);
  const final = records.at(-1).response;
  assert.equal(final.toolCalls.length, 0, "Last response is not a final model answer");
  assert(final.content.trim(), "Missing final text in real model stream");
  return { call, receipt, finalText: final.content };
}

// Chat renders Markdown as HTML; compare the words rather than presentation
// characters, and account for link labels replacing Markdown destinations.
export function assertVisibleModelText(finalText, answer) {
  const normalize = text => text.replace(/\[([^\]]+)\]\([^\n)]+\)/g, "$1")
    .replace(/[^\p{L}\p{N}]+/gu, "").toLowerCase();
  assert.equal(normalize(answer), normalize(finalText), "Visible answer differs from actual model output");
}

export function assertStatusAnswer(text, expected) {
  const plain = text.trim().replace(/^```(?:json)?\s*\n([\s\S]*?)\n```$/i, "$1").trim();
  const compare = report => assert.deepEqual(report, expected, "Model status report differs from the tool fields");
  if (plain.startsWith("{")) {
    const report = JSON.parse(plain);
    const fieldTokens = plain.match(/"(?:\\.|[^"\\])*"\s*:/g) || [];
    compare(report);
    assert.equal(fieldTokens.length, Object.keys(expected).length, "Duplicate or extra JSON fields in model status report");
    return;
  }
  const fields = {};
  for (const line of plain.split(/\r?\n/).filter(value => value.trim())) {
    const pair = line.trim().replace(/^[-*]\s+/, "").replace(/[*`]/g, "")
      .match(/^(state|attempts|retryDisposition|retry|retryCondition|alternativeCondition)\s*:\s*(.+)$/i);
    assert(pair, "Unexpected text in model status report");
    const key = ({ state: "state", attempts: "attempts", retry: "retryDisposition", retrydisposition: "retryDisposition", retrycondition: "retryCondition", alternativecondition: "alternativeCondition" })[pair[1].toLowerCase()];
    assert(!(key in fields), "Duplicate field in model status report");
    fields[key] = key === "attempts" ? Number(pair[2].trim()) : pair[2].trim();
  }
  compare(fields);
}
