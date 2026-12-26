#!/usr/bin/env python3
"""Turn a Topps checklist PDF + odds PDF into tools/data/sets/<slug>.json.

    python3 -P tools/topps_checklist.py <slug> <checklist.pdf> <odds.pdf>

Topps publishes both PDFs on each release page (Download checklist / Download odds).
Needs pypdf (pip install pypdf). Each set needs an entry in SETS below: its name,
release date, links, a short description in our own words, and which odds rows
belong to which checklist section. Everything else (every card, signer, parallel and
its odds) comes from the PDFs. Print runs are NOT in Topps' sheets, so the data only
marks what is 1/1 by definition (SuperFractors, printing plates, sections Topps calls
one-of-one).

Then run `node tools/build_sets.js` to write the set pages and the character checklists.
"""
import json, os, re, sys
from pypdf import PdfReader

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')

# odds spec: (prefix, auto) -- odds rows starting with prefix; auto=True only rows mentioning AUTO,
# False only rows without, None either
SETS = {
  '2026-topps-chrome-marvel-studios': {
    'name': '2026 Topps Chrome Marvel Studios', 'short': 'Chrome Marvel Studios', 'maker': 'Topps',
    'franchise': 'marvel', 'release': '2026-12-23',
    'page': 'https://www.topps.com/pages/topps-marvel-studios-chrome',
    'checklist': 'https://cdn.shopify.com/s/files/1/0662/9749/5709/files/26MVSC_Checklist-_FINAL.pdf?v=1795541658',
    'odds': 'https://cdn.shopify.com/s/files/1/0662/9749/5709/files/2026-11-23_2026-Marvel-Studio-Chrome_Odds.pdf?v=1795534350',
    'about': 'A 200-card Chrome base set built around Avengers: Doomsday, with Doctor Doom\u2019s live-action card debut, '
             'Hobby-only Doom Packs that each carry an autograph, a Doom Mask shadowbox, X-Men \u201997 Season 2 and '
             'Daredevil: Born Again Season 2 subsets, and single to quad autographs from the Marvel Studios cast.',
    'channels': ['Hobby', 'Delight', 'Value Box', 'Doom Packs'],
    'oneOfOne': ['ACTORS NOTES DUAL ON-CARD AUTOGRAPHS'],
    'sections': {
      'BASE SET': ('Base set', 'base', [('BASE SET', False)]),
      'ROAD TO DOOMSDAY': ('Road to Doomsday', 'insert', [('ROAD TO DOOMSDAY', None)]),
      'DOOM MASK SHADOWBOX': ('Doom Mask Shadowbox', 'insert', [('DOOM MASK SHADOWBOX', None)]),
      'DOOM PACKS': ('Doom Packs', 'insert', [('DOOM PACK VARIATION', False)]),
      'CELESTIAL ARRIVAL': ('Celestial Arrival', 'insert', [('CELESTIAL ARRIVAL', None)]),
      'REFLECTIONS': ('Reflections', 'insert', [('REFLECTIONS', None)]),
      'MARVEL MURALS': ('Marvel Murals', 'insert', [('MARVEL MURALS', None)]),
      'THE PUNISHER: ONE LAST KILL': ('The Punisher: One Last Kill', 'insert', [('THE PUNISHER: ONE LAST KILL', False)]),
      'DAREDEVIL BORN AGAIN SEASON 2': ('Daredevil: Born Again Season 2', 'insert', [('DAREDEVIL BORN AGAIN S2', False)]),
      'WONDER MAN': ('Wonder Man', 'insert', [('WONDER MAN', False)]),
      'MARVEL ZOMBIES': ('Marvel Zombies', 'insert', [('MARVEL ZOMBIES', False)]),
      'X-MEN 97 SEASON 2 SP': ('X-Men \u201997 Season 2 SP', 'insert', [('X-MEN 97 S2 SP', False)]),
      'X-MEN 97 SEASON 2 SSP': ('X-Men \u201997 Season 2 SSP', 'insert', [('X-MEN 97 S2 SSP', False)]),
      'ON YOUR LEFT': ('On Your Left', 'insert', [('ON YOUR LEFT', None)]),
      'SHIELD-TEK': ('Shield-Tek', 'insert', [('SHIELD-TEK', False)]),
      'SINGLE AUTOGRAPHS': ('Single Autographs', 'auto', [('SINGLE AUTOS', None)]),
      'BASE SET AUTOGRAPH PARALLEL': ('Base Set Autographs', 'auto', [('BASE SET AUTOGRAPH', None)]),
      'DUAL AUTOGRAPHS': ('Dual Autographs', 'auto', [('DUAL AUTOS', None)]),
      'TRIO AUTOGRAPHS': ('Trio Autographs', 'auto', [('TRIO AUTOS', None)]),
      'QUAD AUTOGRAPHS': ('Quad Autographs', 'auto', [('QUAD AUTOS', None)]),
      'DAREDEVIL BORN AGAIN SEASON 2 AUTOGRAPH PARALLEL': ('Daredevil: Born Again S2 Autographs', 'auto', [('DAREDEVIL BORN AGAIN S2', True)]),
      'WONDER MAN AUTOGRAPH PARALLEL': ('Wonder Man Autographs', 'auto', [('WONDER MAN', True)]),
      'MARVEL ZOMBIES AUTOGRAPH PARALLEL': ('Marvel Zombies Autographs', 'auto', [('MARVEL ZOMBIES', True)]),
      'X-MEN 97 SEASON 2 SP AUTOGRAPH PARALLEL': ('X-Men \u201997 S2 SP Autographs', 'auto', [('X-MEN 97 S2 SP', True)]),
      'X-MEN 97 SEASON 2 SSP AUTOGRAPH PARALLEL': ('X-Men \u201997 S2 SSP Autographs', 'auto', [('X-MEN 97 S2 SSP', True)]),
      'DOOM PACKS AUTOGRAPH PARALLEL': ('Doom Packs Autographs', 'auto', [('DOOM PACK VARIATION', True)]),
      'THE PUNISHER: ONE LAST KILL AUTOGRAPH PARALLEL': ('The Punisher: One Last Kill Autographs', 'auto', [('THE PUNISHER: ONE LAST KILL', True)]),
      'SHIELD-TEK AUTOGRAPH PARALLEL': ('Shield-Tek Autographs', 'auto', [('SHIELD-TEK', True)]),
      'POWER COSMIC ON-CARD AUTOGRAPHS': ('Power Cosmic On-Card Autographs', 'auto', [('POWER COSMIC AUTOGRAPHS', None)]),
      'ACTORS NOTES DUAL ON-CARD AUTOGRAPHS': ('Actor\u2019s Notes Dual On-Card Autographs', 'auto', [("ACTOR'S NOTES DUAL AUTOGRAPHS", None)]),
    },
    'sketch': [('STANDARD SKETCH CARDS', None, 'Sketch card'), ('DOOM SKETCH CARDS', None, 'Doom sketch card')],
  },
  '2026-topps-star-wars-masterwork': {
    'name': '2026 Topps Star Wars Masterwork', 'short': 'Star Wars Masterwork 2026', 'maker': 'Topps',
    'franchise': 'starwars', 'release': '2026-12-30',
    'page': 'https://www.topps.com/pages/topps-masterwork-star-wars',
    'checklist': 'https://cdn.shopify.com/s/files/1/0662/9749/5709/files/CheckList_26SWMW_VERSION3.0.pdf?v=1796156282',
    'odds': 'https://cdn.shopify.com/s/files/1/0662/9749/5709/files/2026_SWMW_ODDS.pdf?v=1796156333',
    'about': 'Topps\u2019 premium Star Wars release: a 100-card base set, art inserts by Traci Easterday (Cosmic Chronicles) '
             'and Nick Oei (Sidekicks Special), a Darth Maul story set, Razor Crest and Mandalorian & Grogu relics, '
             'Bronze, Silver and Gold-plated Galactic Credits autographs, and on-card autographs from Mark Hamill, '
             'Harrison Ford, Hayden Christensen and first-time Star Wars signers.',
    'channels': ['Hobby'],
    'oneOfOne': [],
    'sections': {
      'CHARACTERS': ('Base set', 'base', [('BASE ', None)]),
      'DARK LORD': ('Dark Lord', 'insert', [('DARK LORD', None)]),
      'ROGUE ONE 10 YEARS': ('Rogue One 10 Years', 'insert', [('ROGUE ONE', None)]),
      'BALANCE OF THE FORCE': ('Balance of the Force', 'insert', [('BALANCE OF THE FORCE', None)]),
      'LIVE FROM': ('Live From', 'insert', [('LIVE FROM', None)]),
      'SIDEKICKS SPECIAL': ('Sidekicks Special', 'insert', [('SIDEKICKS SPECIAL', None)]),
      'COSMIC CHRONICLES': ('Cosmic Chronicles', 'insert', [('COSMIC CHRONICLES', None)]),
      'ON CARD AUTOGRAPH': ('On-Card Autographs', 'auto', [('ON CARD AUTOS', None)]),
      'DUO AUTOGRAPH': ('Duo Autographs', 'auto', [('DUO AUTOS', None)]),
      'TRIO AUTOGRAPH': ('Trio Autographs', 'auto', [('TRIO AUTOS', None)]),
      'QUAD AUTOGRAPH': ('Quad Autographs', 'auto', [('QUAD AUTOS', None), ('QUAD BOOK AUTOS', None, 'Book')]),
      'ULTIMATE AUTOGRAPH BOOK CARD': ('Ultimate Autograph Book Card', 'auto', [('REDEMPTION FOR ULTIMATE BOOK CARD AUTO', None, 'Redemption')]),
      'GALACTIC CREDITS AUTOGRAPHS': ('Galactic Credits Autographs', 'auto', [('GALACTIC CREDITS AUTOGRAPH', None)]),
      'THE RAZOR CREST RELIC': ('The Razor Crest Relics', 'relic', [('RAZORCREST RELICS', False)]),
      'THE MANDALORIAN AND GROGU RELICS I': ('The Mandalorian and Grogu Relics I', 'relic', [('RELIC', False)]),
      'THE MANDALORIAN AND GROGU RELICS II': ('The Mandalorian and Grogu Relics II', 'relic', [('RELIC', False)]),
      'THE RAZOR CREST RELIC AUTOGRAPHS': ('The Razor Crest Relic Autographs', 'auto', [('RAZORCREST RELICS AUTOGRAPH PARALLEL', None)]),
      'THE MANDALORIAN AND GROGU RELICS I AUTOGRAPHS': ('The Mandalorian and Grogu Relics I Autographs', 'auto', [('RELIC AUTOGRAPH PARALLEL', None)]),
      'THE MANDALORIAN AND GROGU RELICS II AUTOGRAPHS': ('The Mandalorian and Grogu Relics II Autographs', 'auto', [('RELIC AUTOGRAPH PARALLEL', None)]),
      'AUTOGRAPH PEN RELIC': ('Autograph Pen Relics', 'auto', [('PEN RELIC AUTO', None)]),
    },
    'groups': ['INSERT', 'AUTOGRAPH', 'RELIC', 'AUTOGRAPH RELIC'],
    'sketch': [('SKETCH CARDS', None, 'Sketch card')],
  },
}

