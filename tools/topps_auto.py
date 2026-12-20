#!/usr/bin/env python3
"""Topps checklist (+ optional odds) PDF -> tools/data/sets/<slug>.json, without hand-mapping sections.

    python3 -P tools/topps_auto.py <slug> <checklist.pdf> [odds.pdf]

tools/topps_checklist.py maps every odds row to its section by hand (used for the first two sets);
this one reads the section structure from the checklist itself and matches odds rows to sections by
name, so a new release only needs the entry in AUTO_SETS below. It prints the sections it found and
any odds rows it could not place (those still appear in the set page's full odds table) -- review
that output against the PDF before publishing. Print runs are taken from the odds sheet when Topps
prints them there ("TEAL REFRACTOR /299"); nothing is inferred.
"""
import json, os, re, sys
from pypdf import PdfReader
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from topps_checklist import CODE, title, card_from_rows, parallel_name, ROOT, drop_price_rows  # noqa: E402

ODD = re.compile(r'^(?:\d[\d,]*:\d[\d,]*|-|n/a|N/A|\d+ PER (?:BOX|PACK|CASE)|\d[\d,]* PER CASE)$', re.I)
GROUPS = {'BASE': 'base', 'INSERT': 'insert', 'INSERTS': 'insert', 'AUTOGRAPH': 'auto', 'AUTOGRAPHS': 'auto',
          'AUTHENTIC AUTOGRAPH CARDS': 'auto', 'RELIC': 'relic', 'RELICS': 'relic', 'AUTOGRAPH RELIC': 'auto',
          'SKETCH': 'sketch', 'CHECKLIST': None}

