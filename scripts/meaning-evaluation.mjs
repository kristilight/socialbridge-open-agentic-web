// Optional CPU diagnostic. First use downloads roughly 355 MB into coverage.
import assert from "node:assert/strict";
import {env,AutoTokenizer,AutoModelForSequenceClassification} from "@huggingface/transformers";
import {compareClaim} from "../src/lib/meaning.mjs";

env.cacheDir="coverage/nli";
const name="onnx-community/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7-ONNX";
const revision="cdc8277b4682665e2f2e87cd83da7da07b153d75";
const tokenizer=await AutoTokenizer.from_pretrained(name,{revision});
const model=await AutoModelForSequenceClassification.from_pretrained(name,{revision,dtype:"q8",device:"cpu"});
assert.equal(model.config.id2label[0],"entailment");
assert.equal(model.config.id2label[2],"contradiction");

async function score(source,claim){
  const inputs=tokenizer(source,{text_pair:claim});
  const [yes,neutral,no]=(await model(inputs)).logits.tolist()[0].map(Math.exp);
  return (yes>=no?yes:-no)/(yes+neutral+no);
}

// The first four pairs preserve meaning. The last six change a fact or add a claim.
const pairs=[
 ["Students may borrow library books without paying.","Студенты могут бесплатно брать книги в библиотеке."],
 ["The centre provides psychological counselling to refugees.","Беженцам доступна психологическая помощь в центре."],
 ["Volunteers walk dogs at the shelter.","Волонтёры выгуливают собак в приюте."],
 ["Classes are held on Saturdays.","Lessons take place on Saturday."],
 ["Classes are held on Saturdays.","Classes are held on Sundays."],
 ["The materials are free, but tuition is paid.","Курс бесплатный."],
 ["Only residents can register.","Любой желающий может зарегистрироваться."],
 ["Funding was approved for the programme.","Registration is open."],
 ["You can apply without an account.","An account is required to apply."],
 ["We offer German classes.","Мы проводим занятия по английскому языку."]
];
let hits=0,errors=0;
for(const [i,[source,claim]] of pairs.entries()){
  const direct=await score(source,claim);
  const reverse=direct>=0.75&&direct<0.90?await score(claim,source):0;
  const {kind}=compareClaim(claim,[source],[direct],reverse);
  if(["inferred","paraphrase","equivalent"].includes(kind)){
    if(i<4)hits++;
    else errors++;
  }
  console.log(i+1,kind);
}
console.log("Supported",hits,"/ 4. False support",errors,"/ 6.");
assert.equal(errors,0);
assert.equal(hits,4);