CODE = re.compile(r"^(\d{1,3}|[A-Z0-9]+(?:-[A-Z0-9&'.]+)+)$")
MONEY = re.compile(r'^\$?\s*\d[\d,]*\.\d\d$')


def price_row(r):
    """a line of a price table in the PDF ("0 | $ | 512.00") passes for a card row: CODE takes "0" and a
    multi-signer autograph repeats its code, so five such lines became a five-signer card "0" in the 2026 Sapphire
    Triple Autographs. A card's text always has a letter (a number-named card like Pixar's "22" carries no amount)."""
    f = [x.strip() for x in r['f']]
    return not any(re.search(r'[A-Za-z]', x) for x in f) and any(re.fullmatch(r'[$\s]+', x) or MONEY.match(x) for x in f)


def drop_price_rows(name, rows):
    junk = [r for r in rows if price_row(r)]
    if junk: print('   dropped price-table rows in', name + ':', ', '.join(r['no'] + ' ' + ' '.join(r['f']) for r in junk))
    return [r for r in rows if not price_row(r)]
ODDS = re.compile(r'^(?:\d[\d,]*:\d[\d,]*|-)$')
SMALL = {'of', 'and', 'the', 'to', 'on', 'from', 'a', 'in', 'vs.'}
SPECIAL = {'SUPERFRACTOR': 'SuperFractor', 'RAYWAVE': 'RayWave', 'DR.': 'Dr.', 'S2': 'S2', 'SP': 'SP', 'SSP': 'SSP',
           'X-MEN': 'X-Men', 'SHIELD-TEK': 'Shield-Tek', 'AT-AT': 'AT-AT', 'II': 'II', 'I': 'I', 'III': 'III', 'IV': 'IV',
           'TVA': 'TVA', 'MLB': 'MLB', 'AOA': 'AOA', 'SW': 'SW', 'X-FRACTOR': 'X-Fractor'}


