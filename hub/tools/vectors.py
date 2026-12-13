"""Write the acceptance vectors of the accounts rules (app/src/Accounts/Route.lex.tex).

Each vector is a request in the layout the model reads, and the answer an
independent reading of the rules in this file expects. The model, not this
file, decides; a vector whose expected answer differs from the model's makes
`prism-code build` fail, which is the point of having two readings.

python -I tools/vectors.py > app/src/Accounts/Vectors.part  (run in hub/)
"""
import struct, sys, hashlib

def u64(n): return struct.pack(">Q", n)
def k(label): return hashlib.blake2s(label.encode()).digest()  # 32 stand-in bytes; the rules only compare them
ZERO = bytes(32)

SELLER, PAYTO, OTHER = k("seller"), k("payto"), k("other")
NOW = 1_800_000_000

def offer(seller=SELLER, payto=PAYTO, price=10_000, until=NOW + 600):
    return seller + payto + u64(price) + u64(until)

def request(offer_kappa, service=k("service"), payer=k("payer"), amount=10_000, expires=NOW + 300):
    return offer_kappa + service + payer + u64(amount) + u64(expires)

def auth(to=PAYTO, value=10_000, nonce=None, before=NOW + 300):
    return to + u64(value) + nonce + u64(before)

def policy(per_payment=50_000, per_day=100_000, per_seller=100_000, ask_above=20_000, active=1, allowed=ZERO):
    return u64(per_payment) + u64(per_day) + u64(per_seller) + u64(ask_above) + bytes([active]) + allowed

def pay(flags=3, pol=None, spent_today=0, spent_seller=0, now=NOW, off=None, off_k=None, req=None, req_k=None, au=None):
    off = off if off is not None else offer()
    off_k = off_k if off_k is not None else k("offer")
    req = req if req is not None else request(off_k)
    req_k = req_k if req_k is not None else k("request")
    au = au if au is not None else auth(nonce=req_k)
    pol = pol if pol is not None else policy()
    return b"p" + bytes([flags]) + pol + u64(spent_today) + u64(spent_seller) + u64(now) + off + off_k + req + req_k + au

def expected(b):
    """The rules, read independently of the model."""
    if len(b) != 427 or b[0:1] != b"p": return "refuse: malformed"
    w = lambda i: struct.unpack(">Q", b[i:i+8])[0]
    pol, st = 2, 67
    off, offk, req, reqk, au = b[91:171], b[171:203], b[203:315], b[315:347], b[347:427]
    now = w(st + 16)
    if b[1] != 3: return "refuse: unsigned"
    ow = lambda s, i: struct.unpack(">Q", s[i:i+8])[0]
    fits = req[0:32] == offk and ow(req, 96) == ow(off, 64) and now <= ow(req, 104) and now <= ow(off, 72)
    if not fits: return "refuse: offer"
    afits = au[0:32] == off[32:64] and ow(au, 32) == ow(req, 96) and au[40:72] == reqk and ow(au, 72) <= ow(req, 104)
    if not afits: return "refuse: authorization"
    amount = ow(req, 96)
    allowed = b[pol+33:pol+65]
    active = b[pol+32] == 1
    seller_ok = allowed == ZERO or allowed == off[0:32]
    if not (active and seller_ok): return "refuse: policy"
    if not (amount <= w(pol) and w(st) + amount <= w(pol+8) and w(st+8) + amount <= w(pol+16)): return "refuse: policy"
    return "pay" if amount <= w(pol+24) else "ask"

