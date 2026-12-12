"""Test stage, hand-written edge: the tokenizer, as a loopback service for the chat path.
POST /chat {"messages":[{"role","content"}...]} -> {"ids":[...]}: Qwen3's chat form, thinking off, ending with the
assistant's opening. GET /words -> nothing (the token text table is tokens.txt). No model runs here.
Usage: python tok.py <tokenizer.json> <port>"""
import json, sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from tokenizers import Tokenizer
tok = Tokenizer.from_file(sys.argv[1])
def form(messages):
    text = ""
    for m in messages:
        role = m.get("role", "user")
        if role not in ("system", "user", "assistant"): role = "user"
        # An assistant turn is written as it was generated (thinking off, an empty think block), so a conversation's
        # tokens extend the tokens its saved state was made from, and the state can be reused.
        think = "<think>\n\n</think>\n\n" if role == "assistant" else ""
        text += f"<|im_start|>{role}\n{think}{m.get('content') or ''}<|im_end|>\n"
    return text + "<|im_start|>assistant\n<think>\n\n</think>\n\n"
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
        ids = tok.encode(form(body.get("messages", [])), add_special_tokens=False).ids
        out = json.dumps({"ids": ids}).encode()
        self.send_response(200); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(out))); self.end_headers(); self.wfile.write(out)
ThreadingHTTPServer(("127.0.0.1", int(sys.argv[2])), H).serve_forever()