AUTO_SETS = {
  '2025-topps-chrome-deadpool': {
    'name': '2025 Topps Chrome Deadpool', 'short': 'Chrome Deadpool', 'maker': 'Topps', 'franchises': ['marvel'],
    'release': '2026-04-01',
    'page': 'https://launches.topps.com/en-US/launch/2025-topps-chrome-deadpool-hobbybox',
    'checklist': 'https://cdn.shopify.com/s/files/1/0662/9749/5709/files/2025_Topps_Chrome_Deadpool_Checklist.pdf?v=1772559492',
    'odds': 'https://cdn.shopify.com/s/files/1/0662/9749/5709/files/2025_Topps_Chrome_Deadpool_Odds.pdf?v=1773762703',
    'about': 'A 100-card Chrome base set split into Comic Accurate, Characters and Multiverse & More, with comic-art inserts '
             '(Comic Book Gold, Cover Stars, Topps Originals), Deadpool & Wolverine film sets like Best Bubs and The Void, '
             'and autographs from Ryan Reynolds, Hugh Jackman and Marvel comic artists.',
    'odds_mode': 'plain', 'channels': ['Hobby', 'Value SE', 'Value Box EA', 'Value Box CEE'],
    'odds_fix': [('^', 'ti'), ('\ufb02', 'fl'), ('\ufb01', 'fi')],   # the sheet's font maps "ti"/"fl"/"fi" ligatures oddly
  },
  '2025-topps-chrome-disney': {
    'name': '2025 Topps Chrome Disney', 'short': 'Chrome Disney 2025', 'maker': 'Topps', 'franchises': ['disney', 'pixar'],
    'release': '2025-09-24',
    'page': 'https://launchesuk.topps.com/en-GB/launch/2025-topps-chromer-disney-hobby-box',
    'checklist': 'https://cdn.shopify.com/s/files/1/0662/9749/5709/files/2025_Disney_Chrome_Checklist.pdf?v=1758722240',
    'odds': 'https://cdn.shopify.com/s/files/1/0662/9749/5709/files/2025_Topps_Disney_Chrome_Odds.pdf?v=1756917127',
    'about': 'A 200-card Chrome base set across Disney and Pixar \u2014 with live-action characters on base cards for the first '
             'time \u2014 plus anniversary inserts (Pluto, The Emperor\u2019s New Groove, Pocahontas, Lady and the Tramp), '
             'Hobby-only chases like Magical Mickey and Air Disney, facsimile and authentic autographs, and sketch cards.',
    'skip': ['DISNEY CHROME 2025'], 'odds_sep': ' - ',
  },
  '2026-topps-chrome-marvel-comics': {
    'name': '2026 Topps Chrome Marvel Comics', 'short': 'Chrome Marvel Comics', 'maker': 'Topps', 'franchises': ['marvel'],
    'release': '2026-07-01',
    'page': 'https://www.topps.com/pages/topps-chrome-marvel',
    'checklist': 'https://cdn.shopify.com/s/files/1/0662/9749/5709/files/26MACC_HobbyValueMega_Checklist.pdf?v=1780349890',
    'odds': '',
    'about': 'Marvel Comics on Chrome: a two-part Characters base set with Clawed Chrome variations, inserts for Black Panther\u2019s '
             '60th, the Fantastic Four\u2019s 65th and One World Under Doom, facsimile autographs, relics, artist autographs '
             'and sketch cards.',
  },
  '2025-topps-chrome-star-wars': {
    'name': '2025 Topps Chrome Star Wars', 'short': 'Chrome Star Wars 2025', 'maker': 'Topps', 'franchises': ['starwars'],
    'release': '2025-08-20',
    'page': 'https://www.topps.com/products/2025-topps-chrome-star-wars-hobby-box',
    'checklist': 'https://www.midwestcards.com/content/Checklists/Topps/Star%20Wars/2025/Checklist_-_2025_Topps_Chrome_Star_Wars.pdf',
    'checklistNote': 'Topps\u2019 checklist, as mirrored by Midwest Cards',
    'odds': '',
    'about': 'A 200-card Star Wars Chrome base set with Hothfractor and Aurebesh short prints, a 1975 Tribute insert, Skeleton '
             'Crew and Acolyte sets, Galactic Graffiti and Kyber Light, plus duo and trio autographs.',
  },
  '2026-topps-chrome-star-wars-sapphire': {
    'name': '2026 Topps Chrome Star Wars Sapphire Edition', 'short': 'Chrome Star Wars Sapphire', 'maker': 'Topps',
    'franchises': ['starwars'], 'release': '2026-10-28',
    'page': 'https://launches.topps.com/en-US/launch/2026-topps-chromer-star-wars-sapphire-edition-hobby-box',
    'checklist': 'https://cdn.shopify.com/s/files/1/0662/9749/5709/files/26_Star_Wars_Chrome_Sapphire_Checklist1.pdf?v=1793054092',
    'odds': 'https://cdn.shopify.com/s/files/1/0662/9749/5709/files/2026-09-29_2026-Topps-Chrome-Star-Wars_Odds-2.pdf?v=1790777195',
    'oddsNote': 'Topps publishes one odds sheet for the whole 2026 Chrome Star Wars release; only its Sapphire column applies to this box.',
    'only_channel': 'Sapphire', 'skip': ['SAPPHIRE AUTOGRAPHS'],
    'odds_alias': {'KYBER CARVINGS AUTOGRAPH': 'KYBER CARVINGS SAPPHIRE AUTOGRAPHS', 'KYBER CARVINGS': 'KYBER CARVINGS SAPPHIRE',
                   'TRIO AUTOS': 'TRIPLE AUTOGRAPHS'},
    'about': 'The online-exclusive Sapphire version of 2026 Topps Chrome Star Wars: the 200-character base set on Sapphire '
             'stock, Hidden Gems and the new Kyber Carvings insert, and Sapphire autographs (single, duo and triple).',
  },
}