cases = [
    ("pays within every limit", pay()),
    ("asks above the ask threshold", pay(off=offer(price=30_000), req=request(k("offer"), amount=30_000), au=auth(value=30_000, nonce=k("request")))),
    ("refuses over the per-payment limit", pay(off=offer(price=60_000), req=request(k("offer"), amount=60_000), au=auth(value=60_000, nonce=k("request")))),
    ("refuses over the daily limit", pay(spent_today=95_000)),
    ("refuses over the per-seller limit", pay(spent_seller=95_000)),
    ("refuses a seller the policy does not allow", pay(pol=policy(allowed=OTHER))),
    ("pays the one seller the policy allows", pay(pol=policy(allowed=SELLER))),
    ("refuses when the policy is off", pay(pol=policy(active=0))),
    ("refuses an unsigned offer", pay(flags=2)),
    ("refuses an unsigned request", pay(flags=1)),
    ("refuses a request for another offer", pay(req=request(k("another offer")))),
    ("refuses a request for another price", pay(req=request(k("offer"), amount=9_999), au=auth(value=9_999, nonce=k("request")))),
    ("refuses an expired request", pay(now=NOW + 301)),
    ("refuses an expired offer", pay(off=offer(until=NOW - 1))),
    ("refuses an authorisation to another address", pay(au=auth(to=OTHER, nonce=k("request")))),
    ("refuses an authorisation for more money", pay(au=auth(value=10_001, nonce=k("request")))),
    ("refuses a one-time number that is not the request's kappa", pay(au=auth(nonce=k("replay")))),
    ("refuses an authorisation outliving its request", pay(au=auth(nonce=k("request"), before=NOW + 301))),
    ("refuses a truncated request", pay()[:-1]),
    ("refuses another kind of request", b"x" + pay()[1:]),
]


def sponsor(verified=1, recent=0, per_minute=6, visitor_spent=0, cost=200, per_visitor=1_000, pool_spent=0, per_day=1_000_000):
    return b"s" + bytes([verified]) + b"".join(u64(x) for x in (recent, per_minute, visitor_spent, cost, per_visitor, pool_spent, per_day))

def key(cap=800, life=600, visitor_spent=200, per_visitor=1_000, max_cap=1_000, max_life=3_600):
    return b"k" + b"".join(u64(x) for x in (cap, life, visitor_spent, per_visitor, max_cap, max_life))

def expected_other(b):
    w = lambda i: struct.unpack(">Q", b[i:i+8])[0]
    if len(b) == 58 and b[0:1] == b"s":
        verified, recent, per_minute, vs, cost, pv, ps, pd = b[1], w(2), w(10), w(18), w(26), w(34), w(42), w(50)
        if verified != 1: return "sponsor: refuse unverified"
        if not recent < per_minute: return "sponsor: refuse rate"
        if vs + cost > pv: return "sponsor: refuse allowance"
        if ps + cost > pd: return "sponsor: refuse pool"
        return "sponsor: grant"
    if len(b) == 49 and b[0:1] == b"k":
        cap, life, vs, pv, mc, ml = (w(1 + 8 * i) for i in range(6))
        return "key: issue" if 0 < cap and vs + cap <= pv and cap <= mc and 0 < life <= ml else "key: refuse"
    return None

def card(known=1, paid=1, used=0, session_request=None, request=None, currency=b"usd", cents=50, price=500_000):
    request = request or k("request")
    session_request = session_request or request
    return b"c" + bytes([known, paid, used]) + session_request + request + currency + u64(cents) + u64(price)

def checkout(enabled=1, cents=50, price=500_000):
    return b"o" + bytes([enabled]) + u64(cents) + u64(price)

def call(named=None, called=None):
    named = named or k("call")
    return b"v" + named + (called or named)

def voucher(known=1, signed=1, cumulative=20_000, previous=10_000, deposit=250_000, unit=10_000):
    return b"u" + bytes([known, signed]) + b"".join(u64(x) for x in (cumulative, previous, deposit, unit))

def funding(rail, used, amount, fee):
    return b"f" + bytes([rail]) + b"".join(u64(v) for v in (used, amount, fee))

def close(known=1, signed=1, last=30_000, deposit=100_000, refund=70_000):
    return b"x" + bytes([known, signed]) + b"".join(u64(v) for v in (last, deposit, refund))

def walletq(hasCap=0, mustAsk=0, price=10_000, cap=0, balance=1_000_000, cost=10_000, spent=0, held=0, perDay=5_000_000):
    return b"w" + bytes([hasCap, mustAsk]) + b"".join(u64(v) for v in (price, cap, balance, cost, spent, held, perDay))

def meter(units, rate, price, most):
    return b"m" + u64(units) + u64(rate) + u64(price) + u64(most)

def signq(parent, action, yes, granted=0):
    return b"g" + bytes([parent, action, yes, granted])

def keepsq(counted, paid, used, length):
    return b"h" + bytes([counted]) + u64(paid) + u64(used) + u64(length)

def store_refusal(held, need, asking, unmet):
    return b"r" + u64(held) + u64(need) + u64(asking) + u64(unmet)

def idle(now, used):
    return b"i" + u64(now) + u64(used)

