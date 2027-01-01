type SearchRequest = {
  readonly method?: string;
  readonly url?: string;
  readonly headers?: Record<string, string | string[] | undefined>;
};

type SearchResponse = {
  statusCode: number;
  setHeader(name: string, value: string): unknown;
  end(body: string): unknown;
};

export default function handler(req: SearchRequest, res: SearchResponse): Promise<unknown>;
