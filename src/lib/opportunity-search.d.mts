type Item = { title: string; category: string };
export type SearchIntent = {
  required: string[];
  preferences: Array<"online" | "onsite" | "free" | "evening" | "deliveryenglish" | "deliveryrussian" | "deliverylithuanian">;
  subjects: string[];
  topics: Array<"course" | "support" | "volunteer">;
  keywords: string[];
};
export function parseOpportunityQuery(query: string): SearchIntent;
export function semanticCandidates<T extends Item>(offers:T[], query:string, filter:string, city:string, language:"en"|"ru"):(T & SearchMatch)[];
export function matchesOpportunitySearch(offer: Item, query: string): boolean;
export function matchesExactOpportunity(offer: Item, query: string): boolean;
export function matchesOpportunityCategory(offer: Item, filter: string): boolean;
export type SearchMatch = {
  reviewDue:boolean;
  status: "MATCH" | "POSSIBLE" | "UNKNOWN" | "CONDITION_CONFLICT";
  enrollment: "OPEN" | "UPCOMING" | "WAITLIST" | "CLOSED" | "UNKNOWN" | "ONGOING";
  match: "exact" | "clarify" | "partial" | "alternative";
  matchLabel: string;
  matchReason: string;
};
export type DirectoryProfile = {age:string; preferredLanguage:string};
export function searchOpportunities<T extends Item>(offers: readonly T[], query: string, filter?: string, city?: string, language?: string, options?: {confirmedOnly?: boolean; profile?:DirectoryProfile}): {
  results: Array<T & SearchMatch>;
  summary: string;
};
export function enrollmentStatus(offer:object): SearchMatch["enrollment"];
