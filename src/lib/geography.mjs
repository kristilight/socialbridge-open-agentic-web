import {regions} from "./regions.mjs";
// Match complete location fields only. A city name in prose is not proof of coverage.
const fold=value=>value.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu,"").replaceAll("ł","l");
const cities=new Map();
for(const [country,city,...aliases] of [
  ["LT","Vilnius","Vilniuje","Wilno","Wilnie","Вильнюс","Вильнюсе","Вільнюс","Вільнюсі"],
  ["LT","Kaunas","Каунас","Kowno"],["LT","Klaipėda","Клайпеда"],
  ["PL","Warszawa","Warsaw","Warschau","Varsovie","Варшава","Варшаве","Warszawie"],
  ["PL","Kraków","Cracow","Краков"],["PL","Wrocław","Вроцлав"],
  ["DE","Berlin","Берлин","Берлине"],["DE","München","Munich","Мюнхен"],
  ["DE","Hamburg","Гамбург"],["FR","Paris","Париж","Париже","Paryż"],
  ["FR","Lyon","Лион"],["FR","Marseille","Марсель"]
]) for(const name of [city,...aliases]) cities.set(fold(name),{country,city});

const subdivisions=new Map(),byCity=new Map();
for(const [code,name,...places] of regions) {
  for(const key of [code,name]) subdivisions.set(fold(key),code);
  for(const city of places) {
    cities.set(fold(city),{country:code.slice(0,2),city});
    byCity.set(city,code);
  }
}
for(const [alias,name] of Object.entries({
  "Каунасе":"Kaunas","Шяуляй":"Šiauliai","Гданьск":"Gdańsk","Познань":"Poznań","Лодзь":"Łódź",
  "Cologne":"Köln","Кёльн":"Köln","Дрезден":"Dresden","Лейпциг":"Leipzig","Ницца":"Nice",
  "Страсбург":"Strasbourg","Бордо":"Bordeaux","Тулуза":"Toulouse"
})) cities.set(fold(alias),cities.get(fold(name)));

const countries=new Map();
const eu="AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE".split(" ");
for(const lang of ["en","ru","lt","pl","de","fr","uk","fi"]) {
  const names=new Intl.DisplayNames(lang,{type:"region"});
  for(const code of eu) for(const name of [code,names.of(code)]) countries.set(fold(name),code);
}

export function resolveLocation(value) {
  const [name,suffix,...extra]=value.split(",").map(fold);
  const city=cities.get(name);
  const region=subdivisions.get(name);
  if(extra.length) return null;
  if(city) {
    if(suffix!==undefined && countries.get(suffix)!==city.country && subdivisions.get(suffix)!==byCity.get(city.city)) return null;
    return {...city};
  }
  if(region && (suffix===undefined || countries.get(suffix)===region.slice(0,2)))
    return {country:region.slice(0,2),city:"",subdivision:region};
  if(suffix!==undefined) return null;
  const country=countries.get(name);
  return country ? {country,city:""} : null;
}

export function normalizeArea({country,city="",subdivision=""}) {
  const code=country.trim().toUpperCase();
  const match=resolveLocation(city);
  if(!/^[A-Z]{2}$/.test(code) || (match?.city && match.country!==code))
    throw Error("Invalid country or conflicting city");
  const known=byCity.get(match?.city);
  const specified=subdivisions.get(fold(subdivision)) || subdivision.trim().toUpperCase();
  if((specified && (!specified.startsWith(code+"-") || (known && specified!==known))) ||
     (city.trim() && !match?.city && (city.includes(",") || match)))
    throw Error("Conflicting location");
  return {country:code,subdivision:specified || known || "",city:match?.city || city.trim()};
}

export function catalogArea(offer) {
  const place=(offer.place??"").split("·")[0].trim();
  const location=resolveLocation(place);
  const scope=offer.facets.international ? "mobility" :
    place==="Online" ? "online" : location?.city ? "municipal" : location ? "national" : "unknown";
  return {scope,country:location?.country??null,city:location?.city||null,subdivision:byCity.get(location?.city)??location?.subdivision??null};
}
