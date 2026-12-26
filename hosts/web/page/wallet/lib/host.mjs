// host.mjs: the tab's side of the wallet's requests: read balances, get a quote, and, on the person's touch, sign and
// send. It holds no secret. The vault releases the secret for one use; the signer uses it; this file carries public
// facts between them and the networks. Its parts are handed in, so it can be run with stand-ins and no network.
// Every network is asked which network it is (its chain id or its first block) before a balance is believed, before
// a quote, before the touch and before sending. An answer that does not match networks.json stops everything.
const fail = (code, message = code) => Object.assign(new Error(message), { code });

// A token is a contract on a network. Its balance is the contract's answer; before that answer is believed the
// contract is asked its own symbol and decimals, and the wallet's rules (the model's `trusts`) must accept them.
const word = (hex) => hex.replace(/^0x/, "").toLowerCase().padStart(64, "0");
const abiText = (hex) => { const h = hex.replace(/^0x/, ""); if (h.length < 128) return ""; const n = Number(BigInt("0x" + h.slice(64, 128))); if (n > 64) return ""; let s = ""; for (let i = 0; i < n; i++) s += String.fromCharCode(parseInt(h.slice(128 + i * 2, 130 + i * 2), 16)); return s; };
const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const tronHex = (address) => { let n = 0n; for (const c of address) { const i = B58.indexOf(c); if (i < 0) throw fail("wallet.address"); n = n * 58n + BigInt(i); } return n.toString(16).padStart(50, "0").slice(2, 42); };   // 25 bytes: one of kind, twenty of address, four of check

// A Tron address as the index writes it (41 and twenty bytes, in hex), turned into the form people use.
async function tronText(hex) {
  if (!/^41[0-9a-f]{40}$/i.test(hex ?? "")) return "Unknown"; const b = Uint8Array.from(hex.match(/../g).map((h) => parseInt(h, 16)));
  const once = new Uint8Array(await crypto.subtle.digest("SHA-256", b)), twice = new Uint8Array(await crypto.subtle.digest("SHA-256", once));
  let n = 0n; for (const x of [...b, ...twice.slice(0, 4)]) n = n * 256n + BigInt(x); let s = ""; while (n > 0n) { s = B58[Number(n % 58n)] + s; n /= 58n; } return s;
}
const MOVED = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";   // a token contract's own note that it moved: from, to, amount

