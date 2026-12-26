#!/usr/bin/env python3
"""Impel's (and, from 1993, SkyBox's) Marvel Universe sets -> tools/data/sets/<slug>.json, from PriceCharting.

    python3 -I tools/impel_marvel_universe.py            (every set below)
    python3 -I tools/impel_marvel_universe.py <slug>     (one)

Impel (later SkyBox) published no checklist that survives online, and the collector checklist sites (TCDB,
Cardboard Connection) sit behind bot checks, so each card list comes from PriceCharting's price guide for the
set (its "Marvel 1990 Universe" console: one row per card, "Doctor Doom #60"). Checked against the Index's own
numbered sales of each set and the Marvel Universe Cards article on Wikipedia (categories, holograms) and on
Marvel Database (hologram gallery). The set page says where the list comes from. PriceCharting's promo rows
(Diamond Previews panels, Toy Biz) and sealed boxes/packs are not cards of the set and are left out. No pack
odds are published.

Sections are the series' categories by card-number range, from the card names and the categories Wikipedia
lists for each series:
  1990 (Series I):  heroes, villains and rookies 1-87, Famous Battles 88-123, Most Valuable Comics 124-136,
                    Team Pictures 137-148, Spider-Man Presents 149-160, Stan Lee and the checklist 161-162;
                    holograms MH1-MH5 (PriceCharting lists them).
  1991 (Series II): heroes and villains 1-90, Arch-Enemies 91-126, Weapons 127-138, Legends 139-144 (characters
                    who had died: Bucky, Kraven...), Rookies 145-149, Teams 150-158, the three Power Ratings cards
                    and the checklist 159-162; holograms H-1 to H-5 (PriceCharting has none: from Wikipedia, in
                    Marvel Database's gallery too).
  1992 (Series III, 200 cards): the subset PriceCharting notes on each card page ("Notes: Rookies"), read at every
                    boundary: Super Heroes 1-70, Team-Ups 71-100, Super-Villains 101-140, Rookies 141-149, Cosmic
                    Beings 150-160, Origins 161-170, Teams 171-183, Wars 184-191, Milestones 192-199, Checklist 200;
                    holograms H-1 to H-5 (on PriceCharting, Wikipedia and Marvel Database alike).
  1993 (Series IV, SkyBox, 180 cards; PriceCharting's names agree with Marvel Database's numbered gallery on
                    every card but its typo "Nighthawk" for #27 Darkhawk): Super Heroes & Super-Villains 1-117
                    (PriceCharting marks each card one or the other, mixed through the nine-card pictures), Alien
                    Races 118-126, Rookies 127-135, Unsolved Mysteries 136-144, Famous Battles 145-179, Checklist
                    180. Inserts: nine red-foil Marvel 2099 cards (numbered 1-9 like the base set's first nine) and
                    the H-IV Spider-Man vs. Venom 3-D hologram, which comes in a red, green or blue tint (Wikipedia).
"""
import html, json, os, re, subprocess, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
PC = 'https://www.pricecharting.com/console/'
# PriceCharting's spellings that differ from the cards
FIX = {'ArmorWars I': 'Armor Wars I', 'IronMan': 'Iron Man', 'The Hulk': 'Hulk',
       'IronMan vs. Mandarin': 'Iron Man vs. Mandarin', 'Captain America vs. RedSkull': 'Captain America vs. Red Skull'}
