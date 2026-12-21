#!/bin/sh
# Rebuild everything generated, in order:
#   1. index-data.js from hub.html + tools/data/characters.json (so the next steps see every character)
#   2. every character's checklist page (tools/build_character_pages.js: the shell + F1 Card Index's driver layout)
#   3. set pages + every character's set cards + tools/data/set_characters.json
#   4. index-data.js again (the calendar's characters to watch come from step 3) + homepage footer links
#   5. api/_rules.json, the live-auction feed's matcher rules and character list (api/live.js)
#   6. api/_shell.js, the blog's page frame (the same shell, for the pages api/_blog.js renders)
#   7. sitemap.xml, every public page for search engines (the blog's own is /blog/sitemap.xml)
set -e
cd "$(dirname "$0")/.."
node tools/build_data.js > /dev/null 2>&1
node tools/build_character_pages.js
node tools/build_sets.js | tail -1
node tools/build_data.js
python3 -I tools/export_live_rules.py
node tools/build_blog_shell.js
node tools/build_sitemap.js
