#!/usr/bin/env python3
"""2022 Marvel Metal Universe Spider-Man (SkyBox / Upper Deck) -> tools/data/sets/2022-marvel-metal-universe-spider-man.json

    python3 -I tools/ud_metal_universe_2022.py

Transcribed from Upper Deck's own checklist page (upperdeck.com/checklist/2022-metal-universe-spider-man-checklist/,
read Dec 17 2026), which lists every card with its odds and serial numbering. That page blocks scripted
downloads, so the cards are kept here. Upper Deck lists each parallel as a 100-card set of its own; here
they are folded into the parallels of the base set they mirror.
"""
import json, os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
CH = ['Hobby', 'e-Pack', 'Blaster']

BASE = ('Agent Venom|Ai Apaec|Alistair Smythe|Ant-Man|Anya Corazon|Aunt May|Beast|Ben Parker|Black Bolt|Black Cat|Black Panther|'
        'Black Tarantula|Black Widow|Boomerang|Cosmic Spider-Man|Captain America|Captain Marvel|Carnage|Chameleon|Crime Master|'
        'Daredevil|Doctor Octopus|Doctor Strange|Doppleganger|Electro|Falcon|Flash Thompson|Ghost-Spider|Green Goblin|Hammerhead|'
        'Hawkeye|Hobgoblin|Hulk|Hydro-Man|Iron Fist|Iron Man|Iron Spider|Ironheart|J. Jonah Jameson|Jessica Jones|Kangaroo|Knull|'
        'Kraven|Lizard|Luke Cage|Madame Web|Magneto|Maria Hill|Mary Jane Watson|Mayday Parker|Medusa|Miles Morales|Mister Sinister|'
        'Molten Man|Moon Knight|Morbius|Morlun|Mr. Negative|Ms. Marvel|Mysterio|Nick Fury|Nova|SP//dr|Spider-Man|Peter Porker|'
        'Prowler|Jackal|Rhino|Ronin|Sandman|Scarlet Spider|Scarlet Witch|Scorpion|Scream|Sentry|Spot|She-Hulk|Shocker|Shriek|Silk|'
        'Silver Sable|Silvermane|Spencer Smythe|Spider-Man 2099|Spider-Man Noir|Spider-Punk|Spider-Woman|Superior Spider-Man|Thor|'
        'Tinkerer|Tombstone|Toxin|Venom|Vision|Vulture|War Machine|White Tiger|Wilson Fisk|Winter Soldier|Wolverine').split('|')
HIGH = [('Calypso' if i == 14 else n) for i, n in enumerate(BASE)]   # #115 is Calypso where #15 is Cosmic Spider-Man

# Comic Cuts: Amazing Spider-Man issue -> serial numbering (/40 unless listed)
CC_RUN = {114: 30, 131: 35, 337: 30, 346: 35, 360: 45, 361: 45, 362: 30, 375: 55, 400: 50, 410: 35, 415: 30}
CC_ISSUES = [1, 2, 3, 5, 6, 7, 11, 12, 13, 14, 15, 17, 18, 20, 21, 22, 23, 24, 25, 26, 28, 29, 31, 32, 33, 34, 35, 37, 38, 39, 40,
             41, 42, 43, 44, 46, 50, 51, 59, 62, 68, 75, 78, 82, 86, 89, 92, 94, 96, 97, 98, 100, 101, 102, 111, 113, 114, 119, 120,
             121, 122, 123, 124, 125, 131, 133, 134, 136, 137, 144, 149, 194, 195, 210, 212, 238, 252, 256, 265, 293, 294, 298, 299,
             300, 316, 337, 345, 346, 360, 361, 362, 363, 375, 400, 410, 415]
CC_ANNUALS = [(1, 40), (16, 45), (21, 55)]
CONWAY = [111, 113, 114, 119, 120, 121, 122, 123, 124, 125, 131, 133, 136, 137, 144, 149]
BAGLEY = [345, 361, 362, 363, 375, 378, 400, 410, 415]


def odds(h=None, e=None, b=None):
    return {'Hobby': h or '-', 'e-Pack': e or '-', 'Blaster': b or '-'}


def par(name, o=None, run=None, only=''):
    return {'name': name, 'odds': o or odds(), 'only': only, 'run': run, 'oneOfOne': run == 1}


def section(name, kind, cards, pars=None, note=''):
    return {'key': name, 'name': name, 'kind': kind, 'note': note, 'parallels': pars or [],
            'cards': [{'no': no, 'name': n, 'sub': '', 'extra': extra, 'debut': False} for no, n, extra in cards]}


