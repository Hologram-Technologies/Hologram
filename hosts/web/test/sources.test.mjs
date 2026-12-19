// The open sources (hosts/web/sources.mjs): what a word is asked by, how each answer reads as a feed, and that the page's
// policy admits exactly their hosts.
import { PLACES } from "../views.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { SOURCES, SOURCE_HOSTS, SOURCE_IMAGE_HOSTS, SOURCE_MEDIA_HOSTS, MORE, domainNames, editsName, embedName, moreName, weatherName, factsName, searchNames, sourceOf, todayNames, translate } from "../sources.mjs";
import { dataOf, feedOf, tableOf, viewsFor } from "../views.mjs";
import { IMAGE_HOSTS } from "../views-dom.mjs";
import { HOSTS } from "../names.mjs";
import { NAME_MAXIMUM } from "../names-kernel.mjs";

const enc = new TextEncoder();
const name = (id, word = "moon") => searchNames(word).find((entry) => entry.source === id).name;

test("a word is asked of every source that searches, by an https address on one of its own hosts, short enough to be a name", () => {
  const asked = searchNames("saturn rings & moons");
  assert.deepEqual(asked.map((entry) => entry.source), SOURCES.filter((source) => source.search).map((source) => source.id));
  for (const entry of asked) {
    const url = new URL(entry.name);
    assert.equal(url.protocol, "https:");
    assert.ok(SOURCE_HOSTS.includes(url.host), entry.name);
    assert.equal(sourceOf(entry.name).id, entry.source);
    assert.ok(enc.encode(entry.name).length <= NAME_MAXIMUM);
    // Mastodon and DEV are asked by tag: the word with what a tag cannot hold removed. Wiktionary names an entry with underscores for spaces.
    assert.ok(entry.name.includes(entry.source === "mastodon" ? "/tag/saturnringsmoons?" : entry.source === "dev" ? "tag=saturnringsmoons&" : entry.source === "wiktionary" ? "/saturn_rings_%26_moons" : "saturn%20rings%20%26%20moons"), "the word is carried as written, encoded");
    assert.ok(["lead", "main", "side"].includes(entry.place));
  }
  assert.deepEqual(todayNames("2026-12-07").map((entry) => entry.name)[0], "https://en.wikipedia.org/api/rest_v1/feed/featured/2026/12/07");
});

test("every source host is admitted by the names and by the page's policy, and no other", () => {
  for (const host of SOURCE_HOSTS) assert.ok(HOSTS.includes(host), host);
  for (const host of SOURCE_IMAGE_HOSTS) assert.ok(IMAGE_HOSTS.includes(host), host);
  const policy = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(readFileSync(new URL("../names.html", import.meta.url), "utf8"))[1];
  const directive = (key) => policy.split(";").map((part) => part.trim().split(/\s+/)).find((part) => part[0] === key).slice(1);
  // Hosts are written without a scheme: on an https page that admits https only, and it keeps the policy within the page's first 1024 bytes.
  assert.deepEqual(directive("connect-src"), ["'self'", ...HOSTS]);
  // Shown from the image hosts; archive.org is there only because Open Library passes a cover on to it.
  assert.deepEqual(directive("img-src"), ["'self'", "blob:", ...IMAGE_HOSTS, "archive.org", "*.us.archive.org"]);
  // Sound is played from what the store holds (blob:) and from the hosts a source's sound is on, and no other.
  assert.deepEqual(directive("media-src"), ["blob:", ...SOURCE_MEDIA_HOSTS]);
  assert.deepEqual(SOURCE_MEDIA_HOSTS, ["upload.wikimedia.org", "audio-ssl.itunes.apple.com"]);
  const page = readFileSync(new URL("../names.html", import.meta.url), "utf8");
  for (const host of [...SOURCE_HOSTS, ...SOURCE_IMAGE_HOSTS]) assert.ok(page.includes(host), `the page says ${host} in its own text`);
});

