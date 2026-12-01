#!/bin/sh
# Installs the PS4 Store on the PS4 as a system app, with the permissions it needs.
#   sh install-to-ps4.sh [ps4-address]
set -e
PS4=${1:-192.168.1.100}
HERE=$(cd "$(dirname "$0")" && pwd)
SSH="ssh -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o LogLevel=ERROR -o ConnectTimeout=8 -o PreferredAuthentications=none,password -o PubkeyAuthentication=no root@$PS4"
ID=com.ps4.store
LS=/usr/share/luna-service2

python3 -I "$HERE/build.py"
tar -C "$HERE/app" -cf - . | $SSH "rm -rf /usr/palm/applications/$ID && mkdir -p /usr/palm/applications/$ID && tar -C /usr/palm/applications/$ID -xf -"

$SSH "cat > $LS/manifests.d/$ID.manifest.json" <<EOF
{
    "id": "$ID",
    "version": "1.0.0",
    "roleFiles": ["$LS/roles.d/$ID.app.json"],
    "clientPermissionFiles": ["$LS/client-permissions.d/$ID.app.json"]
}
EOF
$SSH "cat > $LS/roles.d/$ID.app.json" <<EOF
{
    "appId": "$ID",
    "type": "regular",
    "allowedNames": ["$ID-*"],
    "permissions": [{"service": "$ID-*", "outbound": ["*"]}],
    "trustLevel": "oem"
}
EOF
$SSH "cat > $LS/client-permissions.d/$ID.app.json" <<EOF
{
    "$ID-*": [
        "application.operation",
        "application.launcher",
        "applicationinstall.management",
        "download.management",
        "download.operation",
        "private",
        "public"
    ]
}
EOF
$SSH 'ls-control scan-services > /dev/null 2>&1; systemctl restart sam; echo "PS4 Store installed; the app list is reloading."'
