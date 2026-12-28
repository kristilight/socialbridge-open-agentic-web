export type LiveSearchResult = {
  title: string;
  url: string;
  excerpt: string;
  publishedAt: string | null;
  domain: string;
};

export type LiveSearchResponse = {
  query: string;
  searchedAt: string;
  results: LiveSearchResult[];
};

export class LiveSearchError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "LiveSearchError";
  }
}

export async function searchLiveWeb(query: string, fetchImpl: typeof fetch = fetch): Promise<LiveSearchResponse> {
  const response = await fetchImpl("/api/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
    credentials: "omit",
    cache: "no-store",
  });
  const data = await response.json().catch(() => ({})) as Partial<LiveSearchResponse> & { error?: string };
  if (!response.ok) throw new LiveSearchError(data.error || "search_unavailable");
  const results = Array.isArray(data.results) ? data.results.flatMap((item) => {
    if (!item || typeof item !== "object" || typeof item.url !== "string") return [];
    try {
      const url = new URL(item.url);
      if (url.protocol !== "https:") return [];
      return [{
        title: typeof item.title === "string" ? item.title.slice(0, 180) : url.hostname,
        url: url.toString(),
        excerpt: typeof item.excerpt === "string" ? item.excerpt.slice(0, 420) : "",
        publishedAt: typeof item.publishedAt === "string" ? item.publishedAt : null,
        domain: typeof item.domain === "string" ? item.domain : url.hostname,
      }];
    } catch { return []; }
  }) : [];
  return { query: typeof data.query === "string" ? data.query : query, searchedAt: typeof data.searchedAt === "string" ? data.searchedAt : new Date().toISOString(), results };
}

export function searchErrorMessage(code: string, language: "en" | "ru") {
  const messages = {
    en: {
      search_not_configured: "Live web search is not enabled yet. Add a free Tavily key as TAVILY_API_KEY in the Vercel project settings, then redeploy.",
      personal_data_not_allowed: "Search only accepts general needs and a city. Remove any name, email, phone number or URL.",
      invalid_query: "Enter a search topic between 3 and 200 characters.",
      rate_limited: "Live search limit reached for this browser network. Try again later.",
      search_provider_unavailable: "The live search provider is temporarily unavailable. The checked directory is still available above.",
      search_unavailable: "Live search is temporarily unavailable. The checked directory is still available above.",
    },
    ru: {
      search_not_configured: "Поиск по интернету пока не включён. Добавьте бесплатный ключ Tavily как TAVILY_API_KEY в настройках проекта Vercel и запустите новое развёртывание.",
      personal_data_not_allowed: "Для поиска указывайте только потребность и город. Удалите имя, почту, телефон или ссылку.",
      invalid_query: "Введите тему поиска длиной от 3 до 200 символов.",
      rate_limited: "Лимит поиска для этой сети исчерпан. Попробуйте позже.",
      search_provider_unavailable: "Сервис поиска временно недоступен. Проверенный каталог выше продолжает работать.",
      search_unavailable: "Поиск временно недоступен. Проверенный каталог выше продолжает работать.",
    },
  };
  return messages[language][code as keyof typeof messages.en] || messages[language].search_unavailable;
}
