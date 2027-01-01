// Never return raw upstream text, URLs, request IDs or exception details.
export function failureCode(error){
  if(error?.name==="TimeoutError")return "timeout";
  if(error instanceof SyntaxError)return "parse";
  if(error?.cause?.message==="unexpected redirect")return "redirect";
  const codeName=error?.cause?.code??error?.code;
  if(["UNABLE_TO_VERIFY_LEAF_SIGNATURE","UNABLE_TO_GET_ISSUER_CERT_LOCALLY","CERT_HAS_EXPIRED","ERR_TLS_CERT_ALTNAME_INVALID","SELF_SIGNED_CERT_IN_CHAIN"].includes(codeName))return "tls";
  if(["ECONNRESET","EPIPE","UND_ERR_SOCKET"].includes(codeName))return "connection_closed";
  if(["EAI_AGAIN","ENOTFOUND"].includes(codeName))return "dns";
  if(["ETIMEDOUT","UND_ERR_CONNECT_TIMEOUT"].includes(codeName))return "timeout";
  if(["UND_ERR_HEADERS_OVERFLOW","HPE_HEADER_OVERFLOW","HPE_INVALID_HEADER_TOKEN","HPE_INVALID_CONSTANT"].includes(codeName))return "http_protocol";
  if(["Z_DATA_ERROR","Z_BUF_ERROR","ERR_PADDING_2","ERR_ZLIB_INITIALIZATION_FAILED"].includes(codeName))return "compression";
  if(/^ERR_(SSL|TLS)_/.test(codeName))return "tls";
  if(error?.cause?.name==="AggregateError")return "connect_failed";
  if(codeName==="ECONNREFUSED")return "refused";
  if(error?.message==="Unknown source")return "unknown_source";
  if(error instanceof RangeError)return "range";

  const code=error?.message;
  return /^(http_[45]\d\d|source_too_large|source_redirected|invalid_source_response|invalid_media|empty_source)$/.test(code)?code:"network";
}

export function rejectedResponse(response,limit){
  if(!response.ok)return Error("http_"+response.status);
  if(response.redirected)return Error("source_redirected");
  if(Number(response.headers.get("content-length"))>limit)return Error("source_too_large");
  return Error("invalid_media");
}
