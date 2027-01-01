import {test} from "node:test";
import assert from "node:assert/strict";
import {freeRequestAllowed} from "./free-router.mjs";

test("contest cloud transport accepts only free text inference and client functions",()=>{
  const request={model:"openrouter/free",stream:true,messages:[{role:"user",content:"Search"}],
    tools:[{type:"function",function:{name:"website_search_verified_opportunities"}}],tool_choice:"auto"};
  assert.ok(freeRequestAllowed(request));
  for(const override of [{model:"openrouter/auto"},{models:["paid"]},{plugins:[{id:"web"}]},
    {tools:[{type:"web_search"}]},{messages:[{content:[{type:"file"}]}]},{provider:{}},{stream:false}])
    assert.equal(freeRequestAllowed({...request,...override}),false);
});
