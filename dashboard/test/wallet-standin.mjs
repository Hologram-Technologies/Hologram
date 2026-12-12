// TEST ONLY. A browser wallet that announces itself as wallets do (EIP-6963) and signs with web3.js's public
// documentation key, so the wallet sign-in can be walked without installing anything. Never served outside test/serve.mjs.
import { signAs, addressOfSecret, checksum } from "/dashboard/wallet-sign-in.mjs";
const KEY = "0x4c0883a69102937d6231471b5dbb6204fe5129617082792ae468d01a3f362318";
const address = checksum(addressOfSecret(KEY));
const hexText = (h) => new TextDecoder().decode(Uint8Array.from(h.slice(2).match(/../g) ?? [], (b) => Number.parseInt(b, 16)));
const provider = {
  async request({ method, params }) {
    if (method === "eth_requestAccounts" || method === "eth_accounts") return [address];
    if (method === "eth_chainId") return "0x2105";
    if (method === "personal_sign") {
      if (globalThis.__walletRefuses) throw Object.assign(new Error("User rejected the request."), { code: 4001 });
      return signAs(KEY, hexText(params[0]));
    }
    throw Object.assign(new Error(`unsupported ${method}`), { code: 4200 });
  },
};
const info = { uuid: "00000000-0000-4000-8000-000000000001", name: "Test wallet", icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'/>", rdns: "test.wallet" };
const announce = () => dispatchEvent(new CustomEvent("eip6963:announceProvider", { detail: Object.freeze({ info, provider }) }));
addEventListener("eip6963:requestProvider", announce);
announce();