test("each answer reads as a feed with the members it has, and nothing of its markup", () => {
  const wiki = translate(name("wikipedia"), { query: { pages: [
    { index: 2, title: "Moon landing", extract: "A <b>Moon</b> landing.", thumbnail: { source: "https://upload.wikimedia.org/a.jpg" } },
    { index: 1, title: "Moon", extract: "Earth's satellite." },
    { index: 3, title: "Moon (disambiguation)", extract: "Other things." },
  ] } });
  assert.deepEqual(wiki.items.map((item) => [item.title, item.url, item.image]), [["Moon", "https://en.wikipedia.org/wiki/Moon", ""], ["Moon landing", "https://en.wikipedia.org/wiki/Moon_landing", "https://upload.wikimedia.org/a.jpg"]]);
  // Through the view: bytes fetched under a source's name are a feed; the same bytes under another name are not.
  const bytes = enc.encode(JSON.stringify({ query: { pages: [{ index: 1, title: "Moon", extract: "Earth's <i>satellite</i>." }, { index: 2, title: "Tide", extract: "Rise and fall." }] } }));
  assert.deepEqual(viewsFor(dataOf(bytes, name("wikipedia"))), [{ view: "feed", type: "feed" }]);
  assert.deepEqual(feedOf(dataOf(bytes, name("wikipedia"))).items[0], { title: "Moon", summary: "Earth's satellite .", image: "", time: "", source: "Wikipedia", link: "https://en.wikipedia.org/wiki/Moon" });
  assert.deepEqual(viewsFor(dataOf(bytes, "https://cdn.jsdelivr.net/gh/a/b@1/x.json")), []);
  assert.deepEqual(viewsFor(dataOf(bytes)), []);

  const nasa = translate(name("nasa"), { collection: { items: [{ data: [{ title: "Nearside", description: "D", nasa_id: "PIA 1", date_created: "2009-09-24T18:00:22Z" }], links: [{ href: "https://images-assets.nasa.gov/image/P/P~thumb.jpg", render: "image" }, { href: "https://images-assets.nasa.gov/image/P/P~medium.jpg", render: "image" }] }] } });
  assert.deepEqual(nasa.items, [{ title: "Nearside", summary: "D", image: "https://images-assets.nasa.gov/image/P/P~medium.jpg", date_published: "2009-09-24T18:00:22Z", url: "https://images.nasa.gov/details/PIA%201" }]);
  const books = translate(name("openlibrary"), { docs: [{ key: "/works/OL1W", title: "New Moon", author_name: ["A", "B"], first_publish_year: 2006, cover_i: 42 }, { title: "No key" }] });
  assert.deepEqual(books.items, [{ title: "New Moon", summary: "A, B · 2006", image: "https://covers.openlibrary.org/b/id/42-L.jpg", url: "https://openlibrary.org/works/OL1W" }, { title: "No key", summary: "", image: "", url: "" }]);
  const commons = translate(name("commons"), { query: { pages: [{ index: 1, title: "File:Full_Moon.jpg", imageinfo: [{ thumburl: "https://upload.wikimedia.org/t.jpg", descriptionurl: "https://commons.wikimedia.org/wiki/File:Full_Moon.jpg" }] }] } });
  assert.deepEqual(commons.items, [{ title: "Full Moon", image: "https://upload.wikimedia.org/t.jpg", url: "https://commons.wikimedia.org/wiki/File:Full_Moon.jpg" }]);
  const news = translate(name("hackernews"), { hits: [{ title: "T", points: 5, num_comments: 2, created_at: "2026-12-07T00:00:00Z", objectID: "9" }] });
  assert.deepEqual(news.items, [{ title: "T", summary: "5 points · 2 comments", date_published: "2026-12-07T00:00:00Z", url: "https://news.ycombinator.com/item?id=9" }]);
  assert.deepEqual(translate(name("openalex"), { results: [{ title: "P", publication_date: "1974-11-01", doi: "https://doi.org/10.1/x" }] }).items, [{ title: "P", date_published: "1974-11-01", url: "https://doi.org/10.1/x", _same: "https://doi.org/10.1/x" }]);
  // A thing's own identifier on the web is carried when the source states it: a Wikidata entity, a DOI.
  const known = enc.encode(JSON.stringify({ query: { pages: [{ index: 1, title: "Moon", extract: "E.", pageprops: { wikibase_item: "Q405" } }, { index: 2, title: "Tide", extract: "R.", pageprops: { wikibase_item: "not an id" } }] } }));
  assert.deepEqual(feedOf(dataOf(known, name("wikipedia"))).items.map((item) => item.same), ["http://www.wikidata.org/entity/Q405", undefined]);
  assert.deepEqual(translate(name("github"), { items: [{ full_name: "a/moon", description: null, pushed_at: "2026-01-01T00:00:00Z", html_url: "https://github.com/a/moon" }] }).items, [{ title: "a/moon", summary: "", date_published: "2026-01-01T00:00:00Z", url: "https://github.com/a/moon" }]);
  const today = translate(todayNames("2026-12-07")[0].name, { tfa: { titles: { normalized: "Map" }, extract: "A map.", content_urls: { desktop: { page: "https://en.wikipedia.org/wiki/Map" } } }, news: [{ story: "<i>Something</i> happened.", links: [{ titles: { normalized: "Event" }, extract: "ignored" }] }], image: { title: "File:Pic.jpg", description: { text: "A picture." }, thumbnail: { source: "https://upload.wikimedia.org/p.jpg" }, file_page: "https://commons.wikimedia.org/wiki/File:Pic.jpg" } });
  assert.deepEqual(today.items.map((item) => [item.title, item.summary]), [["Map", "A map."], ["Event", "<i>Something</i> happened."], ["Pic", "A picture."]]);
  assert.equal(feedOf({ value: today, nodes: [], text: null }).items[1].summary, "Something happened.");
});

