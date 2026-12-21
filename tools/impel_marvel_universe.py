#!/usr/bin/env python3
"""The 1990 Impel Marvel Universe set -> tools/data/sets/1990-impel-marvel-universe.json, from PriceCharting.

    python3 -I tools/impel_marvel_universe.py

Impel (later SkyBox) published no checklist that survives online, and the collector checklist sites (TCDB,
Cardboard Connection) sit behind bot checks, so the card list comes from PriceCharting's price guide for the
set (its "Marvel 1990 Universe" console: one row per card, "Doctor Doom #60"), which lists all 162 base cards
and the five holograms. Checked against the Index's own numbered sales of the set (Black Panther #20, Galactus
#75, Spider-Man vs. Hobgoblin #112, hologram MH5 ...) and Wikipedia's hologram list. The set page says where
the list comes from. Its Diamond Previews promo panels and sealed boxes/packs are not cards of the set and
are left out. No pack odds are published.

The base set's subsets, by card number (the categories Wikipedia and Marvel Database list for the series):
heroes, villains and rookies 1-87, Famous Battles 88-123, Most Valuable Comics 124-136, Team Pictures
137-148, Spider-Man Presents 149-160, then Stan Lee and the checklist.
"""
import html, json, os, re, subprocess, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
URL = 'https://www.pricecharting.com/console/marvel-1990-universe'
SLUG = '1990-impel-marvel-universe'

SECTIONS = [   # (name, kind, first, last)
    ('Super Heroes, Super-Villains & Rookies', 'base', 1, 87),
    ('Famous Battles', 'base', 88, 123),
    ('Most Valuable Comics', 'base', 124, 136),
    ('Team Pictures', 'base', 137, 148),
    ('Spider-Man Presents', 'base', 149, 160),
    ('Stan Lee & Checklist', 'base', 161, 162),
]
# PriceCharting's spellings that differ from the cards
FIX = {'ArmorWars I': 'Armor Wars I', 'IronMan': 'Iron Man', 'The Hulk': 'Hulk'}


def fetch():
    """the console page, then its "More Results" form (POST cursor=150 ...) until it has no next page"""
    pages, form = [], None
    while True:
        cmd = ['curl', '-sfL', '--max-time', '60', '-A', 'Mozilla/5.0', URL]
        if form: cmd[1:1] = sum((['--form-string', k + '=' + v] for k, v in form.items()), [])
        page = subprocess.run(cmd, capture_output=True, check=True).stdout.decode('utf-8')
        pages.append(page)
        m = re.search(r'<form method="POST" action="" class="next_page js-next-page">([\s\S]*?)</form>', page)
        if not m or len(pages) > 5: break
        form = dict(re.findall(r'<input type="hidden" name="([^"]+)" value="([^"]*)"', m.group(1)))
    return pages


def main():
    cards = {}
    for page in fetch():
        for m in re.finditer(r'<td class="title"[^>]*>\s*<a href="[^"]*">([^<]*)</a>', page):
            t = html.unescape(m.group(1)).strip()
            if '[Diamond Preview]' in t or '[Promo]' in t or t.startswith('Sealed'): continue
            mm = re.fullmatch(r'(.*?)\s*#\s*(MH\d|\d{1,3})', t)
            if not mm: sys.exit('unparsed row: ' + t)
            name, no = mm.group(1).replace('[Hologram]', '').strip(), mm.group(2)
            if no in cards and cards[no] != name: sys.exit(f'two names for #{no}: {cards[no]} / {name}')
            cards[no] = FIX.get(name, name)
    want = [str(i) for i in range(1, 163)] + ['MH%d' % i for i in range(1, 6)]
    missing, extra = [n for n in want if n not in cards], [n for n in cards if n not in want]
    if missing or extra: sys.exit(f'card list incomplete: missing {missing}, unexpected {extra}')

    def card(no):
        name, sub = cards[no], ''
        if ':' in name: name, sub = [x.strip() for x in name.split(':', 1)]            # "Stan Lee: Mr. Marvel"
        if 149 <= int(no if no.isdigit() else 0) <= 160: sub = 'Spider-Man Presents'    # Spider-Man interviews them
        return {'no': no, 'name': name, 'sub': sub, 'extra': '', 'debut': False}
    sections = [{'key': n, 'name': n, 'kind': k, 'cards': [card(str(i)) for i in range(a, b + 1)], 'parallels': []} for n, k, a, b in SECTIONS]
    sections.append({'key': 'Holograms', 'name': 'Holograms', 'kind': 'insert', 'cards': [card('MH%d' % i) for i in range(1, 6)], 'parallels': []})
    data = {
        'slug': SLUG, 'name': '1990 Impel Marvel Universe', 'short': 'Marvel Universe 1990', 'maker': 'Impel',
        'franchise': 'marvel', 'franchises': ['marvel'],
        'release': '1990-01-01', 'releaseText': '1990',   # the year is certain, the month isn't: pages show "1990"
        'page': URL, 'pageLabel': 'PriceCharting card list', 'checklist': '', 'odds': '', 'channels': ['Packs'],
        'about': 'Impel\u2019s first Marvel Universe series: 162 cards of heroes, villains and rookies, Famous Battles, the Most '
                 'Valuable Comics of the day, team pictures and twelve Spider-Man Presents cards, ending with Stan Lee and the '
                 'checklist. Five hologram cards, MH1 to MH5, were the chase.',
        'sourceNote': 'Card list from PriceCharting\u2019s price guide for the set, checked against the Index\u2019s sales of its '
                      'numbered cards. Impel published no checklist that survives online, and no pack odds.',
        'searchWithNumber': True,   # sellers of these cards put the number in the title (30 of 36 live listings, Dec 2026)
        'sketch': {'artists': 0, 'odds': []}, 'oddsTable': [], 'sections': sections,
    }
    dst = os.path.join(ROOT, 'tools', 'data', 'sets', SLUG + '.json')
    with open(dst, 'w', encoding='utf-8') as fh:
        json.dump(data, fh, ensure_ascii=False, indent=1)
    print(f"{SLUG}: {sum(len(s['cards']) for s in sections)} cards in {len(sections)} sections -> {os.path.relpath(dst, ROOT)}")


if __name__ == '__main__':
    main()
