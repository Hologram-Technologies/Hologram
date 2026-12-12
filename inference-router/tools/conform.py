"""Checks the endpoint's answers against the response schemas of OpenRouter's published OpenAPI document.

Usage: python -I tools/conform.py <openapi.json> <base, e.g. http://127.0.0.1:8787/api/v1> [model with a slash]
The document is read at test time and not kept: it is the oracle for shapes. Each answer is validated with
jsonschema (draft 2020-12) against the schema the document gives for that operation's 200 response.
Prints one line for each check and exits 1 if any fails.
"""
import json, sys, urllib.request
from jsonschema import Draft202012Validator

doc = json.load(open(sys.argv[1], encoding="utf-8"))
# A list the document itself marks open (x-speakeasy-unknown-values: allow) takes values outside it, as the clients
# generated from the document do; every other list is held closed.
def opened(s):
    if isinstance(s, dict):
        if s.get("x-speakeasy-unknown-values") == "allow": s.pop("enum", None)
        for v in s.values(): opened(v)
    elif isinstance(s, list):
        for v in s: opened(v)
opened(doc)
base = sys.argv[2].rstrip("/")
model = sys.argv[3] if len(sys.argv) > 3 else "hologram/qwen3-0.6b"

def pointer(path, method):
    esc = path.replace("~", "~0").replace("/", "~1")
    return f"#/paths/{esc}/{method}/responses/200/content/application~1json/schema"

def check(name, path, method, got):
    v = Draft202012Validator({**doc, "$ref": pointer(path, method)})
    errors = sorted(v.iter_errors(got), key=lambda e: list(e.absolute_path))
    print(("ok   " if not errors else "FAIL ") + name)
    for e in errors[:5]: print("     ", "/".join(map(str, e.absolute_path)), e.message[:160])
    return not errors

def call(path, body=None):
    req = urllib.request.Request(base + path, data=json.dumps(body).encode() if body else None,
                                 headers={"Content-Type": "application/json", "Authorization": "Bearer this-device"})
    with urllib.request.urlopen(req, timeout=120) as r: return json.load(r)

results = [
    check("GET /models", "/models", "get", call("/models")),
    check("GET /providers", "/providers", "get", call("/providers")),
    check("GET /key", "/key", "get", call("/key")),
    check("GET /credits", "/credits", "get", call("/credits")),
    check(f"GET /models/{model}/endpoints", "/models/{author}/{slug}/endpoints", "get", call(f"/models/{model}/endpoints")),
    check("POST /chat/completions (whole)", "/chat/completions", "post",
          call("/chat/completions", {"model": model, "messages": [{"role": "user", "content": "Say hi."}], "max_tokens": 6})),
]
sys.exit(0 if all(results) else 1)
