export type Assessment={kind:"paraphrase"|"inferred"|"possibleConflict"|"equivalent"|"conflict"|"related"|"mixed"|"unknown";quote?:string;other?:string};
export function compareClaim(text:string,sources:string[],scores:number[],reverseScore?:number):Assessment;
export function proposition(text:string):{field:string;value:string}|null;
