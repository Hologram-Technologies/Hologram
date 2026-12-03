// What a browser test does not count among a page's errors.
//
// The service worker is registered once the first screen is drawn (space.mjs, firstScreen), which is when a test
// often goes on to another address. A page that leaves while sw.js is still being fetched has that fetch cut short,
// and WebKit says so as an error of the page ("Cannot load …/sw.js due to access control checks."). Nothing failed:
// the page was left, and the next one registers the worker itself. Chromium and Firefox say nothing. Before the
// registration waited for the first screen it began as the page did and was done long before a test moved on.
// The address is matched loosely: on the runner WebKit writes it as "http: /127.0.0.1:40045/sw.js", with a space.
const LEFT_EARLY = /^(?:Error: )?Cannot load .*\/sw\.js due to access control checks\.?$/;

/** Whether `error` is the worker's script cut short by the page being left: not an error of the page under test. */
export const leftEarly = (error) => LEFT_EARLY.test(String(error?.message ?? error));

/** A `pageerror` listener that keeps every error in `errors` but that one. */
export const noting = (errors) => (error) => { if (!leftEarly(error)) errors.push(String(error)); };