test("an answer that is not what the source gives reads as an empty feed or nothing, never a guess", () => {
  assert.equal(translate("https://example.com/w/api.php", { query: {} }), null);
  assert.equal(translate(name("wikipedia"), [1, 2]), null);
  assert.equal(translate("not an address", {}), null);
  for (const source of SOURCES.filter((one) => one.read)) for (const answer of [{}, { query: 1, collection: "x", docs: {}, hits: null, results: 3, items: "no", news: 5, mostread: [] }]) {
    const at = source.search ? source.search("x") : source.today ? source.today("2026-12-07") : embedName(source.id === "youtube" ? "https://youtu.be/abcdef12345" : "https://x.com/a/status/1");
    assert.deepEqual(translate(at, answer).items, [], source.id);
  }
});

test("a thing's facts are asked of Wikidata by its entity, and a SPARQL result (W3C) is a table", () => {
  const name = factsName("http://www.wikidata.org/entity/Q7259");
  const url = new URL(name);
  assert.deepEqual([url.host, url.pathname, url.searchParams.get("format"), sourceOf(name).id], ["query.wikidata.org", "/sparql", "json", "wikidata"]);
  assert.ok(url.searchParams.get("query").includes("wd:Q7259 ?p ?v"));
  assert.ok(enc.encode(name).length <= NAME_MAXIMUM);
  for (const other of ["https://www.wikidata.org/entity/Q1", "http://www.wikidata.org/entity/Q1 } DROP", "http://www.wikidata.org/entity/P31", "", undefined]) assert.equal(factsName(other), null, String(other));
  const answer = { head: { vars: ["fact", "value"] }, results: { bindings: [
    { fact: { type: "literal", value: "date of birth" }, value: { type: "literal", value: "1815-12-10T00:00:00Z" } },
    { fact: { type: "literal", value: "occupation" }, value: { type: "literal", value: "<b>mathematician</b>" } },
    { fact: { type: "literal", value: "official website" } },
  ] } };
  const data = dataOf(enc.encode(JSON.stringify(answer)), name);
  assert.deepEqual(viewsFor(data), [{ view: "table", type: "sparql" }]);
  assert.deepEqual(tableOf(data), { title: "", columns: ["fact", "value"], rows: [["date of birth", "1815-12-10"], ["occupation", "<b>mathematician</b>"], ["official website", ""]], more: { rows: 0, columns: 0 } });
  // The standard, not the host, makes it a table: the same answer under any name reads the same.
  assert.deepEqual(viewsFor(dataOf(enc.encode(JSON.stringify(answer)))), [{ view: "table", type: "sparql" }]);
  assert.deepEqual(viewsFor(dataOf(enc.encode('{"head":{"vars":["a"]},"results":{}}'))), []);
});

