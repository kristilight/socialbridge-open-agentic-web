// Never return raw upstream text, URLs, request IDs or exception details.
export function failureCode(error){
  if(error?.name==="TimeoutError")return "timeout";
  if(error instanceof SyntaxError)return "parse";
  if(error?.cause?.message==="unexpected redirect")return "redirect";
  if(error?.cause?.code==="UNABLE_TO_VERIFY_LEAF_SIGNATURE")return "tls";
  const code=error?.message;
  return /^(http_[45]\d\d|source_too_large|source_redirected|invalid_source_response|invalid_media|empty_source)$/.test(code)?code:"network";
}

export function rejectedResponse(response,limit){
  if(!response.ok)return Error("http_"+response.status);
  if(response.redirected)return Error("source_redirected");
  if(Number(response.headers.get("content-length"))>limit)return Error("source_too_large");
  return Error("invalid_media");
}
