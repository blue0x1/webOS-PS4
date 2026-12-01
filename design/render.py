# Renders each design page at TV size (1920x1080) to a PNG next to it.
#   python3 render.py home-obsidian.html [more.html ...]
import pathlib
import sys
from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).parent.resolve()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    page = b.new_page(viewport={'width': 1920, 'height': 1080})
    for name in sys.argv[1:]:
        page.goto((here / name).as_uri())
        page.wait_for_load_state('networkidle')
        page.wait_for_timeout(400)
        out = here / 'shots' / (pathlib.Path(name).stem + '.png')
        out.parent.mkdir(exist_ok=True)
        page.screenshot(path=str(out))
        print(out)
    b.close()
