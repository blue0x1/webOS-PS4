#!/bin/sh
# Copyright (C) 2026 Chokri Hammedi (blue0x1) <https://github.com/blue0x1>
# Installs the start/turn-off image on a running webOS PS4:  tools/splash/install.sh [ssh target]
cd "$(dirname "$0")"
S="ssh ${1:-root@192.168.1.105}"
tar -cf - ps4-splash ps4-splash.service webos-splash.bgra.gz | $S 'set -e; T=/tmp/ps4-splash; rm -rf $T; mkdir -p $T; tar -xf - -C $T; cd $T
    mkdir -p /usr/share/ps4-splash
    cp webos-splash.bgra.gz /usr/share/ps4-splash/
    cp ps4-splash /usr/sbin/ps4-splash.new && chmod 755 /usr/sbin/ps4-splash.new && mv /usr/sbin/ps4-splash.new /usr/sbin/ps4-splash
    cp ps4-splash.service /etc/systemd/system/
    systemctl daemon-reload
    systemctl enable ps4-splash.service
    rm -rf $T'
