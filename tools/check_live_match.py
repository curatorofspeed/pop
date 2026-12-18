#!/usr/bin/env python3
"""Check that api/_match.js (the live-auction matcher) agrees with tools/fetch_sales.py on real titles.

    python3 -I tools/check_live_match.py <cache dir from fetch_sales.py --cache> [more titles.json ...]

Reads every Goldin lot and Fanatics sale title in the cache (and any extra JSON lists of titles), classifies
each one with the Python matcher and with api/_match.js under node, and exits 1 on any difference.
"""
import glob
import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import fetch_sales as F  # noqa: E402
from export_live_rules import SPECIAL  # noqa: E402


def titles_from(path):
    try:
        data = json.load(open(path, encoding="utf-8"))
    except (ValueError, OSError):
        return []
    if isinstance(data, list):
        return [x for x in data if isinstance(x, str)]
    out = []
    lots = ((data.get("searchalgolia") or {}).get("lots")) if isinstance(data, dict) else None
    for l in lots or []:
        if l.get("title"):
            out.append(l["title"])
    emb = (data.get("_embedded") or {}) if isinstance(data, dict) else {}
    for recs in emb.values():
        for r in recs if isinstance(recs, list) else []:
            if isinstance(r, dict) and r.get("title"):
                out.append(r["title"])
    for r in (data.get("content") or []) if isinstance(data, dict) else []:
        if isinstance(r, dict) and r.get("title"):
            out.append(r["title"])
    return out


def py_classify(A, t):
    t = t or ""
    if F.JUNK.search(t) or F.COMIC.search(t):
        return {"drop": "junk"}
    for cid, pats in SPECIAL.items():
        if all(re.search(p, t, re.I) for p in pats):
            return {"drop": "ensemble"} if F.ENSEMBLE.search(t) else {"id": cid}
    d, named = A.assign(t)
    if not d:
        return {"drop": "nobody"}
    if len(named) >= 3 or F.ENSEMBLE.search(t):
        return {"drop": "ensemble"}
    return {"id": d["id"]}


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    titles = []
    for arg in sys.argv[1:]:
        files = sorted(glob.glob(os.path.join(arg, "*.json"))) if os.path.isdir(arg) else [arg]
        for p in files:
            titles += titles_from(p)
    titles = sorted(set(titles))
    if not titles:
        sys.exit("no titles found")
    D, _ = F.load_data()
    A = F.Assigner(D["drivers"])
    want = [py_classify(A, t) for t in titles]
    js = ("const {classify}=require(process.argv[1]);let s='';process.stdin.on('data',c=>s+=c).on('end',()=>{"
          "const r=JSON.parse(s).map(t=>{const x=classify(t);return x.id?{id:x.id}:{drop:x.drop};});"
          "process.stdout.write(JSON.stringify(r));});")
    p = subprocess.run(["node", "-e", js, os.path.join(ROOT, "api", "_match.js")], input=json.dumps(titles),
                       capture_output=True, text=True)
    if p.returncode:
        sys.exit("node failed: " + p.stderr[-2000:])
    got = json.loads(p.stdout)
    bad = [(t, w, g) for t, w, g in zip(titles, want, got) if w != g]
    kept = sum(1 for w in want if "id" in w)
    print(f"{len(titles)} titles: {kept} on a character, {len(titles) - kept} dropped; {len(bad)} differences")
    for t, w, g in bad[:40]:
        print(f"  python {w}  node {g}  | {t[:110]}")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
