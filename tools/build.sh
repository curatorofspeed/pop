#!/bin/sh
# Rebuild everything generated, in order:
#   1. index-data.js from hub.html + tools/data/characters.json (so the next steps see every character)
#   2. checklist pages for added characters that don't have one yet
#   3. set pages + every character's set cards + tools/data/set_characters.json
#   4. index-data.js again (the calendar's characters to watch come from step 3) + homepage footer links
set -e
cd "$(dirname "$0")/.."
node tools/build_data.js > /dev/null 2>&1
node tools/build_character_pages.js
node tools/build_sets.js | tail -1
node tools/build_data.js
