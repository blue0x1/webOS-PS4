#!/bin/sh
# Installs on the PS4 (running webOS) the controller and Bluetooth tools:
#   ps4-pad-pair, ps4-bt-watchdog   controller pairing and reconnection
#   ps4-quiet.conf, 20-ps4-quiet    no service messages on the TV while starting or turning off
# and the helpers they work with (ps4-bt-trust, ps4-prefs), then the home screen and Settings.
set -e
cd "$(dirname "$0")"
S="ssh -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o LogLevel=ERROR -o ConnectTimeout=8 -o PreferredAuthentications=none,password -o PubkeyAuthentication=no root@192.168.1.100"
tar -cf - bluetooth quiet ps4-bt-trust ps4-prefs | $S 'set -e; T=/tmp/ps4-parts; rm -rf $T; mkdir -p $T; tar -xf - -C $T; cd $T
    cp bluetooth/ps4-pad-pair bluetooth/ps4-bt-watchdog ps4-bt-trust ps4-prefs /usr/sbin/
    chmod 755 /usr/sbin/ps4-pad-pair /usr/sbin/ps4-bt-watchdog /usr/sbin/ps4-bt-trust /usr/sbin/ps4-prefs
    cp bluetooth/ps4-pad-pair.service bluetooth/ps4-bt-watchdog.service /etc/systemd/system/
    mkdir -p /etc/systemd/system.conf.d /etc/sysctl.d
    cp quiet/ps4-quiet.conf /etc/systemd/system.conf.d/
    cp quiet/20-ps4-quiet.conf /etc/sysctl.d/
    sysctl -q -p /etc/sysctl.d/20-ps4-quiet.conf || true
    systemctl daemon-reload
    systemctl enable ps4-pad-pair ps4-bt-watchdog >/dev/null 2>&1
    systemctl restart ps4-bt-trust ps4-prefs ps4-pad-pair ps4-bt-watchdog
    rm -rf $T; echo "services installed"'
../work/settings2/install-to-ps4.sh
../work/home/install-to-ps4.sh
