// What a browser test does not count among a page's errors.
//
// The service worker is registered once the first screen is drawn (space.mjs, firstScreen), which is when a test
// often goes on to another address. A page that leaves while sw.js is still being fetched has that fetch cut short,
// and WebKit says so as an error of the page ("Cannot load …/sw.js due to access control checks."). Nothing failed:
// the page was left, and the next one registers the worker itself. Chromium and Firefox say nothing. Before the
// registration waited for the first screen it began as the page did and was done long before a test moved on.
// The address is matched loosely: on the runner WebKit writes it as "http: /127.0.0.1:40045/sw.js", with a space.
const LEFT_EARLY = /^(?:Error: )?Cannot load .*\/sw\.js due to access control checks\.?$/;

// The whole text is read, not `message` alone: Playwright parses WebKit's "Cannot load http://…" as an error named
// "Cannot load http" whose message is "//…", so the message lacks the words this matches; String(error) has them all.
const texts = (error) => [String(error), String(error?.message ?? "")];

/** Whether `error` is the worker's script cut short by the page being left: not an error of the page under test. */
export const leftEarly = (error) => texts(error).some((text) => LEFT_EARLY.test(text));

// A public IPFS gateway that throttles answers 429 with no CORS header, and WebKit says so as an error of the page
// ("Fetch API cannot load https: /ipfs.filebase.io/ipfs/<root>/<hex> due to access control checks."). Nothing failed:
// a machine's part is asked of the next place (machine-app.mjs fetchAcross), and only once every place has refused
// is it an error the page itself reports. Chromium and Firefox say nothing.
const GATEWAY_REFUSED = /^(?:\w+: )?Fetch API cannot load https?: ?\/+[^ ]*\/ipfs\/[^ ]+ due to access control checks\.?$/;

/** Whether `error` is a public gateway refusing one part, which the page then asks of the next place. */
export const gatewayRefused = (error) => texts(error).some((text) => GATEWAY_REFUSED.test(text));

// A kept error's stack goes to the test's log, so a failure names the code that raised it, not only its text
// (test 129's keyboard lock came with no caller). What is kept, and so what a test compares, is the text as before.
const logged = (error) => console.log(`page error: ${String(error?.stack ?? error)}`);

/** A `pageerror` listener that keeps every error in `errors` but those two. */
export const noting = (errors) => (error) => { if (!leftEarly(error) && !gatewayRefused(error)) { logged(error); errors.push(String(error)); } };