def billing(completed, price):
    return b"z" + bytes([completed]) + u64(price)

def expected_card(b):
    w = lambda i: struct.unpack(">Q", b[i:i+8])[0]
    if len(b) == 87 and b[0:1] == b"c":
        known, paid, used, same, usd, cents, price = b[1], b[2], b[3], b[4:36] == b[36:68], b[68:71] == b"usd", w(71), w(79)
        if known != 1: return "card: session unknown"
        if paid != 1: return "card: not paid"
        if not same: return "card: paid for another request"
        if not (usd and cents * 10_000 == price): return "card: amount does not match the offer"
        if used != 0: return "card: session already used"
        return "card: deliver"
    if len(b) == 18 and b[0:1] == b"o":
        enabled, cents, price = b[1], w(2), w(10)
        if enabled != 1: return "card: seller does not accept cards"
        if cents * 10_000 != price: return "card: amount not whole cents"
        if cents < 50: return "card: below minimum"
        return "card: open"
    if len(b) == 35 and b[0:1] == b"u":
        known, signed, cu, pr, de, un = b[1], b[2], w(3), w(11), w(19), w(27)
        if known == 1 and signed == 1 and un > 0 and pr + un == cu and cu <= de: return "voucher: accept"
        if known != 1: return "voucher: session unknown"
        if signed != 1: return "voucher: unsigned"
        if un == 0: return "voucher: no price"
        if cu <= pr: return "voucher: not above the last"
        if cu < pr + un: return "voucher: short of the price"
        if pr + un < cu: return "voucher: more than the price"
        return "voucher: past the deposit"
    if len(b) == 26 and b[0:1] == b"f":
        rail, used, amount, fee = b[1], w(2), w(10), w(18)
        up = lambda n: -(-n // 1000)
        if rail == 1: ok = fee == (800_000 if amount * 55 <= 800_000_000 else up(amount * 55))
        elif rail == 2: ok = fee == up(amount * 50)
        elif rail == 3:
            A = 25_000_000_000
            ok = fee == (0 if used + amount <= A else up(amount * 50) if used >= A else up((used + amount - A) * 50))
        else: return "fee: unknown rail"
        return "fee: exact" if ok else "fee: not the platform fee"
    if len(b) == 27 and b[0:1] == b"x":
        known, signed, last, dep, ref = b[1], b[2], w(3), w(11), w(19)
        if known == 1 and signed == 1 and last <= dep and ref + last == dep: return "close: refund"
        if known != 1: return "close: session unknown"
        if signed != 1: return "close: unsigned"
        if dep < last: return "close: spent past the deposit"
        return "close: refund is not the unspent rest"
    if len(b) == 59 and b[0:1] == b"w":
        hc, ma = b[1], b[2]; pr, cap, bal, cost, sp, held, pd = (w(3 + 8 * i) for i in range(7))
        if (hc != 1 or pr <= cap) and cost <= bal and sp + held + cost <= pd: return "wallet: ask the person" if ma == 1 else "wallet: pay"
        if hc == 1 and cap < pr: return "wallet: price above the asker's cap"
        if bal < cost: return "wallet: add funds first"
        return "wallet: past the daily limit"
    if len(b) == 33 and b[0:1] == b"m":
        u, r, p, m = w(1), w(9), w(17), w(25)
        if 0 < u <= m and p == u * r: return "meter: priced"
        return "meter: nothing to price" if u == 0 else ("meter: past the largest size" if m < u else "meter: not the rate")
    if len(b) == 5 and b[0:1] == b"g":
        parent, action, yes, granted = b[1], b[2], b[3], b[4]
        listed = 0 < action <= 6
        if parent == 1 and listed and (yes == 1 or (5 <= action <= 6 and granted == 1)): return "sign: do"
        if parent == 1 and listed: return "sign: ask the person"
        return "sign: not an action this key signs" if parent == 1 else "sign: not a holohub page"
    if len(b) == 26 and b[0:1] == b"h":
        counted, paid, used, length = b[1], w(2), w(10), w(18)
        return "store: keep" if counted == 1 or (1 <= paid and used + length <= paid) else "store: past what was paid"
    if len(b) == 33 and b[0:1] == b"r":
        held, need, asking, unmet = w(1), w(9), w(17), w(25)
        if 1 <= need <= held: return "store: sign"
        if 1 <= asking: return "store: a store asks to be paid"
        if 1 <= unmet and need <= held + unmet: return "store: your terms stop it"
        return "store: too few stores hold it"
    if len(b) == 17 and b[0:1] == b"i":
        return "session: close" if w(9) + 1800 <= w(1) else "session: keep"
    if len(b) == 10 and b[0:1] == b"z":
        return "bill: the price" if b[1] == 1 and w(2) > 0 else "bill: nothing"
    if len(b) == 65 and b[0:1] == b"v":
        return "call: serve" if b[1:33] == b[33:65] else "refuse: request names another call"
    return None

cases += [
    ("accepts the next voucher of a session", voucher()),
    ("accepts a voucher that spends the deposit exactly", voucher(cumulative=250_000, previous=240_000)),
    ("refuses a voucher past the deposit", voucher(cumulative=260_000, previous=250_000)),
    ("refuses the same running total again", voucher(cumulative=10_000, previous=10_000)),
    ("refuses a running total short of the price", voucher(cumulative=19_999)),
    ("refuses a running total above the price: no markup", voucher(cumulative=20_001)),
    ("refuses a voucher with no price", voucher(unit=0, cumulative=10_000)),
    ("a card top-up of 10.00 pays the 0.80 minimum", funding(1, 0, 10_000_000, 800_000)),
    ("refuses 0.79 on a 10.00 card top-up", funding(1, 0, 10_000_000, 790_000)),
    ("a card top-up of 100.00 pays 5.50", funding(1, 0, 100_000_000, 5_500_000)),
    ("refuses 5.49 on a 100.00 card top-up", funding(1, 0, 100_000_000, 5_490_000)),
    ("a USDC top-up of 100.00 pays 5.00", funding(2, 0, 100_000_000, 5_000_000)),
    ("refuses 5.000001 on a 100.00 USDC top-up", funding(2, 0, 100_000_000, 5_000_001)),
    ("a USDC top-up of 0.000001 pays one base unit", funding(2, 0, 1, 1)),
    ("own keys within the allowance pay nothing", funding(3, 24_000_000_000, 100_000_000, 0)),
    ("refuses a fee on own keys within the allowance", funding(3, 24_000_000_000, 100_000_000, 10_000)),
    ("own keys crossing the allowance pay 5% of the part above it", funding(3, 24_950_000_000, 100_000_000, 2_500_000)),
    ("own keys past the allowance pay 5%", funding(3, 30_000_000_000, 100_000_000, 5_000_000)),
    ("refuses an unknown rail", funding(4, 0, 100_000_000, 5_000_000)),
    ("a closed session returns the unspent rest", close()),
    ("a session spent to the end returns nothing", close(last=100_000, refund=0)),
    ("refuses a refund above the unspent rest", close(refund=80_000)),
    ("refuses a refund below the unspent rest", close(refund=60_000)),
    ("refuses a close spent past the deposit", close(last=110_000, refund=0)),
    ("refuses an unsigned close", close(signed=0)),
    ("refuses a close for an unknown session", close(known=0)),
    ("pays under the asker's cap", walletq(hasCap=1, cap=10_000)),
    ("refuses above the asker's cap", walletq(hasCap=1, cap=9_999)),
    ("pays with exactly the funds", walletq(balance=105_000, cost=105_000, price=100_000)),
    ("refuses without the funds", walletq(balance=104_999, cost=105_000, price=100_000)),
    ("pays up to the daily limit counting money held", walletq(spent=4_000_000, held=900_000, cost=100_000, price=100_000)),
    ("refuses past the daily limit counting money held", walletq(spent=4_000_000, held=910_000, cost=100_000, price=100_000)),
    ("asks the person when the asker wants a yes", walletq(mustAsk=1)),
    ("keeps a session used 1799 seconds ago", idle(1_800_000 + 1_799, 1_800_000)),
    ("closes a session idle for half an hour", idle(1_800_000 + 1_800, 1_800_000)),
    ("prices 1000 bytes at 2 each", meter(1000, 2, 2000, 1_000_000)),
    ("refuses a price off the rate", meter(1000, 2, 2001, 1_000_000)),
    ("prices the largest size", meter(1_000_000, 2, 2_000_000, 1_000_000)),
    ("refuses one byte past the largest size", meter(1_000_001, 2, 2_000_002, 1_000_000)),
    ("prices one byte", meter(1, 2, 2, 1_000_000)),
    ("refuses an empty request", meter(0, 2, 0, 1_000_000)),
    ("signs terms.set with the person's yes", signq(1, 1, 1)),
    ("asks the person before signing terms.set", signq(1, 1, 0)),
    ("signs q.grant.person with the person's yes", signq(1, 4, 1)),
    ("refuses to sign for a page that is not holohub", signq(0, 1, 1)),
    ("refuses an unlisted action", signq(1, 5, 1)),
    ("refuses action zero", signq(1, 0, 1)),
    ("signs Q's vault change under the person's grant", signq(1, 5, 0, 1)),
    ("signs Q's undo under the person's grant", signq(1, 6, 0, 1)),
    ("asks the person for Q's change without a grant", signq(1, 5, 0, 0)),
    ("a grant alone never signs terms", signq(1, 1, 0, 1)),
    ("a grant alone never signs a new grant", signq(1, 4, 0, 1)),
    ("refuses action seven", signq(1, 7, 1, 1)),
    ("keeps up to exactly what was paid", keepsq(0, 4, 3, 1)),
    ("refuses one byte past what was paid", keepsq(0, 4, 4, 1)),
    ("a counted block costs nothing again", keepsq(1, 0, 9, 9)),
    ("nothing is kept unpaid", keepsq(0, 0, 0, 0)),
    ("enough holders sign", store_refusal(2, 2, 1, 1)),
    ("a store asking to be paid is reported first", store_refusal(0, 2, 1, 2)),
    ("terms are reported when agreement would have been enough", store_refusal(1, 2, 0, 1)),
    ("otherwise too few stores held it", store_refusal(0, 2, 0, 1)),
    ("a call that failed is billed nothing", billing(0, 10_000)),
    ("a call that completed is billed its price", billing(1, 10_000)),
    ("refuses an unsigned voucher", voucher(signed=0)),
    ("refuses a voucher for an unknown session", voucher(known=0)),
    ("serves the call the request names", call()),
    ("refuses a call the request does not name", call(called=k("another call"))),
    ("delivers a paid card session for this request at the offer price", card()),
    ("refuses an unknown card session", card(known=0)),
    ("refuses a card session not yet paid", card(paid=0)),
    ("refuses a card session paid for another request", card(session_request=k("other request"))),
    ("refuses a card session one cent short", card(cents=49)),
    ("refuses a card session paid in euros", card(currency=b"eur")),
    ("refuses a card session presented again", card(used=1)),
    ("opens a checkout of 50 cents for 0.50 USDC", checkout()),
    ("refuses a checkout for a seller not accepting cards", checkout(enabled=0)),
    ("refuses a checkout below the minimum", checkout(cents=49, price=490_000)),
    ("refuses a price that is not whole cents", checkout(cents=50, price=500_001)),
    ("refuses a truncated card question", card()[:-1]),
]

cases += [
    ("sponsors a first reply", sponsor()),
    ("sponsors up to the visitor allowance exactly", sponsor(visitor_spent=800)),
    ("refuses past the visitor allowance", sponsor(visitor_spent=801)),
    ("refuses past the daily pool", sponsor(pool_spent=999_900)),
    ("refuses past the rate limit", sponsor(recent=6)),
    ("refuses an unverified visitor", sponsor(verified=0)),
    ("issues a key for what is left", key()),
    ("refuses a key holding more than is left", key(cap=801)),
    ("refuses a key past the largest key", key(cap=1_001, visitor_spent=0, per_visitor=5_000)),
    ("refuses a key that outlives the longest life", key(life=3_601)),
    ("refuses a key of no life", key(life=0)),
    ("refuses any key once the allowance is spent", key(cap=1, visitor_spent=1_000)),
    ("refuses a truncated sponsor question", sponsor()[:-1]),
]
for name, b in cases:
    answer = expected_card(b) or expected_other(b) or expected(b)
    print(f"% {name}: {answer}", file=sys.stderr)
    print(f'(cons (record Foundation.View.Text.V1.Model::AcceptanceVector {{request := 0x{b.hex()}, response := 0x{answer.encode().hex()}}})', end=" ")
print("(nil Foundation.View.Text.V1.Model::AcceptanceVector)" + ")" * len(cases))
