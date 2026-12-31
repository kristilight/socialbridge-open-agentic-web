type Item = { title: string; category: string };
export function matchesOpportunitySearch(offer: Item, query: string): boolean;
export function matchesOpportunityCategory(offer: Item, filter: string): boolean;
export type SearchMatch = {
  match: "exact" | "clarify" | "partial" | "alternative";
  matchLabel: string;
  matchReason: string;
};
export function searchOpportunities<T extends Item>(offers: readonly T[], query: string, filter?: string, city?: string, language?: string): {
  results: Array<T & SearchMatch>;
  summary: string;
};
