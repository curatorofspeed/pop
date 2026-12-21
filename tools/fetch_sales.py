#!/usr/bin/env python3
"""Verified sold prices for the characters added from the set checklists -> a staging file to review.

    python3 -I tools/fetch_sales.py --cache DIR [--only id,id] [--no-fanatics] [--offline]

Sources: Goldin's sold lots (cards only: item_type Single Cards / Signed Cards) and Fanatics Collect's public
sales history (settled, paid sales; category Non-Sport). Every lot found by any search goes into one pool, and
each lot is given to exactly one character:
  - the title must name the character (word boundaries; aliases below) and carry franchise evidence
    (Marvel / Star Wars / Disney / Pixar words, film titles); generic names need their film (Joy -> Inside Out)
  - a name inside a longer tracked name doesn't count ("Spider-Man" inside "Spider-Man Noir", "Yoda" in "Baby Yoda")
  - set and film titles that are also character names are masked first ("The Book of Boba Fett")
  - with several characters left, the last one named wins: titles lead with the set, the subject comes after
  - lots, sealed product, customs and reprints are dropped; Lorcana cards stay off the Disney characters
    (the Index tracks Lorcana as single cards)
Only characters from tools/data/characters.json get rows; a lot that belongs to one of the original 24 is skipped.
Writes tools/data/staged_sales.json (top 10 by price per character) and a review listing next to it.
Responses are cached in --cache so a re-run doesn't hit the sites again (--offline: cache only)."""
import argparse, hashlib, json, math, os, re, subprocess, sys, time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
GOLDIN_API = "https://d1wu47wucybvr3.cloudfront.net/api/lots_v2"
GOLDIN_IMG = "https://d2tt46f3mh26nl.cloudfront.net/public/Lots"


def goldin_img(lot_id, name):
    """a Goldin lot's photo: <lot path>/<image name>@1x -- or, when the photo is hosted by PSA, the image name is
    already its full address ("https://d1htnxwo4o0jhw.cloudfront.net/cert/.../small/x.jpg") and is the photo as it is
    (gluing the lot path on made 28 broken photos; mended by tools/fix_goldin_images.py, Dec 2026)"""
    if not name:
        return None
    if re.match(r"https?://", name):
        return re.sub(r"@1x$", "", name)
    return f"{GOLDIN_IMG}/{lot_id}/{name}@1x" if lot_id else None
FAN_API = "https://sales-history-api.services.fanaticscollect.com/api/v1/pub/sales"
MIN_PRICE = 25
KEEP = 10