def base_pars(high):
    return [par('Grandiose', odds('1:18', '1:18', '1:18') if high else odds('1:9', '1:9', '1:9')),
            par('Light FX Gold', odds('1:8', '1:8', '1:8')),
            par('Light FX Yellow', odds(b='1:2'), only='Blaster'),
            par('Light FX Pink', run=75), par('Light FX Turquoise', run=50), par('Light FX Orange', run=25),
            par('Light FX Purple', run=1),
            par('Precious Metal Gems Red', run=90), par('Precious Metal Gems Green', run=10)]


def main():
    named = lambda prefix, names, skip=(): [(f'{prefix}{i}', n, '') for i, n in names if i not in skip]
    S = [
        section('Base Set', 'base', [(str(i + 1), n, '') for i, n in enumerate(BASE)], base_pars(False), 'Four base cards per pack'),
        section('Base Set \u2014 High Series', 'base', [(str(i + 101), n, '') for i, n in enumerate(HIGH)], base_pars(True),
                'Four in every three packs'),
        section('Palladium', 'insert', [(f'{i}-OF-50 P', n, '') for i, n in enumerate(
            'Aunt May|Ben Parker|Black Cat|Black Tarantula|Carnage|Chameleon|Daredevil|Doctor Octopus|Doctor Strange|Electro|Ghost-Spider|'
            'Hammerhead|Hawkeye|Hobgoblin|Hydro-Man|Iron Fist|Iron Man|J. Jonah Jameson|Knull|Kraven|Lizard|Luke Cage|Maria Hill|-|'
            'Miles Morales|Molten Man|Morbius|Mr. Negative|Ms. Marvel|Mysterio|Nick Fury|Prowler|Captain America|Rhino|Sandman|'
            'Scarlet Spider|Scorpion|Scream|Silver Sable|Silvermane|Spider-Man|Spider-Man 2099|Spider-Woman|Superior Spider-Man|'
            'Tombstone|Venom|Vulture|Wilson Fisk|Wolverine|Green Goblin'.split('|'), 1) if n != '-'],
                [par('Base', odds('1:12', '1:12', '1:120'))], 'Upper Deck lists no #24'),
        section('Planet Metal', 'insert', [(f'{i} OF 20 PM', n, '') for i, n in enumerate(
            'Carnage|Doctor Octopus|Electro|Green Goblin|Hobgoblin|Knull|Kraven|Lizard|Morbius|Mysterio|Miles Morales|Rhino|Sandman|'
            'Scorpion|Shocker|Venom|Vulture|Wilson Fisk|Spider-Man|Ghost-Spider'.split('|'), 1)],
                [par('Base', odds('1:48', '1:48')), par('Copper', run=99), par('Platinum', run=49), par('Gold', run=25)]),
        section('Z-Force Rave', 'insert', [(f'Z-{i}', n, '') for i, n in enumerate(
            'Agent Venom|Anya Corazon|Aunt May|Ben Parker|Black Cat|Carnage|Chameleon|Crime Master|Daredevil|Doctor Octopus|Electro|'
            'Green Goblin|Hammerhead|Hobgoblin|Iron Spider|Knull|Kraven|Lizard|Mary Jane Watson|Miles Morales|Mister Sinister|'
            'Moon Knight|Morbius|SP//dr|Peter Porker|Prowler|Captain America|Rhino|Sandman|Scarlet Spider|Scorpion|Scream|Shocker|'
            'Shriek|Silk|She-Hulk|Mayday Parker|Ghost-Spider|Spider-Man|Spider-Man 2099|Spider-Man Noir|Spider-Punk|Spider-Woman|'
            'Superior Spider-Man|Tombstone|Venom|Vulture|White Tiger|Wilson Fisk|Mysterio'.split('|'), 1)],
                [par('Base', run=100), par('Amazing Rave', run=62), par('Spectacular Rave', run=25), par('Super Rave', run=1)]),
        section('Daily Bugle Headlines', 'insert', [(f'DB-{i}', n, '') for i, n in [
            (1, 'Scarlet Spider'), (2, 'Black Cat'), (3, 'Carnage'), (4, 'Daredevil'), (5, 'Doctor Octopus'), (7, 'Hobgoblin'),
            (8, 'Iron Man'), (9, 'Iron Spider'), (10, 'Knull'), (11, 'Mysterio'), (12, 'SP//dr'), (13, 'Sandman'), (14, 'Silk'),
            (15, 'Scorpion'), (23, 'Green Goblin')]], [par('Base', odds('1:64', '1:64', '1:192'))]),
        section('Daily Bugle Headlines \u2014 SP', 'insert', [(f'DB-{i}', n, '') for i, n in [
            (6, 'Electro'), (16, 'Mayday Parker'), (17, 'Ghost-Spider'), (18, 'Miles Morales'), (19, 'Spider-Man'), (20, 'Spider-Man Noir'),
            (21, 'Venom'), (22, 'Lizard'), (24, 'Wilson Fisk'), (25, 'Kraven')]], [par('Base', odds('1:192', '1:192', '1:384'))]),
        section('Rogues Gallery', 'insert', [(f'RG-{i}', n, '') for i, n in enumerate(
            'Alistair Smythe|Carnage|Chameleon|Vulture|Doctor Octopus|Doppleganger|Electro|Flash Thompson|Green Goblin|Hammerhead|'
            'Hobgoblin|Hydro-Man|Wilson Fisk|Knull|Kraven|Lizard|Mr. Negative|Morbius|Mysterio|Prowler|Rhino|Scorpion|Shocker|Venom'
            .split('|'), 1)], [par('Base', odds('1:144', '1:144'))]),
        section('Skyscraper Shadow Box', 'insert', [(f'SS{i}', n, '') for i, n in enumerate(
            'Agent Venom|Anya Corazon|Carnage|Daredevil|Doctor Octopus|Doppleganger|Falcon|Green Goblin|Hobgoblin|Black Cat|Iron Man|'
            'Ironheart|Knull|Mysterio|Peni Parker|Sandman|Silk|Mayday Parker'.split('|'), 1)], [par('Base', odds('1:96', '1:96'))]),
        section('Skyscraper Shadow Box \u2014 SP', 'insert', [(f'SS{i}', n, '') for i, n in enumerate(
            'Spider-Man 2099|Spider-Woman|Vulture|Doctor Strange|Thor|Venom'.split('|'), 19)], [par('Base', odds('1:408', '1:408'))]),
        section('Skyscraper Shadow Box \u2014 SSP', 'insert', [(f'SS{i}', n, '') for i, n in enumerate(
            'Miles Morales|Peter Porker|Ghost-Spider|Peter Parker|Spider-Man Noir|Spider-Punk'.split('|'), 25)],
                [par('Base', odds('1:936', '1:936'))]),
        section('Platinum Portraits', 'insert', [(f'{i}-OF-15 PP', n, '') for i, n in enumerate(
            'Carnage|Doctor Octopus|Green Goblin|Knull|Kraven|Lizard|Mysterio|Ghost-Spider|Rhino|Sandman|Shocker|Venom|Vulture|'
            'Wilson Fisk|Spider-Man'.split('|'), 1)], [par('Base', odds('1:864', '1:864', '1:8,640'))]),
        section('Comic Cuts', 'relic', [(f'CC-ASM{i}', f'Amazing Spider-Man #{i}', f'/{CC_RUN.get(i, 40)}') for i in CC_ISSUES] +
                [(f'CC-ASMA{i}', f'Amazing Spider-Man Annual #{i}', f'/{r}') for i, r in CC_ANNUALS], [],
                'Pieces of the original comics; each issue numbered separately (/30 to /55)'),
        section('Amazing Fantasy #15 Comic Cuts', 'relic', [('AFCC-1', 'Amazing Fantasy #15', '/15')], [par('Base', run=15)]),
        section('Comic Cuts Autographed Masterworks', 'auto',
                [(f'CCA-GCSM{i}', 'Gerry Conway', f'Writer, Spider-Man #{i}') for i in CONWAY] +
                [(f'CCA-MBSM{i}', 'Mark Bagley', f'Penciller, Spider-Man #{i}') for i in BAGLEY], [par('Base', run=10)]),
    ]
    data = {
        'slug': '2022-marvel-metal-universe-spider-man', 'name': '2022 Marvel Metal Universe Spider-Man', 'short': 'Metal Universe Spider-Man',
        'maker': 'Upper Deck', 'franchise': 'marvel', 'franchises': ['marvel'], 'release': '2022-08-24',
        'page': 'https://upperdeck.com/checklist/2022-metal-universe-spider-man-checklist/', 'pageLabel': 'Upper Deck checklist',
        'checklist': '', 'odds': '', 'channels': CH,
        'about': 'A 100-card base set plus a 100-card High Series with Light FX and Precious Metal Gems parallels, Planet Metal, Palladium '
                 'and Z-Force Rave inserts, Skyscraper Shadow Boxes, and Comic Cuts relic cards built around Amazing Spider-Man issues.',
        'compiledFrom': 'Upper Deck\u2019s own checklist page',
        'sourceNote': 'Card list, odds and serial numbering from Upper Deck\u2019s own checklist page for this set.',
        'sections': S, 'sketch': {'artists': 54, 'odds': [par('Sketch card', odds('1:144', '1:144', '1:1,440'))]}, 'oddsTable': [],
    }
    dst = os.path.join(ROOT, 'tools', 'data', 'sets', data['slug'] + '.json')
    with open(dst, 'w', encoding='utf-8') as fh:
        json.dump(data, fh, ensure_ascii=False, indent=1)
    print(data['slug'] + ':', ', '.join(f"{s['name']} {len(s['cards'])}" for s in S))


if __name__ == '__main__':
    main()
