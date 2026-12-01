# Adds a Bluetooth section to webOS OSE's Settings app (com.palm.app.settings).
#   python3 patch.py main.js.orig main.js
# Stock Settings has two sections, General and Network. This adds a third, Bluetooth, with the
# page in bt-page.js: a nav button, an entry in the section list and a page in the panel stack.
import os, re, sys

here = os.path.dirname(os.path.abspath(__file__))
src, dst = sys.argv[1], sys.argv[2]
s = open(src, encoding='utf-8').read()

def swap(old, new):
    global s
    assert s.count(old) == 1, 'not found once: ' + old[:80]
    s = s.replace(old, new)

page = open(os.path.join(here, 'bt-page.js'), encoding='utf-8').read()
page = re.sub(r'\A/\*.*?\*/\s*', '', page, flags=re.S).strip()

# The section list, plus the page component defined next to it.
swap('const K_=["General","Network"];', 'const K_=["General","Network","Bluetooth"],' + page + ';')
# The nav button, after Network.
swap('onSelect:this.props.setPath,id:"network"},void 0,Ju("Network")))',
     'onSelect:this.props.setPath,id:"network"},void 0,Ju("Network")),'
     'i(H_,{icon:"bluetooth",target:"Bluetooth",selected:"Bluetooth"===this.props.category,'
     'onSelect:this.props.setPath,id:"bluetooth"},void 0,Ju("Bluetooth")))')
# The page, after the Network page.
swap('i(B_,{path:this.props.path,"data-component-id":"network"}))',
     'i(B_,{path:this.props.path,"data-component-id":"network"}),'
     'i(__PS4BtPage,{path:this.props.path,"data-component-id":"bluetooth"}))')

open(dst, 'w', encoding='utf-8').write(s)
print('patched')