# extra ways titles name a character (ids from index-data.js)
ALIASES = {
    "spiderman": ["Peter Parker"], "wolverine": ["Logan"], "grogu": ["Baby Yoda", "The Child"],
    "darth-maul": ["Maul"], "emperor-palpatine": ["Palpatine", "Darth Sidious"], "leia-organa": ["Princess Leia", "Leia"],
    "obi-wan-kenobi": ["Obi-Wan", "Ben Kenobi"], "the-mandalorian": ["Mandalorian", "Din Djarin", "Mando"],
    "clone-captain-rex": ["Captain Rex"], "padme-amidala": ["Padme", "Padmé Amidala", "Padmé"],
    "grand-admiral-thrawn": ["Thrawn"], "jabba-the-hutt": ["Jabba"], "supreme-leader-snoke": ["Snoke"],
    "count-dooku": ["Dooku"], "general-grievous": ["Grievous"], "jar-jar-binks": ["Jar Jar Binks", "Jar Jar"],
    "c-3po": ["C3PO", "C-3P0"], "r2-d2": ["R2D2", "R2-D2"], "bb-8": ["BB8"], "k-2so": ["K2SO", "K-2SO"],
    "ig-88": ["IG88"], "l3-37": ["L3-37"], "qui-gon-jinn": ["Qui-Gon"], "bo-katan-kryze": ["Bo-Katan"],
    "chirrut-imwe": ["Chirrut"], "the-grand-inquisitor": ["Grand Inquisitor"], "the-armorer": ["Armorer"],
    "professor-x": ["Professor Xavier", "Charles Xavier"], "doctor-strange": ["Dr. Strange", "Dr Strange"],
    "doctor-doom": ["Dr. Doom", "Dr Doom"], "doctor-octopus": ["Dr. Octopus", "Doc Ock", "Doctor Octopus"],
    "mister-fantastic": ["Mr. Fantastic", "Mr Fantastic"], "mister-sinister": ["Mr. Sinister", "Mr Sinister"],
    "ms-marvel": ["Kamala Khan"], "modok": ["MODOK", "M.O.D.O.K"], "sp-dr": ["SP//DR", "SP//dr"],
    "winnie-the-pooh": ["Winnie-the-Pooh", "Pooh"], "star-lord": ["Starlord", "Star Lord"],
    "the-thing": ["Thing"], "spider-man-2099": ["Miguel O'Hara"], "ghost-spider": ["Spider-Gwen", "Gwen Stacy"],
    "winter-soldier": ["Bucky Barnes"], "war-machine": ["James Rhodes"], "x-23": ["Laura Kinney"],
    "mike-wazowski": ["Mike Wazowski"], "jack-jack-parr": ["Jack-Jack"], "violet-parr": ["Violet Parr"],
    "eve": ["EVE"], "luca-paguro": ["Luca"], "alberto-scorfano": ["Alberto"],
}
# actors who sign for the character (autographs often name only the actor); same-franchise evidence still applies
ACTORS = {
    "luke": ["Mark Hamill"], "darth-vader": ["James Earl Jones", "David Prowse"], "han-solo": ["Harrison Ford"],
    "leia-organa": ["Carrie Fisher"], "obi-wan-kenobi": ["Ewan McGregor", "Alec Guinness"], "the-mandalorian": ["Pedro Pascal"],
    "fennec-shand": ["Ming-Na Wen"], "moff-gideon": ["Giancarlo Esposito"], "greef-karga": ["Carl Weathers"], "rey": ["Daisy Ridley"],
    "finn": ["John Boyega"], "kylo-ren": ["Adam Driver"], "poe-dameron": ["Oscar Isaac"], "cassian-andor": ["Diego Luna"],
    "jyn-erso": ["Felicity Jones"], "lando-calrissian": ["Billy Dee Williams", "Donald Glover"], "emperor-palpatine": ["Ian McDiarmid"],
    "yoda": ["Frank Oz"], "c-3po": ["Anthony Daniels"], "chewbacca": ["Peter Mayhew", "Joonas Suotamo"], "mace-windu": ["Samuel L. Jackson"],
    "qui-gon-jinn": ["Liam Neeson"], "darth-maul": ["Ray Park"], "bo-katan-kryze": ["Katee Sackhoff"], "qira": ["Emilia Clarke"],
    "padme-amidala": ["Natalie Portman"], "count-dooku": ["Christopher Lee"], "general-hux": ["Domhnall Gleeson"],
    "captain-phasma": ["Gwendoline Christie"], "rose-tico": ["Kelly Marie Tran"], "maz-kanata": ["Lupita Nyong'o"],
    "luthen-rael": ["Stellan Skarsgård", "Stellan Skarsgard"], "mon-mothma": ["Genevieve O'Reilly"], "dedra-meero": ["Denise Gough"],
    "saw-gerrera": ["Forest Whitaker"], "chirrut-imwe": ["Donnie Yen"], "k-2so": ["Alan Tudyk"], "baylan-skoll": ["Ray Stevenson"],
    "shin-hati": ["Ivanna Sakhno"], "morgan-elsbeth": ["Diana Lee Inosanto"], "sabine-wren": ["Natasha Liu Bordizzo"],
    "the-armorer": ["Emily Swallow"], "koska-reeves": ["Mercedes Varnado", "Sasha Banks"], "cobb-vanth": ["Timothy Olyphant"],
    "jar-jar-binks": ["Ahmed Best"], "supreme-leader-snoke": ["Andy Serkis"], "zorii-bliss": ["Keri Russell"], "boba-fett": ["Jeremy Bulloch"],
    "iron-man": ["Robert Downey Jr", "Robert Downey"], "captain-america": ["Chris Evans"], "thor": ["Chris Hemsworth"],
    "loki": ["Tom Hiddleston"], "hulk": ["Mark Ruffalo"], "black-widow": ["Scarlett Johansson"], "black-panther": ["Chadwick Boseman"],
    "doctor-strange": ["Benedict Cumberbatch"], "scarlet-witch": ["Elizabeth Olsen"], "vision": ["Paul Bettany"],
    "falcon": ["Anthony Mackie"], "winter-soldier": ["Sebastian Stan"], "captain-marvel": ["Brie Larson"], "thanos": ["Josh Brolin"],
    "star-lord": ["Chris Pratt"], "gamora": ["Zoe Saldana", "Zoe Saldaña"], "hawkeye": ["Jeremy Renner"], "ant-man": ["Paul Rudd"],
    "war-machine": ["Don Cheadle"], "nick-fury": ["Samuel L. Jackson"], "shang-chi": ["Simu Liu"], "moon-knight": ["Oscar Isaac"],
    "ms-marvel": ["Iman Vellani"], "she-hulk": ["Tatiana Maslany"], "daredevil": ["Charlie Cox"], "kate-bishop": ["Hailee Steinfeld"],
    "agatha-harkness": ["Kathryn Hahn"], "happy-hogan": ["Jon Favreau"], "professor-x": ["Patrick Stewart", "James McAvoy"],
    "magneto": ["Ian McKellen", "Michael Fassbender"], "x-23": ["Dafne Keen"], "blade": ["Wesley Snipes", "Mahershala Ali"],
    "jessica-jones": ["Krysten Ritter"], "luke-cage": ["Mike Colter"], "iron-fist": ["Finn Jones"], "kingpin": ["Vincent D'Onofrio"],
    "doctor-octopus": ["Alfred Molina"], "green-goblin": ["Willem Dafoe"], "electro": ["Jamie Foxx"], "vulture": ["Michael Keaton"],
    "mysterio": ["Jake Gyllenhaal"], "lizard": ["Rhys Ifans"], "carnage": ["Woody Harrelson"], "ikaris": ["Richard Madden"],
    "groot": ["Vin Diesel"], "mantis": ["Pom Klementieff"], "grandmaster": ["Jeff Goldblum"], "sentry": ["Lewis Pullman"],
    "baron-zemo": ["Daniel Brühl", "Daniel Bruhl"], "taskmaster": ["Olga Kurylenko"], "mister-fantastic": ["Pedro Pascal"],
    "invisible-woman": ["Vanessa Kirby", "Jessica Alba"], "the-thing": ["Ebon Moss-Bachrach"], "human-torch": ["Joseph Quinn"],
    "galactus": ["Ralph Ineson"], "silver-surfer": ["Julia Garner"], "ultron": ["James Spader"], "adam-warlock": ["Will Poulter"],
    "america-chavez": ["Xochitl Gomez"], "ironheart": ["Dominique Thorne"], "wiccan": ["Joe Locke"], "clea": ["Charlize Theron"],
    "mystique": ["Jennifer Lawrence", "Rebecca Romijn"], "cyclops": ["James Marsden"], "beast-marvel": ["Kelsey Grammer", "Nicholas Hoult"],
    "gambit": ["Channing Tatum"], "nightcrawler": ["Alan Cumming"], "domino": ["Zazie Beetz"], "elektra": ["Jennifer Garner", "Elodie Yung"],
    "rhino": ["Paul Giamatti"], "scorpion": ["Michael Mando"], "shocker": ["Bokeem Woodbine"],
    "spiderman": ["Tom Holland", "Tobey Maguire", "Andrew Garfield"], "wolverine": ["Hugh Jackman"], "deadpool": ["Ryan Reynolds"],
    "venom": ["Tom Hardy"],
}
# generic names: the title must also carry this (their film), or the match doesn't count
NEEDS = {
    "joy": r"Inside Out", "sadness": r"Inside Out", "rex": r"Toy Story", "hamm": r"Toy Story", "jessie": r"Toy Story",
    "slinky-dog": r"Toy Story", "woody": r"Toy Story", "lady": r"Lady (?:and|&) the Tramp", "tramp": r"Lady (?:and|&) the Tramp",
    "flash": r"Zootopia", "remy": r"Ratatouille", "miguel": r"\bCoco\b", "russell": r"\bUp\b|Pixar", "22": r"\bSoul\b",
    "joe-gardner": r"\bSoul\b", "sven": r"Frozen", "sisu": r"Raya", "eve": r"WALL-?E", "beast-disney": r"Beauty (?:and|&) the Beast",
    "alice": r"Wonderland|Alice in", "luca-paguro": r"\bLuca\b.*(?:Pixar|Disney)|(?:Pixar|Disney).*\bLuca\b",
    "alberto-scorfano": r"Luca|Pixar", "lizard": r"Spider-Man|Marvel", "nova": r"Marvel|Richard Rider|Sam Alexander",
    "vision": r"Marvel|Avengers|WandaVision", "the-thing": r"Fantastic Four|Marvel", "chopper": r"Star Wars|Rebels",
    "rey": r"Star Wars", "finn": r"Star Wars", "jawa": r"Star Wars", "porg": r"Star Wars", "eve-pixar": r"WALL",
}
# a different person under the character's name
EXCLUDE = {
    "spiderman": r"Spider-Man 2099|Spider-Man Noir|Spider-Man India|Spider-Ham|Spider-Gwen",
    "venom": r"Anti-Venom|She-Venom|Kid Venom|Agent Venom", "wolverine": r"Laura Kinney|X-23|Old Man Logan|Daniel Logan",
    "deadpool": r"Lady Deadpool|Deadpool 2099|Dogpool|Kidpool", "hulk": r"Red Hulk|She-Hulk|Hulkling|Maestro|Hulk Hogan",
    "thor": r"Thor Odinson Jane|Jane Foster|Throg", "yoda": r"Baby Yoda", "captain-america": r"Captain America: Sam",
    "black-panther": r"Wakanda Forever", "iron-man": r"Iron Man 2020|Iron Man Armor Wars",
    "blade": r"Shaves?|Razor", "juggernaut": r"Kid Juggernaut",
}
# set, film and series titles that are also character names: masked before matching when another character is named
MASK = [r"Falcon (?:and|&) the Winter Soldier", r"Book of Boba Fett", r"Journey of the Mandalorian",
        r"(?:Star Wars:?|Topps|Chrome|Finest|Galaxy)\s+The Mandalorian(?::?\s+(?:Season \d|S\d|Beskar Edition|Beskar))?", r"Star Wars:? Obi-Wan Kenobi",
        r"Shang-Chi and the Legend of the Ten Rings", r"Guardians of the Galaxy", r"Spider-Verse",
        r"Lady (?:and|&) the Tramp", r"Beauty (?:and|&) the Beast", r"Alice in Wonderland", r"Raya (?:and|&) the Last Dragon",
        r"Ant-Man (?:and|&) the Wasp", r"Doctor Strange in the Multiverse of Madness",
        r"Thor:? (?:Love (?:and|&) Thunder|Ragnarok|The Dark World)", r"Captain America:? (?:The First Avenger|The Winter Soldier|Civil War|Brave New World)",
        r"(?:Marvel )?(?:Metal Universe|Fleer Ultra|Ultra|Fleer Retro|Upper Deck|Topps Chrome|Topps|SkyBox|Impel)\s+(?:Marvel\s+)?(?:Spider-Man|Deadpool|Venom|Wolverine|Thor|Iron Man|Black Panther|Doctor Strange|Black Widow|Eternals|Loki|Hawkeye|Moon Knight|Ms\. Marvel|She-Hulk|Daredevil|Captain America|Ant-Man)\b(?! #)",
        r"Star Wars:? (?:Andor|Ahsoka|Obi-Wan Kenobi|The Acolyte|Skeleton Crew|The Bad Batch|Rebels|Resistance)\b",
        r"Inside Out 2?", r"Toy Story \d?", r"Wreck-It Ralph 2",
        # 2025 Topps Chrome Disney parallels named after Mickey: the card's subject is someone else
        r"Mickey Mouse (?:Red (?:&|and) Black Refractor|Black (?:&|and) White Shimmer)"]
