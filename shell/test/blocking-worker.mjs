// The worker end of test/blocking.browser.test.mjs: makes synchronous calls to the page and reports what came back.
import { syncCaller } from "../blocking.mjs";

self.onmessage = ({ data: { port, calls } }) => {
  const call = syncCaller(port);
  const encode = (text) => new TextEncoder().encode(text);
  const report = { answers: [], errors: [], times: [] };
  try {
    report.answers.push(new TextDecoder().decode(call(encode("hello"))));
    const big = call(encode("big"));
    report.big = { length: big.length, first: big[0], last: big[big.length - 1], sum: big.reduce((a, b) => (a + b) % 65521, 0) };
    try { call(encode("fail")); } catch (error) { report.errors.push(error.code); }
    for (let i = 0; i < calls; i += 1) {
      const started = performance.now();
      call(encode(`n${i}`));
      report.times.push(performance.now() - started);
    }
  } catch (error) {
    report.errors.push(`${error.code ?? "thrown"}: ${error.message}`);
  }
  self.postMessage(report);
};
