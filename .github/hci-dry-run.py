"""Temporary test tool for hci-dry-run.yml: holds no rule, only requests and the answer the model expects."""
import json, pathlib, subprocess, sys, time

GROUP = "harvesterhci.io/v1beta1"
NUM = "must be a whole number"
P = "hologram-hci-"


def probe(project):
    """In a scratch copy, state every request with no answer, so eval reports the answer the model gives."""
    route = pathlib.Path(project) / "src/Hci/Route.lex.tex"
    text = route.read_text(encoding="utf-8")
    head = "result: (List Foundation.View.Text.V1.Model::AcceptanceVector), body: "
    start = text.index(head) + len(head)
    end = text.index("\n", start)
    assert text[start:end].endswith(")}")
    asks = [f"0xf00603{n:016x}" for n in range(1, 48)] + [f"0xf00801{n:016x}" for n in range(1, 19)]
    row = "(cons (record Foundation.View.Text.V1.Model::AcceptanceVector {request := %s, response := 0x00}) "
    body = "".join(row % a for a in asks) + text[start:end - 1] + ")" * len(asks) + "}"
    route.write_text(text[:start] + body + text[end:], encoding="utf-8", newline="\n")


def extract(report, out):
    out = pathlib.Path(out)
    out.mkdir(parents=True, exist_ok=True)
    found = {"crds": {}, "policies": {}}
    for v in json.load(open(report, encoding="utf-8"))["summary"]["vectors"]:
        request = v["request"].lower()
        for name, prefix in (("crds", "0xf00603"), ("policies", "0xf00801")):
            if request.startswith(prefix) and len(request) == len(prefix) + 16:
                a = v.get("answered", v["stated"])
                if a in ("0x00", "\x00"):
                    sys.exit(f"no answer for {request}")
                raw = bytes.fromhex(a[2:]) if a.startswith("0x") else a.encode("latin-1")
                assert len(raw) == 2 + raw[0] * 256 + raw[1], request
                if raw[2:]:
                    found[name][int(request[len(prefix):], 16)] = raw[2:].decode()
    assert (len(found["crds"]), len(found["policies"])) == (47, 18), {k: len(v) for k, v in found.items()}
    for name, texts in found.items():
        (out / f"{name}.yaml").write_text("\n---\n".join(texts[k] for k in sorted(texts)) + "\n", encoding="utf-8")


def kubectl(*args, text=""):
    return subprocess.run(["docker", "exec", "-i", "hci-control-plane", "kubectl", "--kubeconfig",
                           "/etc/kubernetes/admin.conf", *args], input=text, capture_output=True, text=True)


def must(*args, text=""):
    r = kubectl(*args, text=text)
    if r.returncode:
        sys.exit(f"{' '.join(args)}\n{r.stdout}{r.stderr}")
    return r.stdout


def obj(kind, name, spec=None, **top):
    meta = {"name": name} if kind == "Setting" else {"name": name, "namespace": "default"}
    return {"apiVersion": GROUP, "kind": kind, "metadata": meta, **({"spec": spec} if spec is not None else {}), **top}


def image(name, **spec):
    base = {"backend": "backingimage", "displayName": name, "sourceType": "download", "url": "http://example.invalid/a.qcow2"}
    return obj("VirtualMachineImage", name, {k: v for k, v in {**base, **spec}.items() if v is not None})


EXISTING = [
    image("plain"), image("cdi", backend="cdi"),
    image("export", sourceType="export-from-volume", url=None, pvcNamespace="default", pvcName="a"),
    obj("UpgradeLog", "log", {"upgradeName": "one"}), obj("SupportBundle", "bundle", {"description": "one"}),
]
NEGATIVE = {
    "support-bundle-timeout": "timeout can't be negative",
    "support-bundle-expiration": "expiration can't be negative",
    "support-bundle-node-collection-timeout": "node collection timeout can't be negative",
    "default-vm-termination-grace-period-seconds": "can't be negative",
    "kubeconfig-default-token-ttl-minutes": "kubeconfig-default-token-ttl-minutes can't be negative",
}
RATIO = "max-hotplug-ratio must be in range [1 .. 20]"
EXISTING += [obj("Setting", n) for n in [*NEGATIVE, "max-hotplug-ratio"]]


