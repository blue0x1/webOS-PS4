#!/usr/bin/env python3
# Copyright (C) 2026 Chokri Hammedi (blue0x1) <https://github.com/blue0x1>
"""Makes the update pack that Settings > System > Software update installs (tools/ps4-update).

  python3 tools/make-update.py <new rootfs .tar.xz> <previous release rootfs .tar.xz> <out dir>

Takes the paths tools/update-rootfs.py listed in <new>.paths, keeps those that differ from the
previous release, and writes <out dir>/webos-ps4-update-<version>.tar and its .sha256:
  update.json  {"version", "restart", "remove"}
  files.tar    the changed files (paths from /)
  post.sh      restarts the PS4 services whose program changed
restart is "reboot" when the graphics, the start image or system settings change, else "apps"
(the web app manager starts again and home comes back).
"""
import hashlib
import io
import json
import os
import sys
import tarfile

new, old, outdir = sys.argv[1:4]
lines = open(new + '.paths').read().split('\n')
version = lines[0].split()[1]
paths = set(l for l in lines[1:] if l)
REMOVE = ['usr/lib/systemd/system/webos-rbd.target.wants/dropbear.service']   # SSH off (1.0.2)
REBOOT = ('usr/opt/ps4-mesa/', 'etc/surface-manager.d/', 'etc/systemd/system.conf.d/', 'usr/share/ps4-splash/',
          'etc/systemd/system/', 'etc/wam/', 'etc/ps4-distro/')
SERVICES = {'usr/sbin/ps4-prefs': 'ps4-prefs', 'usr/sbin/ps4-home-watch': 'ps4-home-watch',
            'usr/sbin/ps4-audio': 'ps4-audio', 'usr/sbin/ps4-bt-trust': 'ps4-bt-trust',
            'usr/sbin/ps4-pad-pair': 'ps4-pad-pair', 'usr/sbin/ps4-bt-watchdog': 'ps4-bt-watchdog'}


def norm(n):
    return n[2:] if n.startswith('./') else n


def read(path, want):
    """{path: (TarInfo, data or None)} for the wanted paths."""
    got = {}
    with tarfile.open(path, 'r|xz') as t:
        for m in t:
            n = norm(m.name)
            if n in want:
                got[n] = (m, t.extractfile(m).read() if m.isfile() else None)
    return got


def sig(entry):
    m, data = entry
    if m.issym():
        return 'link:' + m.linkname
    return hashlib.sha256(data or b'').hexdigest() + ':%o' % (m.mode & 0o7777)


now = read(new, paths)
before = read(old, paths)
changed = sorted(p for p in now if p not in before or sig(now[p]) != sig(before[p]))
missing = sorted(paths - set(now))
if missing:
    sys.exit('not in the new rootfs: ' + ', '.join(missing))

files = io.BytesIO()
with tarfile.open(fileobj=files, mode='w', format=tarfile.PAX_FORMAT) as t:
    for p in changed:
        m, data = now[p]
        m.name = p
        m.uid = m.gid = 0
        m.uname = m.gname = 'root'
        t.addfile(m, io.BytesIO(data) if data is not None else None)
restart = 'reboot' if any(p.startswith(REBOOT) for p in changed) else 'apps'
post = '#!/bin/sh\n# Restart the PS4 services whose program changed.\n'
for p in changed:
    if p in SERVICES:
        post += 'systemctl restart %s 2>/dev/null\n' % SERVICES[p]
meta = {'version': version, 'restart': restart, 'remove': REMOVE}

os.makedirs(outdir, exist_ok=True)
pack = os.path.join(outdir, 'webos-ps4-update-%s.tar' % version)
with tarfile.open(pack, 'w', format=tarfile.PAX_FORMAT) as t:
    for name, data in (('update.json', json.dumps(meta, indent=1).encode() + b'\n'),
                       ('files.tar', files.getvalue()), ('post.sh', post.encode())):
        ti = tarfile.TarInfo(name)
        ti.size = len(data)
        ti.mode = 0o644
        t.addfile(ti, io.BytesIO(data))
digest = hashlib.sha256(open(pack, 'rb').read()).hexdigest()
open(pack + '.sha256', 'w').write('%s  %s\n' % (digest, os.path.basename(pack)))
print('version', version, 'restart', restart)
print('changed:\n  ' + '\n  '.join(changed))
print(pack, os.path.getsize(pack), digest)