test("a post on an open social network reads as a feed; a YouTube video or a post on X is asked by its oEmbed name", () => {
  const posts = translate(name("bluesky"), { posts: [{ uri: "at://did:plc:x/app.bsky.feed.post/3abc", author: { handle: "a.bsky.social", displayName: "A" }, record: { text: "The <b>Moon</b> tonight", createdAt: "2026-12-07T00:00:00Z" }, likeCount: 2, embed: { images: [{ thumb: "https://cdn.bsky.app/img/t.jpg" }] } }] });
  assert.deepEqual(posts.items, [{ title: "The Moon tonight", summary: "A · 2 likes", image: "https://cdn.bsky.app/img/t.jpg", date_published: "2026-12-07T00:00:00Z", url: "https://bsky.app/profile/a.bsky.social/post/3abc" }]);
  const video = embedName("https://youtu.be/jNQXAC9IVRw");
  assert.equal(video, "https://www.youtube.com/oembed?format=json&url=https%3A%2F%2Fyoutu.be%2FjNQXAC9IVRw");
  assert.equal(embedName("https://www.youtube.com/watch?v=jNQXAC9IVRw"), "https://www.youtube.com/oembed?format=json&url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3DjNQXAC9IVRw");
  assert.deepEqual(translate(video, { title: "Me at the zoo", author_name: "jawed", thumbnail_url: "https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg", html: '<iframe src="https://www.youtube.com/embed/jNQXAC9IVRw?feature=oembed"></iframe>' }).items,
    [{ title: "Me at the zoo", summary: "jawed", image: "https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg", url: "https://www.youtube.com/watch?v=jNQXAC9IVRw" }]);
  const post = embedName("https://x.com/jack/status/20");
  assert.equal(sourceOf(post).id, "x");
  assert.deepEqual(translate(post, { url: "https://x.com/jack/status/20", author_name: "jack", html: '<blockquote><p lang="en">just setting up my <a href="x">twttr</a></p>&mdash; jack</blockquote>' }).items, [{ title: "just setting up my twttr", summary: "jack", url: "https://x.com/jack/status/20" }]);
  // Nothing else has such a name: Instagram answers a page nothing, and a profile or a search is not one address's thing.
  for (const other of ["https://www.instagram.com/p/abc/", "https://x.com/jack", "https://www.youtube.com/results?search_query=moon", "http://youtu.be/jNQXAC9IVRw", "moon"]) assert.equal(embedName(other), null, other);
});