def cases():
    """(what, kubectl arguments, input, policy or None when admitted, message)"""
    def create(what, o, policy=None, message=""):
        return what, ["create", "--dry-run=server", "-f", "-"], json.dumps(o), policy, message

    def patch(resource, name, change, policy=None, message=""):
        body = json.dumps(change)
        return (f"{resource}/{name} {body}", ["patch", f"{resource}.harvesterhci.io", name, "--type=merge",
                "--dry-run=server", "-p", body], "", policy, message)

    yield create("key pair with a key", obj("KeyPair", "k", {"publicKey": "ssh-ed25519 AAAA"}))
    yield create("key pair with an empty key", obj("KeyPair", "k", {"publicKey": ""}), "keypair-public-key", "public key is required")
    yield create("key pair with no key", obj("KeyPair", "k", {}), "keypair-public-key", "public key is required")
    yield create("image", image("new"))
    yield create("image with no display name", image("new", displayName=""), "image-display-name-required", "displayName is required")
    yield create("cdi image with no display name", image("new", backend="cdi", displayName=""), "image-display-name-required", "displayName is required")
    yield create("download with no url", image("new", url=None), "image-url-required", "url is required")
    yield create("restore with no url", image("new", sourceType="restore", url=None), "image-url-required", "url is required")
    yield create("upload with no url", image("new", sourceType="upload", url=None))
    yield patch("upgradelogs", "log", {"spec": {"other": "x"}})
    yield patch("upgradelogs", "log", {"spec": {"upgradeName": "two"}}, "upgradelog-upgrade-name", "spec.upgradeName is immutable and cannot be changed")
    yield patch("supportbundles", "bundle", {"metadata": {"labels": {"a": "b"}}})
    yield patch("supportbundles", "bundle", {"spec": {"description": "two"}}, "supportbundle-spec", "modifying the spec of an existing support bundle is not allowed")
    vmi = "virtualmachineimages"
    yield patch(vmi, "plain", {"metadata": {"labels": {"a": "b"}}})
    yield patch(vmi, "plain", {"spec": {"displayName": "two"}}, "image-display-name", "displayName cannot be modified")
    yield patch(vmi, "plain", {"spec": {"sourceType": "upload"}}, "image-source-type", "sourceType cannot be modified")
    yield patch(vmi, "plain", {"spec": {"url": "http://example.invalid/b"}}, "image-url", "url cannot be modified")
    yield patch(vmi, "export", {"spec": {"pvcNamespace": "two"}}, "image-pvc-namespace", "pvcNamespace cannot be modified")
    yield patch(vmi, "export", {"spec": {"pvcName": "two"}}, "image-pvc-name", "pvcName cannot be modified")
    for change, policy, message in (
        ({"storageClassParameters": {"numberOfReplicas": "1"}}, "image-storage-class-parameters", "storageClassParameters of the VM Image cannot be modified"),
        ({"securityParameters": {"cryptoOperation": "encrypt"}}, "image-security-parameters", "securityParameters cannot be modified")):
        yield patch(vmi, "plain", {"spec": change}, policy, message)
        yield patch(vmi, "cdi", {"spec": change})
    for field in ("value", "default"):
        for name, message in NEGATIVE.items():
            for good in ("", "0", "5"):
                yield patch("settings", name, {field: good})
            yield patch("settings", name, {field: "-1"}, "setting-" + name, message)
            for bad in ("abc", "1.5", "007"):
                yield patch("settings", name, {field: bad}, "setting-" + name, NUM)
        ttl = "kubeconfig-default-token-ttl-minutes"
        yield patch("settings", ttl, {field: "52560000"})
        yield patch("settings", ttl, {field: "52560001"}, "setting-" + ttl, ttl + " exceeds 100 years")
        for good in ("", "1", "20"):
            yield patch("settings", "max-hotplug-ratio", {field: good})
        for bad, message in (("0", RATIO), ("21", RATIO), ("abc", NUM), ("-1", NUM)):
            yield patch("settings", "max-hotplug-ratio", {field: bad}, "setting-max-hotplug-ratio", message)


def run(folder):
    folder = pathlib.Path(folder)
    print(must("version"))
    must("apply", "-f", "-", text=(folder / "crds.yaml").read_text(encoding="utf-8"))
    crds = json.loads(must("get", "crd", "-o", "json"))["items"]
    must("wait", "--for=condition=Established", "--timeout=90s", "crd", "--all")
    print(len(crds), "definitions accepted and served")
    assert len(crds) == 47
    # Existing objects go in first: two of the kinds are only ever checked when they change.
    must("apply", "-f", "-", text=json.dumps({"apiVersion": "v1", "kind": "List", "items": EXISTING}))
    must("apply", "-f", "-", text=(folder / "policies.yaml").read_text(encoding="utf-8"))
    for _ in range(60):
        items = json.loads(must("get", "validatingadmissionpolicy", "-o", "json"))["items"]
        ours = [i for i in items if i["metadata"]["name"].startswith(P)]
        if len(ours) == 18 and all(i.get("status", {}).get("observedGeneration") == i["metadata"]["generation"] for i in ours):
            break
        time.sleep(2)
    else:
        sys.exit("the API server did not check all 18 policies in time")
    warned = {i["metadata"]["name"]: i["status"]["typeChecking"]["expressionWarnings"] for i in ours
              if i["status"].get("typeChecking", {}).get("expressionWarnings")}
    print(len(ours), "policies accepted; type warnings:", json.dumps(warned, indent=1) if warned else "none")
    bound = json.loads(must("get", "validatingadmissionpolicybinding", "-o", "json"))["items"]
    assert len([b for b in bound if b["metadata"]["name"].startswith(P)]) == 18
    time.sleep(10)  # bindings reach the admission plugin shortly after they are stored
    wrong = total = 0
    for what, args, text, policy, message in cases():
        r = kubectl(*args, text=text)
        said = (r.stdout + r.stderr).strip()
        if policy is None:
            ok = r.returncode == 0
        else:
            ok = r.returncode != 0 and f"'{P}{policy}'" in said and message in said
        total += 1
        wrong += not ok
        print("ok   " if ok else "WRONG", "refused " if policy else "admitted", what, "->", said)
    print(f"{total} requests, {wrong} answered otherwise than the model")
    sys.exit(1 if wrong else 0)


if __name__ == "__main__":
    {"probe": probe, "extract": extract, "run": run}[sys.argv[1]](*sys.argv[2:])