EVIDENCE = {
    "marvel": r"Marvel|X-Men|Spider|Avengers|Fantastic Four|Guardians|Deadpool|Wolverine|Iron Man|Captain America|\bThor\b|Hulk|Black Panther|Venom|Eternals|\bLoki\b|WandaVision|Daredevil|Defenders|Inhumans|S\.?H\.?I\.?E\.?L\.?D|Shang-Chi|Moon Knight|Hawkeye|Rittenhouse|Fleer Ultra|Metal Universe|Impel|SkyBox Masterpieces|Masterpieces|Thunderbolts",
    "starwars": r"Star Wars|Mandalorian|\bAndor\b|Ahsoka|Clone Wars|Bad Batch|Rogue One|Empire Strikes|Return of the Jedi|Phantom Menace|Attack of the Clones|Revenge of the Sith|Force Awakens|Last Jedi|Rise of Skywalker|Obi-Wan|Boba Fett|Galaxy'?s Edge|\bRebels\b|High Republic|Acolyte|Skeleton Crew|\bSolo\b|Jedi|Sith|Lucasfilm",
    "disney": r"Disney|Pixar|Kakawow|\bWalt\b|Frozen|Lion King|Aladdin|Little Mermaid|Beauty (?:and|&) the Beast|Cinderella|Snow White|Peter Pan|Pinocchio|Fantasia|Dumbo|Bambi|Jungle Book|Lady (?:and|&) the Tramp|Mulan|Moana|Tangled|Encanto|Zootopia|Big Hero 6|Wreck-It Ralph|Winnie the Pooh|Wonderland|Raya|Hercules|Pocahontas|Sleeping Beauty|Kingdom Hearts|Mickey|Minnie|Goofy|Donald Duck|Toy Story|Inside Out|Finding (?:Nemo|Dory)|Ratatouille|\bUp\b|\bSoul\b|\bCoco\b|\bLuca\b|WALL-?E|Incredibles|Monsters,? Inc|\bCars\b",
}
EVIDENCE["pixar"] = EVIDENCE["disney"]
NOT_IN = {"disney": r"Star Wars|Marvel|Lorcana", "pixar": r"Star Wars|Marvel|Lorcana", "marvel": r"Star Wars|Lorcana", "starwars": r"Lorcana|Marvel"}
# comics, not cards: CGC's comic grades (9.8, 9.6...) or a comic's wording with no card maker in the title
COMIC = re.compile(r"\bCGC\s+(?:\d\.[2468]|[1-9]\.0)\b|\bCBCS\b|\bcomic(?:s| book)?\b(?!.*\b(?:topps|fleer|skybox|upper deck|impel|card|cards|masterpieces|chrome|refractor|metal|rittenhouse|kakawow|panini|sketch|cuts?)\b)", re.I)
JUNK = re.compile(r"\b(?:lot of|lots?\b|\d+\s*-?\s*card lot|complete (?:base )?set|factory set|master set|team set|"
                  r"hobby box|blaster|sealed|wax (?:box|pack)|unopened|case\b|binder|custom|proxy|reprint|fan[- ]?made|"
                  r"aceo|novelty|unlicensed|sticker album|album|poster|figure|funko|comic book|cgc \d+(?:\.\d)? .*comics?|piggybanx|"
                  r"collection \(|\(\d+ different\)|different\) -|\(\d+\)\s*[-\u2013]|complete\b.{0,40}\bset\b)", re.I)
