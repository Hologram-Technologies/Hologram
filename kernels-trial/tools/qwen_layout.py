# For the LexLean-native forward pass on a real model: reads a Qwen3-shaped model directory (config.json and
# model.safetensors), writes where each tensor starts and the model's sizes (layout.txt), and runs the float model
# in PyTorch on the same token ids for the answers to compare with (expect.txt).
# Usage: python qwen_layout.py <model dir> <out dir> <token ids, comma separated>
import json, math, struct, sys
import torch
from transformers import AutoModelForCausalLM

model_dir, out_dir, ids = sys.argv[1], sys.argv[2], [int(t) for t in sys.argv[3].split(",")]
cfg = json.load(open(f"{model_dir}/config.json"))
with open(f"{model_dir}/model.safetensors", "rb") as f:
    n = struct.unpack("<Q", f.read(8))[0]
    header = json.loads(f.read(n))
start = 8 + n
def at(name):
    t = header[name]
    assert t["dtype"] == "BF16", (name, t["dtype"])
    assert t["data_offsets"][0] % 2 == 0
    return t["data_offsets"][0] // 2          # in BF16 elements from the start of the data
layers = []
for i in range(cfg["num_hidden_layers"]):
    p = f"model.layers.{i}."
    layers.append([at(p + s + ".weight") for s in (
        "input_layernorm", "self_attn.q_proj", "self_attn.k_proj", "self_attn.v_proj", "self_attn.o_proj",
        "self_attn.q_norm", "self_attn.k_norm", "post_attention_layernorm", "mlp.gate_proj", "mlp.up_proj", "mlp.down_proj")])
head = cfg.get("head_dim") or cfg["hidden_size"] // cfg["num_attention_heads"]
dims = [cfg["hidden_size"], cfg["num_attention_heads"], cfg["num_key_value_heads"], head, cfg["intermediate_size"], cfg["vocab_size"]]
# The three constants the model takes as integers: 1/sqrt(head width) at 2^16, 2 ln(theta) at 2^30, epsilon at 2^24.
scale = round(65536 / math.sqrt(head))
spread = round(2 * math.log(cfg["rope_theta"]) * 2 ** 30)
eps = round(cfg["rms_norm_eps"] * 2 ** 24)
with open(f"{out_dir}/layout.txt", "w") as f:
    f.write(f"{start}\n{at('model.embed_tokens.weight')} {at('model.norm.weight')}\n")
    f.write(" ".join(map(str, dims)) + f"\n{scale} {spread} {eps}\n" + " ".join(map(str, ids)) + "\n")
    for l in layers: f.write(" ".join(map(str, l)) + "\n")
print("layout: " + json.dumps({"dims": dims, "scale": scale, "spread": spread, "eps": eps, "layers": len(layers), "dataStart": start,
                               "tied": "lm_head.weight" not in header, "tensors": len(header) - 1}))
model = AutoModelForCausalLM.from_pretrained(model_dir, torch_dtype=torch.float32).eval()
with torch.no_grad():
    out = model(torch.tensor([ids]), output_hidden_states=True)
nxt = int(out.logits[0, -1].argmax())
top = torch.topk(out.logits[0, -1], 5)
with open(f"{out_dir}/expect.txt", "w") as f:
    f.write(f"{nxt}\n")
    for h in out.hidden_states: f.write(" ".join(f"{v:.6f}" for v in h[0, -1, :8].tolist()) + "\n")
with torch.no_grad():
    more = model.generate(torch.tensor([ids]), max_new_tokens=64, do_sample=False)[0, len(ids):].tolist()
with open(f"{out_dir}/expect.txt", "a") as f:
    f.write(" ".join(map(str, more)) + "\n")
print("float model, greedy: " + json.dumps(more))
# Typed choices: a prompt and the allowed answers, each answer's first token, and the float model's shares among them.
from transformers import AutoTokenizer
tok = AutoTokenizer.from_pretrained(model_dir)
with open(f"{out_dir}/choice.txt", "w") as f:
    for prompt, answers in (("The capital of France is", [" London", " Paris", " Rome", " Berlin"]),
                            ("Two plus two equals", [" three", " five", " four"])):
        p = tok(prompt)["input_ids"]
        a = [tok(x)["input_ids"][0] for x in answers]
        with torch.no_grad():
            shares = torch.softmax(model(torch.tensor([p])).logits[0, -1][a], 0).tolist()
        f.write(" ".join(map(str, p)) + "\n" + " ".join(map(str, a)) + "\n" + " ".join(f"{v:.6f}" for v in shares) + "\n")
        print("float model, choice: " + json.dumps({"prompt": prompt, "ids": p, "answers": answers, "answerIds": a, "shares": [round(v, 4) for v in shares]}))
print("float model: " + json.dumps({"next": nxt, "top5": top.indices.tolist(), "top5scores": [round(v, 3) for v in top.values.tolist()],
                                    "hiddenStates": len(out.hidden_states)}))
