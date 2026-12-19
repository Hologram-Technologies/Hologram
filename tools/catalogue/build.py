"""Writes hosts/web/catalogue.json: one catalogue of the skills, MCP servers and plugins Q can find (docs/Q-HARNESS.md,
section 10), from Skillz (Knapp-Kevin/skillz: its authored-skills index and release manifest) and the Hermes Agent
marketplace (the entries of hermes-agent.nousresearch.com/marketplace, read from the page's own data). Each entry is
one record: kind, name, what it does, where it comes from, pinned (a commit; for Skillz also the SKILL.md's git blob),
its licence as its source states it, and where it runs: "tab" (instructions Q reads, added as a project skill), "account"
(a hosted connector: the person's account and key), "bridge" (an MCP server on the person's machine, through
holospace-mcp-bridge), or "machine" (needs the person's machine: Hermes plugins are Python). A dev aid run by a person;
the records are data, and nothing in them is run.
Usage: build.py <skillz authored-index.json> <skillz release-manifest.json> <hermes entries.json> <out catalogue.json>
Needs `gh` for each skill repository's head commit and licence."""
import json, re, subprocess, sys, urllib.request

authored, manifest, hermes, out = sys.argv[1:5]

def gh(path, jq):
    try:
        return subprocess.run(["gh", "api", path, "--jq", jq], capture_output=True, text=True, check=True).stdout.strip()
    except subprocess.CalledProcessError:
        return ""

short = lambda s, n=160: " ".join(str(s or "").split())[:n]
records = []

a = json.load(open(authored, encoding="utf-8"))
m = json.load(open(manifest, encoding="utf-8"))
commit = m["source_commit"]
sha = {s["id"]: s for s in m["skills"]}
def described(repo, commit, path):
    """A SKILL.md's own description, from its front matter (folded or plain), fetched at the pinned commit."""
    try:
        text = urllib.request.urlopen(f"https://raw.githubusercontent.com/{repo}/{commit}/{path}", timeout=30).read().decode("utf-8")
    except Exception:
        return ""
    m = re.search(r"^description:[ 	]*(?:>-?|\|-?)?[ 	]*(.*?)(?=^\S|^---)", text, re.S | re.M)
    return short(m.group(1)) if m else ""
for s in a["skills"]:
    rel = sha.get(s["id"], {})
    s["description"] = described("Knapp-Kevin/skillz", commit, s["entrypoint"]) or s.get("display_name")
    records.append({"kind": "skill", "name": s["id"], "title": s.get("display_name", s["id"]), "does": short(s.get("description") or s.get("summary") or s.get("display_name")),
                    "source": "skillz", "repo": "Knapp-Kevin/skillz", "commit": commit, "path": s["entrypoint"], "blob": s.get("skill_blob_sha") or rel.get("skill_blob_sha"),
                    "licence": s.get("license_spdx", "MIT"), "runs": "tab", "scripts": bool(s.get("package_file_count", 1) > 2)})

e = json.load(open(hermes, encoding="utf-8"))
repos = {}
def pin(repo):
    if repo not in repos:
        repos[repo] = {"commit": gh(f"repos/{repo}/commits/HEAD", ".sha"), "licence": gh(f"repos/{repo}", ".license.spdx_id // \"none stated\"")}
    return repos[repo]
for x in e:
    if x["kind"] == "skill":
        ident = x.get("installIdentifier", "")
        parts = ident.split("/")
        known = len(parts) > 2 and parts[0] != "official"
        r = {"kind": "skill", "name": x["name"], "title": x["name"], "does": short(x.get("description")), "source": "hermes", "category": x.get("category", "")}
        if known:
            repo = "/".join(parts[:2])
            p = pin(repo)
            r.update({"repo": repo, "commit": p["commit"], "path": "/".join(parts[2:]) + "/SKILL.md", "licence": p["licence"], "runs": "tab"})
        else:
            r.update({"repo": None, "licence": "not stated", "runs": "unplaced", "why": "the marketplace names it but not where its files are"})
        records.append(r)
    elif x["kind"] == "mcp":
        records.append({"kind": "mcp", "name": x["slug"], "title": x["name"], "does": short(x.get("description")), "source": "hermes", "category": x.get("category", ""),
                        "href": x.get("href"), "licence": "hosted service", "runs": "account", "why": "a connector hosted by Nous Research's portal (Composio): your account and its key"})
    else:
        mcp = "mcp" in (x.get("description") or "").lower()
        records.append({"kind": "plugin", "name": x["name"], "title": x["name"], "does": short(x.get("description")), "source": "hermes", "category": x.get("category", ""),
                        "repo": x.get("repo"), "tier": x.get("tier"), "licence": "see its repository", "runs": "bridge" if mcp else "machine",
                        "why": "a Hermes plugin (Python) that serves MCP: through holospace-mcp-bridge on your machine" if mcp else "a Hermes plugin (Python): needs your machine; it does not run in a tab"})

counts = {}
for r in records:
    counts.setdefault(r["kind"], {}).setdefault(r["runs"], 0)
    counts[r["kind"]][r["runs"]] += 1
doc = {"schema": "hologram/catalogue/1", "sources": {"skillz": {"repo": "Knapp-Kevin/skillz", "commit": commit}, "hermes": {"page": "https://hermes-agent.nousresearch.com/marketplace", "read": "2026-12-05"}},
       "repos": repos, "counts": counts, "records": records}
json.dump(doc, open(out, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(json.dumps(counts))