# a card made for a group (triple / quad autographs, autograph books) belongs to nobody in particular
ENSEMBLE = re.compile(r"\b(?:triple|trio|quad|quadruple|six|eight|multi[- ]signed|book card|booklet|ultimate book)\b", re.I)


def load_data():
    raw = open(os.path.join(ROOT, "index-data.js"), encoding="utf-8").read()
    D = json.loads(raw[raw.index("=") + 1:].strip().rstrip(";"))
    new = {c["id"] for c in json.load(open(os.path.join(ROOT, "tools", "data", "characters.json"), encoding="utf-8"))}
    return D, new


def db_rows(D, select):
    """Every pop_sales row the site can read (its public key), a page at a time: the API stops at 1,000 rows a request."""
    out, off = [], 0
    while True:
        url = D["supabaseUrl"].rstrip("/") + f"/rest/v1/pop_sales?select={select}&order=id&limit=1000&offset={off}"
        r = subprocess.run(["curl", "-s", "-m", "30", url, "-H", "apikey: " + D["supabaseAnonKey"],
                            "-H", "Authorization: Bearer " + D["supabaseAnonKey"]], capture_output=True, text=True)
        rows = json.loads(r.stdout)
        if not isinstance(rows, list):
            sys.exit("could not read pop_sales: " + r.stdout[:200])
        out += rows
        if len(rows) < 1000:
            return out
        off += 1000


