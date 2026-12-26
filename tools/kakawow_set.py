#!/usr/bin/env python3
"""A Kakawow set -> tools/data/sets/<slug>.json, from Cardsmiths Breaks' checklist page.

    python3 -I tools/kakawow_set.py

Kakawow is a China-licensed maker and publishes no English checklist file, so the card list comes from
Cardsmiths Breaks (a third-party checklist site); the set page says so. Kakawow numbers each parallel
as its own subset (PD-B base, PD-I Silver, PD-IB Black ...), so each is a section here. No odds or print
runs are published for this release.
"""
import html, json, os, re, subprocess

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SETS = {
    '2023-kakawow-phantom-disney-100': {
        'url': 'https://cardsmithsbreaks.com/full-checklist/2023-kakawow-phantom-disney-100-years-of-wonder/',
        'name': '2023 Kakawow Phantom Disney 100 Years of Wonder', 'short': 'Kakawow Disney 100', 'release': '2023-03-01',
        'franchises': ['disney', 'pixar'],
        'about': 'Kakawow\u2019s Phantom set for Disney\u2019s 100th anniversary: a 180-card base set with Die-cut, Fireworks and Silver '
                 'versions, plus Wonder, Classic Reunion, Anniversary World Stamp, Retro Poster, Eternal Force, Signature, Gold, Black and '
                 'Platinum subsets.',
    },
}


def main():
    for slug, cfg in SETS.items():
        page = subprocess.run(['curl', '-sfL', '-A', 'Mozilla/5.0', cfg['url']], capture_output=True, check=True).stdout.decode('utf-8')
        rows_html = page[page.index('id="ck_rows"'):]
        group, sections = 'base', []
        for m in re.finditer(r'<span class="gn" data-ty="(\w+)">|<h3 class="sh"[^>]*><span>(.*?)<small>|<tr><td>(.*?)</td><td>(.*?)</td>', rows_html):
            if m.group(1):
                group = 'base' if m.group(1) == 'base' else 'insert'
            elif m.group(2) is not None:
                sections.append({'key': html.unescape(m.group(2)).strip(), 'name': html.unescape(m.group(2)).strip().title(),
                                 'kind': group, 'parallels': [], 'cards': []})
            elif sections:
                sections[-1]['cards'].append({'no': html.unescape(m.group(3)).strip(), 'name': html.unescape(m.group(4)).strip(),
                                              'sub': '', 'extra': '', 'debut': False})
        for s in sections:   # only the 180-card base itself is "base"; Die-cut, Fireworks and Silver are its versions
            if s['kind'] == 'base' and s['key'] != 'Base': s['kind'] = 'insert'
        data = {'slug': slug, 'name': cfg['name'], 'short': cfg['short'], 'maker': 'Kakawow', 'franchise': cfg['franchises'][0],
                'franchises': cfg['franchises'], 'release': cfg['release'], 'page': cfg['url'], 'pageLabel': 'Cardsmiths Breaks checklist',
                'checklist': '', 'odds': '', 'channels': ['Hobby'], 'about': cfg['about'],
                'compiledFrom': 'Cardsmiths Breaks\u2019 checklist',
                'sourceNote': 'Card list from Cardsmiths Breaks, a third-party checklist site \u2014 Kakawow publishes no English checklist '
                              'file for this release, and no odds or print runs.',
                'sections': sections, 'sketch': {'artists': 0, 'odds': []}, 'oddsTable': []}
        with open(os.path.join(ROOT, 'tools', 'data', 'sets', slug + '.json'), 'w', encoding='utf-8') as fh:
            json.dump(data, fh, ensure_ascii=False, indent=1)
        print(slug + ':', sum(len(s['cards']) for s in sections), 'cards;', ', '.join(f"{s['name']} {len(s['cards'])}" for s in sections))


if __name__ == '__main__':
    main()