def title(s):
    s = re.sub(r'\bRAY ?WAVE\b', 'RAYWAVE', s.strip())
    out = []
    for i, w in enumerate(s.split()):
        if w in SPECIAL: out.append(SPECIAL[w])
        elif i and w.lower() in SMALL: out.append(w.lower())
        else:   # capitalise each part: "GREEN/AQUA" -> "Green/Aqua", "(RED" -> "(Red", "X-23" stays
            out.append(re.sub(r'[A-Za-z][^-/("\s]*', lambda m: m.group(0)[:1].upper() + m.group(0)[1:].lower(), w))
    out = ' '.join(out).replace("\u2019S ", "\u2019s ").replace("'S ", "'s ")
    return re.sub(r'(\d)(ST|ND|RD|TH)\b', lambda m: m.group(1) + m.group(2).lower(), out, flags=re.I)   # 95TH -> 95th


def layout_lines(pdf):
    text = '\n'.join((p.extract_text(extraction_mode='layout') or '') for p in PdfReader(pdf).pages)
    for ln in text.splitlines():
        ln = ln.strip()
        if not ln or 'Checklists provided by Topps' in ln or 'production, but actual contents' in ln:
            continue
        yield re.split(r'\s{2,}', ln)


def parse_checklist(pdf, cfg):
    groups = set(cfg.get('groups', []))
    sections, cur, header, last, sketch = [], None, None, None, []
    sketch_mode = False
    for cells in layout_lines(pdf):
        line = ' | '.join(cells)
        if 'ARTISTS' in line.upper() and 'SKETCH' in line.upper():
            sketch_mode = True
            continue
        if sketch_mode:
            sketch += [c for c in cells if c and c != '.']
            continue
        if cells[0] in ('Card', 'Card Number', 'Number'):
            if len(cells) > 1: header = [c.lower() for c in cells[1:]]
            continue
        is_head = len(cells) == 1 and (cells[0] in cfg['sections'] or cells[0] in groups)   # "SHIELD-TEK" also looks like a card code
        if len(cells) == 1 and not is_head and re.fullmatch(r"[A-Z0-9 &'\-:/!.,()\u2019]+", cells[0]) and not CODE.match(cells[0]):
            sys.exit('unmapped section header: ' + cells[0])
        if is_head:
            if cells[0] in groups: continue
            cur = {'key': cells[0], 'header': header, 'rows': []}
            sections.append(cur)
            last = None
            continue
        if CODE.match(cells[0]) and cur is not None:
            last = {'no': cells[0], 'f': [c for c in cells[1:] if c]}
            cur['rows'].append(last)
            continue
        if last is not None and cells[0] != '.':
            # a wrapped line: its cells continue the last cells of the row above
            k = len(cells)
            for i, c in enumerate(cells):
                j = len(last['f']) - k + i
                if j >= 0: last['f'][j] += ' ' + c
            continue
        if cells[0] != '.':
            sys.exit('unparsed line: ' + line)
    return sections, sketch