def existing_sales(D):
    """Every sale the Index already has: the database's rows (read with the site's public key) and the curated
    records in index-data.js. A staged lot with the same link, or the same price within two days, is skipped."""
    rows = db_rows(D, "url,price_usd,sale_date")
    urls = {link_key(x["url"]) for x in rows if x.get("url")}
    # sales taken off the Index on purpose (duplicates, tools/data/removed_sales.json): never staged again
    removed = os.path.join(ROOT, "tools", "data", "removed_sales.json")
    if os.path.exists(removed):
        rec = json.load(open(removed, encoding="utf-8"))
        urls |= {link_key(u) for u in rec.get("urls") or []}
        # some rows have no link (Fanatics gives none now and then): those are known by title and price
        urls |= {f"title:{(r.get('title') or '').strip().lower()}|{round(float(r['price_usd']), 2)}" for r in rec.get("db_rows") or []}
    seen = [(round(float(x["price_usd"])), x.get("sale_date") or "") for x in rows if x.get("price_usd") is not None]
    for d in D["drivers"]:
        for e in d.get("top10") or []:
            seen.append((round(float(e.get("price") or 0)), e.get("date") or ""))
            if e.get("url"):
                urls.add(link_key(e["url"]))
    for f in D.get("feed") or []:
        seen.append((round(float(f.get("price") or 0)), f.get("date") or ""))
    return urls, seen


def same_day(a, b):
    import datetime as dt
    try:
        return abs((dt.date.fromisoformat(a[:10]) - dt.date.fromisoformat(b[:10])).days) <= 2
    except ValueError:
        return False


def base_name(n):
    return re.split(r"\s+[\u2014\u2013]\s+", n)[0].strip()


def matcher_words(d):
    return [base_name(d["name"])] + ALIASES.get(d["id"], []) + ACTORS.get(d["id"], [])


def rx_words(words):
    return re.compile(r"(?<![A-Za-z0-9])(?:" + "|".join(re.escape(w) for w in sorted(words, key=len, reverse=True)) + r")(?![A-Za-z0-9])", re.I)


class Assigner:
    def __init__(self, drivers):
        self.cands = []
        for d in drivers:
            if d["tier"] not in EVIDENCE:      # Lorcana single cards, Harry Potter, LOTR...: not matched here
                continue
            words = matcher_words(d)
            short = all(len(w) <= 2 or w.isdigit() for w in words)
            self.cands.append({"d": d, "re": rx_words(words), "short": short,
                               "ex": re.compile(EXCLUDE[d["id"]], re.I) if d["id"] in EXCLUDE else None,
                               "need": re.compile(NEEDS[d["id"]], re.I) if d["id"] in NEEDS else None,
                               "ev": re.compile(EVIDENCE[d["tier"]], re.I), "no": re.compile(NOT_IN[d["tier"]], re.I)})
        self.mask = [re.compile(m, re.I) for m in MASK]

    def _hits(self, title):
        hits = []
        for c in self.cands:
            if c["no"].search(title):
                continue
            if c["ex"] and c["ex"].search(title):
                continue
            if c["short"]:   # "22": only as a whole word right after a card number or before "Soul"
                spans = [m.span() for m in re.finditer(r"(?<=#)\s*22\b|(?<![\w#/])22(?=\s+(?:Soul|Pixar|Disney))", title)]
            else:
                spans = [m.span() for m in c["re"].finditer(title)]
            if not spans:
                continue
            rest = title   # the franchise evidence has to be somewhere other than the name itself ("Hulk Hogan")
            for a_, b_ in spans:
                rest = rest[:a_] + " " * (b_ - a_) + rest[b_:]
            if not c["ev"].search(rest) or (c["need"] and not c["need"].search(rest)):
                continue
            hits.append((c, spans))
        # a name inside a longer tracked name's match doesn't count
        keep = []
        for c, spans in hits:
            own = [s for s in spans if not any(o is not c and any(t[0] <= s[0] and s[1] <= t[1] and (t[1] - t[0]) > (s[1] - s[0])
                                                                   for t in os_) for o, os_ in hits)]
            if own:
                keep.append((c, own))
        return keep

    def assign(self, title):
        """-> (driver, every character named) or (None, ...)"""
        hits = self._hits(title)
        masked = title
        for m in self.mask:
            masked = m.sub(lambda x: " " * len(x.group(0)), masked)
        if hits and masked != title:
            mh = self._hits(masked)
            # with the set and film titles blanked out, who is left is the card's subject; if nobody is, the only
            # name was the set's ("The Mandalorian Beskar Edition ... Uncertain Negotiation") and the card is nobody's
            mine = [h for h in hits if any(masked[a_:b_].strip() for a_, b_ in h[1])]
            hits = mh if mh else mine
        if not hits:
            return None, []
        last = max(hits, key=lambda h: max(s[1] for s in h[1]))
        return last[0]["d"], [h[0]["d"]["id"] for h in hits]


