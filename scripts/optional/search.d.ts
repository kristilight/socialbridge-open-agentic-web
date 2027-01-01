interface ApiRequest extends AsyncIterable<Uint8Array | string> {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}
interface ApiResponse {
  statusCode: number;
  setHeader(name: string, value: string): void;
  end(body?: string): void;
}
export function normalizeSearchQuery(value: unknown): { query?: string; error?: string };
export function normalizeSearchResults(results: unknown): Array<{ title: string; url: string; excerpt: string; publishedAt: string | null; domain: string }>;
export default function handler(req: ApiRequest, res: ApiResponse): Promise<void | ApiResponse>;
