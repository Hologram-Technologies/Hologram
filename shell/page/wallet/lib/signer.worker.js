// signer.worker.js: the only place the wallet's secret is used. It runs Tether's WDK (../vendor/signer.iife.js).
// It gets a request and, for signing, the secret; it answers with public addresses, a sentence, or signed bytes.
// It never reaches a network: once WDK is loaded, every way out is replaced by a refusal. (A server that sends this
// file with "Content-Security-Policy: connect-src 'none'" makes that a rule of the browser instead of a habit of
// this file; the local test server sends no such header.)
// MAIN = false: only the test networks below are signed for. Changing it is the owner's own act, never an agent's.
"use strict";
importScripts("../vendor/signer.iife.js");
const MAIN = false, TEST_CHAINS = new Set([11155111]);
const H = self.HoloWdk, refuse = () => { throw new Error("the signer has no network"); };
// The signer's rules are the wallet model's (LexLean, proved): which networks may be signed for, and that a fee above
// what was shown is refused. They are loaded once, from this folder, before the ways out are closed. No rules, no signing.
let R = null;
const lock = () => { for (const k of ["fetch", "XMLHttpRequest", "WebSocket", "EventSource", "WebTransport", "importScripts", "BroadcastChannel", "indexedDB", "caches"]) { try { Object.defineProperty(self, k, { value: k === "fetch" ? () => Promise.reject(new Error("the signer has no network")) : refuse, writable: false, configurable: false }); } catch { /* not present */ } } };
const ready = import("./model.mjs").then((m) => m.loadModel()).then((m) => { R = m; }, () => { R = null; }).finally(lock);
const NOWHERE = "https://signer.invalid";
const CHAINS = { ethereum: () => [H.WalletManagerEvm, { provider: NOWHERE }], tron: () => [H.WalletManagerTron, { provider: NOWHERE }], bitcoin: () => [H.WalletManagerBtc, { network: "testnet", client: { type: "blockbook-http", clientConfig: { url: NOWHERE } } }],
  solana: () => [H.WalletManagerSolana, { rpcUrl: NOWHERE, commitment: "confirmed" }], ton: () => [H.WalletManagerTon, { tonClient: { url: NOWHERE + "/jsonRPC" } }] };
const fail = (code) => Object.assign(new Error(code), { code });
const EVM = /^0x[0-9a-fA-F]{40}$/, NAT = /^(0|[1-9]\d{0,77})$/;
const wordsOf = (secret) => { if (!(secret instanceof Uint8Array) || (secret.length !== 32 && secret.length !== 16)) throw fail("wallet.secret"); return H.bip39.entropyToMnemonic(H.Buffer ? H.Buffer.from(secret) : self.Buffer.from(secret)); };
const decimal = (units, decimals) => { const u = BigInt(units), d = 10n ** BigInt(decimals), part = String(u % d).padStart(decimals, "0").replace(/0+$/, ""); return `${u / d}${part ? "." + part : ""}`; };
async function withWallet(secret, chains, use) {
  const w = new H.WDK(wordsOf(secret)); try { const acct = {}; for (const c of chains) { const [M, config] = CHAINS[c](); w.registerWallet(c, M, config); acct[c] = await w.getAccount(c, 0); } return await use(acct); } finally { try { w.dispose(); } catch { /* best effort */ } }
}
// The request, checked field by field. The record signed and the sentence shown are both built from these same fields.
// What ties a transfer to its test network: on Ethereum the chain id inside the signed bytes; on Tron the recent block
// it names; on Solana the recent blockhash it names. A transfer signed here cannot be replayed on a main network.
const TEST_NETS = { tron: new Set(["Tron Nile"]), solana: new Set(["Solana Devnet"]), btc: new Set(["Bitcoin Testnet"]), ton: new Set(["TON Testnet"]) };
// The tokens this signer signs for: its own list, by network and contract. The symbol and decimals in a record and in
// the sentence come from here, never from the page. A contract not listed is refused.
const TOKENS = { "1": { "0xdac17f958d2ee523a2206206994597c13d831ec7": ["USDT", 6] }, "42161": { "0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9": ["USD\u20ae0", 6] }, "11155111": { "0xaa8e23fb1079ea71e0a56f48a2aa51851d8433d0": ["USDT", 6] }, "Tron Nile": { "TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf": ["USDT", 6] } };
const tokenOf = (where, q) => { const t = TOKENS[where]?.[q.kind === "evm" ? String(q.token).toLowerCase() : q.token]; if (!t || q.symbol !== t[0] || q.decimals !== t[1]) throw fail("wallet.token"); };
// Lending: the one pool this signer lends to on each network, and the most gas each step may use. Both are the signer's own.
const POOLS = { "11155111": "0x6ae43d3271ff6888e7fc43fd7321a503ff738951" }, GAS = { approve: 70000n, lend: 350000n, takeback: 400000n, borrow: 450000n, repay: 350000n, bridge: 600000n };
// Bridge (USDT0): the one bridge contract this signer uses on each network, the token it moves, and where it may deliver. All the signer's own.
// USDT0 exists only on main networks, so the only entry is Ethereum, and with MAIN = false it is refused before this list is read.
const BRIDGES = { "1": { adapter: "0x6c96de32cea08842dcc4058c14d3aaad7fa41dee", token: "0xdac17f958d2ee523a2206206994597c13d831ec7", approval: true, to: { 30110: ["Arbitrum One", "USDT0"] } },
  "42161": { adapter: "0x14e4a1b13bf7f943c8ff7c51fb60fa964a298d92", token: "0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9", approval: false, to: { 30101: ["Ethereum", "USDT"] } } };