def grade_of(title, svc=None, g=None):
    if svc:
        svc = re.sub(r"/DNA$", "", svc.strip(), flags=re.I) or None
    if svc:
        if re.search(r"\b" + re.escape(svc) + r"\s+(?:AUTH|AUTHENTIC)\b", title, re.I) and not g:
            return f"{svc} Authentic"
        if g not in (None, "", 0):
            return f"{svc} " + (("%g" % g) if isinstance(g, (int, float)) else str(g))
    m = re.search(r"\b(PSA|BGS|SGC|CGC|CSG|TAG|HGA|Beckett)\b(?:/DNA)?[\s\-]+(?:[A-Z][A-Za-z\-\+/]*\s+){0,3}(10|[1-9](?:\.5)?)\b", title)
    if m:
        return f"{'BGS' if m.group(1) == 'Beckett' else m.group(1)} {m.group(2)}"
    m = re.search(r"\b(PSA|BGS|SGC|CGC)\b(?:/DNA)?\s+(?:Authentic|Auth)\b", title, re.I)
    if m:
        return f"{m.group(1).upper()} Authentic"
    return "Raw"


def curl_json(args, cache, key, offline):
    path = os.path.join(cache, hashlib.sha1(key.encode()).hexdigest() + ".json")
    if os.path.exists(path):
        return json.load(open(path, encoding="utf-8")), True
    if offline:
        return None, True
    r = subprocess.run(["curl", "-s", "-m", "40", "-w", "\n%{http_code}", "-A", UA] + args, capture_output=True, text=True)
    body, _, code = r.stdout.rpartition("\n")
    if code != "200":
        return {"_status": code}, False
    try:
        data = json.loads(body)
    except ValueError:
        return {"_status": "badjson"}, False
    json.dump(data, open(path, "w", encoding="utf-8"))
    return data, False


GOLDIN_MIN_BP_FROM = "2024-06-22T00:00:00"   # Goldin auction lots ending after this pay at least $19 premium


def paid_price(bid, premium, end=None, fixed=False):
    """What the buyer paid at Goldin, as goldin.co shows it on the lot page (its calculateBuyersPremium): the winning
    bid plus Goldin's buyer's premium -- and on auction lots ending after 2024-06-22 the premium is at least $19: a bid
    under $86.36 pays bid + $19 (Goldin's own cut-off, whatever the lot's rate). Fixed Price lots have no minimum.
    Rounded half-up to the dollar (the same rule as F1's radar, paid_price in f1_radar_worker.py). None when there's
    no positive premium."""
    try:
        bp, bid = float(premium), float(bid)
    except (TypeError, ValueError):
        return None
    if bp <= 0 or bid <= 0:
        return None
    e = str(end or "").strip().replace(" ", "T")
    after = not e or (e[:19] > GOLDIN_MIN_BP_FROM if len(e) > 10 else e >= GOLDIN_MIN_BP_FROM[:10])
    if not fixed and bid < 86.36 and after:
        return int(math.floor(bid + 19 + 0.5))
    return int(math.floor(bid * (100 + bp) / 100 + 0.5))