test("sound is carried as a JSON Feed attachment and read as the item's sound; a file no player plays is only listed", () => {
  const songs = translate(name("music"), { results: [{ trackName: "Air", artistName: "A", collectionName: "B", artworkUrl100: "https://is1-ssl.mzstatic.com/a.jpg", releaseDate: "2010-09-02T12:00:00Z", trackViewUrl: "https://music.apple.com/us/album/1", previewUrl: "https://audio-ssl.itunes.apple.com/p.m4a" }, { trackName: "No preview" }] });
  assert.deepEqual(songs.items[0], { title: "Air", summary: "A · B", image: "https://is1-ssl.mzstatic.com/a.jpg", date_published: "2010-09-02T12:00:00Z", url: "https://music.apple.com/us/album/1", attachments: [{ url: "https://audio-ssl.itunes.apple.com/p.m4a", mime_type: "audio/mp4" }] });
  assert.equal(songs.items[1].attachments, undefined);
  assert.equal(sourceOf(name("commons-sound")).id, "commons-sound");
  assert.equal(sourceOf(name("commons")).id, "commons");
  const files = translate(name("commons-sound"), { query: { pages: [
    { index: 1, title: "File:Air on the G string.ogg", imageinfo: [{ url: "https://upload.wikimedia.org/a.ogg", mime: "application/ogg", descriptionurl: "https://commons.wikimedia.org/wiki/File:A.ogg" }] },
    { index: 2, title: "File:Tune.mid", imageinfo: [{ url: "https://upload.wikimedia.org/t.mid", mime: "audio/midi", descriptionurl: "https://commons.wikimedia.org/wiki/File:T.mid" }] },
  ] } });
  assert.deepEqual(files.items, [{ title: "Air on the G string", url: "https://commons.wikimedia.org/wiki/File:A.ogg", attachments: [{ url: "https://upload.wikimedia.org/a.ogg", mime_type: "audio/ogg" }] }, { title: "Tune", url: "https://commons.wikimedia.org/wiki/File:T.mid" }]);
  const read = feedOf({ value: songs, nodes: [], text: null });
  assert.deepEqual([read.items[0].sound, read.items[0].soundType, read.items[1].sound], ["https://audio-ssl.itunes.apple.com/p.m4a", "audio/mp4", undefined]);
  // An attachment that is not sound, or not at an https address, is no sound.
  const other = feedOf({ value: { version: "https://jsonfeed.org/version/1.1", items: [{ title: "x", attachments: [{ url: "https://e.org/a.pdf", mime_type: "application/pdf" }, { url: "http://e.org/a.mp3", mime_type: "audio/mpeg" }] }] }, nodes: [], text: null });
  assert.equal(other.items[0].sound, undefined);
});

test("a word's meaning is read from Wiktionary's definitions, one line a part of speech, with none of its markup", () => {
  assert.equal(name("wiktionary", "tide pool"), "https://en.wiktionary.org/api/rest_v1/page/definition/tide_pool");
  const read = translate(name("wiktionary"), { en: [{ partOfSpeech: "Proper noun", definitions: [{ definition: "" }, { definition: "<span>The</span> Earth&#39;s <a href=\"/wiki/satellite\">satellite</a>." }] }, { partOfSpeech: "Verb", definitions: [{ definition: "To <b>wander</b>." }] }, { partOfSpeech: "Noun", definitions: [] }], fr: [{ partOfSpeech: "Nom", definitions: [{ definition: "x" }] }] });
  assert.deepEqual(read.items, [{ title: "Proper noun: The Earth's satellite." }, { title: "Verb: To wander." }]);
});

test("a blog post reads as a feed item, with none of its markup", () => {
  const read = translate(name("blogs"), { posts: [{ title: "Harbor &amp; <i>light</i> &#8211; &#x2014;", site_name: "A blog", date: "2026-11-02T14:09:45+00:00", URL: "https://a.example/harbor" }, { site_name: "No title" }] });
  assert.deepEqual(read.items, [{ title: "Harbor & light – —", summary: "A blog", date_published: "2026-11-02T14:09:45+00:00", url: "https://a.example/harbor" }]);
});