SKIP = r"\[(?:Diamond Preview|Promo|Toy Biz[^\]]*)\]|^(?:Factory )?Sealed|^Collector's Tin"
SETS = {
    '1990-impel-marvel-universe': {
        'console': 'marvel-1990-universe', 'name': '1990 Impel Marvel Universe', 'short': 'Marvel Universe 1990', 'year': '1990',
        'sections': [('Super Heroes, Super-Villains & Rookies', 1, 87), ('Famous Battles', 88, 123), ('Most Valuable Comics', 124, 136),
                     ('Team Pictures', 137, 148), ('Spider-Man Presents', 149, 160), ('Stan Lee & Checklist', 161, 162)],
        'sub': {(149, 160): 'Spider-Man Presents'},   # Spider-Man interviews them
        'holograms': 'pricecharting', 'hologramNos': ['MH%d' % i for i in range(1, 6)],
        'about': 'Impel\u2019s first Marvel Universe series: 162 cards of heroes, villains and rookies, Famous Battles, the Most '
                 'Valuable Comics of the day, team pictures and twelve Spider-Man Presents cards, ending with Stan Lee and the '
                 'checklist. Five hologram cards, MH1 to MH5, were the chase.',
        'sourceNote': 'Card list from PriceCharting\u2019s price guide for the set, checked against the Index\u2019s sales of its '
                      'numbered cards. Impel published no checklist that survives online, and no pack odds.',
    },
    '1991-impel-marvel-universe': {
        'console': 'marvel-1991-universe', 'name': '1991 Impel Marvel Universe', 'short': 'Marvel Universe 1991', 'year': '1991',
        'sections': [('Super Heroes & Super-Villains', 1, 90), ('Arch-Enemies', 91, 126), ('Weapons', 127, 138), ('Legends', 139, 144),
                     ('Rookies', 145, 149), ('Teams', 150, 158), ('Power Ratings & Checklist', 159, 162)],
        'sub': {},
        'holograms': [('H-1', 'Spider-Man'), ('H-2', 'Hulk'), ('H-3', 'Punisher'), ('H-4', 'Doctor Doom'), ('H-5', 'Fantastic Four vs. Mole Man')],
        'about': 'Impel\u2019s second Marvel Universe series, with power ratings in place of win-loss records: 162 cards of heroes and '
                 'villains, 36 Arch-Enemies rivalries, the one-time Weapons and Legends subsets, Rookies, Teams and three cards '
                 'explaining the ratings. Five hologram cards, H-1 to H-5, with art of their own, were the chase.',
        'sourceNote': 'Card list from PriceCharting\u2019s price guide for the set, and the five holograms from Wikipedia\u2019s Marvel '
                      'Universe Cards article; checked against the Index\u2019s sales of its numbered cards. Impel published no '
                      'checklist that survives online, and no pack odds.',
    },
    '1992-impel-marvel-universe': {
        'console': 'marvel-1992-universe', 'name': '1992 Impel Marvel Universe', 'short': 'Marvel Universe 1992', 'year': '1992', 'count': 200,
        'sections': [('Super Heroes', 1, 70), ('Team-Ups', 71, 100), ('Super-Villains', 101, 140), ('Rookies', 141, 149),
                     ('Cosmic Beings', 150, 160), ('Origins', 161, 170), ('Teams', 171, 183), ('Wars', 184, 191),
                     ('Milestones', 192, 199), ('Checklist', 200, 200)],
        'sub': {},
        'holograms': 'pricecharting', 'hologramNos': ['H-%d' % i for i in range(1, 6)],
        'about': 'Impel\u2019s third Marvel Universe series, its biggest: 200 cards with a quote from each character on the back and '
                 'space scenes that join up across the fronts \u2014 Super Heroes, Team-Ups, Super-Villains, Rookies, Cosmic Beings, '
                 'Origins, Teams, Wars and Milestones. Five tinted hologram cards, H-1 to H-5, were the chase; the checklist also '
                 'came in a variant with a white border on the back.',
        'sourceNote': 'Card list and subsets from PriceCharting\u2019s price guide for the set (its notes name each card\u2019s subset), '
                      'checked against Wikipedia, Marvel Database and the Index\u2019s sales of its numbered cards. Impel published no '
                      'checklist that survives online, and no pack odds.',
    },
    '1993-skybox-marvel-universe': {
        'console': 'marvel-1993-universe', 'name': '1993 SkyBox Marvel Universe', 'short': 'Marvel Universe 1993', 'year': '1993',
        'maker': 'SkyBox', 'count': 180,
        'sections': [('Super Heroes & Super-Villains', 1, 117), ('Alien Races', 118, 126), ('Rookies', 127, 135),
                     ('Unsolved Mysteries', 136, 144), ('Famous Battles', 145, 179), ('Checklist', 180, 180)],
        'sub': {},
        'holograms': None,
        # PriceCharting rows of the inserts: "Doom 2099 #1" ... "Tiger Wylde 2099 #9", "Spider-Man vs. Venom #H-IV"
        'side': r'2099\s*#|#\s*H-[IVX]+$',
        'inserts': [
            {'name': 'Marvel 2099 Red Foils', 'cards': [('1', 'Doom 2099'), ('2', 'Vulture 2099'), ('3', 'Ravage 2099'), ('4', 'Fearmaster'),
                                                        ('5', 'Spider-Man 2099'), ('6', 'Punisher 2099'), ('7', 'Specialist'), ('8', 'Dethstryk'),
                                                        ('9', 'Tiger Wylde')]},
            {'name': '3-D Hologram', 'cards': [('H-IV', 'Spider-Man vs. Venom')], 'parallels': ['Red Tint', 'Green Tint', 'Blue Tint'], 'noBase': True},
        ],
        'about': 'The fourth Marvel Universe series, by SkyBox: 180 cards whose first 135 join up into nine-card pictures \u2014 heroes and '
                 'villains, nine alien races and nine rookies \u2014 then nine Unsolved Mysteries (Wolverine\u2019s origin, the face of Doctor '
                 'Doom), 35 Famous Battles and the checklist. The chase: nine red-foil Marvel 2099 cards and a 3-D Spider-Man vs. Venom '
                 'hologram in a red, green or the scarce blue tint, about one in 180 packs.',
        'sourceNote': 'Card list and subsets from PriceCharting\u2019s price guide for the set (its notes name each card\u2019s subset), checked '
                      'against Marvel Database\u2019s numbered card gallery; the 2099 foils and the hologram\u2019s tints and odds from Wikipedia. '
                      'SkyBox\u2019s own checklist doesn\u2019t survive online.',
    },
}


