#!/bin/sh
# Renames mlan0 to wlan0 on the running system. Switches back if Wi-Fi does not reconnect.
exec > /tmp/wifi-rename.log 2>&1
set -x
sleep 3
systemctl daemon-reload
systemctl stop webos-connman-adapter
ip link set mlan0 down
if ! ip link set mlan0 name wlan0; then ip link set mlan0 up; systemctl start webos-connman-adapter; exit 1; fi
ip link set wlan0 up
systemctl restart wpa-supplicant
systemctl restart connman
n=0
while [ $n -lt 40 ]; do ip -4 addr show wlan0 | grep -q inet && break; sleep 1; n=$((n+1)); done
if ! ip -4 addr show wlan0 | grep -q inet; then
    echo "no address on wlan0, switching back"
    systemctl stop connman
    ip link set wlan0 down; ip link set wlan0 name mlan0; ip link set mlan0 up
    systemctl restart wpa-supplicant; systemctl restart connman
    exit 1
fi
systemctl restart webos-connman-adapter
echo DONE
