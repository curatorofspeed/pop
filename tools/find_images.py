#!/usr/bin/env python3
"""Photos (and links) for curated sales that have none -> tools/data/sale_images.json

    python3 -I tools/find_images.py --cache DIR [--offline]

The curated records in hub.html (each character's top sales and the feed) were typed in by hand: many have no
photo or link. For each one this looks for the SAME sale on Goldin or Fanatics Collect: same character, same
price (Goldin's hammer price, or hammer plus its 20% / 22% buyer's premium, which is what curated Goldin prices
quote), sold within four days of the record's date (or in its year when only the year is known). Only an exact
sale match is used: never a photo of another copy. tools/build_data.js applies the file to index-data.js."""
import argparse, json, os, re, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fetch_sales as F  # noqa: E402

ROOT = F.ROOT
OUT = os.path.join(ROOT, "tools", "data", "sale_images.json")
QUERIES = {   # what to search for each original character's sales
    "mickey-lorcana": ["Lorcana Mickey", "Brave Little Tailor"], "elsa-lorcana": ["Lorcana Elsa"], "stitch-lorcana": ["Lorcana Stitch"],
    "maleficent-lorcana": ["Lorcana Maleficent"], "buzz-lorcana": ["Lorcana Buzz Lightyear"],
    "mickey-disney": ["Mickey Mouse", "Walt Disney Mickey"], "stitch-disney": ["Stitch Disney", "Stitch In Costume", "Stitch Superfractor"], "elsa-disney": ["Elsa Disney"],
    "buzz": ["Buzz Lightyear"], "mcqueen": ["Lightning McQueen"], "harrypotter": ["Harry Potter Radcliffe", "Harry Potter", "Harry Potter Azkaban"],
    "marilyn": ["Marilyn Monroe", "Forever Linked"], "luke": ["Luke Skywalker", "Mark Hamill"], "vader": ["Darth Vader", "James Earl Jones"],
    "ahsoka": ["Ahsoka", "Rosario Dawson"], "grogu": ["Grogu"], "spiderman": ["Spider-Man", "Spider-Man Precious Metal Gems"],
    "wolverine": ["Wolverine", "Wolverine Precious Metal Gems", "Wolverine Hologram"],
    "deadpool": ["Deadpool", "Deadpool Precious Metal Gems"], "venom": ["Venom", "Venom Precious Metal Gems"], "maleficent": ["Maleficent"], "brucelee": ["Bruce Lee"],
    "lotr": ["Lord of the Rings"], "jurassic": ["Jurassic Park"],
}
okimg = lambda u: bool(re.match(r"^https?://[^/]+/[^?#]{4,}", u or ""))
key_of = lambda did, price, date: f"{did}|{round(float(price))}|{date or ''}"


def date_ok(rec_date, lot_date):
    if not rec_date or not lot_date:
        return False
    if re.fullmatch(r"\d{4}", rec_date):
        return lot_date[:4] == rec_date
    return F.same_day(rec_date, lot_date) or abs(_days(rec_date, lot_date)) <= 4


def _days(a, b):
    import datetime as dt
    try:
        return (dt.date.fromisoformat(a[:10]) - dt.date.fromisoformat(b[:10])).days
    except ValueError:
        return 999


def price_ok(rec_price, lot):
    p = float(rec_price)
    if lot["source"] == "goldin":
        h = lot["price"]
        return any(abs(p - x) <= 1.01 for x in (h, round(h * 1.2), round(h * 1.22), h * 1.2, h * 1.22))
    return abs(p - lot["price"]) <= 1.01


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", required=True)
    ap.add_argument("--offline", action="store_true")
    ap.add_argument("--pause", type=float, default=3.0)
    a = ap.parse_args()
    D, _ = F.load_data()
    urls, _have = F.existing_sales(D)
    # the database's rows, to skip curated records that already borrow a photo from their database twin
    rows = F.db_rows(D, "driver_id,title,price_usd,sale_date,image_url")

    def has_twin(did, e):
        p = round(float(e["price"]))
        return any(r["driver_id"] == did and okimg(r["image_url"]) and round(float(r["price_usd"])) == p and
                   (str(r["title"]).lower() == str(e.get("card", "")).lower() or (e.get("date") and r["sale_date"] and F.same_day(e["date"], r["sale_date"])))
                   for r in rows)

    need = {}
    for d in D["drivers"]:
        for e in d.get("top10") or []:
            if not okimg(e.get("img")) and not has_twin(d["id"], e):
                need.setdefault(d["id"], {})[key_of(d["id"], e["price"], e.get("date"))] = e
    for f in D.get("feed") or []:
        if not okimg(f.get("img")) and not has_twin(f["driver"], f):
            need.setdefault(f["driver"], {}).setdefault(key_of(f["driver"], f["price"], f.get("date")), f)
    total = sum(len(v) for v in need.values())
    print(f"{total} curated sales without a photo, {len(need)} characters", file=sys.stderr)

    found = json.load(open(OUT, encoding="utf-8")) if os.path.exists(OUT) else {}
    for did, recs in need.items():
        lots = {}
        for q in QUERIES.get(did, [F.base_name(next(x["name"] for x in D["drivers"] if x["id"] == did))]):
            for lot in F.goldin(q, a.cache, a.offline, max_lots=1000) + F.goldin(q, a.cache, a.offline, max_lots=600, cards_only=False):
                lots.setdefault(lot["key"], lot)
            for lot in F.Fanatics.search(q, a.cache, a.offline, a.pause, categories=r"non-?sports?|entertainment|trading card|card games|tcg"):
                lots.setdefault(lot["key"], lot)
        for key, e in recs.items():
            if key in found:
                continue
            src = (e.get("source") or "").lower()
            cands = [l for l in lots.values() if l["img"] and price_ok(e["price"], l) and date_ok(e.get("date") or "", l["date"] or "")
                     and (("goldin" in src and l["source"] == "goldin") or ("fanatics" in src and l["source"] == "fanatics")
                          or not any(s in src for s in ("goldin", "fanatics")))]
            if len(cands) == 1:
                l = cands[0]
                found[key] = {"img": l["img"], "url": l["url"], "title": l["title"], "source": l["source"], "price": l["price"], "date": l["date"]}
            elif len(cands) > 1:
                print(f"  ambiguous {key}: " + " | ".join(c["title"][:60] for c in cands), file=sys.stderr)
        print(f"  {did}: {sum(1 for k_ in recs if k_ in found)}/{len(recs)} matched ({len(lots)} lots searched)", file=sys.stderr)
    json.dump(found, open(OUT, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    left = [(k_, e) for v in need.values() for k_, e in v.items() if k_ not in found]
    print(f"matched {total - len(left)} of {total}; still no photo: {len(left)}", file=sys.stderr)
    for k_, e in left:
        print(f"  - {k_}  {e.get('source', '')[:20]:20} {e.get('card', '')[:90]}", file=sys.stderr)


if __name__ == "__main__":
    main()