test("a domain typed alone is asked of the name system over HTTPS; its records read as feeds that say how long each may be kept", () => {
  const asked = domainNames(" Example.COM. ");
  assert.deepEqual(asked.map((part) => part.name.replace("https://dns.google/resolve?name=", "")), ["https://public-api.wordpress.com/rest/v1.1/sites/example.com/posts?number=6&fields=title,URL,date,excerpt", "example.com&type=A", "example.com&type=AAAA", "example.com&type=NS", "example.com&type=MX", "example.com&type=TXT", "_dnslink.example.com&type=TXT"]);
  assert.deepEqual(asked.map((part) => sourceOf(part.name)?.id), ["site", "dns", "dns", "dns", "dns", "dns", "dns"]);
  assert.deepEqual(translate(asked[0].name, { posts: [{ title: "It Bears &amp; Repeating", excerpt: "<p>About loops.</p>", date: "2026-12-07T16:41:52-04:00", URL: "https://example.com/a" }] }).items, [{ title: "It Bears & Repeating", summary: "About loops.", date_published: "2026-12-07T16:41:52-04:00", url: "https://example.com/a" }]);
  asked.shift();
  // A word, an address, a single label, a label that starts with a hyphen and a name too long are no domain.
  for (const no of ["harbor", "https://example.com", "localhost", "-a.com", "a b.com", "exa_mple.com", `${"a".repeat(64)}.com`, "1.2.3.4", null]) assert.equal(domainNames(no), null, String(no));
  const mail = translate(asked[3].name, { Status: 0, AD: true, Question: [{ name: "example.com.", type: 15 }], Answer: [{ name: "example.com.", type: 15, TTL: 300, data: "10 mail.example.com." }, { type: 99, data: "odd" }, { type: 15 }] });
  assert.equal(mail.title, "MX records of example.com");
  assert.deepEqual(mail.items, [{ title: "10 mail.example.com", summary: "MX record · may be kept 300 s · signed, the resolver says" }, { title: "odd", summary: "type 99 record · signed, the resolver says" }]);
  const link = translate(asked[5].name, { Status: 0, AD: false, Question: [{ name: "_dnslink.example.com.", type: 16 }], Answer: [{ type: 16, TTL: 60, data: "dnslink=/ipfs/bafybeiexample" }] });
  assert.deepEqual(link.items, [{ title: "dnslink=/ipfs/bafybeiexample", summary: "DNSLink: content named by its own address · may be kept 60 s" }]);
  // A name the name system does not hold answers with no records: a feed of nothing, not an error.
  assert.deepEqual(translate(asked[0].name, { Status: 3, Question: [{ name: "nope.example.", type: 1 }] }).items, []);
});

test("every place a source or a domain's asking names is a place a page has", () => {
  for (const place of [...SOURCES.map((source) => source.place), ...domainNames("example.com").map((part) => part.place)]) assert.ok(PLACES.includes(place), place);
});

test("questions, published works and developer posts read as feeds; a work is the same thing as its DOI wherever it is named", () => {
  const name = (id) => searchNames("coral reef").find((entry) => entry.source === id).name;
  const asked = translate(name("questions"), { items: [{ title: "Why is &quot;x&quot; slow?", link: "https://stackoverflow.com/questions/1/x", creation_date: 1724854501, answer_count: 2, is_answered: true, tags: ["r", "ggplot2", "terra", "more"] }, { link: "https://stackoverflow.com/questions/2" }] });
  assert.deepEqual(asked.items, [{ title: 'Why is "x" slow?', summary: "2 answers · answered · r, ggplot2, terra", date_published: "2024-08-28T14:15:01.000Z", url: "https://stackoverflow.com/questions/1/x" }]);
  const works = translate(name("crossref"), { message: { items: [{ DOI: "10.3755/jcrs.20.61", title: ["Coral Reef Research"], author: [{ family: "Tsuchiya" }, { family: "Other" }], issued: { "date-parts": [[2018]] }, "container-title": ["A Journal"] }, { DOI: "not a doi", title: ["Untidy"] }] } });
  assert.deepEqual(works.items, [{ title: "Coral Reef Research", summary: "Tsuchiya and others · A Journal · 2018", url: "https://doi.org/10.3755/jcrs.20.61", _same: "https://doi.org/10.3755/jcrs.20.61" }, { title: "Untidy", summary: "", url: "" }]);
  const posts = translate(name("dev"), [{ title: "A post", description: "About it.", published_timestamp: "2026-12-07T20:49:01Z", url: "https://dev.to/a/post" }, { title: "Elsewhere", url: "https://example.com/x" }]);
  assert.deepEqual(posts.items, [{ title: "A post", summary: "About it.", date_published: "2026-12-07T20:49:01Z", url: "https://dev.to/a/post" }, { title: "Elsewhere", summary: "", date_published: "", url: "" }]);
});

