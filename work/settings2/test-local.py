# Opens the Settings app in desktop Chrome with fake webOS services and screenshots each page.
import json, pathlib
from playwright.sync_api import sync_playwright
here = pathlib.Path(__file__).parent.resolve()
MOCK = r"""
window.PalmServiceBridge = function () {};
PalmServiceBridge.prototype.call = function (uri, p) {
  var self = this, r = {returnValue: true};
  if (/wifi\/getstatus/.test(uri)) { r.status='connectionStateChanged'; r.networkInfo={ssid:'HomeWiFi',connectState:'ipConfigured'}; }
  if (/findnetworks/.test(uri)) r.foundNetworks=[{networkInfo:{ssid:'HomeWiFi',signalBars:3,signalLevel:95,availableSecurityTypes:['psk']}},{networkInfo:{ssid:'SUPERONLINE_Wi-Fi_4383',displayName:'SUPERONLINE_Wi-Fi_4383',signalBars:3,signalLevel:75,availableSecurityTypes:['psk','wps']}},{networkInfo:{ssid:'Cafe',signalBars:1,signalLevel:20,availableSecurityTypes:['none']}}];
  if (/connectionmanager/.test(uri)) r.wifi={state:'connected',ssid:'HomeWiFi',ipAddress:'192.168.1.100',gateway:'192.168.1.1',dns1:'192.168.1.1'};
  if (/adapter\/getStatus/.test(uri)) r.adapters=[{powered:true,adapterAddress:'28:56:5a:ed:8e:9e',name:'webos-ps4'}];
  if (/device\/getStatus/.test(uri)) r.devices=[{address:'a0:5a:5e:f8:df:52',name:'Wireless Controller',paired:true,classOfDevice:0x2508,connectedProfiles:['hid']},{address:'11:22:33:44:55:66',name:'JBL Flip 5',paired:false,classOfDevice:0x240414}];
  if (/listSupportedDevices/.test(uri)) r.deviceList=[{deviceName:'pcm_output',type:'output',connected:true},{deviceName:'pcm_headphone',type:'output'},{deviceName:'bluetooth_speaker0',type:'output'}];
  if (/getVolume/.test(uri)) r.volumeStatus={volume:70,muted:false,soundOutput:'pcm_output'};
  if (/getPreferences/.test(uri)) { r.timeFormat='HH12'; r.useNetworkTime=true; r.timeZone=window.TIMEZONES.filter(function(z){return z.City==='Istanbul'})[0]; }
  if (/getSystemSettings/.test(uri)) r.settings={deviceName:'webOS Open Source Edition'};
  window.__calls=(window.__calls||[]).concat([uri+' '+p]);
  setTimeout(function () { self.onservicecallback(JSON.stringify(r)); }, 10);
};
PalmServiceBridge.prototype.cancel = function () {};
"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--allow-file-access-from-files'])
    page = b.new_page(viewport={'width': 1920, 'height': 1080})
    errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script(MOCK); page.goto((here / 'index.html').as_uri()); page.wait_for_timeout(700)
    shots = here / 'shots'; shots.mkdir(exist_ok=True)
    who = lambda: page.evaluate('document.activeElement.dataset.key||document.activeElement.textContent.trim().slice(0,40)')
    for i, cat in enumerate(['network','bluetooth','sound','display','controller','time','system']):
        page.screenshot(path=str(shots / f'{i+1}-{cat}.png')); print(cat, 'focus', who())
        page.keyboard.press('ArrowDown'); page.wait_for_timeout(400)
    page.keyboard.press('ArrowUp'); page.keyboard.press('ArrowUp'); page.wait_for_timeout(300)  # time
    page.keyboard.press('ArrowRight'); page.wait_for_timeout(200); print('right ->', who())
    page.keyboard.press('ArrowDown'); page.keyboard.press('Enter'); page.wait_for_timeout(400)
    page.screenshot(path=str(shots / '8-tz.png')); print('tz modal focus', who())
    page.keyboard.press('ArrowDown'); page.keyboard.press('Enter'); page.wait_for_timeout(300); print('after pick', who())
    page.keyboard.press('Escape'); page.wait_for_timeout(200); print('back ->', who())
    page.keyboard.press('ArrowUp'); page.keyboard.press('ArrowUp'); page.keyboard.press('ArrowUp'); page.keyboard.press('ArrowRight'); page.wait_for_timeout(300)
    for _ in range(3): page.keyboard.press('ArrowDown')
    page.wait_for_timeout(200); print('controller focus', who()); page.keyboard.press('Enter'); page.wait_for_timeout(300)
    page.screenshot(path=str(shots / '9-ctrl.png'))
    print([c for c in page.evaluate('window.__calls') if 'setPref' in c])
    print('errors:', errors); b.close()
