#!/usr/bin/env python3
"""Builds the store's built-in catalog.

For every app folder in store/apps (appinfo.json plus an optional store.json with
category, author and description), it makes an .ipk in app/packages, copies the icon to
app/icons, and writes app/catalog.json.

The same layout works for an online catalog: upload catalog.json, packages/ and icons/
together, then add the catalog.json address in the store's Sources tab.
"""
import json, os, shutil, subprocess, sys

here = os.path.dirname(os.path.abspath(__file__))
apps_dir = os.path.join(here, 'apps')
out = os.path.join(here, 'app')
mkipk = os.path.join(here, '..', 'tools', 'mkipk.py')

for sub in ('packages', 'icons'):
    shutil.rmtree(os.path.join(out, sub), ignore_errors=True)
    os.makedirs(os.path.join(out, sub))

catalog = {'name': 'PS4 Store', 'apps': []}
for name in sorted(os.listdir(apps_dir)):
    folder = os.path.join(apps_dir, name)
    if not os.path.isfile(os.path.join(folder, 'appinfo.json')):
        continue
    info = json.load(open(os.path.join(folder, 'appinfo.json')))
    extra = {}
    if os.path.isfile(os.path.join(folder, 'store.json')):
        extra = json.load(open(os.path.join(folder, 'store.json')))
    ipk = subprocess.check_output([sys.executable, '-I', mkipk, folder, os.path.join(out, 'packages')], text=True).strip()
    icon = None
    if info.get('icon') and os.path.isfile(os.path.join(folder, info['icon'])):
        icon = 'icons/%s.png' % info['id']
        shutil.copy(os.path.join(folder, info['icon']), os.path.join(out, icon))
    catalog['apps'].append({
        'id': info['id'], 'title': info.get('title', info['id']), 'version': info['version'],
        'description': extra.get('description', ''), 'category': extra.get('category', 'Other'),
        'author': extra.get('author', info.get('vendor', '')),
        'icon': icon, 'ipk': 'packages/' + os.path.basename(ipk), 'size': os.path.getsize(ipk)})
    print('packed', info['id'], info['version'])

json.dump(catalog, open(os.path.join(out, 'catalog.json'), 'w'), indent=1)
print('catalog.json:', len(catalog['apps']), 'apps')
