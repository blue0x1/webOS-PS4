# Opens the home screen in desktop Chrome with fake webOS services, then takes screenshots
# after a few key presses. Only for testing on the PC.
#   python3 test-local.py
import json
import pathlib
from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).parent.resolve()
icons = here.parent.parent / 'design' / 'icons'
apps = [
    ('com.ps4.store', 'PS4 Store', 'store'), ('com.palm.app.settings', 'Settings', 'settings'),
    ('com.webos.app.enactbrowser', 'Web Browser', 'browser'), ('com.webos.app.test.youtube', 'Youtube', 'youtube'),
    ('com.webos.app.videocall', 'Video Call', 'videocall'), ('com.webos.app.camera', 'Camera App', 'camera'),
    ('com.webos.app.mediagallery', 'Media Gallery app', 'gallery'), ('com.webos.app.videoplayer', 'Video Player', 'video'),
    ('com.gabrielecirulli.app2048.webos', '2048 Game', '2048'), ('org.jellyfin.webos', 'Jellyfin', 'jellyfin'),
    ('com.webos.app.test.webrtc', 'Test WebRTC', 'camera'), ('bareapp', 'Bare App', 'camera'),
]
points = [{'id': i, 'title': t, 'icon': (icons / (f + '.png')).as_uri(), 'removable': i.startswith(('com.gab', 'org.')),
           'vendor': 'webOS Homebrew' if i.startswith('org.') else 'LGE-SVL', 'version': '1.0.0'} for i, t, f in apps]

MOCK = """
window.PalmServiceBridge = function () {};
PalmServiceBridge.prototype.call = function (uri, p) {
  var self = this, r = {returnValue: true};
  if (uri.indexOf('listLaunchPoints') > 0) r.launchPoints = %s;
  if (uri.indexOf('connectionmanager') > 0) r.wifi = {state: 'connected'};
  if (uri.indexOf('bluetooth2') > 0) r.adapters = [{powered: true}];
  if (uri.indexOf('/launch') > 0) window.__launched = JSON.parse(p).id;
  setTimeout(function () { self.onservicecallback(JSON.stringify(r)); }, 10);
};
PalmServiceBridge.prototype.cancel = function () {};
""" % json.dumps(points)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--allow-file-access-from-files'])
    page = b.new_page(viewport={'width': 1920, 'height': 1080})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script(MOCK)
    page.goto((here / 'index.html').as_uri())
    page.wait_for_timeout(800)
    shots = here / 'shots'; shots.mkdir(exist_ok=True)
    page.screenshot(path=str(shots / '1-start.png'))
    page.keyboard.press('ArrowRight'); page.keyboard.press('ArrowRight'); page.wait_for_timeout(700)
    page.screenshot(path=str(shots / '2-right.png'))
    page.keyboard.press('ArrowDown'); page.wait_for_timeout(900)
    page.screenshot(path=str(shots / '3-grid.png'))
    who = lambda: page.evaluate('(document.activeElement.dataset.id||document.activeElement.id||document.activeElement.textContent.trim()) + " top=" + document.getElementById("scroll").scrollTop')
    print('in grid:', who())
    page.keyboard.press('Escape'); page.wait_for_timeout(900); print('after back:', who())
    page.keyboard.press('ArrowUp'); page.wait_for_timeout(300); print('up:', who())
    page.keyboard.press('ArrowRight'); page.wait_for_timeout(300); print('right:', who())
    page.keyboard.press('Enter'); page.wait_for_timeout(500); print('sheet open:', page.evaluate('!document.getElementById("sheet").classList.contains("hidden")'))
    page.screenshot(path=str(shots / '5-sheet.png'))
    page.keyboard.press('Escape'); page.wait_for_timeout(300); print('after close:', who())
    page.keyboard.press('ArrowLeft'); page.keyboard.press('Enter'); page.wait_for_timeout(300)
    print('focused:', page.evaluate('document.activeElement.className + " " + (document.activeElement.dataset.id||document.activeElement.id||document.activeElement.textContent)'))
    print('launched:', page.evaluate('window.__launched'))
    print('errors:', errors)
    b.close()
