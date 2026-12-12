"""Writes the three text files the device reads beside model.safetensors: where each tensor starts (layout.txt,
the format the AI engine's forward tests read), the prompt as token ids (prompt.txt), and each token's bytes
(tokens.txt, one line of hex per id). No model is run here; only the tokenizer and the file header are read.

Usage: python prompt.py <model dir> "<question>"
"""
import json, math, struct, sys
from tokenizers import Tokenizer
d, question = sys.argv[1], sys.argv[2]
cfg = json.load(open(f"{d}/config.json"))
with open(f"{d}/model.safetensors", "rb") as f:
    n = struct.unpack("<Q", f.read(8))[0]
    header = json.loads(f.read(n))
def at(name):
    t = header[name]
    assert t["dtype"] == "BF16" and t["data_offsets"][0] % 2 == 0, name
    return t["data_offsets"][0] // 2
names = ("input_layernorm", "self_attn.q_proj", "self_attn.k_proj", "self_attn.v_proj", "self_attn.o_proj", "self_attn.q_norm",
         "self_attn.k_norm", "post_attention_layernorm", "mlp.gate_proj", "mlp.up_proj", "mlp.down_proj")
layers = [[at(f"model.layers.{i}.{s}.weight") for s in names] for i in range(cfg["num_hidden_layers"])]
head = cfg.get("head_dim") or cfg["hidden_size"] // cfg["num_attention_heads"]
dims = [cfg["hidden_size"], cfg["num_attention_heads"], cfg["num_key_value_heads"], head, cfg["intermediate_size"], cfg["vocab_size"]]
# The model's three constants as integers: 1/sqrt(head width) at 2^16, 2 ln(theta) at 2^30, epsilon at 2^24.
constants = [round(65536 / math.sqrt(head)), round(2 * math.log(cfg["rope_theta"]) * 2 ** 30), round(cfg["rms_norm_eps"] * 2 ** 24)]
tok = Tokenizer.from_file(f"{d}/tokenizer.json")
# The chat form Qwen3 was trained on, with thinking turned off (an empty think block), written out in full.
text = f"<|im_start|>user\n{question}<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n"
ids = tok.encode(text, add_special_tokens=False).ids
with open(f"{d}/layout.txt", "w", newline="\n") as f:
    f.write(f"{8 + n}\n{at('model.embed_tokens.weight')} {at('model.norm.weight')}\n" + " ".join(map(str, dims)) + "\n")
    f.write(" ".join(map(str, constants)) + "\n" + " ".join(map(str, ids)) + "\n")
    for l in layers: f.write(" ".join(map(str, l)) + "\n")
with open(f"{d}/prompt.txt", "w", newline="\n", encoding="utf-8") as f:
    f.write(" ".join(map(str, ids)) + "\n" + question.replace("\n", " ") + "\n" + str(tok.token_to_id("<|im_end|>")) + "\n")
with open(f"{d}/tokens.txt", "w", newline="\n") as f:
    for i in range(cfg["vocab_size"]):
        f.write(tok.decode([i], skip_special_tokens=True).encode("utf-8").hex() + "\n")
print(f"prompt: {len(ids)} tokens; layout for {len(layers)} layers; {cfg['vocab_size']} token texts")
