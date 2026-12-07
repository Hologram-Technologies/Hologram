// The open sources a word is asked of: public services that answer any page (CORS open), with no key and no account.
//
// Each is existing infrastructure, read as it is: one request to a search address its owner documents, and a reading
// of its answer as a JSON Feed 1.1 value (title, summary, image, date, link), which views-feed.mjs already shows. A
// reading takes members the answer has and joins nothing it lacks. No model of language is involved: the same answer
// always reads the same way.
//
// Every host here is one the person's browser contacts when they type a word, so the page says them all in its own
// text, and names.html's policy admits exactly these and no other. The table is hand-written; it is not a LexLean model.

const FEED = "https://jsonfeed.org/version/1.1";
const rec = (value) => value !== null && typeof value === "object" && !Array.isArray(value) ? value : {};
const arr = (value) => Array.isArray(value) ? value : [];
const text = (value) => typeof value === "string" ? value : typeof value === "number" ? String(value) : Array.isArray(value) ? value.filter((v) => typeof v === "string").join(", ") : "";
const feed = (title, items) => ({ version: FEED, title, items: items.filter((item) => item && item.title) });
const q = encodeURIComponent;

/** The Wikidata entity a page is about, as the linked-data address the web already has for that thing. */
const entity = (page) => { const id = text(rec(page.pageprops).wikibase_item) || text(page.wikibase_item); return /^Q[0-9]+$/.test(id) ? { _same: `http://www.wikidata.org/entity/${id}` } : {}; };
/** A Wikipedia page summary, as the REST feed and the action API give one. `_same` is a JSON Feed extension member. */
const wikiPage = (page) => ({
  ...entity(page),
  title: text(rec(page.titles).normalized) || text(page.title).replace(/_/g, " "),
  summary: text(page.extract) || text(page.description),
  image: text(rec(page.thumbnail).source),
  date_published: text(page.timestamp),
  url: text(rec(rec(page.content_urls).desktop).page) || (text(page.title) ? `https://en.wikipedia.org/wiki/${q(text(page.title).replace(/ /g, "_"))}` : ""),
});

/**
 * The sources. `type` is the schema.org type of the things a source lists; `hosts` are fetched from, `images` are shown from; `search(word)` and `today(date)` are the addresses
 * asked; `reads(url)` says whether an address is this source's, and `read(value)` is its answer as a JSON Feed value.
 */