export function makeHost({ networks, vault, signer, kappa, rules, fetch: fetchOf = globalThis.fetch.bind(globalThis) }) {
  const nets = networks.networks; let id = 0;
  async function ask(url, body) {
    const how = body === undefined ? { credentials: "omit", referrerPolicy: "no-referrer" } : { method: "POST", headers: { "content-type": "application/json" }, credentials: "omit", referrerPolicy: "no-referrer", body: JSON.stringify(body) };
    for (let tries = 0; ; tries++) {   // a public test network may say "too many, wait": wait a moment and ask again, twice at most
      let answer; try { answer = await fetchOf(url, how); } catch { throw fail("network.down"); }
      if (answer.status === 429 && tries < 2) { await new Promise((r) => setTimeout(r, 1200 * (tries + 1))); continue; }
      if (!answer.ok) throw fail(answer.status === 429 ? "network.busy" : "network.down"); return answer;
    }
  }
  const json = async (url, body) => (await ask(url, body)).json();
  const sayText = async (url, text) => { let answer; try { answer = await fetchOf(url, { method: "POST", headers: { "content-type": "text/plain" }, credentials: "omit", referrerPolicy: "no-referrer", body: text }); } catch { throw fail("network.down"); } const said = (await answer.text()).trim(); if (!answer.ok) throw fail("network.refused", said.slice(0, 160)); return said; };
  async function rpc(net, method, params = []) { const j = await json(net.rpc, { jsonrpc: "2.0", id: ++id, method, params }); if (j.error) throw fail("network.refused", String(j.error.message ?? "").slice(0, 160)); return j.result; }
  const need = (ok) => { if (!ok) throw fail("network.other"); };
  const evmCall = (net, to, data) => rpc(net, "eth_call", [{ to, data }, "latest"]);
  async function tronCall(net, token, selector, parameter, owner) { const j = await json(net.api + "/wallet/triggerconstantcontract", { owner_address: owner, contract_address: token, function_selector: selector, parameter, visible: true }); if (!j.result?.result || !Array.isArray(j.constant_result)) throw fail("network.refused"); return j; }
  // Lending: the pool itself is asked which receipt token it gives for this asset; an answer that is not the listed one stops everything.
  async function pooled(net, asset) { const e = net.earn; if (!e || e.asset !== asset.id || !asset.token) throw fail("wallet.network"); const got = (await evmCall(net, e.pool, "0x35ea6a75" + word(asset.token))).replace(/^0x/, ""); need(got.slice(64 * 8, 64 * 9) === word(e.receipt) && (!e.debt || got.slice(64 * 10, 64 * 11) === word(e.debt))); return e; }
  // Bridge (USDT0): the bridge contract itself is asked which token it moves and who its partner on the other network is; an answer that is not the listed one stops everything.
  async function bridged(net, asset) {
    const b = net.bridge; if (!b || b.asset !== asset.id || !asset.token || !/^0x[0-9a-fA-F]{40}$/.test(b.to?.peer ?? "") || BigInt(b.to.peer) === 0n) throw fail("wallet.network");
    const [token, peer] = await Promise.all([evmCall(net, b.adapter, "0xfc0c546a"), evmCall(net, b.adapter, "0xbb0b6a53" + word(Number(b.to.eid).toString(16)))]);
    need(token.replace(/^0x/, "") === word(asset.token) && peer.replace(/^0x/, "") === word(b.to.peer)); return b;
  }
  // What the bridge is asked to do: this amount, to this same address on the other network, nothing else attached.
  const crossing = (eid, to, units, least) => word(Number(eid).toString(16)) + word(to) + word(BigInt(units).toString(16)) + word(BigInt(least).toString(16)) + word("e0") + word("100") + word("120") + word("0") + word("0") + word("0");
  const trusted = (asset, symbol, decimals) => need(rules.trusts(symbol === asset.symbol, decimals === BigInt(asset.decimals)));

  // One entry for each kind of network: is it the network named, what is held, what a transfer needs, and how it is handed over.
  const KIND = {
    evm: {
      same: async (net) => need(Number(BigInt(await rpc(net, "eth_chainId"))) === net.chainId),
      balance: async (net, a, token) => (token ? BigInt(await evmCall(net, token, "0x70a08231" + word(a))) : BigInt(await rpc(net, "eth_getBalance", [a, "latest"]))),
      token: async (net, asset) => trusted(asset, abiText(await evmCall(net, asset.token, "0x95d89b41")), BigInt(await evmCall(net, asset.token, "0x313ce567"))),
      async fields(net, { asset, from, to, units, balance, act }) {
        const token = asset.token ?? null;
        if (act === "bridge") {   // the bridge says what will arrive and what it charges; the signer builds the calls and sets their gas
          const b = await bridged(net, asset), [nonce, block, tip, allowed, offer] = await Promise.all([rpc(net, "eth_getTransactionCount", [from, "pending"]), rpc(net, "eth_getBlockByNumber", ["latest", false]), rpc(net, "eth_maxPriorityFeePerGas").catch(() => "0x3b9aca00"),
            evmCall(net, token, "0xdd62ed3e" + word(from) + word(b.adapter)), evmCall(net, b.adapter, "0x0d35b415" + word("20") + crossing(b.to.eid, from, units, 0))]);
          const got = offer.replace(/^0x/, ""); if (got.length < 64 * 5) throw fail("network.refused");
          const least = BigInt("0x" + got.slice(64 * 4, 64 * 5)), fee = (await evmCall(net, b.adapter, "0x3b6f743b" + word("40") + word("0") + crossing(b.to.eid, from, units, least))).replace(/^0x/, ""); if (fee.length < 64) throw fail("network.refused");
          const priority = BigInt(tip), had = BigInt(allowed), allow = b.approval === false || had >= BigInt(units) ? 0 : had === 0n ? 1 : 2;   // a bridge that moves its own token needs no permission   // USDT wants an old permission cleared before a new one is set
          return { chainId: net.chainId, token, act, adapter: b.adapter, dstEid: Number(b.to.eid), least: String(least), bridgeFee: String(BigInt("0x" + fee.slice(0, 64))), allow, nonce: Number(BigInt(nonce)), maxFeePerGas: String(BigInt(block.baseFeePerGas ?? "0x0") * 2n + priority), maxPriorityFeePerGas: String(priority) };
        }
        if (act) {   // lend or take back: the signer builds the calls and sets their gas; the page reads only what the network knows
          const e = await pooled(net, asset), [nonce, block, tip] = await Promise.all([rpc(net, "eth_getTransactionCount", [from, "pending"]), rpc(net, "eth_getBlockByNumber", ["latest", false]), rpc(net, "eth_maxPriorityFeePerGas").catch(() => "0x3b9aca00")]);
          const priority = BigInt(tip), approve = (act === "lend" || act === "repay") && BigInt(await evmCall(net, token, "0xdd62ed3e" + word(from) + word(e.pool))) < BigInt(units);
          if (act === "borrow") await rpc(net, "eth_estimateGas", [{ from, to: e.pool, data: "0xa415bcad" + word(token) + word(BigInt(units).toString(16)) + word("2") + word("0") + word(from) }]).catch(() => { throw fail("wallet.borrow"); });   // the pool itself says whether it would lend this much
          return { chainId: net.chainId, token, act, pool: e.pool, approve, nonce: Number(BigInt(nonce)), maxFeePerGas: String(BigInt(block.baseFeePerGas ?? "0x0") * 2n + priority), maxPriorityFeePerGas: String(priority) };
        }
        const [nonce, block, tip] = await Promise.all([rpc(net, "eth_getTransactionCount", [from, "pending"]), rpc(net, "eth_getBlockByNumber", ["latest", false]), rpc(net, "eth_maxPriorityFeePerGas").catch(() => "0x3b9aca00")]);
        const priority = BigInt(tip), maxFee = BigInt(block.baseFeePerGas ?? "0x0") * 2n + priority;
        const gasLimit = token ? (BigInt(await rpc(net, "eth_estimateGas", [{ from, to: token, data: "0xa9059cbb" + to.slice(2).toLowerCase().padStart(64, "0") + BigInt(units).toString(16).padStart(64, "0") }])) * 12n) / 10n : 21000n;
        if (balance < gasLimit * maxFee + (token ? 0n : BigInt(units))) throw fail("wallet.fee");
        return { chainId: net.chainId, token, nonce: Number(BigInt(nonce)), gasLimit: String(gasLimit), maxFeePerGas: String(maxFee), maxPriorityFeePerGas: String(priority) };
      },
      hand: (net, raw) => rpc(net, "eth_sendRawTransaction", [raw]),
    },
    tron: {
      same: async (net) => need((await json(net.api + "/wallet/getblockbynum", { num: 0 })).blockID === net.genesis),
      balance: async (net, a, token) => (token ? BigInt("0x" + (await tronCall(net, token, "balanceOf(address)", word(tronHex(a)), a)).constant_result[0]) : BigInt((await json(net.api + "/wallet/getaccount", { address: a, visible: true })).balance ?? 0)),
      token: async (net, asset, owner) => trusted(asset, abiText((await tronCall(net, asset.token, "symbol()", "", owner)).constant_result[0]), BigInt("0x" + (await tronCall(net, asset.token, "decimals()", "", owner)).constant_result[0])),
      async fields(net, { asset, from, to, units, balance }) {
        const token = asset.token ?? null; let feeLimit;
        if (token) {   // a token transfer burns energy: how much is the network's own estimate, priced at the network's own rate, with a fifth to spare
          const [trial, chain] = await Promise.all([tronCall(net, token, "transfer(address,uint256)", word(tronHex(to)) + word(BigInt(units).toString(16)), from), json(net.api + "/wallet/getchainparameters")]);
          const price = BigInt(chain.chainParameter?.find((p) => p.key === "getEnergyFee")?.value ?? 420), cost = (BigInt(trial.energy_used ?? 0) * price * 12n) / 10n;
          if (cost <= 0n || cost > 100000000n) throw fail("wallet.fee"); feeLimit = String(cost);
        } else if (balance < BigInt(units)) throw fail("wallet.fee");
        const now = await json(net.api + "/wallet/getnowblock", {}), number = now?.block_header?.raw_data?.number, timestamp = now?.block_header?.raw_data?.timestamp;
        if (!Number.isSafeInteger(number) || !Number.isSafeInteger(timestamp) || !/^[0-9a-f]{64}$/.test(now.blockID ?? "")) throw fail("network.refused");
        return { token, ...(token ? { feeLimit } : {}), block: { ref_block_bytes: (number & 0xffff).toString(16).padStart(4, "0"), ref_block_hash: now.blockID.slice(16, 32), expiration: timestamp + 60000, timestamp } };
      },
      async hand(net, raw) { const j = await json(net.api + "/wallet/broadcasttransaction", JSON.parse(raw)); if (!j.result) throw fail("network.refused", String(j.code ?? j.message ?? "").slice(0, 160)); return String(j.txid ?? JSON.parse(raw).txID); },
    },
    solana: {
      same: async (net) => need((await rpc(net, "getGenesisHash")) === net.genesis),
      balance: async (net, a) => BigInt((await rpc(net, "getBalance", [a, { commitment: "confirmed" }])).value),
      async fields(net, { units, balance }) {
        if (balance < BigInt(units) + 5000n) throw fail("wallet.fee");
        const { value } = await rpc(net, "getLatestBlockhash", [{ commitment: "confirmed" }]);
        return { token: null, blockhash: value.blockhash, lastValidBlockHeight: String(value.lastValidBlockHeight) };
      },
      hand: (net, raw) => rpc(net, "sendTransaction", [raw, { encoding: "base64", preflightCommitment: "confirmed" }]),
    },
    btc: {
      async fields(net, { from, units, balance }) {
        if (balance < BigInt(units)) throw fail("wallet.fee");
        const [coins, fees] = await Promise.all([json(net.api + "/address/" + encodeURIComponent(from) + "/utxo"), json(net.api + "/v1/fees/recommended")]);
        const utxos = coins.filter((c) => c.status?.confirmed).sort((x, y) => y.value - x.value).slice(0, 20).map((c) => ({ tx_hash: c.txid, tx_pos: c.vout, value: String(c.value) }));
        if (!utxos.length) throw fail("wallet.fee");
        return { token: null, feeRate: Math.min(500, Math.max(1, Math.ceil(Number(fees.halfHourFee) || 1))), utxos };
      },
      hand: (net, raw) => sayText(net.api + "/tx", raw),
      same: async (net) => need((await (await ask(net.api + "/block-height/0")).text()).trim() === net.genesis),
      balance: async (net, a) => { const j = await json(net.api + "/address/" + encodeURIComponent(a)), c = j.chain_stats, m = j.mempool_stats; return BigInt(c.funded_txo_sum) - BigInt(c.spent_txo_sum) + BigInt(m.funded_txo_sum) - BigInt(m.spent_txo_sum); },
    },
    ton: {
      same: async (net) => need((await json(net.api + "/getMasterchainInfo")).result?.init?.file_hash === net.genesis),
      async fields(net, { from, units, balance }) {
        if (balance < BigInt(units) + 20000000n) throw fail("wallet.fee");
        const j = await json(net.api + "/getWalletInformation?address=" + encodeURIComponent(from)); if (!j.ok) throw fail("network.refused");
        return { token: null, seqno: Number(j.result.seqno ?? 0) };
      },
      async hand(net, raw) { const j = await json(net.api + "/sendBoc", { boc: raw }); if (!j.ok) throw fail("network.refused", String(j.error ?? "").slice(0, 160)); return String(j.result?.hash ?? "sent"); },
      balance: async (net, a) => { const j = await json(net.api + "/getAddressBalance?address=" + encodeURIComponent(a)); if (!j.ok) throw fail("network.refused"); return BigInt(j.result); },
    },
  };

  /** The wallet's shelf from the networks: the same shape the sample shelf has. A balance not read is null, never 0. */
  async function shelf() {
    const w = await vault.held(); if (!w) return null;
    const rows = await Promise.all(nets.flatMap((net) => net.assets.map(async (a) => {
      const address = w.addresses[net.chain]; if (!address) return null; let units = null; const k = KIND[net.kind];
      if (net.reads && k && (!a.token || k.token)) { try { await k.same(net); if (a.token) await k.token(net, a, address); units = String(await k.balance(net, address, a.token)); } catch { units = null; } }
      const { token, ...shown } = a;   // the contract is this network's; the asset on the shelf is the same on every network
      return { a: shown, one: { network: net.name, net: net.id, kind: net.kind, sends: Boolean(net.sends && k?.hand && (!token || k.token)), units, address } };
    })));
    const assets = [];
    for (const r of rows) { if (!r) continue; const same = assets.find((x) => x.id === r.a.id); if (same) same.held.push(r.one); else assets.push({ ...r.a, held: [r.one] }); }
    return { profile: "hologram/shelf/1", sample: false, test: networks.mode === "test", currency: "USD", assets, people: [], activity: [], fees: {} };
  }

  /** What exactly would be signed, in the signer's own record and sentence, named by its address. */
  async function quote({ asset, net: netId, from, to, units, act = null }) {
    const net = nets.find((n) => n.id === netId), k = net && KIND[net.kind]; if (!net || !net.reads || !net.sends || !k?.fields) throw fail("wallet.network");
    await k.same(net);
    const native = net.assets[0], mine = net.assets.find((x) => x.id === asset.id); if (!mine || (mine.token && !k.token)) throw fail("wallet.network");
    if (mine.token) await k.token(net, mine, from);
    if (act && (net.kind !== "evm" || !(act === "bridge" ? net.bridge : net.earn))) throw fail("wallet.network");
    const balance = await k.balance(net, from), held = act === "borrow" ? BigInt(units) : act === "takeback" ? await k.balance(net, from, (await pooled(net, mine)).receipt) : mine.token ? await k.balance(net, from, mine.token) : balance;
    const fields = await k.fields(net, { asset: mine, from, to, units, balance, act });
    const q = await signer.call("quote", { request: { kind: net.kind, networkName: net.name, from, to, units: String(units), decimals: mine.decimals, symbol: mine.symbol, feeSymbol: native.symbol, ...fields } });
    if (!rules.affords(Boolean(mine.token), held, units, balance, q.most)) throw fail("wallet.fee");   // the model's rule, on what the network holds and the most the signer says it can cost
    return { record: q.record, words: q.words, most: BigInt(q.most), feeSymbol: native.symbol, feeDecimals: native.decimals, digest: kappa(new TextEncoder().encode(q.record)), net };
  }

  /** The person's touch releases the secret for this one record; the signer signs it; the network is given the bytes.
   *  Once the first bytes are on their way, no error says that nothing was sent: the network may have them. */
  async function send(quoted, digest) {
    if (!quoted?.record || digest !== quoted.digest || kappa(new TextEncoder().encode(quoted.record)) !== digest) throw fail("wallet.changed");
    const k = KIND[quoted.net.kind]; await k.same(quoted.net);
    const { raw, raws } = await vault.open(digest, (secret) => signer.call("sign", { secret, record: quoted.record }));
    await k.same(quoted.net);
    try { let last = ""; for (const one of raws ?? [raw]) last = String(await k.hand(quoted.net, one)); return last; }   // lending is two steps in order: allow, then lend
    catch (error) { throw fail("wallet.unknown", error.message); }
  }

  // What came in, as each network's own record of this address tells it. It is shown, never counted: balances come from
  // the balance readings, and nothing here decides anything about money. A network that will not tell is left out.
  const CAME = {
    async evm(net, me) {   // tokens only: a plain network address keeps no list of the coins that reached it
      const out = [], latest = BigInt(await rpc(net, "eth_blockNumber")), from = latest > 45000n ? latest - 45000n : 0n;
      for (const a of net.assets.filter((x) => x.token)) {
        const logs = await rpc(net, "eth_getLogs", [{ address: a.token, topics: [MOVED, null, "0x" + word(me)], fromBlock: "0x" + from.toString(16), toBlock: "latest" }]);
        for (const l of (Array.isArray(logs) ? logs : []).slice(-10)) { if (!/^0x[0-9a-f]{64}$/i.test(l.topics?.[1] ?? "") || !/^0x[0-9a-f]{1,64}$/i.test(l.data ?? "")) continue; out.push({ asset: a.id, units: String(BigInt(l.data)), to: "0x" + l.topics[1].slice(26), when: Date.now() - Number(latest - BigInt(l.blockNumber)) * 12000, id: String(l.transactionHash) }); }
      }
      return out;
    },
    async tron(net, me) {
      const out = [], plain = await json(net.api + "/v1/accounts/" + encodeURIComponent(me) + "/transactions?only_to=true&only_confirmed=true&limit=10");
      for (const t of Array.isArray(plain?.data) ? plain.data : []) { const c = t.raw_data?.contract?.[0], v = c?.parameter?.value; if (c?.type !== "TransferContract" || t.ret?.[0]?.contractRet !== "SUCCESS" || !Number.isSafeInteger(v?.amount) || v.amount <= 0) continue; out.push({ asset: net.assets[0].id, units: String(v.amount), to: await tronText(v.owner_address), when: Number(t.block_timestamp) || Date.now(), id: String(t.txID) }); }
      for (const a of net.assets.filter((x) => x.token)) {
        const got = await json(net.api + "/v1/accounts/" + encodeURIComponent(me) + "/transactions/trc20?only_to=true&only_confirmed=true&limit=10&contract_address=" + encodeURIComponent(a.token));
        for (const t of Array.isArray(got?.data) ? got.data : []) { if (t.to !== me || t.token_info?.address !== a.token || !/^[1-9]\d{0,77}$/.test(String(t.value))) continue; out.push({ asset: a.id, units: String(t.value), to: String(t.from), when: Number(t.block_timestamp) || Date.now(), id: String(t.transaction_id) }); }
      }
      return out;
    },
    async btc(net, me) {
      const out = [], txs = await json(net.api + "/address/" + encodeURIComponent(me) + "/txs");
      for (const t of (Array.isArray(txs) ? txs : []).slice(0, 15)) { if ((t.vin ?? []).some((v) => v.prevout?.scriptpubkey_address === me)) continue;   // one this wallet paid for is not one that came in
        const got = (t.vout ?? []).filter((o) => o.scriptpubkey_address === me).reduce((n, o) => n + BigInt(o.value), 0n); if (got > 0n) out.push({ asset: net.assets[0].id, units: String(got), to: String(t.vin?.[0]?.prevout?.scriptpubkey_address ?? "Unknown"), when: t.status?.block_time ? t.status.block_time * 1000 : Date.now(), id: String(t.txid) }); }
      return out;
    },
    async solana(net, me) {
      const out = [], sigs = await rpc(net, "getSignaturesForAddress", [me, { limit: 5 }]);
      for (const s of Array.isArray(sigs) ? sigs : []) { if (s.err) continue; const t = await rpc(net, "getTransaction", [s.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "confirmed" }]);
        const keys = (t?.transaction?.message?.accountKeys ?? []).map((k) => k.pubkey ?? k), i = keys.indexOf(me); if (i < 1 || t.meta?.err) continue;   // first place is the payer: that one went out
        const got = BigInt(t.meta.postBalances[i]) - BigInt(t.meta.preBalances[i]); if (got > 0n) out.push({ asset: net.assets[0].id, units: String(got), to: String(keys[0]), when: (t.blockTime ?? s.blockTime ?? 0) * 1000 || Date.now(), id: String(s.signature) }); }
      return out;
    },
    async ton(net, me) {
      const out = [], j = await json(net.api + "/getTransactions?address=" + encodeURIComponent(me) + "&limit=10"); if (!j.ok) return out;
      for (const t of Array.isArray(j.result) ? j.result : []) { const m = t.in_msg; if (!m?.source || !/^[1-9]\d{0,30}$/.test(String(m.value))) continue; out.push({ asset: net.assets[0].id, units: String(m.value), to: String(m.source), when: Number(t.utime) * 1000 || Date.now(), id: String(t.transaction_id?.hash ?? "") }); }
      return out;
    },
  };
  /** What reached this wallet lately, newest first: [{ way: "in", asset, units, to (who it came from), network, when, id }]. */
  async function incoming() {
    const w = await vault.held(); if (!w) return [];
    const lists = await Promise.all(nets.map(async (net) => { const me = w.addresses[net.chain], k = KIND[net.kind]; if (!me || !net.reads || !CAME[net.kind]) return [];
      try { await k.same(net); return (await CAME[net.kind](net, me)).map((x) => ({ ...x, way: "in", network: net.name })); } catch { return []; } }));
    return lists.flat().sort((x, y) => y.when - x.when).slice(0, 30);
  }
  /** A message signed with the wallet's Ethereum key, after the person's touch for exactly this message. It is not a transfer and cannot be used as one. */
  const message = (text) => vault.open(kappa(new TextEncoder().encode("hologram/wallet/message/1\n" + text)), (secret) => signer.call("message", { secret, message: text }));

  /** One touch makes the wallet: a fresh secret, sealed, and its public addresses kept. */
  async function setup(words = null) {   // with words: the same wallet the words came from, sealed on this device
    const given = words ? (await signer.call("entropy", { words })).secret : null;
    try { return await vault.make((secret) => signer.call("addresses", { secret }), given); } finally { given?.fill(0); }
  }
  /** The recovery words, after the person's touch for exactly this. They are returned to be shown once; this file keeps nothing. */
  const words = () => vault.open(kappa(new TextEncoder().encode("hologram/wallet/recovery-words/1")), (secret) => signer.call("words", { secret }));
  /** What is lent, read from the network: null when no network here offers lending. */
  async function earn() {
    const w = await vault.held(), net = nets.find((n) => n.earn && n.reads && n.kind === "evm"); if (!w || !net) return null;
    const asset = net.assets.find((a) => a.id === net.earn.asset), me = w.addresses[net.chain]; if (!asset || !me) return null;
    await KIND.evm.same(net); await KIND.evm.token(net, asset); const e = await pooled(net, asset);
    const lent = String(await KIND.evm.balance(net, me, e.receipt)), owed = e.debt ? String(await KIND.evm.balance(net, me, e.debt)) : "0";
    const facts = (await evmCall(net, e.pool, "0xbf92857c" + word(me))).replace(/^0x/, "").match(/.{64}/g) ?? [], at = (i) => BigInt("0x" + (facts[i] ?? "0"));
    // Aave counts in dollars with 8 places; a test USDT is taken as one dollar here, and the model lets only half of it be borrowed
    return { net: net.id, network: net.name, name: e.name, asset: asset.id, address: me, lent, owed, borrows: Boolean(e.debt), room: String(at(2) / 100n), debt: String(at(1)), health: String(at(5)) };
  }
  /** Where the bridge goes, checked with the bridge itself: null when no network here has one. */
  async function bridge() {
    const w = await vault.held(), net = nets.find((n) => n.bridge && n.reads && n.sends && n.kind === "evm"); if (!w || !net) return null;
    const asset = net.assets.find((a) => a.id === net.bridge.asset), me = w.addresses[net.chain]; if (!asset || !me) return null;
    await KIND.evm.same(net); await KIND.evm.token(net, asset); const b = await bridged(net, asset);
    return { net: net.id, network: net.name, name: b.name, asset: asset.id, address: me, to: String(b.to.name), arrives: String(b.to.symbol ?? "USDT0") };
  }
  return { shelf, quote, send, setup, words, earn, bridge, incoming, message };
}
