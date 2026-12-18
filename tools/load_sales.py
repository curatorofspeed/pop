#!/usr/bin/env python3
"""SQL to copy tools/data/staged_sales.json into the pop_sales table, if those sales should live in the database too.

    python3 -I tools/load_sales.py --first-id N --out DIR      (N = max(id)+1 of pop_sales)

The site doesn't need this: tools/build_data.js publishes the staged sales as data/sales.json, which the homepage
merges with the database's rows (and drops any it already has, by link). Writes DIR/insert_NN.sql (batches of 400
rows) and DIR/plan.json (the ids each row would take; undo: delete from pop_sales where id between <first> and
<last>). Ranks are 1..10 per character by price."""
import argparse, json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def q(v):
    if v is None or v == "":
        return "null"
    if isinstance(v, (int, float)):
        return repr(round(v, 2))
    return "'" + str(v).replace("'", "''") + "'"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--first-id", type=int, required=True, help="max(id)+1 of pop_sales")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    staged = json.load(open(os.path.join(ROOT, "tools", "data", "staged_sales.json"), encoding="utf-8"))
    rows, nid = [], a.first_id
    for cid in sorted(staged):
        for rank, x in enumerate(sorted(staged[cid], key=lambda x: -x["price"]), 1):
            rows.append({"id": nid, "driver_id": cid, "title": x["title"], "grade": x["grade"], "price_usd": x["price"],
                         "sale_date": x["date"], "source": x["source"], "url": x["url"], "image_url": x["img"], "rank": rank})
            nid += 1
    os.makedirs(a.out, exist_ok=True)
    cols = ["id", "driver_id", "title", "grade", "price_usd", "sale_date", "source", "url", "image_url", "rank"]
    files = []
    for i in range(0, len(rows), 400):
        chunk = rows[i:i + 400]
        sql = ("insert into pop_sales (" + ", ".join(cols) + ", status) values\n" +
               ",\n".join("(" + ", ".join(q(r[c]) for c in cols) + ", 'approved')" for r in chunk) + ";\n")
        f = os.path.join(a.out, f"insert_{i // 400 + 1:02d}.sql")
        open(f, "w", encoding="utf-8").write(sql)
        files.append(f)
    json.dump({"first_id": a.first_id, "last_id": nid - 1, "rows": len(rows),
               "undo": f"delete from pop_sales where id between {a.first_id} and {nid - 1};",
               "ids": {r["id"]: f"{r['driver_id']} | {r['source']} | {r['price_usd']} | {r['title'][:80]}" for r in rows}},
              open(os.path.join(a.out, "plan.json"), "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    print(f"{len(rows)} rows, ids {a.first_id}..{nid - 1}, {len(files)} files: " + " ".join(files))


if __name__ == "__main__":
    main()