test("the weather is asked only for a town the word names: 50,000 people or more, and the word as typed", () => {
  const place = (word) => searchNames(word).find((entry) => entry.source === "places").name;
  const lisbon = { results: [{ name: "Lisbon", latitude: 38.72509, longitude: -9.1498, population: 517802, country: "Portugal", admin1: "Lisbon District" }] };
  assert.deepEqual(translate(place("lisbon"), lisbon).items, [{ title: "Lisbon, Lisbon District, Portugal", summary: "517,802 people · 38.73°N 9.15°W" }]);
  const weather = weatherName(place(" LISBON "), lisbon);
  assert.equal(weather, "https://api.open-meteo.com/v1/forecast?latitude=38.73&longitude=-9.15&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min&forecast_days=3&timezone=auto");
  assert.equal(sourceOf(weather).id, "weather");
  // A village, a town under another name than the word, a place with no position, no answer, and another source's name.
  const village = { results: [{ name: "Bach", latitude: 44.35, longitude: 1.67, population: 160 }] };
  for (const [word, value] of [["bach", village], ["harbor", lisbon], ["lisbon", { results: [{ name: "Lisbon", population: 517802 }] }], ["lisbon", {}]]) {
    assert.equal(weatherName(place(word), value), null, word);
    assert.deepEqual(translate(place(word), value).items, []);
  }
  assert.equal(weatherName("https://en.wikipedia.org/w/api.php?name=lisbon", lisbon), null);
  // An accent the typed word leaves out does not hide the town.
  assert.ok(weatherName(place("zurich"), { results: [{ name: "Zürich", latitude: 47.37, longitude: 8.55, population: 341730 }] }));
  const read = translate(weather, { timezone: "Europe/Lisbon", current: { time: "2026-12-07T21:45", temperature_2m: 12.7, apparent_temperature: 10.8, weather_code: 0, wind_speed_10m: 8.1 }, daily: { time: ["2026-12-07", "2026-12-08"], weather_code: [0, 61], temperature_2m_max: [16.6, 17.3], temperature_2m_min: [9.2, 10.4] } });
  assert.deepEqual(read.items, [{ title: "13 °C, clear sky", summary: "feels like 11 °C · wind 8 km/h · as of 21:45 there" }, { title: "9 to 17 °C, clear sky", summary: "Monday 7 December" }, { title: "10 to 17 °C, light rain", summary: "Tuesday 8 December" }]);
});

test("podcasts, radio stations and an article's latest edits read as feeds; each name is its own source's", () => {
  const name = (id) => searchNames("coral reef").find((entry) => entry.source === id).name;
  assert.deepEqual([sourceOf(name("music")).id, sourceOf(name("podcasts")).id, sourceOf(name("wikipedia")).id], ["music", "podcasts", "wikipedia"]);
  const shows = translate(name("podcasts"), { results: [{ collectionName: "Coral Reef Ecosystem Podcast", artistName: "Noelle Hoepner", primaryGenreName: "Science", trackCount: 12, artworkUrl100: "https://is1-ssl.mzstatic.com/a.jpg", releaseDate: "2020-01-01T00:00:00Z", collectionViewUrl: "https://podcasts.apple.com/us/podcast/id1" }] });
  assert.deepEqual(shows.items, [{ title: "Coral Reef Ecosystem Podcast", summary: "Noelle Hoepner · Science · 12 episodes", image: "https://is1-ssl.mzstatic.com/a.jpg", date_published: "2020-01-01T00:00:00Z", url: "https://podcasts.apple.com/us/podcast/id1" }]);
  const stations = translate(name("radio"), [{ name: "  101 SMOOTH JAZZ ", country: "The United States", tags: "easy listening,jazz,smooth jazz,more", homepage: "http://101smoothjazz.com/" }, { name: "Reef FM", homepage: "https://reef.example/" }]);
  assert.deepEqual(stations.items, [{ title: "101 SMOOTH JAZZ", summary: "The United States · easy listening, jazz, smooth jazz", url: "" }, { title: "Reef FM", summary: "", url: "https://reef.example/" }]);
  const edits = editsName("https://en.wikipedia.org/wiki/Coral_reef");
  assert.equal(edits, "https://en.wikipedia.org/w/api.php?action=query&prop=revisions&titles=Coral_reef&rvprop=ids%7Ctimestamp%7Cuser%7Ccomment%7Csize&rvlimit=5&format=json&formatversion=2&origin=*");
  assert.deepEqual([sourceOf(edits).id, sourceOf(edits).live, editsName("https://example.com/wiki/X"), editsName(null)], ["edits", true, null, null]);
  const read = translate(edits, { query: { pages: [{ title: "Coral reef", revisions: [{ revid: 7, user: "Nardog", timestamp: "2026-12-01T21:42:02Z", size: 225795, comment: "Move 1 url per [[WP:URLREQ#x|the request]] and [[Reef]]" }, { revid: 6, user: "A", timestamp: "2026-11-30T00:00:00Z", comment: "" }] }] } });
  assert.deepEqual(read.items, [{ title: "Move 1 url per the request and Reef", summary: "Nardog · 225,795 bytes after", date_published: "2026-12-01T21:42:02Z", url: "https://en.wikipedia.org/w/index.php?title=Coral_reef&diff=7" }, { title: "An edit with no note", summary: "A", date_published: "2026-11-30T00:00:00Z", url: "https://en.wikipedia.org/w/index.php?title=Coral_reef&diff=6" }]);
});