def card_from_rows(no, rows, kind, header):
    """one card from one or more checklist rows (multi-signer autographs repeat the code)"""
    signers, debut = [], False
    names, extras = [], []
    for r in rows:
        f = list(r['f'])
        if f and f[-1].upper() == 'DEBUT':
            debut = True; f = f[:-1]
        if kind == 'auto':
            if header and 'first name' in header:      # First | Last | Character | Property
                who = (f[0] + ' ' + f[1]) if len(f) > 1 else f[0]
                signers.append({'name': who, 'character': f[2] if len(f) > 2 else '', 'extra': f[3] if len(f) > 3 else ''})
            else:                                       # Signer | Character | (relic)
                signers.append({'name': f[0], 'character': f[1] if len(f) > 1 else '', 'extra': f[2] if len(f) > 2 else ''})
        else:
            names.append(f[0] if f else '')
            extras.append([x for x in f[1:] if x])
    if kind == 'auto':
        return {'no': no, 'name': ' / '.join(s['name'] for s in signers),
                'sub': ' / '.join(s['character'] for s in signers if s['character']),
                'extra': next((s['extra'] for s in signers if s['extra']), ''),
                'signers': signers, 'debut': debut}
    ex = extras[0] if extras else []
    if len(ex) >= 2: sub, extra = ex[0], ex[1]          # Character | alias | property
    elif header and 'property' in header and len(ex) == 1: sub, extra = '', ex[0]   # Subject | Property: the one extra cell is the film
    else: sub, extra = (ex[0] if ex else ''), ''
    if sub == names[0]: sub = ''                         # "BOTF-2 | Darth Vader | Darth Vader"
    return {'no': no, 'name': names[0], 'sub': sub, 'extra': extra, 'debut': debut}