def norm(s):
    s = s.upper().replace('&', ' AND ').replace('\u2019', "'")
    s = re.sub(r'\((?:HOBBY|VALUE BOX|MEGA BOX|BLASTER|DELIGHT)[^)]*\)', ' ', s)
    s = re.sub(r"[^A-Z0-9/' ]+", ' ', s)
    s = re.sub(r'\bAUTOGRAPHS?\b|\bAUTOS?\b', 'AUTOGRAPH', s)
    s = re.sub(r'\b(CARDS?|SET|PARALLELS?)\b', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()


def lines(pdf):
    text = '\n'.join((p.extract_text(extraction_mode='layout') or '') for p in PdfReader(pdf).pages)
    for ln in text.splitlines():
        ln = ln.strip()
        if not ln or 'Checklists provided by Topps' in ln or 'time of production' in ln or 'product at the time' in ln:
            continue
        cells = []
        for c in re.split(r'\s{2,}', ln):
            if c and cells and re.match(r'^-[a-z]', c): cells[-1] += c   # "Classic Brown  -and-Tan Wolverine"
            elif c: cells.append(c)
        yield cells


def is_caps(t):
    return bool(re.fullmatch(r"[A-Z0-9 &'\-:/!.,()\u2019\"*]+", t)) and re.search(r'[A-Z]', t)


def parse_checklist(pdf, cfg):
    skip = set(cfg.get('skip', []))
    secs, cur, header, last, artists = [], None, None, None, []
    group, artist_mode = 'insert', False

    def new_section(name):
        nonlocal cur, group, artist_mode, last
        if name in GROUPS:
            group = GROUPS[name] or group
        up = name.upper()
        kind = ('insert' if 'FACSIMILE' in up else 'auto' if re.search(r'AUTOGRAPH|\bAUTOS?\b', up) and 'ARTIST SKETCH' not in up
                else 'relic' if 'RELIC' in up else 'sketch' if re.search(r'SKETCH|ARTISTS?\b|ARTIST ORIGINALS', up)
                else 'insert' if 'VARIATION' in up and group == 'base' else group)
        artist_mode = kind == 'sketch'
        cur = {'name': name, 'kind': kind, 'header': header, 'rows': [], 'group': name in GROUPS}
        secs.append(cur)
        last = None

    for cells in lines(pdf):
        if len(cells) > 1 and all(is_caps(c) for c in cells) and not CODE.match(cells[0]):
            # a heading the layout split ("AUTOGRAPH  S", "BL  ANCAS"): stray 1-2 letter pieces belong to the word before
            joined = cells[0]
            for c in cells[1:]: joined += c if len(c) <= 2 else ' ' + c
            cells = [joined]
        text = ' '.join(cells)
        if text in skip:
            continue
        if re.fullmatch(r'(?i)sketch(?: cards?)? artists?', text):
            artist_mode = True
            continue
        if cells[0] in ('Card', 'Card Number', 'Number', 'CARD', 'CARD NUMBER'):
            if len(cells) > 1: header = [c.lower() for c in cells[1:]]
            continue
        first = cells[0].split(' ', 1)
        code_line = bool(CODE.match(cells[0])) or (len(first) == 2 and CODE.match(first[0]) and (
            re.search(r'[a-z]', first[1]) or (cur and first[0].isdigit() and (
                (not cur['rows'] and first[0] == '1') or (cur['rows'] and cur['rows'][-1]['no'].isdigit() and int(first[0]) == int(cur['rows'][-1]['no']) + 1)))))
        if artist_mode and not code_line:
            up = text.upper()
            if len(cells) == 1 and is_caps(text) and (up in GROUPS or re.search(r'AUTOGRAPH|RELIC|INSERT', up)) and 'ARTIST' not in up:
                pass                                        # leaves the artist list: a real section header
            elif len(cells) == 1 and is_caps(text) and re.search(r'SKETCH|ARTISTS', up):
                continue                                    # a sketch sub-heading
            else:
                artists += [c for c in cells if c and not c.isdigit()]
                continue
        if not code_line and len(cells) == 1 and is_caps(text):
            if cur is not None and not cur['rows'] and not artist_mode:
                if cur['group'] or text.startswith(cur['name']):
                    secs.pop()                              # a group label or a parent heading: the new one replaces it
                    new_section(text)
                else:                                       # a heading Topps wrapped over several lines
                    cur['name'] += ' ' + text
                    up = cur['name'].upper()
                    if re.search(r'AUTOGRAPH', up) and 'FACSIMILE' not in up: cur['kind'] = 'auto'
                    if 'FACSIMILE' in up: cur['kind'] = 'insert'
                continue
            new_section(text)
            continue
        if code_line:
            if CODE.match(cells[0]):
                no, f = cells[0], cells[1:]
            else:
                no, f = first[0], [first[1]] + cells[1:]
            if cur is None: new_section('BASE')
            last = {'no': no, 'f': [x for x in f if x]}
            cur['rows'].append(last)
            continue
        if last is not None:
            if not last['f']:
                last['f'] = list(cells)
            else:
                k = len(cells)
                for i, c in enumerate(cells):
                    j = len(last['f']) - k + i
                    if j >= 0: last['f'][j] += ' ' + c
            continue
        print('  skipped line:', text)
    return [s for s in secs if s['rows']], artists


def parse_odds_plain(pdf, cfg):
    """odds sheets whose names wrap above the odds line: words collect until a line ends in the odds columns"""
    ncols, rows, buf = len(cfg['channels']), [], []
    text = '\n'.join((p.extract_text() or '') for p in PdfReader(pdf).pages)
    for ln in text.splitlines():
        ln = ln.strip()
        for a, b in cfg.get('odds_fix', []): ln = ln.replace(a, b)
        if (not ln or '**' in ln or ln.startswith(('*Odds', 'SUBJECT TO', 'CARDS HOBBY', 'Card ')) or 'odds provided by Topps' in ln
                or 'inclusion of a subject' in ln):
            continue
        toks, odds = ln.split(), []
        while toks and ODD.match(toks[-1]) and len(odds) < ncols:
            odds.insert(0, toks.pop())
        buf += toks
        if len(odds) == ncols:
            rows.append([' '.join(buf), odds]); buf = []
    return cfg['channels'], rows


def parse_odds(pdf, cfg):
    if cfg.get('odds_mode') == 'plain': return parse_odds_plain(pdf, cfg)
    channels, rows = None, []
    for cells in lines(pdf):
        cells = [c for c in cells]
        for a, b in cfg.get('odds_fix', []):
            cells = [c.replace(a, b) for c in cells]
        text = ' '.join(cells)
        if '**' in text or text.startswith(('*Odds', 'SUBJECT TO')) or 'inclusion of a subject' in text:
            continue
        if len(cells) > 1 and all(ODD.match(c) for c in cells[1:]):
            rows.append([cells[0], cells[1:]])
            continue
        if len(cells) > 1 and re.search(r'hobby', ' '.join(cells[1:]), re.I):
            channels = [re.sub(r'\s*Pack Odds$', '', c, flags=re.I).title().replace('Se', 'SE') if len(c) > 3 else c for c in cells[1:]]
            continue
        if cfg.get('odds_wrap') == 'after' and rows and len(cells) == 1:
            rows[-1][0] += ' ' + cells[0]                   # the name ran onto the next line
    if not channels: channels = ['Hobby'] * (len(rows[0][1]) if rows else 1)
    bad = [n for n, o in rows if len(o) != len(channels)]
    if bad: print('   odds rows with the wrong number of columns (left out):', '; '.join(bad))
    return only_channel(channels, [r for r in rows if len(r[1]) == len(channels)], cfg)


def only_channel(channels, rows, cfg):
    """a box that shares an odds sheet with its parent release keeps only its own column"""
    ch = cfg.get('only_channel')
    if not ch: return channels, rows
    i = channels.index(ch)
    return [ch], [[n, [o[i]]] for n, o in rows if o[i] not in ('-', 'n/a', 'N/A')]


def strip_prefix(name, key):
    """what's left of an odds-row name once the words that normalise to the section name are taken off"""
    w = name.split()
    for i in range(1, len(w) + 1):
        if norm(' '.join(w[:i])) == key:
            while i < len(w) and norm(w[i]) == '': i += 1    # trailing filler ("Cards")
            return ' '.join(w[i:])
    return name


def map_odds(secs, channels, rows, cfg, sketch):
    keyed = sorted(((norm(s['name']), s) for s in secs), key=lambda x: -len(x[0]))
    base = [s for s in secs if s['kind'] == 'base']
    unplaced = []
    by_key = {s['key']: s for s in secs}
    aliases = sorted(cfg.get('odds_alias', {}).items(), key=lambda x: -len(x[0]))
    for name, odds in rows:
        n = norm(name)
        alias = next(((a, k) for a, k in aliases if name.upper().startswith(a + ' ') or name.upper() == a), None)
        if alias:   # Topps names a few odds rows differently from the checklist
            targets, rest = [by_key[alias[1]]], name[len(alias[0]):]
        elif cfg.get('odds_sep') and cfg['odds_sep'] in name:
            head, rest = name.split(cfg['odds_sep'], 1)
            nh = norm(head)
            if nh in ('BASE', 'BASE CHARACTERS') and base: targets = base
            else:   # exact name first, then the longest section name it starts with, then a section that starts with it
                targets = ([s for k, s in keyed if k == nh] or [s for k, s in keyed if nh.startswith(k + ' ')]
                           or [s for k, s in keyed if k.startswith(nh + ' ')])[:1]
        else:
            hit = next(((k, s) for k, s in keyed if n == k or n.startswith(k + ' ')), None)
            targets, rest = ([hit[1]], strip_prefix(name, hit[0])) if hit else ([], name)
            if not targets:
                m = re.match(r'(?i)^(BASE CARDS|BASE|CHARACTERS)\b\s*(.*)$', name)
                if m: targets, rest = base, m.group(2)
        if not targets and 'SKETCH' in n:
            targets, rest = [sketch], re.sub(r'(?i)^.*?sketch cards?\s*', '', name) or 'Sketch card'
        if not targets:
            unplaced.append(name); continue
        label = parallel_name(re.sub(r'\([^)]*EXCLUSIVE\)', '', rest.upper()).strip(' -'))
        run = re.search(r'(?:^|\s)(?:1/1|/(\d+))(?:\s|$)', label)
        label = re.sub(r'\s*(?:1/1|/\d+)\s*', ' ', label).strip()
        if label in ('', 'BASE', 'BASE VERSION', 'UNNUMBERED'): label = 'BASE'
        excl = re.search(r'\((HOBBY|VALUE BOX|MEGA BOX|DELIGHT)[^)]*EXCLUSIVE\)', rest.upper())
        only = [c for c, o in zip(channels, odds) if o not in ('-', 'n/a', 'N/A')]
        p = {'name': 'Base' if label == 'BASE' else title(label), 'odds': dict(zip(channels, odds)),
             'only': (title(excl.group(1)) if excl else only[0] if len(channels) > 1 and len(only) == 1 else ''),
             'run': (1 if run and not run.group(1) else int(run.group(1)) if run else None)}
        p['oneOfOne'] = p['run'] == 1 or bool(re.search(r'SUPERFRACTOR|PRINTING PLATE|PADPARADSCHA', label))
        for s in targets:
            if not any(x['name'] == p['name'] for x in s['parallels']): s['parallels'].append(p)
    return unplaced


def main():
    slug, cl_pdf = sys.argv[1], sys.argv[2]
    odds_pdf = sys.argv[3] if len(sys.argv) > 3 else None
    cfg = AUTO_SETS[slug]
    secs, artists = parse_checklist(cl_pdf, cfg)
    out = []
    for s in secs:
        empty = [r['no'] for r in s['rows'] if not r['f']]
        if empty: print('   dropped rows with no text in', s['name'] + ':', ', '.join(empty))
        cards, i, rows = [], 0, drop_price_rows(s['name'], [r for r in s['rows'] if r['f']])
        while i < len(rows):
            j = i + 1
            while j < len(rows) and rows[j]['no'] == rows[i]['no']: j += 1
            kind = s['kind'] if s['kind'] != 'sketch' else 'insert'
            c = card_from_rows(rows[i]['no'], rows[i:j], kind, s['header'])
            if kind != 'auto' and j - i > 1:                 # facsimile duals, multi-subject inserts
                c['name'] = ' / '.join(r['f'][0] for r in rows[i:j] if r['f'])
            cards.append(c)
            i = j
        out.append({'key': s['name'], 'name': title(s['name']), 'kind': s['kind'] if s['kind'] != 'sketch' else 'insert',
                    'cards': cards, 'parallels': []})
    channels, odds_rows, unplaced, sketch_odds = ['Hobby'], [], [], []
    if odds_pdf:
        channels, odds_rows = parse_odds(odds_pdf, cfg)
        sketch_sec = {'parallels': []}
        unplaced = map_odds(out, channels, odds_rows, cfg, sketch_sec)
        sketch_odds = sketch_sec['parallels']
    data = {k: cfg.get(k, '') for k in ('name', 'short', 'maker', 'release', 'page', 'checklist', 'odds', 'about', 'checklistNote', 'oddsNote')}
    data.update(slug=slug, franchises=cfg['franchises'], franchise=cfg['franchises'][0], channels=channels, sections=out,
                sketch={'artists': len(set(artists)), 'odds': sketch_odds},
                oddsTable=[{'name': title(n), 'odds': dict(zip(channels, o))} for n, o in odds_rows])
    dst = os.path.join(ROOT, 'tools', 'data', 'sets', slug + '.json')
    with open(dst, 'w', encoding='utf-8') as fh:
        json.dump(data, fh, ensure_ascii=False, indent=1)
    print(f"{slug}: {len(out)} sections, {sum(len(s['cards']) for s in out)} cards, {len(odds_rows)} odds rows, "
          f"{len(set(artists))} sketch artists, channels {channels}")
    for s in out:
        print(f"   {s['kind']:6} {s['name'][:52]:52} {len(s['cards']):4}  pars {len(s['parallels'])}")
    if unplaced: print('   odds rows not placed (' + str(len(unplaced)) + '): ' + '; '.join(unplaced))


if __name__ == '__main__':
    main()