def goldin(query, cache, offline, max_lots=600, cards_only=True):
    """Goldin's sold lots for a keyword. cards_only filters to Goldin's Single/Signed Cards item types -- but Goldin
    filed some older lots (2022) under other types, so the photo search looks without the filter."""
    out, frm = [], 0
    while frm < max_lots:
        body = {"search": {"keyword": query, "size": 100, "from": frm, "hasAnalyticsConsent": False,
                           "queryType": "Featured", "show_only": "Sold"}}
        if cards_only:
            body["search"]["item_type"] = ["Single Cards", "Signed Cards"]
        data, cached = curl_json(["-X", "POST", GOLDIN_API, "-H", "Content-Type: application/json", "-H", "Origin: https://goldin.co",
                                  "-H", "Referer: https://goldin.co/", "--data", json.dumps(body)], cache, "goldin|" + json.dumps(body), offline)
        if not data or "_status" in data:
            if data:
                print(f"  goldin {query!r} from {frm}: HTTP {data['_status']}", file=sys.stderr)
            break
        sa = data.get("searchalgolia") or {}
        lots = sa.get("lots") or []
        for l in lots:
            if l.get("status") != "Completed_Sold" or l.get("current_price") is None or not l.get("meta_slug"):
                continue
            lid, img = l.get("lot_id"), l.get("primary_image_name")
            # sold prices are what the buyer paid (winning bid + buyer's premium), as on F1 since Dec 18 2026
            bid = float(l["current_price"])
            paid = paid_price(bid, l.get("buyer_premium"), l.get("end_timestamp"), l.get("auction_type") == "Fixed_Price")
            out.append({"source": "goldin", "key": "goldin:" + l["meta_slug"], "title": (l.get("title") or "").strip(),
                        "price": paid if paid is not None else bid, "bid": bid if paid is not None else None,
                        "premium": float(l["buyer_premium"]) if paid is not None else None,
                        "date": (l.get("end_timestamp") or "")[:10] or None,
                        "url": "https://goldin.co/item/" + l["meta_slug"],
                        "img": goldin_img(lid, img), "grade": None})
        frm += 100
        if len(lots) < 100 or frm >= (sa.get("total") or 0):
            break
        if not cached:
            time.sleep(0.4)
    return out


def fanatics_url(r):
    """A Fanatics sales-history record -> its sale page, built the way sales-history.fanaticscollect.com links its own
    rows: www.fanaticscollect.com/buy-now/<listingUuid> for marketplace sales (marketplaceSource 'bo'), /weekly/ or
    /premier/<listingUuid> for auctions (pages show "SOLD <date> $<price>"). sales-history.fanaticscollect.com/item/<uuid>
    (used until Dec 2026) now 404s. Legacy PWCC-era FIXED / MONTHLY / FLASH listings have no page left: None."""
    uid, at = r.get("listingUuid"), (r.get("auctionType") or "").upper()
    if not uid:
        return None
    if (r.get("marketplaceSource") or "").lower() == "bo":
        return f"https://www.fanaticscollect.com/buy-now/{uid}"
    if at in ("WEEKLY", "PREMIER"):
        return f"https://www.fanaticscollect.com/{at.lower()}/{uid}"
    return None


FAN_LINK = re.compile(r"fanaticscollect\.com/(?:item|weekly|premier|buy-now)/([0-9a-f-]{36})", re.I)


def link_key(u):
    """One key per sale link: a Fanatics sale is its listing id, whichever link form it was stored under."""
    m = FAN_LINK.search(u or "")
    return "fanatics:" + m.group(1).lower() if m else u


class Fanatics:
    blocked = False

    @classmethod
    def search(cls, query, cache, offline, pause, categories=r"non-?sports?|entertainment|trading card"):
        if cls.blocked:
            return []
        args = ["-G", FAN_API, "--data-urlencode", "title=" + query, "--data-urlencode", "sort=purchasePrice,desc",
                "--data-urlencode", "page=0", "--data-urlencode", "size=100",
                "-H", "Accept: application/json, text/plain, */*", "-H", "Origin: https://sales-history.fanaticscollect.com",
                "-H", "Referer: https://sales-history.fanaticscollect.com/"]
        for attempt in range(3):
            data, cached = curl_json(args, cache, "fanatics|" + query, offline)
            if data and data.get("_status") in ("403", "429"):
                wait = 120 * (attempt + 1)
                print(f"  fanatics refused ({data['_status']}) at {query!r}: waiting {wait}s", file=sys.stderr)
                time.sleep(wait)
                continue
            break
        else:
            cls.blocked = True
            print("  fanatics: still refusing, stopping Fanatics for this run", file=sys.stderr)
            return []
        if not cached:
            time.sleep(pause)
        if not data or "_status" in data:
            return []
        out = []
        for r in (data.get("_embedded") or {}).get("SalesRecords") or []:
            if (r.get("paymentStatus") or "").lower() != "paid":
                continue
            if not re.search(categories, r.get("category") or "", re.I):
                continue
            try:
                price = float(r.get("purchasePrice"))
            except (TypeError, ValueError):
                continue
            sd = (r.get("soldDate") or "")[:10] or None
            uid = r.get("listingUuid")
            out.append({"source": "fanatics", "key": "fanatics:" + str(r.get("id")), "title": (r.get("title") or "").strip(),
                        "price": price, "date": sd, "url": fanatics_url(r), "uid": uid,
                        "img": r.get("mediumImage1") or r.get("smallImage1") or r.get("thumbnailImage1"),
                        # the title's own grade first (the API's grade field is off now and then: "RAW 8", 9.6 for a 9.5)
                        "grade": (lambda t, g: g if g != "Raw" else grade_of(t, (r.get("gradingService") or "").strip() or None, r.get("grade")))(
                            r.get("title") or "", grade_of(r.get("title") or ""))})
        return out