test("more like a thing is one asking of the encyclopedia, read by the same reading as its search; a title that is none is not asked", () => {
  const name = moreName("Coral reef", 12);
  const url = new URL(name);
  assert.deepEqual([url.host, url.searchParams.get("gsrsearch"), url.searchParams.get("gsrlimit"), url.searchParams.get("gsroffset"), MORE], ["en.wikipedia.org", "morelike:Coral reef", "12", "12", 12]);
  assert.equal(sourceOf(name).id, "wikipedia");
  assert.ok(enc.encode(moreName("x".repeat(200), 9000)).length <= NAME_MAXIMUM);
  assert.deepEqual(translate(name, { query: { pages: [{ index: 2, title: "Atoll", extract: "A ring." }, { index: 1, title: "Reef" }] } }).items.map((item) => item.title), ["Reef", "Atoll"]);
  for (const no of [["", 0], ["   ", 0], [null, 0], ["x".repeat(201), 0], ["Reef", -1], ["Reef", 1.5], ["Reef", 9001]]) assert.equal(moreName(...no), null, JSON.stringify(no).slice(0, 40));
});

test("today's news: nine outlets' own feeds, each asked with nothing sent and read as a feed, and no other address of those hosts is a source's", () => {
  const news = todayNames("2026-12-08").filter((entry) => entry.source.startsWith("news-"));
  assert.deepEqual(news.map((entry) => entry.name), [
    "https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml", "https://rss.dw.com/rdf/rss-en-all", "https://moxie.foxnews.com/google-publisher/latest.xml",
    "https://feeds.content.dowjones.io/public/rss/mw_topstories", "https://www.espn.com/espn/rss/news", "https://www.wired.com/feed/rss", "https://www.nasa.gov/feed/",
    "https://www.quantamagazine.org/feed/", "https://pitchfork.com/feed/feed-news/rss",
  ]);
  for (const entry of news) {
    assert.equal(sourceOf(entry.name)?.id, entry.source);
    assert.equal(sourceOf(`${entry.name}?x=1`), null, "an address with a question is not the feed");
    assert.equal(translate(entry.name, { items: [] }), null, "a feed is not read as JSON");
    assert.ok(SOURCE_HOSTS.includes(new URL(entry.name).host));
  }
  assert.equal(sourceOf("https://www.wired.com/story/anything"), null);
  assert.equal(searchNames("map").some((entry) => entry.source.startsWith("news-")), false, "a word is never sent to an outlet");
  for (const host of ["static01.nyt.com", "a57.foxnews.com", "images.mktw.net", "assets.science.nasa.gov"]) assert.ok(SOURCE_IMAGE_HOSTS.includes(host));
});
