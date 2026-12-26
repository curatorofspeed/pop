#!/usr/bin/env python3
"""A Topps set whose checklist file isn't available -> tools/data/sets/<slug>.json, from two sources:

    python3 -P tools/guide_set.py <slug> <guide page, saved as HTML> <Topps odds sheet, PDF>

  the cards and print runs   Checklist Insider's guide to the set (a third-party site; the set page says so)
  the odds                   Topps' own odds sheet. The guide's figures are only compared with it: the guide
                             had three of the 2025 Masterwork's BB-8 rows swapped.

The guide lists each set under "<name> Checklist": the number of cards, the versions with their print run and
odds, then a card a line ("A-AA Adria Arjona as Bix Caleen", "1 Snow White - Snow White and the Seven Dwarfs").
A second and third signer follow on lines of their own. SETS says what each of those lists is and what Topps'
sheet calls it, and holds the corrections: "fix" (slips in the guide's text), "cards" (a list the guide has wrong),
"add" (a card it misses), "plays" (who a signer played), "films" (which film a signed role is from) and "norun" (a
print run Topps' odds rule out). It stops when an odds row finds no list and prints CHECK for anything that doesn't
add up: read those. Both lists were compared card by card with Cardsmiths Breaks, Checklist Center, Diamond Cards
Online and Trader Cracks (Dec 25 2026).
"""
import html, json, os, re, sys
from html.parser import HTMLParser
from pypdf import PdfReader

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')

