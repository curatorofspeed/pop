#!/usr/bin/env python3
"""A Disney Lorcana set -> tools/data/sets/<slug>.json, from the Lorcast card database (api.lorcast.com).

    python3 -I tools/lorcana_set.py <set code> <slug> [release date]     e.g.  9 disney-lorcana-fabled
                                                                               12 disney-lorcana-wilds-unknown 2026-05-15

Lorcast's own date is the day game stores get a set. The release calendar goes by the day it is out everywhere, a week
later since Winterspell: give that date as the third word.
Ravensburger doesn't publish a checklist file, so the card list comes from Lorcast (a community
database that mirrors the official card data). One section per rarity. Every Common to Legendary
card also comes in Cold Foil; Epic, Enchanted and Iconic cards are foil-only alternate arts.
"""
import json, os, subprocess, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
API = 'https://api.lorcast.com/v0'
# what the Market tab adds about the set's sales rule (tools/data/set-match.json)
MARKET_NOTE = {'12': 'Buzz Lightyear \u2014 Jungle Ranger counts by the card\u2019s name too, since many listings leave out the set.'}
UA = {'User-Agent': 'checklist-builder/1.0'}
RARITY = [('Common', 'Commons'), ('Uncommon', 'Uncommons'), ('Rare', 'Rares'), ('Super_rare', 'Super Rares'),
          ('Legendary', 'Legendaries'), ('Epic', 'Epics'), ('Enchanted', 'Enchanted'), ('Iconic', 'Iconic')]
FOIL_ONLY = {'Epic', 'Enchanted', 'Iconic'}
ORD = {'8': 'eighth', '9': 'ninth', '10': 'tenth', '11': 'eleventh', '12': 'twelfth', '13': 'thirteenth', '14': 'fourteenth'}


def get(path):
    # curl, not urllib: the python.org build on macOS ships without root certificates
    out = subprocess.run(['curl', '-sf', '-A', UA['User-Agent'], API + path], capture_output=True, check=True).stdout
    return json.loads(out)


def main():
    code, slug, date = sys.argv[1], sys.argv[2], (sys.argv + [''])[3]
    meta = next(s for s in get('/sets')['results'] if s['code'] == code)
    cards = get('/sets/' + code + '/cards')
    num = lambda c: (int(''.join(ch for ch in c['collector_number'] if ch.isdigit()) or 0), c['collector_number'])
    sections = []
    for key, label in RARITY:
        cs = sorted((c for c in cards if c.get('rarity') == key), key=num)
        if not cs: continue
        pars = [] if key in FOIL_ONLY else [{'name': 'Cold Foil', 'odds': {}, 'only': '', 'run': None, 'oneOfOne': False}]
        sections.append({'key': key, 'name': label, 'kind': 'base', 'parallels': pars, 'cards': [{
            'no': c['collector_number'],
            'name': c['name'] + (' \u2014 ' + c['version'] if c.get('version') else ''),
            'sub': ' \u00b7 '.join(x for x in [c.get('ink') or '/'.join(c.get('inks') or []), '/'.join(c.get('type') or [])] if x),
            'extra': ', '.join(c.get('illustrators') or []), 'debut': False} for c in cs]})
    name = 'Disney Lorcana \u2014 ' + meta['name']
    data = {'slug': slug, 'name': name, 'short': 'Lorcana ' + meta['name'], 'maker': 'Ravensburger', 'franchise': 'lorcana',
            'franchises': ['lorcana'], 'release': date or meta['released_at'][:10],
            'page': 'https://lorcast.com/sets/' + code, 'pageLabel': 'Card images on Lorcast',
            'checklist': '', 'odds': '', 'channels': ['Booster'],
            'about': ('The ' + ORD[code] + ' main Disney Lorcana set' if code in ORD else 'A Disney Lorcana set') + ': ' + str(len(cards)) +
                     ' cards \u2014 ' + ', '.join(f"{len(x['cards'])} {x['name']}" for x in sections) + '.',
            'compiledFrom': 'Lorcast\u2019s card list',
            'sourceNote': 'Card list from Lorcast (lorcast.com), a community database of the official Disney Lorcana card data; '
                          'Ravensburger does not publish a checklist file. Every Common to Legendary card also has a Cold Foil '
                          'version; Epic, Enchanted and Iconic cards are foil-only alternate arts.',
            **({'marketNote': MARKET_NOTE[code]} if code in MARKET_NOTE else {}),
            'sections': sections, 'sketch': {'artists': 0, 'odds': []}, 'oddsTable': [], 'matchExact': True}
    dst = os.path.join(ROOT, 'tools', 'data', 'sets', slug + '.json')
    with open(dst, 'w', encoding='utf-8') as fh:
        json.dump(data, fh, ensure_ascii=False, indent=1)
    print(f"{slug}: {name}, released {data['release']}, {len(cards)} cards in " + ', '.join(f"{s['name']} {len(s['cards'])}" for s in sections))


if __name__ == '__main__':
    main()
