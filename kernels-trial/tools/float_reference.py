# The float reference for drop-in/real-e2e.mjs: the same model in PyTorch (float32 on CPU), the same prompt text,
# greedy decoding. Reads the integer engine's result file and reports how far the two agree. A measurement: exits 0.
# Usage: python float_reference.py <engine result json>
import json, sys
import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

r = json.load(open(sys.argv[1], encoding="utf-8"))
tok = AutoTokenizer.from_pretrained(r["model"])
model = AutoModelForCausalLM.from_pretrained(r["model"], torch_dtype=torch.float32).eval()
ids = tok(r["prompt"], return_tensors="pt", add_special_tokens=False)
want_prompt = ids["input_ids"][0].tolist()
n = max(len(r.get("replyIds") or []), 16)
with torch.no_grad():
    out = model.generate(**ids, max_new_tokens=n, do_sample=False, temperature=None, top_p=None, top_k=None)
want = out[0].tolist()[len(want_prompt):]
got = r.get("replyIds") or []
same = 0
for a, b in zip(got, want):
    if a != b: break
    same += 1
print("float reference: " + json.dumps({
    "engineLoaded": r.get("ok", False),
    "promptIdsEqual": r.get("promptIds") == want_prompt,
    "enginePromptIds": r.get("promptIds"), "floatPromptIds": want_prompt,
    "engineReplyIds": got, "floatReplyIds": want,
    "leadingTokensEqual": same, "compared": min(len(got), len(want)),
    "engineReply": r.get("reply"), "floatReply": tok.decode(want),
}, ensure_ascii=False))