const BRIDGE_MOST = 10000000000000000n;   // the bridge's own charge is never signed above 0.01 of the network's coin
const TRON_MOST = 100000000n;   // a token transfer on Tron is never signed with a fee limit above 100 TRX
const permitted = (isTest) => { if (!R || !R.permits(MAIN, isTest)) throw fail("wallet.mainnet"); };
const hexOf = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
const btcCeiling = (r) => { const size = BigInt(74 + 68 * r.utxos.length) * BigInt(r.feeRate); return (size > 1000n ? size : 1000n) + 600n; };
const HEX = (n) => new RegExp(`^[0-9a-f]{${n}}$`), TRON = /^T[1-9A-HJ-NP-Za-km-z]{33}$/, SOL = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const text = (q, keys) => { for (const k of keys) if (typeof q[k] !== "string" || !/^[A-Za-z0-9 .\u20ae-]{1,32}$/.test(q[k])) throw fail("wallet.network"); };
const nat = (q, keys) => { for (const k of keys) if (!NAT.test(String(q[k]))) throw fail("wallet.amount"); };
const CHECK = {
  evm(q) {
    if (!Number.isSafeInteger(q.chainId)) throw fail("wallet.mainnet"); permitted(TEST_CHAINS.has(q.chainId));
    if (!EVM.test(q.from) || !EVM.test(q.to) || (q.token != null && !EVM.test(q.token))) throw fail("wallet.address");
    if (q.token != null) tokenOf(String(q.chainId), q);
    const act = q.act ?? null, pool = POOLS[String(q.chainId)], approve = (act === "lend" || act === "repay") && q.approve === true;
    const bridge = act === "bridge" ? BRIDGES[String(q.chainId)] : null, dest = bridge?.to[q.dstEid];
    if (act === "bridge") {   // only the listed bridge, the listed token, a listed place, and this wallet's own address there
      if (q.token == null || !bridge || !dest || !same(q.adapter, bridge.adapter) || !same(q.token, bridge.token) || !same(q.to, q.from) || ![0, 1, 2].includes(q.allow) || (!bridge.approval && q.allow !== 0)) throw fail("wallet.token");
      nat(q, ["least", "bridgeFee"]); if (!R.arrives(BigInt(q.units), BigInt(q.least), BigInt(q.units) / 200n)) throw fail("wallet.bridge"); if (!R.within(BigInt(q.bridgeFee), BRIDGE_MOST)) throw fail("wallet.bridgefee");
      q = { ...q, gasLimit: String(GAS.bridge + BigInt(q.allow) * GAS.approve) };
    } else if (act != null) { if (!["lend", "takeback", "borrow", "repay"].includes(act)) throw fail("wallet.network"); if (q.token == null || !pool || String(q.pool).toLowerCase() !== pool || !same(q.to, q.from)) throw fail("wallet.token"); q = { ...q, gasLimit: String(GAS[act] + (approve ? GAS.approve : 0n)) }; }
    nat(q, ["units", "gasLimit", "maxFeePerGas", "maxPriorityFeePerGas"]);
    if (!Number.isSafeInteger(q.nonce) || q.nonce < 0) throw fail("wallet.amount");
    if (BigInt(q.maxPriorityFeePerGas) > BigInt(q.maxFeePerGas)) throw fail("wallet.fee");
    const record = { profile: "hologram/wallet-request/2", kind: "evm", chainId: q.chainId, networkName: q.networkName, from: q.from, to: q.to, token: q.token != null ? String(q.token).toLowerCase() : null, units: String(q.units), decimals: q.decimals, symbol: q.symbol,
      feeSymbol: q.feeSymbol, nonce: q.nonce, gasLimit: String(q.gasLimit), maxFeePerGas: String(q.maxFeePerGas), maxPriorityFeePerGas: String(q.maxPriorityFeePerGas), ...(act === "bridge" ? { act, adapter: bridge.adapter, dstEid: q.dstEid, least: String(q.least), bridgeFee: String(q.bridgeFee), allow: q.allow } : act != null ? { act, pool, approve } : {}) };
    const most = BigInt(record.gasLimit) * BigInt(record.maxFeePerGas) + (act === "bridge" ? BigInt(record.bridgeFee) : 0n), amount = `${decimal(record.units, record.decimals)} ${record.symbol}`, where = `on ${record.networkName}${TEST_CHAINS.has(record.chainId) ? " (test network)" : ""}`;
    const say = act === "lend" ? (fee) => `Lend ${amount} to Aave ${where}. Aave may take exactly this amount from this wallet, and holds it until you take it back. Fee: ${fee}.`
      : act === "bridge" ? (fee) => `Move ${amount} from ${record.networkName} to ${dest[0]}, to this wallet's own address there. At least ${decimal(record.least, record.decimals)} ${dest[1]} arrives. The bridge may take exactly this amount from this wallet. Fees: ${fee} in all, of which ${decimal(record.bridgeFee, 18)} ${record.feeSymbol} is the bridge's.`
      : act === "borrow" ? (fee) => `Borrow ${amount} from Aave ${where}. You owe it back with interest. If the loan grows too large against what you lent, Aave sells some of what you lent to cover it. Fee: ${fee}.`
      : act === "repay" ? (fee) => `Repay ${amount} of your Aave loan ${where}. Aave may take exactly this amount from this wallet. Fee: ${fee}.`
      : act === "takeback" ? (fee) => `Take back ${amount} from Aave to this wallet ${where}. Fee: ${fee}.` : null;
    return { record, most, fee: `at most ${decimal(most, 18)} ${record.feeSymbol}`, test: TEST_CHAINS.has(record.chainId), say };
  },
  tron(q) {
    permitted(TEST_NETS.tron.has(q.networkName));
    if (!TRON.test(q.from) || !TRON.test(q.to) || !H.TronWeb.isAddress(q.from) || !H.TronWeb.isAddress(q.to)) throw fail("wallet.address");
    const token = q.token ?? null;
    if (token != null) { if (!TRON.test(token) || !H.TronWeb.isAddress(token)) throw fail("wallet.address"); tokenOf(q.networkName, q); nat(q, ["feeLimit"]); if (BigInt(q.feeLimit) === 0n || !R.within(BigInt(q.feeLimit), TRON_MOST)) throw fail("wallet.fee"); }
    nat(q, ["units"]); const k = q.block ?? {};
    if (!HEX(4).test(k.ref_block_bytes) || !HEX(16).test(k.ref_block_hash) || !Number.isSafeInteger(k.timestamp) || !Number.isSafeInteger(k.expiration) || k.expiration <= k.timestamp || k.expiration - k.timestamp > 120000) throw fail("wallet.changed");
    const record = { profile: "hologram/wallet-request/2", kind: "tron", networkName: q.networkName, from: q.from, to: q.to, token, units: String(q.units), decimals: q.decimals, symbol: q.symbol, feeSymbol: q.feeSymbol,
      ...(token != null ? { feeLimit: String(q.feeLimit) } : {}), block: { ref_block_bytes: k.ref_block_bytes, ref_block_hash: k.ref_block_hash, expiration: k.expiration, timestamp: k.timestamp } };
    if (token != null) return { record, most: BigInt(record.feeLimit), fee: `at most ${decimal(record.feeLimit, 6)} ${record.feeSymbol}`, test: TEST_NETS.tron.has(record.networkName) };
    return { record, most: 1100000n, fee: `set by the network, up to about 1.1 ${record.feeSymbol}`, test: TEST_NETS.tron.has(record.networkName) };
  },
  solana(q) {
    permitted(TEST_NETS.solana.has(q.networkName));
    if (!SOL.test(q.from) || !SOL.test(q.to) || !SOL.test(q.blockhash)) throw fail("wallet.address");
    try { H.sol.address(q.from); H.sol.address(q.to); } catch { throw fail("wallet.address"); }
    if (q.token != null) throw fail("wallet.network");   // tokens on Solana: not yet
    nat(q, ["units", "lastValidBlockHeight"]);
    const record = { profile: "hologram/wallet-request/2", kind: "solana", networkName: q.networkName, from: q.from, to: q.to, token: null, units: String(q.units), decimals: q.decimals, symbol: q.symbol, feeSymbol: q.feeSymbol,
      blockhash: q.blockhash, lastValidBlockHeight: String(q.lastValidBlockHeight) };
    return { record, most: 5000n, fee: `${decimal(5000n, 9)} ${record.feeSymbol}`, test: TEST_NETS.solana.has(record.networkName) };
  },
  btc(q) {
    permitted(TEST_NETS.btc.has(q.networkName)); const net = H.btc.networks.testnet;   // a test-network address has its own form; a main-network one fails here
    try { H.btc.address.toOutputScript(q.from, net); H.btc.address.toOutputScript(q.to, net); } catch { throw fail("wallet.address"); }
    if (q.token != null) throw fail("wallet.network");
    if (!Number.isSafeInteger(q.feeRate) || q.feeRate < 1 || q.feeRate > 500) throw fail("wallet.fee");
    if (!Array.isArray(q.utxos) || q.utxos.length < 1 || q.utxos.length > 20) throw fail("wallet.fee");
    const utxos = q.utxos.map((u) => { if (!HEX(64).test(u?.tx_hash) || !Number.isSafeInteger(u.tx_pos) || u.tx_pos < 0 || !NAT.test(String(u.value))) throw fail("wallet.changed"); return { tx_hash: u.tx_hash, tx_pos: u.tx_pos, value: String(u.value) }; });
    if (BigInt(q.units) < 600n) throw fail("wallet.amount");   // below this the network drops it as dust
    const record = { profile: "hologram/wallet-request/2", kind: "btc", networkName: q.networkName, from: q.from, to: q.to, token: null, units: String(q.units), decimals: q.decimals, symbol: q.symbol, feeSymbol: q.feeSymbol, feeRate: q.feeRate, utxos };
    const most = btcCeiling(record);
    return { record, most, fee: `at most ${decimal(most, 8)} ${record.feeSymbol}`, test: true };
  },
  ton(q) {
    permitted(TEST_NETS.ton.has(q.networkName));
    try { H.ton.Address.parseFriendly(q.from); H.ton.Address.parseFriendly(q.to); } catch { throw fail("wallet.address"); }
    if (q.token != null) throw fail("wallet.network");
    if (!Number.isSafeInteger(q.seqno) || q.seqno < 0) throw fail("wallet.changed");
    const record = { profile: "hologram/wallet-request/2", kind: "ton", networkName: q.networkName, from: q.from, to: q.to, token: null, units: String(q.units), decimals: q.decimals, symbol: q.symbol, feeSymbol: q.feeSymbol, seqno: q.seqno };
    return { record, most: 20000000n, fee: `set by the network, usually under 0.02 ${record.feeSymbol}`, test: true };
  },
};
function checked(q) {
  if (!q || !Object.hasOwn(CHECK, q.kind)) throw fail("wallet.network");
  text(q, ["symbol", "feeSymbol", "networkName"]); nat(q, ["units"]);
  if (BigInt(q.units) === 0n) throw fail("wallet.amount");
  if (!Number.isSafeInteger(q.decimals) || q.decimals < 0 || q.decimals > 36) throw fail("wallet.amount");
  const { record, most, fee, test, say } = CHECK[q.kind](q);
  const words = say ? say(fee) : `Send ${decimal(record.units, record.decimals)} ${record.symbol} to ${record.to} on ${record.networkName}${test ? " (test network)" : ""}. Fee: ${fee}.`;
  return { record, words, most };
}
const pad = (hex) => hex.replace(/^0x/, "").toLowerCase().padStart(64, "0");
const same = (x, y) => String(x).toLowerCase() === String(y).toLowerCase();
const SIGN = {
  async evm(r, a) {
    if (!same(await a.getAddress(), r.from)) throw fail("wallet.account");
    if (r.act) {   // lending: fixed calls to the listed token and the listed pool, for this amount, to and from this wallet only
      const fees = { maxFeePerGas: BigInt(r.maxFeePerGas), maxPriorityFeePerGas: BigInt(r.maxPriorityFeePerGas), chainId: r.chainId, type: 2, value: 0n }, amount = pad(BigInt(r.units).toString(16)), raws = []; let nonce = r.nonce;
      if (r.act === "bridge") {   // fixed calls: let the listed bridge take this amount of the listed token, then ask it to deliver to this same address
        const allow = async (v) => raws.push(await a.signTransaction({ ...fees, to: r.token, data: "0x095ea7b3" + pad(r.adapter) + v, nonce: nonce++, gasLimit: GAS.approve }));
        if (r.allow === 2) await allow(pad("0")); if (r.allow >= 1) await allow(amount);
        const crossing = pad(r.dstEid.toString(16)) + pad(r.from) + amount + pad(BigInt(r.least).toString(16)) + pad("e0") + pad("100") + pad("120") + pad("0") + pad("0") + pad("0");
        raws.push(await a.signTransaction({ ...fees, value: BigInt(r.bridgeFee), to: r.adapter, data: "0xc7c7f5b3" + pad("80") + pad(BigInt(r.bridgeFee).toString(16)) + pad("0") + pad(r.from) + crossing, nonce, gasLimit: GAS.bridge }));
      } else if (r.act === "borrow") {   // the listed pool lends the listed token to this wallet, at the variable rate (2), and owes nothing to anyone else
        raws.push(await a.signTransaction({ ...fees, to: r.pool, data: "0xa415bcad" + pad(r.token) + amount + pad("2") + pad("0") + pad(r.from), nonce, gasLimit: GAS.borrow }));
      } else if (r.act === "repay") {
        if (r.approve) raws.push(await a.signTransaction({ ...fees, to: r.token, data: "0x095ea7b3" + pad(r.pool) + amount, nonce: nonce++, gasLimit: GAS.approve }));
        raws.push(await a.signTransaction({ ...fees, to: r.pool, data: "0x573ade81" + pad(r.token) + amount + pad("2") + pad(r.from), nonce, gasLimit: GAS.repay }));
      } else if (r.act === "lend") {
        if (r.approve) raws.push(await a.signTransaction({ ...fees, to: r.token, data: "0x095ea7b3" + pad(r.pool) + amount, nonce: nonce++, gasLimit: GAS.approve }));
        raws.push(await a.signTransaction({ ...fees, to: r.pool, data: "0x617ba037" + pad(r.token) + amount + pad(r.from) + pad("0"), nonce, gasLimit: GAS.lend }));
      } else raws.push(await a.signTransaction({ ...fees, to: r.pool, data: "0x69328dec" + pad(r.token) + amount + pad(r.from), nonce, gasLimit: GAS.takeback }));
      return { raws };
    }
    const tx = r.token ? { to: r.token, value: 0n, data: "0xa9059cbb" + pad(r.to) + pad(BigInt(r.units).toString(16)) } : { to: r.to, value: BigInt(r.units) };
    return { raw: await a.signTransaction({ ...tx, nonce: r.nonce, gasLimit: BigInt(r.gasLimit), maxFeePerGas: BigInt(r.maxFeePerGas), maxPriorityFeePerGas: BigInt(r.maxPriorityFeePerGas), chainId: r.chainId, type: 2 }) };
  },
  async tron(r, a) {
    if ((await a.getAddress()) !== r.from) throw fail("wallet.account");
    a._getBlockHeader = async () => ({ ...r.block });   // the recent block the page read; the signer itself asks no one
    if (r.token != null) {   // a token: one call of the listed contract's transfer, built here and read back before it leaves
      const hex = (x) => H.TronWeb.address.toHex(x), signed = await a.signTransaction({ contractAddress: r.token, functionSelector: "transfer(address,uint256)", parameters: [{ type: "address", value: r.to }, { type: "uint256", value: r.units }], options: { feeLimit: Number(BigInt(r.feeLimit)) } });
      const c = signed?.raw_data?.contract ?? [], v = c[0]?.parameter?.value ?? {};
      if (c.length !== 1 || c[0].type !== "TriggerSmartContract" || !same(v.contract_address, hex(r.token)) || !same(v.owner_address, hex(r.from)) || (v.call_value ?? 0) !== 0 || (v.call_token_value ?? 0) !== 0
        || !same(v.data, "a9059cbb" + pad(hex(r.to).slice(2)) + pad(BigInt(r.units).toString(16))) || String(signed.raw_data.fee_limit) !== r.feeLimit) throw fail("wallet.changed");
      return { raw: JSON.stringify(signed) };
    }
    const signed = await a.signTransaction({ to: r.to, value: Number(BigInt(r.units)) });
    // read back what was built, before it leaves: one plain transfer, of this amount, to this address, from this wallet
    const c = signed?.raw_data?.contract ?? [], v = c[0]?.parameter?.value ?? {};
    if (c.length !== 1 || c[0].type !== "TransferContract" || String(v.amount) !== r.units || !same(v.to_address, H.TronWeb.address.toHex(r.to)) || !same(v.owner_address, H.TronWeb.address.toHex(r.from))) throw fail("wallet.changed");
    return { raw: JSON.stringify(signed) };
  },
  async solana(r, a) {
    if ((await a.getAddress()) !== r.from) throw fail("wallet.account");
    const s = H.sol, me = s.address(r.from);
    const transfer = s.getTransferSolInstruction({ source: await a._getTransactionSigner(), destination: s.address(r.to), amount: BigInt(r.units) });
    const message = s.pipe(s.createTransactionMessage({ version: 0 }), (m) => s.setTransactionMessageFeePayer(me, m),
      (m) => s.setTransactionMessageLifetimeUsingBlockhash({ blockhash: r.blockhash, lastValidBlockHeight: BigInt(r.lastValidBlockHeight) }, m), (m) => s.appendTransactionMessageInstruction(transfer, m));
    return { raw: s.getBase64EncodedWireTransaction(await a.signTransaction(message)) };
  },
  async btc(r, a) {
    if ((await a.getAddress()) !== r.from) throw fail("wallet.account");
    // the coins the page read are handed to WDK in place of its network client; the signer itself asks no one
    a._ensureConnected = async () => {}; a._client = { listUnspent: async () => r.utxos.map((u) => ({ tx_hash: u.tx_hash, tx_pos: u.tx_pos, value: Number(u.value) })), estimateFee: refuse, getTransaction: refuse, close: () => {} };
    let hex; try { hex = await a.signTransaction({ to: r.to, value: BigInt(r.units), feeRate: r.feeRate }); } catch (error) { throw fail("wallet.fee"); }
    // read back what was built, before it leaves: this amount to this address, change only to this wallet, and a fee within what was shown
    const net = H.btc.networks.testnet, tx = H.btc.Transaction.fromHex(hex), script = (x) => hexOf(H.btc.address.toOutputScript(x, net));
    if (tx.outs.length < 1 || tx.outs.length > 2 || hexOf(tx.outs[0].script) !== script(r.to) || BigInt(tx.outs[0].value) !== BigInt(r.units)) throw fail("wallet.changed");
    if (tx.outs.length === 2 && hexOf(tx.outs[1].script) !== script(r.from)) throw fail("wallet.changed");
    let spent = 0n; for (const i of tx.ins) { const id = hexOf(Uint8Array.from(i.hash).reverse()), u = r.utxos.find((x) => x.tx_hash === id && x.tx_pos === i.index); if (!u) throw fail("wallet.changed"); spent += BigInt(u.value); }
    const fee = spent - tx.outs.reduce((n, o) => n + BigInt(o.value), 0n);
    if (fee < 0n || !R.within(fee, btcCeiling(r))) throw fail("wallet.fee");
    return { raw: hex };
  },
  async ton(r, a) {
    if ((await a.getAddress()) !== r.from) throw fail("wallet.account");
    const message = await a._getTransactionMessage({ to: r.to, value: BigInt(r.units) });
    const transfer = a._wallet.createTransfer({ secretKey: a._keyPair.secretKey, sendMode: 3, messages: [message], seqno: r.seqno });   // 3: pay the fee on top; a failed send does not repeat
    const outer = H.ton.external({ to: a._wallet.address, init: r.seqno === 0 ? a._wallet.init : undefined, body: transfer });   // a wallet never used before is opened by its first transfer
    return { raw: H.ton.beginCell().store(H.ton.storeMessage(outer)).endCell().toBoc().toString("base64") };
  },
};
const CHAIN_OF = { evm: "ethereum", tron: "tron", solana: "solana", btc: "bitcoin", ton: "ton" };
const OPS = {
  async addresses({ secret }) { return withWallet(secret, Object.keys(CHAINS), async (acct) => { const out = {}; for (const c of Object.keys(acct)) out[c] = await acct[c].getAddress(); return out; }); },
  async quote({ request }) { const { record, words, most } = checked(request); return { record: JSON.stringify(record), words, most: String(most) }; },
  async sign({ secret, record }) {
    const { record: r } = checked(JSON.parse(record)); if (JSON.stringify(r) !== record) throw fail("wallet.changed");   // only a record this signer itself wrote
    const chain = CHAIN_OF[r.kind]; return withWallet(secret, [chain], (acct) => SIGN[r.kind](r, acct[chain]));
  },
  async words({ secret }) { return { words: wordsOf(secret) }; },
  // A message in the person's own words, signed the way Ethereum signs messages: with a fixed opening the network never
  // accepts as a transfer. The signer checks its own signature before it answers.
  async message({ secret, message }) {
    if (typeof message !== "string" || message.length < 1 || message.length > 1000) throw fail("wallet.message");
    return withWallet(secret, ["ethereum"], async (acct) => { const a = acct.ethereum, signature = await a.sign(message); if (!/^0x[0-9a-f]{130}$/i.test(signature) || !(await a.verify(message, signature))) throw fail("wallet.message"); return { signature, address: await a.getAddress() }; });
  },
  // Recovery words typed by the person, turned back into the wallet's secret. Wrong words, a wrong order or a misspelling fail the words' own check.
  async entropy({ words }) {
    const list = String(words ?? "").toLowerCase().trim().split(/\s+/); if ((list.length !== 24 && list.length !== 12) || !H.bip39.validateMnemonic(list.join(" "))) throw fail("wallet.words");
    return { secret: Uint8Array.from(H.bip39.mnemonicToEntropy(list.join(" ")).match(/../g).map((b) => parseInt(b, 16))) };
  },
};
self.onmessage = async (e) => {
  const m = e.data ?? {}; let out;
  try { await ready; if (!R) throw fail("signer.norules"); if (!Object.hasOwn(OPS, m.op)) throw fail("signer.unknown"); out = { ok: await OPS[m.op](m) }; } catch (error) { out = { why: error?.code ?? "signer.failed", detail: String(error?.message ?? error).slice(0, 160) }; }
  finally { if (m.secret instanceof Uint8Array) m.secret.fill(0); }
  self.postMessage(out);
};