def parse_odds(pdf, ncols):
    text = '\n'.join((p.extract_text() or '') for p in PdfReader(pdf).pages)
    rows, buf = [], []
    for ln in text.splitlines():
        ln = ln.strip()
        if not ln or '**' in ln or ln.startswith(('Card ', 'contents and odds', '20')): continue
        toks = ln.split()
        odds = []
        while toks and ODDS.match(toks[-1]) and len(odds) < ncols:
            odds.insert(0, toks.pop())
        buf += toks
        if len(odds) == ncols:
            rows.append((' '.join(buf).upper().replace('\u2019', "'"), odds))
            buf = []
    if buf: sys.exit('odds: dangling text ' + ' '.join(buf))
    return rows


def parallel_name(rest):
    """odds-sheet wording -> parallel name: drop PARALLEL/AUTO filler (an autograph section's cards are all
    autographs) and the repeated colour Topps uses ("GOLD PARALLEL GOLD REFRACTOR" -> "GOLD REFRACTOR")"""
    t = [w for w in rest.split() if w not in ('PARALLEL', 'AUTO', 'AUTOS', 'AUTOGRAPH')]
    t = [w for i, w in enumerate(t) if not i or w != t[i - 1]]
    return ' '.join(t)


def section_parallels(spec, odds_rows, channels, used):
    out = []
    for sp in spec:
        prefix, auto = sp[0], sp[1]
        base_label = sp[2] if len(sp) > 2 else 'Base'   # what to call the row that is just the section name
        for i, (name, odds) in enumerate(odds_rows):
            if not (name == prefix.strip() or name.startswith(prefix)): continue
            if auto is True and 'AUTO' not in name: continue
            if auto is False and 'AUTO' in name: continue
            rest = name[len(prefix):].strip()
            label = parallel_name(rest) if rest else 'BASE'
            if label in ('BASE', 'BASE AUTO', ''): label = 'BASE'
            only = [c for c, o in zip(channels, odds) if o != '-']
            out.append({'name': base_label if label == 'BASE' else title(label),
                        'odds': dict(zip(channels, odds)),
                        'only': only[0] if len(channels) > 1 and len(only) == 1 else '',
                        'oneOfOne': bool(re.search(r'SUPERFRACTOR|PRINTING PLATE', label))})
            used.add(i)
    return out


def main():
    slug, cl_pdf, odds_pdf = sys.argv[1:4]
    cfg = SETS[slug]
    sections, artists = parse_checklist(cl_pdf, cfg)
    odds_rows = parse_odds(odds_pdf, len(cfg['channels']))
    used, out_sections = set(), []
    for s in sections:
        label, kind, spec = cfg['sections'][s['key']]
        cards, i, rows = [], 0, drop_price_rows(s['key'], s['rows'])
        while i < len(rows):
            j = i + 1
            if kind == 'auto':
                while j < len(rows) and rows[j]['no'] == rows[i]['no']: j += 1
            cards.append(card_from_rows(rows[i]['no'], rows[i:j], kind, s['header']))
            i = j
        pars = section_parallels(spec, odds_rows, cfg['channels'], used)
        if s['key'] in cfg['oneOfOne']:
            for p in pars: p['oneOfOne'] = True
        out_sections.append({'key': s['key'], 'name': label, 'kind': kind, 'cards': cards, 'parallels': pars})
    sketch_odds = section_parallels(cfg['sketch'], odds_rows, cfg['channels'], used)
    unused = [odds_rows[i][0] for i in range(len(odds_rows)) if i not in used]
    if unused: sys.exit('odds rows matched to no section: ' + '; '.join(unused))
    data = {k: cfg[k] for k in ('name', 'short', 'maker', 'franchise', 'release', 'page', 'checklist', 'odds', 'about', 'channels')}
    data.update(slug=slug, sections=out_sections,
                sketch={'artists': len(set(artists)), 'odds': sketch_odds},
                oddsTable=[{'name': title(n), 'odds': dict(zip(cfg['channels'], o))} for n, o in odds_rows])
    dst = os.path.join(ROOT, 'tools', 'data', 'sets', slug + '.json')
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    with open(dst, 'w', encoding='utf-8') as fh:
        json.dump(data, fh, ensure_ascii=False, indent=1)
    n = sum(len(s['cards']) for s in out_sections)
    print(f"{slug}: {len(out_sections)} sections, {n} cards, {sum(len(s['parallels']) for s in out_sections)} parallels, "
          f"{len(odds_rows)} odds rows, {len(set(artists))} sketch artists -> {os.path.relpath(dst, ROOT)}")


if __name__ == '__main__':
    main()
