#!/usr/bin/env python3
"""Mend pop_sales photos whose Goldin address has a second address glued on.

    python3 -I tools/fix_goldin_images.py            (dry run: what would change, each new address checked)
    python3 -I tools/fix_goldin_images.py --apply    (write the changes)

When a Goldin lot's photo is hosted by PSA, Goldin's primary_image_name is already a full address
("https://d1htnxwo4o0jhw.cloudfront.net/cert/141765764/small/....jpg"), and the fetchers used to put Goldin's
lot path in front of it and "@1x" after it:
    https://d2tt46f3mh26nl.cloudfront.net/public/Lots/<lot>/https://d1htnxwo4o0jhw.cloudfront.net/cert/.../x.jpg@1x
which is a broken image. The photo is the embedded address without "@1x". (The fetchers now use it as is:
tools/fetch_sales.py goldin_img, api/_live_feed.js, F1's api/_pop-daily.js.)

Each new address is fetched (HEAD) first and only an image (HTTP 200, image/*) is written; a row changes only
while it still holds the old address. tools/data/goldin_image_fix.json keeps every old and new address (undo:
set each row's image_url back to its "old"). The service key comes from the macOS Keychain (service
f1ci-supabase-service) into a header file only you can read, and is never printed (as tools/load_sales.py)."""
import json, os, re, subprocess, sys, tempfile, urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RECORD = os.path.join(ROOT, "tools", "data", "goldin_image_fix.json")
GLUED = re.compile(r"^https?://.+?/(https?://.+)$")


def unglue(url):
    m = GLUED.match(url or "")
    return re.sub(r"@1x$", "", m.group(1)) if m else None


def head(url):
    r = subprocess.run(["curl", "-s", "-o", "/dev/null", "-I", "-m", "20", "-w", "%{http_code} %{content_type}", url],
                       capture_output=True, text=True)
    code, _, ctype = r.stdout.partition(" ")
    return code == "200" and ctype.startswith("image/"), r.stdout


def main():
    apply = "--apply" in sys.argv[1:]
    raw = open(os.path.join(ROOT, "index-data.js"), encoding="utf-8").read()
    base = json.loads(raw[raw.index("=") + 1:].strip().rstrip(";"))["supabaseUrl"].rstrip("/")
    key = subprocess.run(["/usr/bin/security", "find-generic-password", "-s", "f1ci-supabase-service", "-w"],
                         capture_output=True, text=True).stdout.strip()
    if not key:
        raise SystemExit("no service key in the Keychain (service f1ci-supabase-service): nothing read or written")
    tmp = tempfile.mkdtemp()
    fd, hdr = tempfile.mkstemp(dir=tmp)
    fixed, skipped = [], []
    try:
        os.chmod(hdr, 0o600)
        with os.fdopen(fd, "w") as f:
            f.write(f"apikey: {key}\nAuthorization: Bearer {key}\nContent-Type: application/json\nPrefer: return=representation\n")
        key = None
        resp = os.path.join(tmp, "resp.json")

        def call(method, path, body=None):
            cmd = ["curl", "-s", "-m", "60", "-o", resp, "-w", "%{http_code}", "-X", method, base + path, "-H", "@" + hdr]
            if body is not None:
                bf = os.path.join(tmp, "body.json")
                json.dump(body, open(bf, "w", encoding="utf-8"))
                cmd += ["--data-binary", "@" + bf]
            code = subprocess.run(cmd, capture_output=True, text=True).stdout
            return code, open(resp, encoding="utf-8", errors="replace").read()

        code, text = call("GET", "/rest/v1/pop_sales?select=id,driver_id,title,image_url&image_url=like.*https:%2F%2F*https:%2F%2F*&order=id")
        if code != "200":
            raise SystemExit(f"reading pop_sales failed: HTTP {code} {text[:200]}")
        rows = [r for r in json.loads(text) if unglue(r["image_url"])]
        print(f"{len(rows)} photo{'s' if len(rows) != 1 else ''} with a glued-on address")
        for r in rows:
            new = unglue(r["image_url"])
            ok, got = head(new)
            if not ok:
                skipped.append({"id": r["id"], "driver_id": r["driver_id"], "old": r["image_url"], "new": new, "head": got})
                print(f"  skip #{r['id']} {r['driver_id']}: the photo doesn't load ({got})")
                continue
            if not apply:
                print(f"  #{r['id']} {r['driver_id']}: {new}")
                fixed.append({"id": r["id"], "driver_id": r["driver_id"], "old": r["image_url"], "new": new})
                continue
            q = "/rest/v1/pop_sales?id=eq.%d&image_url=eq.%s&select=id,image_url" % (r["id"], urllib.parse.quote(r["image_url"], safe=""))
            code, text = call("PATCH", q, {"image_url": new})
            done = code == "200" and len(json.loads(text or "[]")) == 1
            (fixed if done else skipped).append({"id": r["id"], "driver_id": r["driver_id"], "old": r["image_url"], "new": new,
                                                 **({} if done else {"error": f"HTTP {code} {text[:160]}"})})
            print(f"  {'fixed' if done else 'FAILED'} #{r['id']} {r['driver_id']}")
    finally:
        os.remove(hdr)
        if apply and (fixed or skipped):
            prev = json.load(open(RECORD, encoding="utf-8")) if os.path.exists(RECORD) else {"fixed": [], "skipped": []}
            prev["_about"] = ("pop_sales photos mended by tools/fix_goldin_images.py: a Goldin lot path glued in front of the "
                              "photo's own address. Undo a row: set image_url back to its \"old\".")
            prev["fixed"] += fixed
            prev["skipped"] = skipped
            with open(RECORD, "w", encoding="utf-8") as fh:
                json.dump(prev, fh, ensure_ascii=False, indent=1)
                fh.write("\n")
    print(f"{'fixed' if apply else 'would fix'} {len(fixed)}, skipped {len(skipped)}" + ("" if apply else "  (dry run: add --apply to write)"))
    if skipped:
        sys.exit(1)


if __name__ == "__main__":
    main()
