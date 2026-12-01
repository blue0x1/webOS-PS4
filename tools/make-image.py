#!/usr/bin/env python3
"""Makes a clean installable image (rootfs .tar.xz) from the system running on the PS4.

Everything set up on the PS4 goes in (home screen, Settings, Store, controller, Bluetooth and sound
services, GPU drawing). Personal and temporary things stay out: Wi-Fi networks and passwords,
Bluetooth pairings, SSH host keys, browser data and sign-ins, apps installed from the Store,
downloads, crash dumps, logs, and the backups kept in /root.

  python3 tools/make-image.py [out/webos-ps4-rootfs.tar.xz]
"""
import fnmatch
import subprocess
import sys
import tarfile

HOST = 'root@192.168.1.100'
SSH = ['ssh', '-o', 'StrictHostKeyChecking=no', '-o', 'UserKnownHostsFile=/dev/null', '-o', 'LogLevel=ERROR',
       '-o', 'ConnectTimeout=8', '-o', 'PreferredAuthentications=none,password', '-o', 'PubkeyAuthentication=no', HOST]

TOP = ['bin', 'boot', 'etc', 'home', 'lib', 'linuxrc', 'media', 'mnt', 'opt', 'sbin', 'srv', 'usr', 'var', 'root']
LIVE = ['dev', 'proc', 'sys', 'run', 'tmp']
LIVE_MODE = {'dev': 0o755, 'proc': 0o555, 'sys': 0o555, 'run': 0o755, 'tmp': 0o1777}

# Folders kept but emptied: mount points of temporary file systems, and personal data.
EMPTY = ['proc', 'sys', 'dev', 'run', 'tmp', 'var/volatile', 'var/db/temp',
         'root', 'home/root/ps4-debug', 'home/root/.cache',
         'var/lib/systemd/coredump', 'var/lib/wam', 'var/cache/xdg',
         'var/lib/bluetooth', 'var/lib/dropbear', 'media/internal/downloads', 'media/cryptofs/apps']
# Single files or patterns left out.
DROP = ['var/lib/connman/wifi_*', 'var/lib/connman/ps4-wifi.config', 'var/lib/connman/*.config',
        'media/internal/bili_*', 'var/luna-service2/*/youtube.leanback.*', 'var/lib/systemd/random-seed',
        'etc/dropbear/dropbear_*_host_key',
        'usr/lib/opkg/info/com.webos.app.camera*', 'usr/lib/opkg/info/com.webos.app.videocall*',
        'usr/lib/opkg/info/com.webos.app.mediaviewer*']
# Package records of the apps removed from the image (Media Viewer, Camera, Video Call).
REMOVED_PKGS = ('com.webos.app.camera', 'com.webos.app.videocall', 'com.webos.app.mediaviewer')


def strip_status(data):
    """Drops the removed apps' entries from the opkg status file."""
    out = []
    for block in data.decode('utf-8', 'replace').split('\n\n'):
        first = block.strip().split('\n', 1)[0]
        if first.startswith('Package: ') and first[9:].strip().startswith(REMOVED_PKGS):
            continue
        out.append(block)
    return '\n\n'.join(out).encode()


def keep(name):
    n = name[2:] if name.startswith('./') else name.lstrip('/')
    if n.split('/')[0] in LIVE:
        return False
    for d in EMPTY:
        if n.startswith(d + '/'):
            return False
    return not any(fnmatch.fnmatch(n, p) for p in DROP)


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else 'out/webos-ps4-rootfs.tar.xz'
    # Only real folders are read on the PS4. /proc, /sys, /dev, /run and /tmp are live system
    # folders (reading them can hang or restart the PS4): they go in as empty folders.
    src = subprocess.Popen(SSH + ['cd / && tar -cf - --exclude=var/volatile --exclude=var/db/temp '
                                  '--exclude=root/removed-apps ' + ' '.join(TOP)], stdout=subprocess.PIPE)
    xz = subprocess.Popen(['xz', '-T0', '-6', '-c'], stdin=subprocess.PIPE, stdout=open(out + '.part', 'wb'))
    kept = dropped = 0
    with tarfile.open(fileobj=src.stdout, mode='r|') as tin, tarfile.open(fileobj=xz.stdin, mode='w|', format=tarfile.GNU_FORMAT) as tout:
        for name in LIVE:
            d = tarfile.TarInfo('./' + name + '/')
            d.type, d.mode, d.mtime = tarfile.DIRTYPE, LIVE_MODE[name], 1520598896
            tout.addfile(d)
        for m in tin:
            if not keep(m.name):
                dropped += 1
                continue
            if not m.name.startswith('./'):
                m.name = './' + m.name.lstrip('/')
            if m.islnk() and not m.linkname.startswith('./'):
                m.linkname = './' + m.linkname.lstrip('/')
            if m.isreg() and m.name == './usr/lib/opkg/status':
                import io
                data = strip_status(tin.extractfile(m).read())
                m.size = len(data)
                tout.addfile(m, io.BytesIO(data))
            else:
                tout.addfile(m, tin.extractfile(m) if m.isreg() else None)
            kept += 1
    xz.stdin.close()
    if src.wait() != 0 or xz.wait() != 0:
        sys.exit('failed (ssh %s, xz %s)' % (src.returncode, xz.returncode))
    import os
    os.replace(out + '.part', out)
    print('wrote %s: %d files, %d left out' % (out, kept, dropped))


if __name__ == '__main__':
    main()
