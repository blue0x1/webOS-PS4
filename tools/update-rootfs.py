#!/usr/bin/env python3
# Copyright (C) 2026 Chokri Hammedi (blue0x1) <https://github.com/blue0x1>
"""Makes an updated rootfs archive from a released one, without the PS4.

Puts in: the Mesa from scripts/build-mesa-webos.sh (4-engine fix), the start/turn-off image
(tools/splash), the Multiboot menu name, logo and handover image (etc/ps4-distro/ at the start
of the archive), 1920x1080 at 60 Hz, no systemd status text, the home screen (work/home),
Settings (work/settings2), tools/ps4-home-watch, YouTube in TV mode (tools/youtube), and
/ilib + /locale for Enact store apps (they read file:///ilib/locale/ilibmanifest.json; when
webOS blocks it the app crashes at start and shows nothing). SSH is off: dropbear ran at every
start with -B (root with no password), open to anyone on the network.

  python3 tools/update-rootfs.py <released .tar.xz> <new .tar.xz> out/ps4-mesa-webos.tar.xz tools/splash
"""
import tarfile, sys, io, subprocess, time
src, dst, mesa, splash = sys.argv[1:5]
M = tarfile.open(mesa, 'r:xz')
gal = M.extractfile('opt/ps4-mesa/lib/libgallium-26.2.5.so').read()
def f(p): return open(f'{splash}/{p}', 'rb').read()
add = {'usr/sbin/ps4-splash': (f('ps4-splash'), 0o755),
       'usr/share/ps4-splash/webos-splash.bgra.gz': (f('webos-splash.bgra.gz'), 0o644),
       'etc/systemd/system/ps4-splash.service': (f('ps4-splash.service'), 0o644)}
import os
H = os.path.join(os.path.dirname(splash), '..', 'work', 'home')
HA = 'usr/palm/applications/com.webos.app.home/'
add['usr/palm/applications/com.palm.app.settings/app.js'] = (open(os.path.join(H, '..', 'settings2', 'app.js'), 'rb').read(), 0o644)
add['usr/sbin/ps4-home-watch'] = (open(os.path.join(H, '..', '..', 'tools', 'ps4-home-watch'), 'rb').read(), 0o755)
add['usr/palm/applications/com.webos.app.test.youtube/index.html'] = (open(os.path.join(H, '..', '..', 'tools', 'youtube', 'index.html'), 'rb').read(), 0o644)
add[HA + 'app.js'] = (open(H + '/app.js', 'rb').read(), 0o644)
for i in sorted(os.listdir(H + '/icons')):
    add[HA + 'icons/' + i] = (open(H + '/icons/' + i, 'rb').read(), 0o644)
xz = subprocess.Popen(['xz', '-T0', '-6'], stdin=subprocess.PIPE, stdout=open(dst, 'wb'))
out = tarfile.open(fileobj=xz.stdin, mode='w|', format=tarfile.PAX_FORMAT)
seen = set(); prefix = None; hits = []
def put(name, data, mode, like):
    ti = tarfile.TarInfo(name); ti.size = len(data); ti.mode = mode; ti.mtime = int(time.time())
    ti.uid = ti.gid = 0; ti.uname = ti.gname = 'root'
    out.addfile(ti, io.BytesIO(data))
logo = open(splash + '/ps4-distro-logo.rgba', 'rb').read()
d = tarfile.TarInfo('./etc/ps4-distro'); d.type = tarfile.DIRTYPE; d.mode = 0o755; d.mtime = int(time.time()); out.addfile(d)
put('./etc/ps4-distro/name', b'webOS OSE\n', 0o644, None)
put('./etc/ps4-distro/logo.rgba', logo, 0o644, None)
put('./etc/ps4-distro/splash.bgra.gz', f('webos-splash.bgra.gz'), 0o644, None)
T = tarfile.open(src, 'r|xz')
for m in T:
    n = m.name
    if b0 := n.lstrip('./'):
        if b0.startswith('etc/ps4-distro'):
            continue
    if prefix is None and n.lstrip('./'):
        prefix = n[:len(n) - len(n.lstrip('./'))]
    b = n.lstrip('./')
    data = T.extractfile(m).read() if m.isfile() else None
    if b.endswith('ps4-mesa/lib/libgallium-26.2.5.so') and m.isfile():
        data = gal; m.size = len(data); hits.append(n)
    elif b == 'etc/surface-manager.d/eglfs-integrations/eglfs_kms_webos.env':
        t = data.decode()
        old = 'printf "{\\"name\\":\\"%s\\",\\"geometry\\":\\"%s\\"}", $2, $3'
        assert old in t, 'env line not found'
        data = t.replace(old, 'printf "{\\"name\\":\\"%s\\",\\"mode\\":\\"1920x1080@60\\",\\"geometry\\":\\"%s\\"}", $2, $3').encode()
        m.size = len(data); hits.append(n)
    elif b == 'etc/systemd/system.conf.d/zz-ps4.conf':
        data = data.replace(b'ShowStatus=yes', b'ShowStatus=no'); m.size = len(data); hits.append(n)
    elif b == 'etc/wam/security_policy.conf':
        t = data.decode()
        assert 'size=9\n' in t, 'security policy changed'
        data = t.replace('size=9\n', '10/path=/ilib/\n11/path=/locale/\nsize=11\n', 1).encode()
        m.size = len(data); hits.append(n)
    elif b in add or b == 'usr/lib/systemd/system/webos-rbd.target.wants/dropbear.service':
        continue
    out.addfile(m, io.BytesIO(data) if data is not None else None)
d = tarfile.TarInfo(prefix + HA + 'icons'); d.type = tarfile.DIRTYPE; d.mode = 0o755; d.mtime = int(time.time()); out.addfile(d)
for p, (d, mode) in add.items():
    put(prefix + p, d, mode, None); hits.append(p)
ln = tarfile.TarInfo(prefix + 'etc/systemd/system/sysinit.target.wants/ps4-splash.service')
ln.type = tarfile.SYMTYPE; ln.linkname = '/etc/systemd/system/ps4-splash.service'; ln.mtime = int(time.time())
out.addfile(ln)
ln = tarfile.TarInfo(prefix + 'ilib'); ln.type = tarfile.SYMTYPE; ln.linkname = 'usr/share/javascript/ilib'; ln.mtime = int(time.time())
out.addfile(ln)
d = tarfile.TarInfo(prefix + 'locale'); d.type = tarfile.DIRTYPE; d.mode = 0o755; d.mtime = int(time.time()); out.addfile(d)
put(prefix + 'locale/ilibmanifest.json', b'{"files":[]}\n', 0o644, None)
out.close(); xz.stdin.close(); xz.wait()
print('prefix', repr(prefix)); print('\n'.join(hits))
