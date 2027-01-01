export type PublicOpportunity = { id: string; provider: string; category: string; title: string; place: string; schedule: string; duration: string; cost: string; language: string; criteria: string[]; confidence: string; source: string; updated: string; capacity: number; agent: string };
export type PeerArtifacts = { networkName: string; origin: string; organization: string; notice: string; updatedAt: string; opportunities: PublicOpportunity[]; fetchedAt: string };
export function fetchPeerArtifacts(options: { url: string; allowlistedOrigins: string[]; fetchImpl?: typeof fetch; signal?: AbortSignal; timeoutMs?: number }): Promise<PeerArtifacts>;
export function isPublicOpportunity(value: unknown): value is PublicOpportunity;
export function boundedResponse(response: Response, limit?: number): Promise<Response>;
