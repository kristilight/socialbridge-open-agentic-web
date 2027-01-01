import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const root = process.argv[2] ?? '.';
const search = await import(pathToFileURL(resolve(root,'src/lib/opportunity-search.mjs')));
const {opportunities} = JSON.parse(readFileSync(resolve(root,'data/verified-opportunities.json'),'utf8'));
const queries = [
  "Бесплатные курсы английского в Вильнюсе.",
  "Хочу учить английский без регистрации в UZT.",
  "Бесплатные курсы литовского для иностранцев.",
  "Я иностранка, мне нужна помощь на русском языке.",
  "Хочу пройти профессиональную переподготовку.",
  "Ищу волонтёрство в Вильнюсе.",
  "Бесплатное онлайн-обучение вечером.",
  "Какие новые программы скоро откроются?",
  "Мне отказали в программе. Найди альтернативы.",
  "Find free English courses in Vilnius.",
  "I need support in Russian.",
  "I am looking for funded training without registration at the employment service.",
  "Nemokami lietuvių kalbos kursai Vilniuje.",
  "Underwater robotics in Vilnius",
  "Online only and onsite only courses"
];
for (const [i, query] of queries.entries()) {
  const results = search.searchOpportunities?.(opportunities,query).results ?? opportunities.filter(o => search.matchesOpportunitySearch(o,query));
  console.log(i+1, query, results.map(o => o.id + '/' + (o.match ?? 'unclassified')).join(', ') || '—');
}
