# Builds the PS4 status bar from the stock webOS OSE bundle.
#   python3 patch.py main.js.orig main.js
# 1. The Bluetooth popup was a placeholder (a switch that is always disabled). It is replaced
#    with bt-popup.js: on/off switch, paired and nearby devices, pairing and connecting.
# 2. The Bluetooth status icon always showed "off". It now follows the adapter's state.
import os, re, sys

here = os.path.dirname(os.path.abspath(__file__))
src, dst = sys.argv[1], sys.argv[2]
s = open(src, encoding='utf-8').read()

def swap(old, new):
    global s
    assert s.count(old) == 1, 'not found once: ' + old[:80]
    s = s.replace(old, new)

popup = open(os.path.join(here, 'bt-popup.js'), encoding='utf-8').read()
popup = re.sub(r'\A/\*.*?\*/\s*', '', popup, flags=re.S).strip()
swap('Cc=()=>i("div",{className:Hl},void 0,i("div",{},void 0,i(Tc,{disabled:!0},void 0,"Bluetooth")))', popup)

swap('c=(0,s.useDispatch)();(0,l.useEffect)((()=>{t||r(!1)}),[t]);',
     'c=(0,s.useDispatch)();'
     'const[__bt,__setBt]=(0,l.useState)(!1);'
     '(0,l.useEffect)((()=>{if("bluetooth"!==e)return;let q=!0;const g=new PalmServiceBridge;'
     'g.onservicecallback=x=>{if(!q)return;try{const y=JSON.parse(x);'
     'y.adapters&&y.adapters.length&&__setBt(!!y.adapters[0].powered)}catch(z){}};'
     'g.call("luna://com.webos.service.bluetooth2/adapter/getStatus",\'{"subscribe":true}\');'
     'return()=>{q=!1;try{g.cancel()}catch(z){}}}),[e]);'
     '(0,l.useEffect)((()=>{t||r(!1)}),[t]);')
swap('icon:"bluetooth"===e?t.bluetooth[1]:',
     'icon:"bluetooth"===e?(__bt?t.bluetooth[1].replace("Bluetooth_Disconnect","Bluetooth_Connect"):t.bluetooth[1]):')

# 3. Auto-hide. ps4-input opens the bar when the cursor reaches the top-right corner; it now hides
#    itself once the cursor has rested outside it (on the see-through backdrop) for 2.5 seconds,
#    unless one of its popups is open. a() is the bar's own hide (fade out, then close).
swap('c=(0,l.useCallback)((()=>{"undefined"!==typeof window&&window.close()}),[]);return Mm.log("StatusBar-App.js")',
     'c=(0,l.useCallback)((()=>{"undefined"!==typeof window&&window.close()}),[]);'
     '(0,l.useEffect)((()=>{if(!e)return;let T=null;'
     'const go=()=>{T=null;document.querySelector("#floatLayer *")||a()},'
     'mv=v=>{const out=!!v.target&&v.target.className===Dm;'
     'out&&!T?T=setTimeout(go,2500):!out&&T&&(clearTimeout(T),T=null)};'
     'document.addEventListener("mousemove",mv,!0);T=setTimeout(go,6e3);'
     'return()=>{document.removeEventListener("mousemove",mv,!0);T&&clearTimeout(T)}}),[e,a]);'
     'return Mm.log("StatusBar-App.js")')

open(dst, 'w', encoding='utf-8').write(s)
print('patched')