# what to type into the sites' search boxes (default: the character's name)
QUERY = {"22": ["Soul 22", "22 Soul"], "joy": ["Inside Out Joy"], "sadness": ["Inside Out Sadness"], "rex": ["Toy Story Rex"],
         "hamm": ["Toy Story Hamm"], "lady": ["Lady and the Tramp"], "tramp": ["Lady and the Tramp"], "flash": ["Zootopia Flash"],
         "remy": ["Ratatouille Remy"], "miguel": ["Coco Miguel"], "russell": ["Up Russell"], "sven": ["Frozen Sven"],
         "eve": ["WALL-E EVE"], "beast-disney": ["Beauty and the Beast Beast"], "beast-marvel": ["Beast X-Men", "Beast Marvel"],
         "modok": ["MODOK", "M.O.D.O.K."], "sp-dr": ["SP//dr"], "the-thing": ["The Thing Marvel"],
         "vision": ["Vision Marvel"], "nova": ["Nova Marvel"], "blade": ["Blade Marvel"], "flash-marvel": ["Flash Marvel"]}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", required=True)
    ap.add_argument("--only")
    ap.add_argument("--no-fanatics", action="store_true")
    ap.add_argument("--offline", action="store_true")
    ap.add_argument("--pause", type=float, default=3.0)
    a = ap.parse_args()
    os.makedirs(a.cache, exist_ok=True)
    D, new = load_data()
    drivers = D["drivers"]
    have_urls, have = existing_sales(D)
    byid = {d["id"]: d for d in drivers}
    targets = [d for d in drivers if d["id"] in new and (not a.only or d["id"] in a.only.split(","))]
    A = Assigner(drivers)

    pool = {}
    for i, d in enumerate(targets, 1):
        qs = QUERY.get(d["id"], [base_name(d["name"])])
        n0 = len(pool)
        for q in qs:
            for lot in goldin(q, a.cache, a.offline):
                pool.setdefault(lot["key"], lot)
            if not a.no_fanatics:
                for lot in Fanatics.search(q, a.cache, a.offline, a.pause):
                    pool.setdefault(lot["key"], lot)
        print(f"[{i}/{len(targets)}] {d['id']}: pool {len(pool)} (+{len(pool) - n0})", file=sys.stderr, flush=True)

    per, dropped = {}, {"junk": 0, "cheap": 0, "nobody": 0, "original": 0, "already": 0}
    for lot in pool.values():
        t = lot["title"]
        p = round(lot["price"])
        # already on the Index (database or curated records): it keeps its place in the character's top 10 below,
        # so a re-run doesn't fill the board with the next sales down, but it isn't staged again
        already = link_key(lot["url"]) in have_urls or (lot.get("uid") and "fanatics:" + lot["uid"].lower() in have_urls) or f"title:{t.strip().lower()}|{round(lot['price'], 2)}" in have_urls or any(p == hp and lot["date"] and hd and same_day(lot["date"], hd) for hp, hd in have)
        if JUNK.search(t) or COMIC.search(t):
            dropped["junk"] += 1
            continue
        if lot["price"] < MIN_PRICE:
            dropped["cheap"] += 1
            continue
        d, named = A.assign(t)
        if not d:
            dropped["nobody"] += 1
            continue
        if d["id"] not in new:
            dropped["original"] += 1
            continue
        if len(named) >= 3 or ENSEMBLE.search(t):   # an ensemble card (triple autographs, autograph books): nobody's in particular
            dropped["ensemble"] = dropped.get("ensemble", 0) + 1
            continue
        lot = dict(lot, grade=lot["grade"] or grade_of(t), named=named, already=already)
        per.setdefault(d["id"], []).append(lot)
    staged = {}
    for cid, lots in per.items():
        lots.sort(key=lambda x: -x["price"])
        # one row per character, title and price (pop_sales has that unique key): the same card at the same price is
        # one sale listed twice, or two copies that sold alike -- either way the Index keeps one
        uniq = []
        for x in lots:
            if any(u["title"].lower() == x["title"].lower() and round(u["price"], 2) == round(x["price"], 2) for u in uniq):
                dropped["twice"] = dropped.get("twice", 0) + 1
                continue
            uniq.append(x)
        dropped["already"] += sum(1 for x in uniq[:KEEP] if x["already"])
        keep = [x for x in uniq[:KEEP] if not x["already"]]
        for x in keep:
            x.pop("already", None)
        if keep:
            staged[cid] = keep
    out = os.path.join(ROOT, "tools", "data", "staged_sales.json")
    json.dump(staged, open(out, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    with open(out.replace(".json", "_review.txt"), "w", encoding="utf-8") as f:
        for cid in sorted(staged, key=lambda c: (byid[c]["tier"], c)):
            f.write(f"\n== {cid} ({byid[cid]['tier']})\n")
            for x in staged[cid]:
                f.write(f"  {x['price']:>10,.0f}  {x['date'] or '':10}  {x['source']:8} {x['grade']:14} {x['title']}"
                        + (f"   [also: {', '.join(n for n in x['named'] if n != cid)}]" if len(x['named']) > 1 else "") + "\n")
    rows = sum(len(v) for v in staged.values())
    print(f"pool {len(pool)} lots; dropped {dropped}; staged {rows} sales for {len(staged)} of {len(targets)} characters -> {out}",
          file=sys.stderr)


if __name__ == "__main__":
    main()
