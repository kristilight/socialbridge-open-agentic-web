const stopWords = new Set(["a", "an", "and", "at", "class", "classes", "course", "courses", "for", "in", "looking", "me", "near", "of", "options", "the", "to", "with", "vilnius"]);

function normalize(value) {
  return String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** Search only the locally curated, source-linked public opportunities index. */
export function matchesOpportunitySearch(offer, query) {
  const terms = normalize(query).split(/[^\p{L}\p{N}]+/u).filter((term) => term && !stopWords.has(term));
  if (!terms.length) return true;
  const corpus = normalize([
    offer.title, offer.provider, offer.category, offer.place, offer.schedule,
    offer.duration, offer.cost, offer.language, offer.availability,
    offer.confidence, offer.source, ...(offer.criteria || []),
  ].join(" "));
  const titleAndCategory = normalize(`${offer.title} ${offer.category}`);
  if (terms.includes("english") && !titleAndCategory.includes("english")) return false;
  return terms.every((term) => corpus.includes(term));
}

export function matchesOpportunityCategory(offer, filter) {
  if (filter === "all") return true;
  const category = normalize(`${offer.category} ${offer.title}`);
  if (filter === "course") return /english|language|learning|course|club/.test(category);
  if (filter === "support") return /support|social|benefit|integration/.test(category);
  if (filter === "volunteer") return /volunteer/.test(category);
  return true;
}
