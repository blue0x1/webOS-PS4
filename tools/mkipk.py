#!/usr/bin/env python3
"""Packs a webOS web app folder into an .ipk that webOS's install service accepts.

    python3 mkipk.py APP_FOLDER OUT_DIR

APP_FOLDER must hold appinfo.json (with id, version, title). The .ipk is an `ar` archive
(debian-binary, control.tar.gz, data.tar.gz), the same layout LG's ares-package makes.
"""
import io, json, os, sys, tarfile, time


def tar_gz(files):
    """files: list of (path inside the archive, bytes or None for a folder)."""
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode='w:gz', format=tarfile.GNU_FORMAT) as t:
        for name, data in files:
            info = tarfile.TarInfo(name)
            info.mtime = int(time.time())
            if data is None:
                info.type, info.mode = tarfile.DIRTYPE, 0o755
                t.addfile(info)
            else:
                info.size, info.mode = len(data), 0o644
                t.addfile(info, io.BytesIO(data))
    return buf.getvalue()


def ar(members):
    out = [b'!<arch>\n']
    for name, data in members:
        head = '%-16s%-12d%-6d%-6d%-8s%-10d`\n' % (name + '/', int(time.time()), 0, 0, '100644', len(data))
        out += [head.encode(), data, b'\n' if len(data) % 2 else b'']
    return b''.join(out)


def folders_of(path):
    parts = path.strip('/').split('/')[:-1]
    return ['/'.join(parts[:n]) for n in range(1, len(parts) + 1)]


def main(src, out_dir):
    info = json.load(open(os.path.join(src, 'appinfo.json')))
    app_id, version = info['id'], info['version']
    app_root = 'usr/palm/applications/' + app_id
    pkg_info = {'app': app_id, 'id': app_id, 'loc_name': info.get('title', app_id),
                'package_format_version': 2, 'vendor': info.get('vendor', ''), 'version': version}

    files = {'usr/palm/packages/%s/packageinfo.json' % app_id: json.dumps(pkg_info, indent=1).encode()}
    for root, _, names in os.walk(src):
        for n in sorted(names):
            if n == 'store.json':            # store listing details, not part of the app
                continue
            full = os.path.join(root, n)
            files[app_root + '/' + os.path.relpath(full, src).replace(os.sep, '/')] = open(full, 'rb').read()

    dirs = sorted({d for p in files for d in folders_of(p)})
    data = tar_gz([('./' + d + '/', None) for d in dirs] + [('./' + p, files[p]) for p in sorted(files)])
    size = sum(len(v) for v in files.values())
    control = ('Package: %s\nVersion: %s\nSection: misc\nPriority: optional\nArchitecture: all\n'
               'Installed-Size: %d\nMaintainer: %s\nDescription: %s\n'
               'webOS-Package-Format-Version: 2\nwebOS-Packager-Version: ps4-mkipk-1.0\n'
               % (app_id, version, size, info.get('vendor', 'unknown'), info.get('title', app_id)))
    ipk = ar([('debian-binary', b'2.0\n'),
              ('control.tar.gz', tar_gz([('./control', control.encode())])),
              ('data.tar.gz', data)])
    os.makedirs(out_dir, exist_ok=True)
    path = os.path.join(out_dir, '%s_%s_all.ipk' % (app_id, version))
    open(path, 'wb').write(ipk)
    print(path)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
