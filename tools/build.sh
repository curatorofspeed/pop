#!/bin/sh
# Rebuild everything generated, in order:
#   1. index-data.js from hub.html + tools/data/characters.json (so the next steps see every character)
#   2. api/_site.js, the homepage's own card and sale helpers (the next steps, the newsletter and the feeds count with them),
#      and api/_rules.json, the live-auction feed's matcher rules and character list (api/live.js)
#   3. every character's checklist page (tools/build_character_pages.js: the shell + F1 Card Index's driver layout)
#   4. set pages + every character's set cards + tools/data/set_characters.json
#   5. index-data.js again (the calendar's characters to watch come from step 4) + homepage footer links
#   6. releases-data.js, what the homepage's Release calendar knows about each release (tools/build_releases.js)
#   7. api/_shell.js, the blog's page frame (the same shell, for the pages api/_blog.js renders)
#   8. sitemap.xml, every public page for search engines (the blog's own is /blog/sitemap.xml)
set -e
cd "$(dirname "$0")/.."
node tools/build_data.js > /dev/null 2>&1
python3 -I tools/export_live_rules.py
node tools/build_character_pages.js
node tools/build_sets.js | tail -1
node tools/build_data.js
node tools/build_releases.js
node tools/build_blog_shell.js
node tools/build_sitemap.js