def fetch(url):
    """the console page, then its "More Results" form (POST cursor=150 ...) until it has no next page"""
    pages, form = [], None
    while True:
        cmd = ['curl', '-sfL', '--max-time', '60', '-A', 'Mozilla/5.0', url]
        if form: cmd[1:1] = sum((['--form-string', k + '=' + v] for k, v in form.items()), [])
        page = subprocess.run(cmd, capture_output=True, check=True).stdout.decode('utf-8')
        pages.append(page)
        m = re.search(r'<form method="POST" action="" class="next_page js-next-page">([\s\S]*?)</form>', page)
        if not m or len(pages) > 5: break
        form = dict(re.findall(r'<input type="hidden" name="([^"]+)" value="([^"]*)"', m.group(1)))
    return pages


def build(slug, cfg):
    cards, side = {}, {}
    for page in fetch(PC + cfg['console']):
        for m in re.finditer(r'<td class="title"[^>]*>\s*<a href="[^"]*">([^<]*)</a>', page):
            t = html.unescape(m.group(1)).strip()
            if re.search(SKIP, t): continue
            mm = re.fullmatch(r'(.*?)\s*#\s*(MH\d|H-\d|H-[IVX]+|\d{1,3})', t)
            if not mm: sys.exit(f'{slug}: unparsed row: {t}')
            name, no = mm.group(1).replace('[Hologram]', '').strip(), mm.group(2)
            if cfg.get('side') and re.search(cfg['side'], t):   # an insert card: checked against cfg['inserts'] below
                side[no] = name
                continue
            if no in cards and cards[no] != FIX.get(name, name): sys.exit(f'{slug}: two names for #{no}: {cards[no]} / {name}')
            cards[no] = FIX.get(name, name)
    holos = cfg['hologramNos'] if cfg['holograms'] == 'pricecharting' else []
    key = lambda x: re.sub(r'[^a-z]', '', x.lower().replace('2099', '').replace('tyger', 'tiger'))
    for ins in cfg.get('inserts', []):   # every insert card PriceCharting lists, under the name the sources agree on
        for no, name in ins['cards']:
            if no not in side or key(side.pop(no)) != key(name): sys.exit(f'{slug}: {ins["name"]} #{no} {name}: not on PriceCharting as that')
    if side: sys.exit(f'{slug}: PriceCharting insert rows not in the config: {side}')
    n = cfg.get('count', 162)
    want = [str(i) for i in range(1, n + 1)] + holos
    missing, extra = [n for n in want if n not in cards], [n for n in cards if n not in want]
    if missing or extra: sys.exit(f'{slug}: card list incomplete: missing {missing}, unexpected {extra}')
    if cfg['holograms'] and cfg['holograms'] != 'pricecharting':
        for no, name in cfg['holograms']: cards[no] = name

    def card(no):
        name, sub = cards[no], ''
        if ':' in name: name, sub = [x.strip() for x in name.split(':', 1)]            # "Stan Lee: Mr. Marvel"
        for (a, b), s in cfg['sub'].items():
            if no.isdigit() and a <= int(no) <= b: sub = s
        return {'no': no, 'name': name, 'sub': sub, 'extra': '', 'debut': False}
    sections = [{'key': n, 'name': n, 'kind': 'base', 'cards': [card(str(i)) for i in range(a, b + 1)], 'parallels': []} for n, a, b in cfg['sections']]
    assert sum(len(s['cards']) for s in sections) == n, f'{slug}: sections must cover 1-{n}'
    if cfg['holograms']:
        hnos = holos or [no for no, _ in cfg['holograms']]
        sections.append({'key': 'Holograms', 'name': 'Holograms', 'kind': 'insert', 'cards': [card(n) for n in hnos], 'parallels': []})
    for ins in cfg.get('inserts', []):
        sec = {'key': ins['name'], 'name': ins['name'], 'kind': 'insert',
               'cards': [{'no': no, 'name': name, 'sub': '', 'extra': '', 'debut': False} for no, name in ins['cards']],
               'parallels': [{'name': p, 'odds': {}, 'only': '', 'oneOfOne': False} for p in ins.get('parallels', [])]}
        if ins.get('noBase'): sec['noBase'] = True   # every copy is one of the tints: no plain version
        sections.append(sec)
    data = {
        'slug': slug, 'name': cfg['name'], 'short': cfg['short'], 'maker': cfg.get('maker', 'Impel'),
        'franchise': 'marvel', 'franchises': ['marvel'],
        'release': cfg['year'] + '-01-01', 'releaseText': cfg['year'],   # the year is certain, the month isn't: pages show the year
        'page': PC + cfg['console'], 'pageLabel': 'PriceCharting card list', 'checklist': '', 'odds': '', 'channels': ['Packs'],
        'about': cfg['about'], 'compiledFrom': 'PriceCharting\u2019s card list', 'sourceNote': cfg['sourceNote'],
        'searchWithNumber': True,   # sellers of these cards put the number in the title
        'sketch': {'artists': 0, 'odds': []}, 'oddsTable': [], 'sections': sections,
    }
    dst = os.path.join(ROOT, 'tools', 'data', 'sets', slug + '.json')
    with open(dst, 'w', encoding='utf-8') as fh:
        json.dump(data, fh, ensure_ascii=False, indent=1)
    print(f"{slug}: {sum(len(s['cards']) for s in sections)} cards in {len(sections)} sections -> {os.path.relpath(dst, ROOT)}")


def main():
    only = sys.argv[1:]
    for slug, cfg in SETS.items():
        if not only or slug in only: build(slug, cfg)


if __name__ == '__main__':
    main()
