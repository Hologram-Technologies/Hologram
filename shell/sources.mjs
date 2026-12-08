// The open sources a word is asked of: public services that answer any page (CORS open), with no key and no account.
//
// Each is existing infrastructure, read as it is: one request to a search address its owner documents, and a reading
// of its answer as a JSON Feed 1.1 value (title, summary, image, date, link), which views-feed.mjs already shows. A
// reading takes members the answer has and joins nothing it lacks. No model of language is involved: the same answer
// always reads the same way.
//
// Every host here is one the person's browser contacts when they type a word, so the page says them all in its own
// text, and names.html's policy admits exactly these and no other. The table is hand-written; it is not a LexLean model.

import { cidOf, nodeOf } from "./ipfs.mjs";
const FEED = "https://jsonfeed.org/version/1.1";
const rec = (value) => value !== null && typeof value === "object" && !Array.isArray(value) ? value : {};
const arr = (value) => Array.isArray(value) ? value : [];
const text = (value) => typeof value === "string" ? value : typeof value === "number" ? String(value) : Array.isArray(value) ? value.filter((v) => typeof v === "string").join(", ") : "";
const feed = (title, items) => ({ version: FEED, title, items: items.filter((item) => item && item.title) });
const q = encodeURIComponent;
const MARKS = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " " };
/** A post's words: any markup in it removed, the few entities a post has opened, space collapsed. */
const plain = (value) => text(value).replace(/<[^>]*>/g, " ").replace(/&#(x[0-9a-f]+|[0-9]+);/gi, (whole, code) => { const point = code[0] === "x" || code[0] === "X" ? parseInt(code.slice(1), 16) : parseInt(code, 10); return point > 31 && point <= 0x10ffff ? String.fromCodePoint(point) : " "; }).replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (whole, name) => MARKS[name]).replace(/\s+/g, " ").replace(/ ([.,;:!?)])/g, "$1").trim();
const clip = (words, most = 160) => words.length > most ? `${words.slice(0, most - 1).trimEnd()}…` : words;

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
    search: (word) => `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${q(word)}&gsrlimit=4&prop=pageimages%7Cextracts%7Cdescription%7Cpageprops&ppprop=wikibase_item&piprop=thumbnail&pithumbsize=640&exintro=1&explaintext=1&exsentences=3&exlimit=4&format=json&formatversion=2&origin=*`,
    reads: (url) => url.host === "en.wikipedia.org" && url.pathname === "/w/api.php" && url.searchParams.get("prop") !== "revisions",
    // A page that only lists other pages of the same name is not a thing to read about.
    read: (value) => feed("Wikipedia", arr(rec(value.query).pages).filter((page) => !/\(disambiguation\)$/.test(text(page.title))).sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).map(wikiPage)),
  },
  {
    id: "wikipedia-today", type: "Article", title: "Wikipedia, today", place: "lead", hosts: ["en.wikipedia.org"], images: ["upload.wikimedia.org"],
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
    // What the word means: Wiktionary's definitions of it in English, one line for each part of speech. A word it has
    // no entry for (most phrases) is answered "not found", and the page says the source was left out.
    id: "wiktionary", type: "DefinedTerm", title: "Meaning (Wiktionary)", place: "side", hosts: ["en.wiktionary.org"], images: [],
    search: (word) => `https://en.wiktionary.org/api/rest_v1/page/definition/${q(word.trim().replace(/ /g, "_"))}`,
    reads: (url) => url.host === "en.wiktionary.org" && url.pathname.startsWith("/api/rest_v1/page/definition/"),
    read: (value) => feed("Meaning (Wiktionary)", arr(value.en).map(rec).map((sense) => {
      const meaning = arr(sense.definitions).map((one) => plain(rec(one).definition)).find(Boolean);
      return meaning ? { title: clip(`${text(sense.partOfSpeech) || "Meaning"}: ${meaning}`, 220) } : null;
    })),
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
    // Recordings anyone may play in full: Wikimedia Commons' sound files, each carried as a JSON Feed attachment.
    id: "commons-sound", type: "AudioObject", title: "Sound (Wikimedia Commons)", place: "side", hosts: ["commons.wikimedia.org"], images: [], media: ["upload.wikimedia.org"],
    search: (word) => `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${q(`${word} filetype:audio`)}&gsrnamespace=6&gsrlimit=5&prop=imageinfo&iiprop=url%7Cmime&format=json&formatversion=2&origin=*`,
    reads: (url) => url.host === "commons.wikimedia.org" && url.pathname === "/w/api.php" && (url.searchParams.get("gsrsearch") ?? "").endsWith(" filetype:audio"),
    read: (value) => feed("Sound (Wikimedia Commons)", arr(rec(value.query).pages).slice().sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).map((page) => {
      const info = rec(arr(page.imageinfo)[0]), mime = text(info.mime) === "application/ogg" ? "audio/ogg" : text(info.mime);
      // A file a browser's own player does not play (MIDI) is listed, not played.
      return { title: text(page.title).replace(/^File:/, "").replace(/\.[A-Za-z0-9]+$/, "").replace(/_/g, " "), url: text(info.descriptionurl), ...(/^audio\/(?!midi|x-midi)/.test(mime) && text(info.url) ? { attachments: [{ url: text(info.url), mime_type: mime }] } : {}) };
    })),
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
    id: "hackernews", type: "DiscussionForumPosting", title: "Hacker News", place: "side", live: true, hosts: ["hn.algolia.com"], images: [],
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
  {
    // An open social network, asked the way its own protocol documents (AT Protocol): posts as of now, newest first.
    id: "bluesky", type: "SocialMediaPosting", title: "Bluesky", place: "side", live: true, hosts: ["api.bsky.app"], images: ["cdn.bsky.app"],
    search: (word) => `https://api.bsky.app/xrpc/app.bsky.feed.searchPosts?q=${q(word)}&lang=en&limit=8`,
    reads: (url) => url.host === "api.bsky.app" && url.pathname === "/xrpc/app.bsky.feed.searchPosts",
    read: (value) => feed("Bluesky", arr(value.posts).map((post) => {
      const author = rec(post.author), key = /\/app\.bsky\.feed\.post\/([A-Za-z0-9]+)$/.exec(text(post.uri))?.[1];
      return {
        title: clip(plain(rec(post.record).text)), summary: [text(author.displayName) || text(author.handle), `${text(post.likeCount) || "0"} likes`].filter(Boolean).join(" · "),
        image: text(rec(arr(rec(post.embed).images)[0]).thumb), date_published: text(rec(post.record).createdAt),
        url: key && text(author.handle) ? `https://bsky.app/profile/${q(text(author.handle))}/post/${key}` : "",
      };
    })),
  },
  {
    id: "mastodon", type: "SocialMediaPosting", title: "Mastodon", place: "side", list: true, live: true, hosts: ["mastodon.social"], images: ["files.mastodon.social"],
    // Asked by the public timeline of a tag (ActivityPub's Mastodon): the word with what a tag cannot hold removed, so "tide pools" is the tag tidepools.
    search: (word) => `https://mastodon.social/api/v1/timelines/tag/${q(word.replace(/[^\p{L}\p{N}_]/gu, "") || "_")}?limit=8`,
    reads: (url) => url.host === "mastodon.social" && url.pathname.startsWith("/api/v1/timelines/tag/"),
    read: (value) => feed("Mastodon", arr(value).map(rec).map((status) => ({
      title: clip(plain(status.content)), summary: text(rec(status.account).acct), image: text(rec(arr(status.media_attachments)[0]).preview_url),
      date_published: text(status.created_at), url: text(status.url),
    }))),
  },
  {
    // Video on the open web: PeerTube instances, asked of their shared index (Sepia Search). Listed, not played here.
    id: "peertube", type: "VideoObject", title: "Video (PeerTube)", place: "main", hosts: ["sepiasearch.org"], images: ["sepiasearch.org"],
    search: (word) => `https://sepiasearch.org/api/v1/search/videos?search=${q(word)}&count=6`,
    reads: (url) => url.host === "sepiasearch.org" && url.pathname === "/api/v1/search/videos",
    read: (value) => feed("Video (PeerTube)", arr(value.data).map((video) => ({
      title: text(video.name), summary: [text(rec(video.channel).displayName), Number.isFinite(video.duration) ? `${Math.floor(video.duration / 60)}:${String(Math.floor(video.duration % 60)).padStart(2, "0")}` : ""].filter(Boolean).join(" · "),
      image: text(video.thumbnailUrl), date_published: text(video.publishedAt), url: text(video.url),
    }))),
  },
  {
    // The independent web: posts on WordPress.com sites, asked of its public reader search. No general index of the
    // web answers a page without a key (Marginalia, Brave, Mojeek, Stract, YaCy and searx were asked and refused).
    id: "blogs", type: "BlogPosting", title: "Blogs (WordPress.com)", place: "side", live: true, hosts: ["public-api.wordpress.com"], images: [],
    search: (word) => `https://public-api.wordpress.com/rest/v1.1/read/search?q=${q(word)}&number=5&fields=title,URL,date,site_name`,
    reads: (url) => url.host === "public-api.wordpress.com" && url.pathname === "/rest/v1.1/read/search",
    read: (value) => feed("Blogs (WordPress.com)", arr(value.posts).map(rec).map((post) => ({ title: clip(plain(post.title)), summary: plain(post.site_name), date_published: text(post.date), url: text(post.URL) }))),
  },
  {
    // Published music, asked of the iTunes Search API: each song with its cover, its page, and the half-minute
    // preview its publisher offers, played by the device's own player. The whole song is at its page, not here.
    id: "music", type: "MusicRecording", title: "Music", place: "side", hosts: ["itunes.apple.com"], images: ["is1-ssl.mzstatic.com"], media: ["audio-ssl.itunes.apple.com"],
    search: (word) => `https://itunes.apple.com/search?term=${q(word)}&media=music&entity=song&limit=5`,
    reads: (url) => url.host === "itunes.apple.com" && url.pathname === "/search" && url.searchParams.get("media") !== "podcast",
    read: (value) => feed("Music", arr(value.results).map(rec).map((song) => ({
      title: text(song.trackName), summary: [text(song.artistName), text(song.collectionName)].filter(Boolean).join(" · "), image: text(song.artworkUrl100),
      date_published: text(song.releaseDate), url: text(song.trackViewUrl), ...(text(song.previewUrl) ? { attachments: [{ url: text(song.previewUrl), mime_type: "audio/mp4" }] } : {}),
    }))),
  },
  {
    // Shows people make to be listened to: podcasts by name, from the same catalogue (a show's page is linked; its
    // episodes are sound on hosts of the show's own choosing, which this page does not play from).
    id: "podcasts", type: "PodcastSeries", title: "Podcasts", place: "side", hosts: ["itunes.apple.com"], images: ["is1-ssl.mzstatic.com"],
    search: (word) => `https://itunes.apple.com/search?term=${q(word)}&media=podcast&entity=podcast&limit=4`,
    reads: (url) => url.host === "itunes.apple.com" && url.pathname === "/search" && url.searchParams.get("media") === "podcast",
    read: (value) => feed("Podcasts", arr(value.results).map(rec).map((show) => ({
      title: text(show.collectionName), summary: [text(show.artistName), text(show.primaryGenreName), Number.isInteger(show.trackCount) ? `${show.trackCount} episodes` : ""].filter(Boolean).join(" · "),
      image: text(show.artworkUrl100), date_published: text(show.releaseDate), url: text(show.collectionViewUrl),
    }))),
  },
  {
    // Radio stations by name, from the community's open directory (Radio Browser). A station is listed with its own
    // site; its stream is on a host of its own, which this page does not play from.
    id: "radio", type: "RadioStation", title: "Radio stations", place: "side", list: true, hosts: ["all.api.radio-browser.info"], images: [],
    search: (word) => `https://all.api.radio-browser.info/json/stations/search?name=${q(word)}&limit=4&hidebroken=true&order=clickcount&reverse=true`,
    reads: (url) => url.host === "all.api.radio-browser.info" && url.pathname === "/json/stations/search",
    read: (value) => feed("Radio stations", arr(value).map(rec).map((station) => ({
      title: clip(plain(station.name), 120), summary: [text(station.country), text(station.tags).split(",").slice(0, 3).join(", ")].filter(Boolean).join(" · "),
      url: /^https:\/\//.test(text(station.homepage)) ? text(station.homepage) : "",
    }))),
  },
  {
    // The encyclopedia as it is being written: the latest edits to one article, newest first (MediaWiki's API).
    // Asked for the article a word's first answer is, and asked again each minute like any source that moves.
    id: "edits", type: "UpdateAction", title: "Edits (Wikipedia)", place: "side", live: true, hosts: ["en.wikipedia.org"], images: [],
    reads: (url) => url.host === "en.wikipedia.org" && url.pathname === "/w/api.php" && url.searchParams.get("prop") === "revisions",
    read: (value) => {
      const page = rec(arr(rec(value.query).pages)[0]);
      return feed("Edits (Wikipedia)", arr(page.revisions).map(rec).map((edit) => ({
        title: clip(plain(text(edit.comment).replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")) || "An edit with no note", 160), summary: [text(edit.user), Number.isInteger(edit.size) ? `${edit.size.toLocaleString("en")} bytes after` : ""].filter(Boolean).join(" · "),
        date_published: text(edit.timestamp), url: Number.isInteger(edit.revid) && text(page.title) ? `https://en.wikipedia.org/w/index.php?title=${q(text(page.title).replace(/ /g, "_"))}&diff=${edit.revid}` : "",
      })));
    },
  },
  {
    // What a site itself published, newest first, for a site WordPress.com hosts or that lets it answer for it
    // (the same public API the blog search uses). Most sites do neither, and then this is left out.
    id: "site", type: "Blog", title: "Latest from the site", place: "lead", live: true, hosts: ["public-api.wordpress.com"], images: [],
    reads: (url) => url.host === "public-api.wordpress.com" && /^\/rest\/v1\.1\/sites\/[^/]+\/posts$/.test(url.pathname),
    read: (value) => feed("Latest from the site", arr(value.posts).map(rec).map((post) => ({ title: clip(plain(post.title), 200), summary: clip(plain(post.excerpt)), date_published: text(post.date), url: /^https:\/\//.test(text(post.URL)) ? text(post.URL) : "" }))),
  },
  {
    // A YouTube video or a post on X is closed to a search from a page, but each answers oEmbed (the open standard for
    // describing one address) for an address it is given: who made it, what it is called, and for a video its still.
    id: "youtube", type: "VideoObject", title: "YouTube", place: "lead", hosts: ["www.youtube.com"], images: ["i.ytimg.com"],
    reads: (url) => url.host === "www.youtube.com" && url.pathname === "/oembed",
    read: (value) => {
      const id = /\/embed\/([A-Za-z0-9_-]{6,})/.exec(text(value.html))?.[1];
      return feed("YouTube", [{ title: text(value.title), summary: text(value.author_name), image: text(value.thumbnail_url), url: id ? `https://www.youtube.com/watch?v=${id}` : text(value.author_url) }]);
    },
  },
  {
    id: "x", type: "SocialMediaPosting", title: "X", place: "lead", hosts: ["publish.twitter.com"], images: [],
    reads: (url) => url.host === "publish.twitter.com" && url.pathname === "/oembed",
    read: (value) => feed("X", [{ title: clip(plain(/<p[^>]*>([^]*?)<\/p>/.exec(text(value.html))?.[1] ?? ""), 280), summary: text(value.author_name), url: text(value.url) }]),
  },
  {
    // Questions people asked and answered, from Stack Overflow by the Stack Exchange API (300 askings a day an address, no key).
    id: "questions", type: "Question", title: "Questions (Stack Overflow)", place: "side", hosts: ["api.stackexchange.com"], images: [],
    search: (word) => `https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&q=${q(word)}&site=stackoverflow&pagesize=5`,
    reads: (url) => url.host === "api.stackexchange.com" && url.pathname === "/2.3/search/advanced",
    read: (value) => feed("Questions (Stack Overflow)", arr(value.items).map(rec).map((asked) => ({
      title: clip(plain(asked.title), 200), summary: [`${text(asked.answer_count) || "0"} answers`, asked.is_answered === true ? "answered" : "", arr(asked.tags).slice(0, 3).join(", ")].filter(Boolean).join(" · "),
      date_published: Number.isInteger(asked.creation_date) ? new Date(asked.creation_date * 1000).toISOString() : "", url: text(asked.link),
    }))),
  },
  {
    // The scholarly record by its registry of DOIs: works as their publishers registered them (Crossref's REST API).
    id: "crossref", type: "ScholarlyArticle", title: "Published works (Crossref)", place: "side", hosts: ["api.crossref.org"], images: [],
    search: (word) => `https://api.crossref.org/works?query=${q(word)}&rows=5&select=DOI,title,author,issued,container-title`,
    reads: (url) => url.host === "api.crossref.org" && url.pathname === "/works",
    read: (value) => feed("Published works (Crossref)", arr(rec(value.message).items).map(rec).map((work) => {
      const authors = arr(work.author).map((one) => text(rec(one).family)).filter(Boolean), year = arr(arr(rec(work.issued)["date-parts"])[0])[0];
      const doi = /^10\.[0-9]{4,9}\/\S+$/.test(text(work.DOI)) ? `https://doi.org/${text(work.DOI)}` : "";
      return { title: clip(plain(arr(work.title)[0]), 200), summary: [authors.length > 1 ? `${authors[0]} and others` : authors[0] ?? "", plain(arr(work["container-title"])[0]), Number.isInteger(year) ? String(year) : ""].filter(Boolean).join(" · "), url: doi, ...(doi ? { _same: doi } : {}) };
    })),
  },
  {
    // What developers write, by tag (the DEV community's public API): the word with what a tag cannot hold removed.
    id: "dev", type: "Article", title: "Developer posts (DEV)", place: "side", list: true, hosts: ["dev.to"], images: [],
    search: (word) => `https://dev.to/api/articles?tag=${q(word.toLowerCase().replace(/[^a-z0-9]/g, "") || "_")}&per_page=5`,
    reads: (url) => url.host === "dev.to" && url.pathname === "/api/articles",
    read: (value) => feed("Developer posts (DEV)", arr(value).map(rec).map((post) => ({ title: clip(plain(post.title), 200), summary: clip(plain(post.description)), date_published: text(post.published_timestamp), url: /^https:\/\/dev\.to\//.test(text(post.url)) ? text(post.url) : "" }))),
  },
  {
    // A place by its name (Open-Meteo's geocoding, from GeoNames): only a town of 50,000 people or more whose name
    // is the word as typed is taken for the place meant, so that a word that happens to name a village is not.
    id: "places", type: "Place", title: "Place", place: "side", hosts: ["geocoding-api.open-meteo.com"], images: [],
    search: (word) => `https://geocoding-api.open-meteo.com/v1/search?name=${q(word)}&count=1&language=en&format=json`,
    reads: (url) => url.host === "geocoding-api.open-meteo.com" && url.pathname === "/v1/search",
    read: (value, url) => {
      const town = townOf(value, url?.searchParams.get("name") ?? "");
      return feed("Place", town ? [{ title: [town.name, town.admin1, town.country].map(text).filter((part, at, all) => part && all.indexOf(part) === at).join(", "), summary: [`${town.population.toLocaleString("en")} people`, `${Math.abs(town.latitude).toFixed(2)}°${town.latitude < 0 ? "S" : "N"} ${Math.abs(town.longitude).toFixed(2)}°${town.longitude < 0 ? "W" : "E"}`].join(" · ") }] : []);
    },
  },
  {
    // The weather there as of now and for three days (Open-Meteo, from national weather services' open models).
    id: "weather", type: "WeatherForecast", title: "Weather (Open-Meteo)", place: "side", hosts: ["api.open-meteo.com"], images: [],
    reads: (url) => url.host === "api.open-meteo.com" && url.pathname === "/v1/forecast",
    read: (value) => {
      const now = rec(value.current), daily = rec(value.daily), degrees = (n) => typeof n === "number" ? `${Math.round(n)} °C` : "";
      const sky = (code) => SKY[code] ?? "";
      return feed("Weather (Open-Meteo)", [
        { title: [degrees(now.temperature_2m), sky(now.weather_code)].filter(Boolean).join(", "), summary: [typeof now.apparent_temperature === "number" ? `feels like ${degrees(now.apparent_temperature)}` : "", typeof now.wind_speed_10m === "number" ? `wind ${Math.round(now.wind_speed_10m)} km/h` : "", text(value.timezone) ? `as of ${text(now.time).slice(11, 16)} there` : ""].filter(Boolean).join(" · ") },
        ...arr(daily.time).slice(0, 3).map((day, at) => ({ title: [typeof arr(daily.temperature_2m_min)[at] === "number" && typeof arr(daily.temperature_2m_max)[at] === "number" ? `${Math.round(daily.temperature_2m_min[at])} to ${degrees(daily.temperature_2m_max[at])}` : "", sky(arr(daily.weather_code)[at])].filter(Boolean).join(", "), summary: /^\d{4}-\d{2}-\d{2}$/.test(text(day)) ? new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`)) : "" })),
      ]);
    },
  },
  {
    // The internet's own directory: what the name system holds under a domain, asked over HTTPS (DNS over HTTPS,
    // RFC 8484, in the JSON form a public resolver answers a page with). Each record says how long it may be kept.
    // "Signed" is the resolver's word that it checked the zone's signatures (DNSSEC); nothing here checks them.
    id: "dns", type: "Thing", title: "Name system (DNS)", place: "lead", hosts: ["dns.google"], images: [],
    reads: (url) => url.host === "dns.google" && url.pathname === "/resolve",
    read: (value) => {
      const asked = rec(arr(value.Question)[0]), kind = RECORDS[asked.type] ?? "", name = text(asked.name).replace(/\.$/, "");
      return { ...feed(`${kind} records of ${name}`.trim(), arr(value.Answer).map((answer) => {
        const type = RECORDS[rec(answer).type] ?? `type ${text(rec(answer).type)}`, link = /^dnslink=(\/ip[fn]s\/\S+)$/.exec(text(rec(answer).data))?.[1];
        return {
          title: clip(HOSTED.has(type) ? text(rec(answer).data).replace(/\.$/, "") : text(rec(answer).data), 200),
          ...(link && ipfsName(link) ? { url: ipfsName(link) } : {}),
          summary: [link ? "DNSLink: content named by its own address" : `${type} record`, Number.isInteger(rec(answer).TTL) ? `may be kept ${rec(answer).TTL} s` : "", value.AD === true ? "signed, the resolver says" : ""].filter(Boolean).join(" · "),
        };
      })) };
    },
  },
  // Today's news: each outlet's own feed (RSS 2.0 or RSS 1.0), asked for as it is with nothing sent, and read by
  // views-feed.mjs as any feed is: words only, an item's markup never run. Each answered a page of another origin
  // when it was asked on 8 December 2026. A source here has no `read`: its answer is not JSON.
  ...[
    ["nyt", "The New York Times", "lead", "rss.nytimes.com", "/services/xml/rss/nyt/HomePage.xml", ["static01.nyt.com"]],
    ["dw", "Deutsche Welle", "main", "rss.dw.com", "/rdf/rss-en-all", []],
    ["fox", "Fox News", "main", "moxie.foxnews.com", "/google-publisher/latest.xml", ["a57.foxnews.com"]],
    ["marketwatch", "MarketWatch", "side", "feeds.content.dowjones.io", "/public/rss/mw_topstories", ["images.mktw.net"]],
    ["espn", "ESPN", "side", "www.espn.com", "/espn/rss/news", []],
    ["wired", "WIRED", "main", "www.wired.com", "/feed/rss", []],
    ["nasa", "NASA", "main", "www.nasa.gov", "/feed/", ["assets.science.nasa.gov", "www.nasa.gov"]],
    ["quanta", "Quanta Magazine", "main", "www.quantamagazine.org", "/feed/", ["www.quantamagazine.org"]],
    ["pitchfork", "Pitchfork", "side", "pitchfork.com", "/feed/feed-news/rss", []],
  ].map(([id, title, place, host, path, images]) => ({ id: `news-${id}`, type: "NewsArticle", title, place, hosts: [host], images, today: () => `https://${host}${path}`, reads: (url) => url.host === host && url.pathname === path && url.search === "" })),
  {
    // Content named by its own bytes (IPFS): one block asked of a public gateway and checked against its name.
    id: "ipfs", type: "Thing", title: "IPFS", place: "lead", hosts: ["ipfs.filebase.io"], images: [],
    reads: (url) => url.host === "ipfs.filebase.io" && url.pathname.startsWith("/ipfs/"),
  },
]);

/** The gateway a block is asked of. It is not trusted: the name carries the digest the block must have. */
const GATEWAY = "ipfs.filebase.io";
/**
 * The name a block of the IPFS network is asked by, from its address as written (ipfs://<CID> or /ipfs/<CID>): the
 * block itself from a public gateway (the Trustless Gateway form, ?format=raw), with the SHA-256 digest its CID
 * holds, so the names kernel refuses bytes that are not the block. Null for anything else, a path under a CID and a
 * CID hashed another way included.
 */
export function ipfsName(address) {
  const read = cidOf(/^(?:ipfs:\/\/|\/ipfs\/)([A-Za-z0-9]+)\/?$/.exec(typeof address === "string" ? address.trim() : "")?.[1] ?? "");
  return read ? `https://${GATEWAY}/ipfs/${read.cid}?format=raw#sha256-${read.sha256}` : null;
}
/** The CID a name of that form asks for, as { cid, codec, sha256 }, or null. */
const blockOf = (name) => { let url; try { url = new URL(name); } catch { return null; } return url.protocol === "https:" && url.host === GATEWAY ? cidOf(/^\/ipfs\/([A-Za-z0-9]+)$/.exec(url.pathname)?.[1] ?? "") : null; };
/**
 * What a block fetched under such a name holds: { bytes } when it is, or wraps, a whole file; { value } (a JSON
 * Feed) for a folder, each entry a name that opens the same way, or for what is named and not read here; with
 * { file } too (the node, for fileOf) when it is the first block of a file spread over several; null for a name
 * that is no block's.
 */
export function unwrap(name, bytes) {
  const block = blockOf(name);
  if (!block) return null;
  if (block.codec === "raw") return { bytes };
  const node = nodeOf(bytes);
  if (node?.kind === "file" && node.bytes) return { bytes: node.bytes };
  if (node?.kind === "folder") return { value: feed(`A folder of ${node.entries.length}`, node.entries.map((entry) => ({ title: clip(entry.name, 200), summary: entry.size === null ? "" : `${entry.size} bytes, with what it links to`, url: ipfsName(`/ipfs/${entry.cid}`) ?? "" }))) };
  if (node?.kind === "file") return { file: node, value: feed(block.cid, [{ title: `A file${node.size === null ? "" : ` of ${node.size} bytes`} in ${node.blocks} blocks`, summary: "Its blocks are fetched and put together when it is opened by its own address." }]) };
  return { value: feed(block.cid, [{ title: `${node ? `A ${node.kind}` : "A block that is no file or folder"}: not read here`, summary: "Only a file, or a folder in one block, is read." }]) };
}

/** The sky in words, by the World Meteorological Organization's weather codes (code table 4677, as Open-Meteo gives them). */
const SKY = { 0: "clear sky", 1: "mainly clear", 2: "partly cloudy", 3: "overcast", 45: "fog", 48: "freezing fog", 51: "light drizzle", 53: "drizzle", 55: "heavy drizzle", 56: "freezing drizzle", 57: "freezing drizzle", 61: "light rain", 63: "rain", 65: "heavy rain", 66: "freezing rain", 67: "freezing rain", 71: "light snow", 73: "snow", 75: "heavy snow", 77: "snow grains", 80: "light showers", 81: "showers", 82: "violent showers", 85: "snow showers", 86: "heavy snow showers", 95: "thunderstorm", 96: "thunderstorm with hail", 99: "thunderstorm with hail" };
/** The town a geocoding answer names, when it is the word as typed and 50,000 people or more live there; or null. */
function townOf(value, word) {
  const town = rec(arr(rec(value).results)[0]);
  const named = (name) => text(name).normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().trim();
  return typeof town.latitude === "number" && typeof town.longitude === "number" && Math.abs(town.latitude) <= 90 && Math.abs(town.longitude) <= 180 && Number.isInteger(town.population) && town.population >= 50000 && named(town.name) !== "" && named(town.name) === named(word) ? town : null;
}
/** The name the weather of the town a geocoding answer names is asked by (`name` is the name that answer came under), or null. */
export function weatherName(name, value) {
  let url;
  try { url = new URL(name); } catch { return null; }
  const town = sourceOf(name)?.id === "places" ? townOf(value, url.searchParams.get("name") ?? "") : null;
  return town ? `https://api.open-meteo.com/v1/forecast?latitude=${town.latitude.toFixed(2)}&longitude=${town.longitude.toFixed(2)}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min&forecast_days=3&timezone=auto` : null;
}

/** The record types asked for, by the numbers the name system gives them (IANA's DNS parameters). */
const RECORDS = { 1: "A", 2: "NS", 5: "CNAME", 15: "MX", 16: "TXT", 28: "AAAA" };
const HOSTED = new Set(["NS", "CNAME", "MX"]);
/** What is asked of a domain, and where each answer goes on its page. */
const ASKED = [["A", "lead"], ["AAAA", "lead"], ["NS", "side"], ["MX", "side"], ["TXT", "main"]];
/** A domain as typed: labels of letters, digits and hyphens, at least two, the last one letters; 253 characters at most. */
const DOMAIN = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
/**
 * The names a domain typed alone is asked by: what the site itself published (where WordPress.com can say), its addresses, name servers, mail servers and text records, and the
 * text record under _dnslink (DNSLink), or null for anything that is not a domain.
 */
export function domainNames(typed) {
  const domain = typeof typed === "string" ? typed.trim().toLowerCase().replace(/\.$/, "") : "";
  if (!DOMAIN.test(domain)) return null;
  const name = (host, type) => `https://dns.google/resolve?name=${q(host)}&type=${type}`;
  return [{ name: `https://public-api.wordpress.com/rest/v1.1/sites/${q(domain)}/posts?number=6&fields=title,URL,date,excerpt`, place: "lead", source: "site" }, ...ASKED.map(([type, place]) => ({ name: name(domain, type), place, source: "dns" })), { name: name(`_dnslink.${domain}`, "TXT"), place: "main", source: "dns" }];
}

/** How many related things one asking for more brings. */
export const MORE = 12;
/**
 * The name more things like an encyclopedia article are asked by: the encyclopedia's own search for pages like it
 * (CirrusSearch's morelike), `offset` things in. One asking, MORE things, each with its opening words and picture.
 * Null for a title that is none.
 */
export function moreName(title, offset = 0) {
  if (typeof title !== "string" || title.trim() === "" || title.length > 200 || !Number.isInteger(offset) || offset < 0 || offset > 9000) return null;
  return `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${q(`morelike:${title.trim()}`)}&gsrlimit=${MORE}&gsroffset=${offset}&prop=pageimages%7Cextracts%7Cdescription%7Cpageprops&ppprop=wikibase_item&piprop=thumbnail&pithumbsize=640&exintro=1&explaintext=1&exsentences=3&exlimit=${MORE}&format=json&formatversion=2&origin=*`;
}

/** The name the latest edits to an encyclopedia article are asked by, from the article's address; null for anything else. */
export function editsName(article) {
  const title = /^https:\/\/en\.wikipedia\.org\/wiki\/([^?#]+)$/.exec(article ?? "")?.[1];
  return title ? `https://en.wikipedia.org/w/api.php?action=query&prop=revisions&titles=${title}&rvprop=ids%7Ctimestamp%7Cuser%7Ccomment%7Csize&rvlimit=5&format=json&formatversion=2&origin=*` : null;
}

/** The properties a thing's facts are asked by, in Wikidata's own identifiers: what it is, when, where, by whom. */
const FACTS = ["P31", "P279", "P361", "P569", "P570", "P19", "P106", "P27", "P17", "P571", "P50", "P577", "P1082", "P2046", "P856"];
/** The name the facts of a Wikidata entity (http://www.wikidata.org/entity/Q…) are asked by, or null for anything else. */
export function factsName(entity) {
  const id = /^http:\/\/www\.wikidata\.org\/entity\/(Q[0-9]+)$/.exec(entity ?? "")?.[1];
  if (!id) return null;
  // Labels come from the endpoint's own label service: asked this way an answer takes a fraction of a second, where
  // joining rdfs:label by hand was seen to take 18 s.
  const query = `SELECT ?fact ?value WHERE { VALUES ?property { ${FACTS.map((property) => `wd:${property}`).join(" ")} } ?property wikibase:directClaim ?p . wd:${id} ?p ?v . SERVICE wikibase:label { bd:serviceParam wikibase:language "en". ?property rdfs:label ?fact . ?v rdfs:label ?value . } } LIMIT 24`;
  return `https://query.wikidata.org/sparql?format=json&query=${q(query).replace(/[()]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`;
}

/**
 * The oEmbed name of an address on a site that answers a page only that way, or null: a YouTube video, a post on X.
 * Instagram answers a page nothing without an account, so its addresses have no such name.
 */
export function embedName(address) {
  let url;
  try { url = new URL(address); } catch { return null; }
  if (url.protocol !== "https:") return null;
  const host = url.host.replace(/^(www|m|mobile)\./, "");
  if ((host === "youtube.com" && (url.pathname === "/watch" || /^\/(shorts|live)\//.test(url.pathname))) || host === "youtu.be") return `https://www.youtube.com/oembed?format=json&url=${q(url.href)}`;
  if ((host === "x.com" || host === "twitter.com") && /^\/[^/]+\/status\/[0-9]+/.test(url.pathname)) return `https://publish.twitter.com/oembed?omit_script=1&dnt=1&url=${q(`https://twitter.com${url.pathname}`)}`;
  return null;
}

const unique = (list) => [...new Set(list)];
/** Every host a source is fetched from, and every host a source's images are shown from. */
export const SOURCE_HOSTS = Object.freeze(unique(SOURCES.flatMap((source) => source.hosts)));
export const SOURCE_IMAGE_HOSTS = Object.freeze(unique(SOURCES.flatMap((source) => source.images)));
/** Every host a source's sound is played from, by the device's own player. */
export const SOURCE_MEDIA_HOSTS = Object.freeze(unique(SOURCES.flatMap((source) => source.media ?? [])));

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
  if (!source?.read || value === null || typeof value !== "object" || (Array.isArray(value) && !source.list)) return null;
  try { return source.read(value, new URL(name)); } catch { return null; }
}

/** The names a word is asked by, each with the place its source takes on a page: [{ name, place, source }]. */
export const searchNames = (word) => SOURCES.filter((source) => source.search).map((source) => ({ name: source.search(word.trim()), place: source.place, source: source.id }));
/** The names of today's page, for a date written YYYY-MM-DD. */
export const todayNames = (date) => SOURCES.filter((source) => source.today).map((source) => ({ name: source.today(date), place: source.place, source: source.id }));