export const SOURCES = Object.freeze([
  {
    id: "wikipedia", type: "Article", title: "Wikipedia", place: "lead", hosts: ["en.wikipedia.org"], images: ["upload.wikimedia.org", "thumb.wikimedia.org"],
    search: (word) => `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${q(word)}&gsrlimit=6&prop=pageimages%7Cextracts%7Cdescription%7Cpageprops&ppprop=wikibase_item&piprop=thumbnail&pithumbsize=640&exintro=1&explaintext=1&exsentences=3&exlimit=6&format=json&formatversion=2&origin=*`,
    reads: (url) => url.host === "en.wikipedia.org" && url.pathname === "/w/api.php",
    // A page that only lists other pages of the same name is not a thing to read about.
    read: (value) => feed("Wikipedia", arr(rec(value.query).pages).filter((page) => !/\(disambiguation\)$/.test(text(page.title))).sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).map(wikiPage)),
  },
  {
    id: "wikipedia-today", type: "Article", title: "Wikipedia, today", place: "lead", hosts: ["en.wikipedia.org"], images: ["upload.wikimedia.org", "thumb.wikimedia.org"],
    today: (date) => `https://en.wikipedia.org/api/rest_v1/feed/featured/${date.slice(0, 4)}/${date.slice(5, 7)}/${date.slice(8, 10)}`,
    reads: (url) => url.host === "en.wikipedia.org" && url.pathname.startsWith("/api/rest_v1/feed/featured/"),
    read: (value) => feed("Wikipedia, today", [
      value.tfa ? wikiPage(rec(value.tfa)) : null,
      ...arr(value.news).map((entry) => ({ ...wikiPage(rec(arr(entry.links)[0])), summary: text(entry.story) })),
      value.image ? { title: text(rec(value.image).title).replace(/^File:/, "").replace(/\.[A-Za-z0-9]+$/, ""), summary: text(rec(rec(value.image).description).text), image: text(rec(rec(value.image).thumbnail).source), url: text(rec(value.image).file_page) } : null,
      ...arr(rec(value.mostread).articles).slice(0, 8).map(wikiPage),
    ]),
  },
  {
    id: "nasa", type: "ImageObject", title: "NASA images", place: "main", hosts: ["images-api.nasa.gov"], images: ["images-assets.nasa.gov"],
    search: (word) => `https://images-api.nasa.gov/search?q=${q(word)}&media_type=image&page_size=8`,
    reads: (url) => url.host === "images-api.nasa.gov",
    read: (value) => feed("NASA images", arr(rec(value.collection).items).map((entry) => {
      const data = rec(arr(entry.data)[0]), links = arr(entry.links).map(rec);
      const image = links.find((link) => /~medium\.jpg$/.test(text(link.href))) ?? links.find((link) => link.render === "image");
      return { title: text(data.title), summary: text(data.description), image: text(rec(image).href), date_published: text(data.date_created), url: data.nasa_id ? `https://images.nasa.gov/details/${q(text(data.nasa_id))}` : "" };
    })),
  },
  {
    id: "openlibrary", type: "Book", title: "Open Library", place: "main", hosts: ["openlibrary.org"], images: ["covers.openlibrary.org"],
    search: (word) => `https://openlibrary.org/search.json?q=${q(word)}&limit=6&fields=key,title,author_name,cover_i,first_publish_year`,
    today: () => "https://openlibrary.org/trending/daily.json?limit=6",
    reads: (url) => url.host === "openlibrary.org",
    read: (value) => feed("Open Library", [...arr(value.docs), ...arr(value.works)].map((book) => ({
      title: text(book.title), summary: [text(book.author_name), text(book.first_publish_year)].filter(Boolean).join(" · "),
      image: book.cover_i ? `https://covers.openlibrary.org/b/id/${q(text(book.cover_i))}-L.jpg` : "", url: text(book.key) ? `https://openlibrary.org${text(book.key)}` : "",
    }))),
  },
  {
    // Free images and their file pages. (The Internet Archive's search was tried and left out: it took 15 to 24 s an answer.)
    id: "commons", type: "ImageObject", title: "Wikimedia Commons", place: "main", hosts: ["commons.wikimedia.org"], images: ["upload.wikimedia.org"],
    search: (word) => `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${q(`${word} filetype:bitmap`)}&gsrnamespace=6&gsrlimit=6&prop=imageinfo&iiprop=url&iiurlwidth=640&format=json&formatversion=2&origin=*`,
    reads: (url) => url.host === "commons.wikimedia.org" && url.pathname === "/w/api.php",
    read: (value) => feed("Wikimedia Commons", arr(rec(value.query).pages).slice().sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).map((page) => {
      const info = rec(arr(page.imageinfo)[0]);
      return { title: text(page.title).replace(/^File:/, "").replace(/\.[A-Za-z0-9]+$/, "").replace(/_/g, " "), image: text(info.thumburl), url: text(info.descriptionurl) };
    })),
  },
  {
    id: "hackernews", type: "DiscussionForumPosting", title: "Hacker News", place: "side", hosts: ["hn.algolia.com"], images: [],
    search: (word) => `https://hn.algolia.com/api/v1/search?query=${q(word)}&tags=story&hitsPerPage=8`,
    today: () => "https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=12",
    reads: (url) => url.host === "hn.algolia.com",
    read: (value) => feed("Hacker News", arr(value.hits).map((hit) => ({
      title: text(hit.title), summary: `${text(hit.points) || "0"} points · ${text(hit.num_comments) || "0"} comments`, date_published: text(hit.created_at),
      url: text(hit.url) || (hit.objectID ? `https://news.ycombinator.com/item?id=${q(text(hit.objectID))}` : ""),
    }))),
  },
  {
    id: "openalex", type: "ScholarlyArticle", title: "Papers (OpenAlex)", place: "side", hosts: ["api.openalex.org"], images: [],
    search: (word) => `https://api.openalex.org/works?search=${q(word)}&per-page=6&select=id,title,publication_date,doi`,
    reads: (url) => url.host === "api.openalex.org",
    read: (value) => feed("Papers (OpenAlex)", arr(value.results).map((work) => ({ title: text(work.title), date_published: text(work.publication_date), url: text(work.doi) || text(work.id), ...(/^https:\/\/doi\.org\//.test(text(work.doi)) ? { _same: text(work.doi) } : {}) }))),
  },
  {
    id: "github", type: "SoftwareSourceCode", title: "GitHub", place: "side", hosts: ["api.github.com"], images: [],
    search: (word) => `https://api.github.com/search/repositories?q=${q(word)}&per_page=6`,
    reads: (url) => url.host === "api.github.com" && url.pathname === "/search/repositories",
    read: (value) => feed("GitHub", arr(value.items).map((repo) => ({ title: text(repo.full_name), summary: text(repo.description), date_published: text(repo.pushed_at), url: text(repo.html_url) }))),
  },
  {
    // The web's own linked data: statements about one entity, asked of Wikidata's SPARQL endpoint (a W3C standard),
    // whose answer (SPARQL 1.1 JSON results) views.mjs shows as a table. Asked only for an entity an answer named.
    id: "wikidata", type: "Thing", title: "Facts (Wikidata)", place: "side", hosts: ["query.wikidata.org"], images: [],
    reads: (url) => url.host === "query.wikidata.org" && url.pathname === "/sparql",
  },
]);

/** The properties a thing's facts are asked by, in Wikidata's own identifiers: what it is, when, where, by whom. */
const FACTS = ["P31", "P279", "P361", "P569", "P570", "P19", "P106", "P27", "P17", "P571", "P50", "P577", "P1082", "P2046", "P856"];
/** The name the facts of a Wikidata entity (http://www.wikidata.org/entity/Q…) are asked by, or null for anything else. */
export function factsName(entity) {
  const id = /^http:\/\/www\.wikidata\.org\/entity\/(Q[0-9]+)$/.exec(entity ?? "")?.[1];
  if (!id) return null;
  const query = `SELECT ?fact ?value WHERE { VALUES ?p { ${FACTS.map((property) => `wdt:${property}`).join(" ")} } wd:${id} ?p ?v . ?property wikibase:directClaim ?p ; rdfs:label ?fact . FILTER(LANG(?fact)="en") OPTIONAL { ?v rdfs:label ?l . FILTER(LANG(?l)="en") } BIND(COALESCE(?l, STR(?v)) AS ?value) } LIMIT 24`;
  return `https://query.wikidata.org/sparql?format=json&query=${q(query).replace(/[()]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`;
}

const unique = (list) => [...new Set(list)];
/** Every host a source is fetched from, and every host a source's images are shown from. */
export const SOURCE_HOSTS = Object.freeze(unique(SOURCES.flatMap((source) => source.hosts)));
export const SOURCE_IMAGE_HOSTS = Object.freeze(unique(SOURCES.flatMap((source) => source.images)));

/** The source whose address this is, or null. */
export function sourceOf(name) {
  let url;
  try { url = new URL(name); } catch { return null; }
  if (url.protocol !== "https:") return null;
  return SOURCES.find((source) => source.reads(url)) ?? null;
}

/** A source's answer read as a JSON Feed value, or null when the name is no source's or the answer is not a record. */
export function translate(name, value) {
  const source = sourceOf(name);
  if (!source?.read || value === null || typeof value !== "object" || Array.isArray(value)) return null;
  try { return source.read(value); } catch { return null; }
}

/** The names a word is asked by, each with the place its source takes on a page: [{ name, place, source }]. */
export const searchNames = (word) => SOURCES.filter((source) => source.search).map((source) => ({ name: source.search(word.trim()), place: source.place, source: source.id }));
/** The names of today's page, for a date written YYYY-MM-DD. */
export const todayNames = (date) => SOURCES.filter((source) => source.today).map((source) => ({ name: source.today(date), place: source.place, source: source.id }));