# guide's name -> (kind, our name, the odds sheet's name, options); options kept with the set's data for its eBay
# searches (tools/build_sets.js: rowQuery, sectionQuery): search = what sellers call it, word = the kind of signed card
# ("relic", "pen"), tag = its label on a checklist in place of "Auto", scenes = they give the scene's name only,
# searchSub = the cards of one character differ by their second line (a jersey's team)
SETS = {
    '2025-topps-star-wars-masterwork': {
        'name': '2025 Topps Star Wars Masterwork', 'short': 'Star Wars Masterwork 2025', 'franchises': ['starwars'], 'release': '2026-06-03',
        'page': 'https://www.checklistinsider.com/2025-topps-star-wars-masterwork', 'odds_mode': 'narrow', 'channels': ['Hobby'],
        'sheet': 'https://xcdn.checklistinsider.com/public/2026/05/2025-Topps-Star-Wars-Masterwork-Checklist-Downloads-Odds.pdf',
        'about': 'The 2025 edition of Topps\u2019 premium Star Wars release, which came out in June 2026: a 100-card base set, inserts on masked '
                 'characters (Under Disguise), droids (Short Circuit) and Anakin Skywalker\u2019s fall, relics from The Mandalorian, Ahsoka, Andor '
                 'and Skeleton Crew, one-of-one Return of the Jedi film cels, and 96 on-card autographs, plus cards signed by two, three, four and '
                 'ten of the cast.',
        'marketNote': 'Many listings call this set 2026 Topps Star Wars Masterwork, after the year it came out. Those count here too when they sold '
                      'before the 2026 set was out, or show one of this set\u2019s card numbers.',
        'lists': {
            'Base': ('base', 'Base set', 'Base Cards', {}),
            'Under Disguise': ('insert', 'Under Disguise', 'Under Disguise', {}),
            'Fall of the Chosen One': ('insert', 'Fall of the Chosen One', 'Fall of the Chosen One', {}),
            'Short Circuit': ('insert', 'Short Circuit', 'Short Circuit', {}),
            'Galactic Die-Cut Pods': ('insert', 'Galactic Die-Cut Pods', 'Galactic Die Cut Pods', {}),
            'BB-8': ('insert', 'BB-8', 'BB-8', {'who': 'BB-8', 'scenes': True}),            # ten scenes of his: "An Initial Threat", "Fixing D-O"
            'Lothal Jedi Temple Mortis Gods Painting Puzzle': ('insert', 'Lothal Jedi Temple Mortis Gods Painting Puzzle', 'Lothal Jedi Temple Mortis Gods Painting Puzzle', {'search': 'Mortis'}),
            'On-Card Autographs': ('auto', 'On-Card Autographs', '2025 Masterworks On Card Autographs', {'search': '(auto,autograph)'}),
            'Duo Autographs': ('auto', 'Duo Autographs', 'Duo Autographs', {'search': '(dual,duo) (auto,autograph)'}),
            'Trio Autographs': ('auto', 'Trio Autographs', 'Trio Autographs', {'search': '(triple,trio) (auto,autograph)'}),
            'Quad Autographs': ('auto', 'Quad Autographs', 'Quad Autographs', {'search': 'quad (auto,autograph)'}),
            'Ultimate Book Card Autographs': ('auto', 'Ultimate Autograph Book Cards', 'Ultimate Book Card Autos', {'search': 'book (auto,autograph)'}),
            'Masterwork Autograph Relics': ('auto', 'Autograph Relics', 'Autograph Relic Cards', {'tag': 'Auto Relic', 'word': 'relic'}),
            'Skeleton Crew Autograph Relics': ('auto', 'Skeleton Crew Autograph Relics', 'Skeleton Crew Auto Relic', {'tag': 'Auto Relic', 'word': 'relic', 'search': 'Skeleton Crew relic (auto,autograph)'}),
            'ROTJ Film Cel Autograph Relics': ('auto', 'ROTJ Film Cel Autograph Relics', 'ROTJ Film Cell Auto Relic', {'one': True, 'tag': 'Film Cel Auto', 'word': 'Film Cel'}),
            'Pen Autograph Relics': ('auto', 'Autograph Pen Relics', 'Pen Autograph Relic', {'one': True, 'tag': 'Auto Pen Relic', 'word': 'pen'}),
            'Masterwork Relics': ('relic', 'Relics', 'Relic Cards', {'search': 'Relic'}),
            'Skeleton Crew Relics': ('relic', 'Skeleton Crew Relics', 'Skeleton Crew Relic', {'search': 'Skeleton Crew Relic'}),
            'ROTJ Film Cels': ('relic', 'ROTJ Film Cel Relics', 'ROTJ Film Cell Relic', {'one': True, 'search': 'Film Cel'}),
            'Sketch Cards': ('sketch', '', 'Sketch Cards', {}),
        },
        # on Topps' sheet, but nobody says which cards they are
        'unlisted': {'Buyback On-Card Autographs': 'Harrison Ford Buyback On Card Autos', '10 Years of Masterwork Buybacks': '10 Years of Masterworks Buybacks'},
        # Topps' sheet prints 1:119 for these two; five copies each of ten cards is about 1:1,119, so no odds are shown for them
        'typo': {'BB-8 Colored Metal': '1:119', 'Skeleton Crew Relic Black': '1:119'},
        'fix': [('Jawa O(utland', 'Jawa (Outland'), ('as Cassian Andor Jedi', 'as Cassian Andor'), ('as Master Indara Yord', 'as Jedi Master Indara'),
                ('as Fandar', 'as Yord Fandar'), ('SHOC-5 D-0', 'SHOC-5 D-O')],
        # signed film cels: the guide names only the signer
        'plays': {'Tim Rose': 'Admiral Ackbar', 'Anthony Daniels': 'C-3PO', 'Billy Dee Williams': 'Lando Calrissian', 'Carrie Fisher': 'Leia Organa',
                  'Ian McDiarmid': 'The Emperor', 'Mark Hamill': 'Luke Skywalker', 'Harrison Ford': 'Han Solo', 'Jeremy Bulloch': 'Boba Fett',
                  'Michael Pennington': 'Moff Jerjerrod', 'Warwick Davis': 'Wicket W. Warrick', 'Mike Quinn': 'Nien Nunb',
                  'Kenneth Colley': 'Admiral Piett', 'Simon Williamson': 'Max Rebo'},
        'playsNote': 'For the signed film cels the list gives only the signer, so the character shown is the one they played in the film.',
        'oddsCaveat': 'The sheet says its odds are subject to change.',
        'oddsNote': 'It prints 1:119 for two parallels numbered to 5 (BB-8 Colored Metal and Skeleton Crew Relics Black), which can\u2019t be '
                    'right for that few cards, so they are listed without odds. Two one-of-one lines aren\u2019t in the checklist because nobody '
                    'lists their cards: the 10 Years of Masterworks buybacks and the Harrison Ford buyback autographs.',
    },
    '2026-topps-chrome-disney': {
        'name': '2026 Topps Chrome Disney', 'short': 'Chrome Disney 2026', 'franchises': ['disney', 'pixar'], 'release': '2026-06-17',
        'page': 'https://www.checklistinsider.com/2026-topps-chrome-disney', 'odds_mode': 'wide', 'channels': ['Hobby', 'Value Box', 'Mega Box'],
        'sheet': 'https://xcdn.checklistinsider.com/public/2026/06/2026-Topps-Chrome-Disney-Checklist-Downloads-Checklist-Insider-odds.pdf',
        'cols': [0, 2, 5],          # Topps prints three versions of the Value and Mega boxes (CEE, EA, SE); EA is shown
        'about': 'A 200-card Chrome base set across Disney and Pixar, 20 of them debuts from films like Toy Story 5, Hoppers and Zootopia 2. The inserts '
                 'mark anniversaries for Winnie the Pooh, Cars, Monsters, Inc. and Moana and put Mickey & Friends in 30 more MLB home jerseys, and the '
                 'autographs run from Tom Hanks, Miley Cyrus and Will Smith to Lewis Hamilton on a Cars 2 card.',
        'lists': {
            'Base': ('base', 'Base', 'Base Card', {'alias': 'Base'}),
            'Base Image Variations': ('insert', 'Image Variations', 'Base Card Image Variations', {}),
            'Iconic Moments': ('insert', 'Iconic Moments', 'Iconic Moments', {}),
            'Future Stars': ('insert', 'Future Stars', 'Future Stars', {}),
            'Disney Ink and Paint': ('insert', 'Disney Ink and Paint', 'Disney Ink and Paint', {}),
            'Disney Channel Throwback': ('insert', 'Disney Channel', 'Disney Channel', {}),
            'Alice In Wonderland 75th Anniversary': ('insert', 'Alice in Wonderland 75th Anniversary', 'Alice in Wonderland 75th Anniversary', {}),
            'Cars 20th Anniversary': ('insert', 'Cars 20th Anniversary', 'Cars 20th Anniversary', {}),
            'Darkwing Duck 35th Anniversary': ('insert', 'Darkwing Duck 35th Anniversary', 'Darkwing Duck 35th Anniversary', {}),
            'Monsters, Inc. 25th Anniversary': ('insert', 'Monsters, Inc. 25th Anniversary', 'Monsters, Inc. 25th Anniversary', {}),
            'Moana 10th Anniversary': ('insert', 'Moana 10th Anniversary', 'Moana 10th Anniversary', {}),
            'High School Musical 20th Anniversary': ('insert', 'High School Musical 20th Anniversary', 'High School Musical 20th Anniversary', {}),
            'Winnie the Pooh 100th Anniversary': ('insert', 'Winnie the Pooh 100th Anniversary', 'Winnie the Pooh 100th Anniversary', {}),
            'Dumbo 85th Anniversary': ('insert', 'Dumbo 85th Anniversary', 'Dumbo 85th Anniversary', {}),
            'Mickey & Friends MLB Home Jersey Set': ('insert', 'Mickey & Friends MLB Home Jersey Set', 'Mickey & Friends MLB Home Jersey Set', {'sub': True, 'search': 'MLB', 'searchSub': True}),
            'Mickey & Friends Ukiyo-E': ('insert', 'Mickey & Friends Ukiyo-e', 'Mickey and Friends Ukiyo-e', {'search': 'Ukiyo-e'}),
            'Art of Disney': ('insert', 'Art of Disney', 'Art of Disney', {'sub': True}),
            'Tron Tek': ('insert', 'Tron Tek', 'Tron Tek', {}),
            'Disney Reflections': ('insert', 'Disney Reflections', 'Disney Reflections', {}),
            'Lilo & Stitch Shadowbox': ('insert', 'Lilo & Stitch Shadowbox', 'Lilo and Stitch', {}),
            'The Heart of Te Fiti Shadowbox': ('insert', 'The Heart of Te Fiti Shadowbox', 'The Heart of Te Fiti', {}),
            'The Rose Shadowbox': ('insert', 'The Rose Shadowbox', 'The Rose', {}),
            'Helix': ('insert', 'Helix', 'Helix', {}),
            'Super Strength Chrome': ('insert', 'Super Strength Chrome', 'Super Strength Chrome', {}),
            'Scorched': ('insert', 'Scorched', 'Scorched', {}),
            'Toy Story 5 First Edition': ('insert', 'Toy Story 5 First Edition', 'Toy Story 5 First Edition', {}),
            'Golden Age Posters': ('insert', 'Golden Age Posters', 'Golden Age Posters', {}),
            'The One And Only': ('insert', 'The One and Only', 'The One And Only', {}),
            'The One And Only Walt': ('insert', 'The One and Only Walt', 'The One And Only Walt', {}),
            'Disney Chrome Facsimile Autographs': ('insert', 'Facsimile Autographs', 'Facsimile Autographs', {}),
            'Disney Chrome Facsimile Dual Autographs': ('insert', 'Dual Facsimile Autographs', 'Dual Facsimile Autographs', {}),
            'Disney Chrome Facsimile Triple Autographs': ('insert', 'Triple Facsimile Autographs', 'Triple Facsimile Autographs', {}),
            'Disney Chrome Facsimile Quad Autographs': ('insert', 'Quad Facsimile Autographs', 'Quad Facsimile Autographs', {}),
            'Authentic Autographs': ('auto', 'Authentic Autographs', 'Authentic Autographs', {'search': '(auto,autograph)'}),
            'Cars Authentic Autographs': ('auto', 'Cars Authentic Autographs', 'Cars Authentic Autographs', {'search': 'Cars (auto,autograph)'}),
            'Disney Channel Throwback Autographs': ('auto', 'Disney Channel Autograph Variations', 'Disney Channel Autograph Variation', {'search': 'Disney Channel (auto,autograph)'}),
            'Disney Princess Autographs': ('auto', 'Disney Princess Autographs', 'Disney Princesses Autographs', {'search': 'Princess (auto,autograph)'}),
            'Disney Dual Autographs': ('auto', 'Disney Dual Autographs', 'Disney Dual Autographs', {'search': 'dual (auto,autograph)'}),
            'Disney Triple Autographs': ('auto', 'Disney Triple Autographs', 'Disney Triple Autographs', {'search': 'triple (auto,autograph)'}),
            'Disney Quad Autographs': ('auto', 'Disney Quad Autographs', 'Disney Quad Autographs', {'search': 'quad (auto,autograph)'}),
            'Sketch Cards': ('sketch', '', 'Sketch Cards', {}),
            'Disney & Pixar Studio Artist Sketch Cards': ('sketch', '', 'Disney & Pixar Studio Artist Sketch Cards', {}),
        },
        'unlisted': {}, 'typo': {},
        'fix': [],
        # the guide's version of this list has four garbled cards; these three are on Cardsmiths Breaks, Checklist Center and Trader Cracks
        'cards': {'Disney Chrome Facsimile Quad Autographs': [('QD-1', 'Mickey Mouse/Minnie Mouse/Goofy/Pluto'), ('QD-2', 'Woody/Lightning McQueen/Mr. Incredible/Sulley'),
                                                              ('QD-3', 'Gabriella Montez/Troy Bolton/Sharpay Evans/Chad Danforth')]},
        # two have sold at Goldin (#04/10 and #09/10, both "#AA-LH"), and Topps' odds work out to about 30 of these cards, not 20
        'add': {'Cars Authentic Autographs': [('AA-LH', 'Lewis Hamilton as Lewis Hamilton')]},
        # the guide says /100; at 1:8,426 in as many Hobby packs as its 1/1s point to, that is about 20 of each
        'norun': {('Super Strength Chrome', 'Speckle')},
        'plays': {},
        'films': {'AA-AS': 'Toy Story 2', 'AA-CE': 'Lightyear', 'AA-DS': 'Beauty and the Beast (2017)', 'AA-EON': 'Finding Dory', 'AA-HB': 'The Little Mermaid (2023)',
                  'AA-JL': 'Peter Pan & Wendy', 'AA-LE': 'Beauty and the Beast (2017)', 'AA-MB': 'Toy Story 4', 'AA-MMC': 'The Little Mermaid (2023)',
                  'AA-MMS': 'Aladdin (2019)', 'AA-NS': 'Aladdin (2019)', 'AA-WS': 'Aladdin (2019)', 'AA-LH': 'Cars 2', 'AA-JV': 'Cars 2'},
        'oddsNote': 'It also says a card on the list may not come in every parallel. The sheet has three versions of the Value Box and the Mega Box '
                    '(CEE, EA and SE); the EA figures are shown. Checklist sites give the '
                    'Super Strength Chrome speckle cards a run of 100, but Topps\u2019 odds work out to about 20 of each, so no run is shown for them.',
    },
}

