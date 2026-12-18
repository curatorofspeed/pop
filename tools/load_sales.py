#!/usr/bin/env python3
"""Copy tools/data/staged_sales.json into the pop_sales table.

    python3 -I tools/load_sales.py --first-id N --out DIR [--post]      (N: first id for the SQL files only)

Without --post: writes DIR/insert_NN.sql (batches of 400 rows) to run with the project's database tool.
With --post: writes the rows through the database's REST API with the service key the F1 Fanatics job keeps in the
macOS Keychain (service f1ci-supabase-service; Pop shares F1's Supabase project). The key goes from the Keychain
into a header file only you can read, is handed to curl, and the file is deleted: it is never printed.
After a successful --post, tools/data/loaded_sales.json records the ids and links written (undo: delete from
pop_sales where id between <first_id> and <last_id>), and tools/build_data.js stops publishing those sales in
data/sales.json, since the homepage now gets them from the database. Ranks are 1..10 per character by price."""
import argparse, json, os, subprocess, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOADED = os.path.join(ROOT, "tools", "data", "loaded_sales.json")


def q(v):
    if v is None or v == "":
        return "null"
    if isinstance(v, (int, float)):
        return repr(round(v, 2))
    return "'" + str(v).replace("'", "''") + "'"


def num(p):
    """a price the way JavaScript prints it (132, 4200.5): tools/build_data.js matches loaded sales on this"""
    p = round(float(p), 2)
    return str(int(p)) if p == int(p) else repr(p)


def post(rows, tmp):
    raw = open(os.path.join(ROOT, "index-data.js"), encoding="utf-8").read()
    base = json.loads(raw[raw.index("=") + 1:].strip().rstrip(";"))["supabaseUrl"].rstrip("/")
    key = subprocess.run(["/usr/bin/security", "find-generic-password", "-s", "f1ci-supabase-service", "-w"],
                         capture_output=True, text=True).stdout.strip()
    if not key:
        raise SystemExit("no service key in the Keychain (service f1ci-supabase-service): nothing written")
    fd, hdr = tempfile.mkstemp(dir=tmp)
    done, ids = 0, []
    try:
        os.chmod(hdr, 0o600)
        with os.fdopen(fd, "w") as f:
            f.write(f"apikey: {key}\nAuthorization: Bearer {key}\nContent-Type: application/json\nPrefer: return=representation\n")
        key = None
        for i in range(0, len(rows), 300):
            body = os.path.join(tmp, "batch.json")
            # pop_sales.id is GENERATED ALWAYS: the database numbers the rows, and hands the ids back
            json.dump([{k: v for k, v in dict(r, status="approved").items() if k != "id"} for r in rows[i:i + 300]],
                      open(body, "w", encoding="utf-8"), ensure_ascii=False)
            r = subprocess.run(["curl", "-s", "-m", "60", "-o", os.path.join(tmp, "resp.txt"), "-w", "%{http_code}", "-X", "POST",
                                base + "/rest/v1/pop_sales?select=id,url", "-H", "@" + hdr, "--data-binary", "@" + body],
                               capture_output=True, text=True)
            ok = r.stdout == "201"
            print(f"  rows {i + 1}-{min(i + 300, len(rows))}: HTTP {r.stdout}"
                  + ("" if ok else " " + open(os.path.join(tmp, "resp.txt"), encoding="utf-8", errors="replace").read()[:300]))
            if not ok:
                break
            ids += [x["id"] for x in json.load(open(os.path.join(tmp, "resp.txt"), encoding="utf-8"))]
            done = min(i + 300, len(rows))
    finally:
        os.remove(hdr)
    return done, ids


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--first-id", type=int, required=True, help="max(id)+1 of pop_sales")
    ap.add_argument("--out", required=True)
    ap.add_argument("--post", action="store_true", help="write the rows to the database now (service key from the Keychain)")
    a = ap.parse_args()
    staged = json.load(open(os.path.join(ROOT, "tools", "data", "staged_sales.json"), encoding="utf-8"))
    rows, nid = [], a.first_id
    for cid in sorted(staged):
        for rank, x in enumerate(sorted(staged[cid], key=lambda x: -x["price"]), 1):
            rows.append({"id": nid, "driver_id": cid, "title": x["title"], "grade": x["grade"], "price_usd": x["price"],
                         "sale_date": x["date"], "source": x["source"], "url": x["url"], "image_url": x["img"], "rank": rank,
                         "price_original": x.get("bid"), "buyer_premium": x.get("premium")})
            nid += 1
    os.makedirs(a.out, exist_ok=True)
    if not a.post:
        cols = ["driver_id", "title", "grade", "price_usd", "sale_date", "source", "url", "image_url", "rank", "price_original", "buyer_premium"]
        for i in range(0, len(rows), 400):
            sql = ("insert into pop_sales (" + ", ".join(cols) + ", status) values\n" +
                   ",\n".join("(" + ", ".join(q(r[c]) for c in cols) + ", 'approved')" for r in rows[i:i + 400]) + ";\n")
            open(os.path.join(a.out, f"insert_{i // 400 + 1:02d}.sql"), "w", encoding="utf-8").write(sql)
        print(f"{len(rows)} rows, ids {a.first_id}..{nid - 1}: SQL in {a.out}")
        return
    done, ids = post(rows, a.out)
    if done:
        written = rows[:done]
        prev = json.load(open(LOADED, encoding="utf-8")) if os.path.exists(LOADED) else {"loads": []}
        prev["loads"].append({"first_id": min(ids), "last_id": max(ids), "rows": done,
                              "undo": f"delete from pop_sales where id between {min(ids)} and {max(ids)};",
                              "keys": [f"{r['driver_id']}|{r['title']}|{num(r['price_usd'])}" for r in written]})
        json.dump(prev, open(LOADED, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    print(f"written {done} of {len(rows)} rows" + (f" (ids {min(ids)}..{max(ids)})" if ids else "") + ("" if done == len(rows) else "  -- STOPPED"))


if __name__ == "__main__":
    main()