LADDER = re.compile(r'^(.+?)(?:\s+/(\d+)|\s+(1/1))?(?:\s+\((1:[^)]*|no odds listed)\))?$')
ODDS = r'1:[\d,]+'


class Lines(HTMLParser):
    """a page as (tag, text) lines"""
    BREAK = {'p', 'li', 'br', 'div', 'button', 'summary', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'}

    def __init__(self):
        super().__init__(); self.out, self.buf, self.skip, self.h = [], '', 0, 'p'

    def flush(self):
        t = re.sub(r'\s+', ' ', self.buf).strip(); self.buf = ''
        if t: self.out.append((self.h, t))

    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style', 'noscript', 'svg'): self.skip += 1
        elif tag in self.BREAK:
            self.flush(); self.h = tag if tag[0] == 'h' else 'p'

    def handle_endtag(self, tag):
        if tag in ('script', 'style', 'noscript', 'svg'): self.skip = max(0, self.skip - 1)
        elif tag in self.BREAK: self.flush(); self.h = 'p'

    def handle_data(self, d):
        if not self.skip: self.buf += d


def guide(path, cfg):
    """{list: {'n', 'run', 'ladder': [(version, run, odds)], 'cards': [(number, text, [more signers])]}}"""
    p = Lines(); p.feed(open(path, encoding='utf-8', errors='replace').read()); p.flush()
    out, cur = {}, None
    for tag, t in p.out:
        if tag in ('h1', 'h2', 'h3', 'h4'):
            name = re.sub(r'\s+Checklist$', '', t)
            cur = out.setdefault(name, {'n': 0, 'run': None, 'ladder': [], 'cards': [], 'names': []}) if tag == 'h3' and t.endswith(' Checklist') and (name in cfg['lists'] or name in cfg['unlisted']) else None
            continue
        if cur is None or re.match(r'^(\$[\d,.]+|Buy on|\*)$', t): continue
        for a, b in cfg['fix']: t = t.replace(a, b)
        t = t.replace('\u2019', "'")
        m = re.match(r'^(\d+) (?:cards?|subjects?|artists?)\b[^.]*\.', t)
        if m and not cur['n']: cur['n'] = int(m.group(1)); continue
        if re.match(r'^(?:Pack odds|Odds|\w+ Artists Sketch odds) - |^(?:[\w ]+ )?(?:Parallels|Versions):$|^(?:Hobby|Value Blaster|Mega Box) exclusive\.$|^(?:Continuation|No odds listed|(?:Full l|L)ist not provided by Topps)\.$', t): continue
        m = re.match(r'^(?:/(\d+)|1/1)(?: or (?:less|1/1))?\.$', t)
        if m: cur['run'] = int(m.group(1) or 1); continue
        m = LADDER.match(t)
        if m and (m.group(2) or m.group(3) or m.group(4)) and not cur['cards']:
            cur['ladder'].append((m.group(1), 1 if m.group(3) else int(m.group(2) or 0) or None, m.group(4) or '')); continue
        m = re.match(r'^((?:[A-Z][A-Z0-9&]*-)?[A-Z0-9]*\d[A-Z0-9]*|[A-Z][A-Z0-9&]*-[A-Z0-9]+) (.+)$', t)
        if m: cur['cards'].append((m.group(1), m.group(2), []))
        elif cur['cards'] and ' as ' in t: cur['cards'][-1][2].append(t)
        else: cur['names'].append(t)
    for g, cards in cfg.get('cards', {}).items(): out[g].update(cards=[(no, t, []) for no, t in cards], n=len(cards))
    for g, cards in cfg.get('add', {}).items():
        out[g]['cards'] = sorted(out[g]['cards'] + [(no, t, []) for no, t in cards]); out[g]['n'] += len(cards)
    return out


def odds_rows(pdf, cfg):
    """Topps' sheet as [(row name, {channel: odds})], in its own order"""
    pages = [(p.extract_text(extraction_mode='layout') or '') for p in PdfReader(pdf).pages]
    if cfg['odds_mode'] == 'wide':              # a row a line
        rows = []
        for line in '\n'.join(pages).split('\n'):
            m = re.match(r'^\s*(.*?)\s{2,}((?:(?:' + ODDS + r'|-)\s*)+)$', line)
            if m:
                v = m.group(2).split()
                rows.append((m.group(1).strip().replace('Interal', 'Internal'), {c: v[i] for c, i in zip(cfg['channels'], cfg['cols'])}))
        return rows
    # a narrow table: each name is wrapped over several lines, and every one starts with its list's name
    text = re.sub(r'\*Odds Subject to Change|Cards\s+SKU 1 Pack\s+Rate', ' ', '\n'.join(pages))
    vals = re.findall(ODDS + r'|(?<=\s)\d,\d{3}(?=\s)', text)
    names = re.sub(r'\s+', ' ', re.sub(ODDS + r'|(?<=\s)\d,\d{3}(?=\s)', ' ', text)).strip()
    heads = sorted([x[2] for x in cfg['lists'].values()] + list(cfg['unlisted'].values()), key=len, reverse=True)
    parts = re.split(r'(?<![\w-])(' + '|'.join(map(re.escape, heads)) + r')(?![\w-])', names)
    if parts[0].strip(): raise SystemExit('odds sheet: no list for ' + parts[0])
    full = [(parts[i] + ' ' + parts[i + 1].strip()).strip() for i in range(1, len(parts), 2)]
    if len(full) != len(vals): raise SystemExit(f'odds sheet: {len(full)} names, {len(vals)} odds')
    comma = lambda v: '1:' + format(int(re.sub(r'^1:|,', '', v)), ',')                # it also prints "1,249" and "1:5570"
    return [(n, {cfg['channels'][0]: comma(v)}) for n, v in zip(full, vals)]


def pretty(name):
    """the sheet's version name as the pages show it: "Base Speckle" and "Sparkle Base" are the plain cards of their sets"""
    name = re.sub(r'\bSuperfractor\b', 'SuperFractor', name)
    name = re.sub(r'^Base (?=Speckle|Sparkle)|(?<=Sparkle) Base$|(?<=Gold) Base$|(?<=Refractor) Base$', '', name)
    return re.sub(r'^Printing Plates\b.*', 'Printing Plates', name)


def key(name):
    """a version's name for matching the guide with the sheet: "Mickey Mouse Red & Black Refractor /28" is "... Red and Black\""""
    k = name.lower().replace('&', 'and').replace('-', ' ').replace('refractor', ' ').replace('mini diamond', 'minidiamond').replace('ray wave', 'raywave')
    k = re.sub(r'\bbase (?=speckle|sparkle|gold)|(?<=sparkle) base\b|(?<=gold) base\b', '', k.strip())
    return re.sub(r'\s+', ' ', re.sub(r'^super$|super\s*$', 'super', k)).strip()


def signer(text, cfg):
    m = re.match(r'^(.*?)(?: as (.*?))?(?: \((.*)\))?$', text)
    who, char, relic = m.group(1).strip(), (m.group(2) or '').strip(), (m.group(3) or '').strip()
    return {'name': who, 'character': char or cfg['plays'].get(who, ''), 'extra': relic_of(relic)}


def relic_of(t):
    """'TIE Fighter - Ahsoka' -> 'TIE Fighter, Ahsoka'"""
    return ', '.join(x.strip() for x in t.split(' - ')) if t else ''


def make_card(kind, no, text, more, opt, cfg):
    if kind == 'auto':
        s = [signer(x, cfg) for x in [text] + more]
        if no in cfg.get('films', {}): s[0]['extra'] = cfg['films'][no]
        return {'no': no, 'name': ' / '.join(x['name'] for x in s), 'sub': ' / '.join(x['character'] for x in s if x['character']),
                'extra': s[0]['extra'] if len({x['extra'] for x in s}) == 1 else '', 'signers': s, 'debut': False}
    debut = text.endswith(' DEBUT')
    if debut: text = text[:-6]
    name, _, frm = text.partition(' - ')
    sub = ''
    m = re.match(r'^(.*?) \((.*)\)$', name + (' - ' + frm if frm else '')) if kind == 'relic' else None
    if m: name, (sub, _, frm) = m.group(1), m.group(2).partition(' - ')
    if opt.get('sub'): sub, frm = frm, ''
    if opt.get('who'): sub = opt['who']
    names = [x.strip() for x in name.split('/')]
    if len(names) > 1: name = ', '.join(names[:-1]) + ' and ' + names[-1]
    return {'no': no, 'name': name, 'sub': sub.strip(), 'extra': {'Pooh': 'Winnie the Pooh', 'Toad': 'The Adventures of Ichabod and Mr. Toad'}.get(frm.strip(), frm.strip()), 'debut': debut}


def build(slug, page, pdf):
    cfg = SETS[slug]; lists, rows = guide(page, cfg), odds_rows(pdf, cfg)
    by_sheet = {v[2]: k for k, v in cfg['lists'].items()}
    heads = sorted(list(by_sheet) + list(cfg['unlisted'].values()) + [v[3]['alias'] for v in cfg['lists'].values() if v[3].get('alias')], key=len, reverse=True)
    alias = {v[3]['alias']: v[2] for v in cfg['lists'].values() if v[3].get('alias')}
    table, vers, notes = [], {}, []
    for name, odds in rows:
        head = next((h for h in heads if name == h or name.startswith(h + ' ')), None)
        if re.match(r'^(Disney|Pixar) Internal Artists Sketch$', name): head, rest = 'Disney & Pixar Studio Artist Sketch Cards', name
        elif head is None: raise SystemExit('odds sheet: no list for "' + name + '"')
        else: rest = name[len(head):].strip()
        head = alias.get(head, head)
        shown = {c: ('-' if cfg['typo'].get(name) == v else v) for c, v in odds.items()}
        table.append({'name': re.sub(r'\s*Cyan,.*$', '', re.sub(r'\bSuperfractor\b', 'SuperFractor', name)), 'odds': odds})
        if head in by_sheet: vers.setdefault(by_sheet[head], []).append((pretty(rest) or 'Base', shown))
    sections, sketch = [], {'artists': 0, 'odds': []}
    for g, (kind, title, sheet, opt) in cfg['lists'].items():
        L = lists.get(g)
        if not L: raise SystemExit('guide: no list called "' + g + '"')
        runs = {key(n): r for n, r, _ in L['ladder']}
        pars, used = [], set()
        for name, odds in vers.get(g, []):
            k = key(name)
            run = L['run'] if name == 'Base' and k not in runs else runs.get(k, 0)
            if run == 0 and name not in ('Base', 'Refractor') and kind != 'sketch': notes.append(f'{title}: "{name}" is on the sheet, not in the guide')
            if (title, name) in cfg.get('norun', ()): run = None
            used.add(k); on = [c for c in cfg['channels'] if odds[c] != '-']
            one = run == 1 or bool(re.search(r'SuperFractor|Printing Plate', name)) or bool(opt.get('one') and name == 'Base')
            pars.append({'name': name, 'odds': odds, 'only': on[0] if len(on) == 1 and len(cfg['channels']) > 1 else '', 'run': None if one else run or None, 'oneOfOne': one})
            gd = next((o for n, _, o in L['ladder'] if key(n) == k), None)
            if gd and gd != 'no odds listed':
                a = re.findall(ODDS, gd); b = [odds[c] for c in cfg['channels'] if odds[c] != '-']
                if a != b: notes.append(f'{title}, {name}: guide {a}, sheet {b}')
        for n, r, _ in L['ladder']:
            if key(n) not in used and vers.get(g) and kind != 'sketch': notes.append(f'{title}: "{n}" is in the guide, not on the sheet')
        if kind == 'sketch':
            sketch['artists'] += L['n']
            called = {'Base': 'Sketch card', 'Disney Internal Artists Sketch': 'Disney studio artists', 'Pixar Internal Artists Sketch': 'Pixar studio artists'}
            sketch['odds'] += [{'name': called.get(p['name'], p['name']), 'odds': p['odds'], 'only': p['only'], 'oneOfOne': False} for p in pars]
            sketch.setdefault('names', []).extend(L['names'])
            if len(L['names']) != L['n']: notes.append(f'{g}: {L["n"]} artists, {len(L["names"])} names')
            continue
        cards = [make_card(kind, no, text, more, opt, cfg) for no, text, more in L['cards']]
        if len(cards) != L['n']: notes.append(f'{title}: the guide says {L["n"]} cards and lists {len(cards)}')
        if L['names']: notes.append(f'{title}: unread lines {L["names"][:4]}')
        plain = any(p['name'] == 'Base' for p in pars)
        sec = {'key': g, 'name': title, 'kind': kind, 'parallels': pars, 'cards': cards}
        if kind != 'base' and kind != 'auto' and not plain: sec['noBase'] = True       # every copy is one of the listed versions
        sec.update({k: opt[k] for k in ('tag', 'word', 'search', 'scenes', 'searchSub') if k in opt})
        sections.append(sec)
    order = {'base': 0, 'insert': 1, 'relic': 2, 'auto': 3}
    sections.sort(key=lambda s: order[s['kind']])
    return cfg, sections, sketch, table, notes


def main():
    slug, page, pdf = sys.argv[1:4]
    cfg, sections, sketch, table, notes = build(slug, page, pdf)
    artists = len(set(sketch.pop('names', [])))
    sketch['artists'] = artists or sketch['artists']
    data = {'slug': slug, 'name': cfg['name'], 'short': cfg['short'], 'maker': 'Topps', 'franchise': cfg['franchises'][0], 'franchises': cfg['franchises'],
            'release': cfg['release'], 'page': cfg['page'], 'pageLabel': 'Checklist Insider guide', 'checklist': '', 'odds': cfg['sheet'], 'oddsLabel': 'Topps\u2019 odds sheet (PDF)', 'channels': cfg['channels'],
            'about': cfg['about'], 'compiledFrom': 'Checklist Insider\u2019s card list and Topps\u2019 published odds', 'runsFrom': 'Checklist Insider',
            'sourceNote': 'Card list and print runs from Checklist Insider, a third-party checklist site, checked against four others; odds from Topps\u2019 '
                          'published odds sheet.' + (' ' + cfg['playsNote'] if cfg.get('playsNote') else ''),
            'oddsNote': cfg['oddsNote'], 'sections': sections, 'sketch': sketch, 'oddsTable': table}
    for k in ('oddsCaveat', 'marketNote'):
        if cfg.get(k): data[k] = cfg[k]
    with open(os.path.join(ROOT, 'tools', 'data', 'sets', slug + '.json'), 'w', encoding='utf-8') as fh:
        json.dump(data, fh, ensure_ascii=False, indent=1)
    print(f"{slug}: {sum(len(s['cards']) for s in sections)} cards in {len(sections)} sets, {sketch['artists']} sketch artists, {len(table)} odds rows")
    for s in sections: print(f"  {s['kind']:6} {s['name']} {len(s['cards'])}, " + ', '.join(p['name'] + ('' if not p['run'] else ' /' + str(p['run'])) for p in s['parallels']))
    for n in notes: print('  CHECK ' + n)


if __name__ == '__main__':
    main()
