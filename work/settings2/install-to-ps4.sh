#!/bin/sh
# Installs the PS4 Settings app in place of webOS's own Settings, plus ps4-prefs (applies its
# controller and sound choices) and the ps4-input build that reads them.
# The original app is kept at /root/settings-stock on the PS4; "./install-to-ps4.sh restore" puts it back.
set -e
cd "$(dirname "$0")"
S="ssh -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o LogLevel=ERROR -o ConnectTimeout=8 -o PreferredAuthentications=none,password -o PubkeyAuthentication=no root@192.168.1.100"
APP=/usr/palm/applications/com.palm.app.settings
PERMS=/usr/share/luna-service2/client-permissions.d/com.palm.app.settings.app.json

rescan() { $S "ls-control scan-services >/dev/null 2>&1; systemctl restart sam; sleep 4"; }

if [ "$1" = restore ]; then
    $S "[ -d /root/settings-stock ] && rm -rf $APP && cp -a /root/settings-stock $APP && cp /root/settings-stock.perms.json $PERMS"
    rescan; echo "original Settings restored"; exit 0
fi

$S "[ -d /root/settings-stock ] || { cp -a $APP /root/settings-stock && cp $PERMS /root/settings-stock.perms.json; }"

tar -cf - index.html style.css app.js timezones.js fonts | $S "rm -rf $APP.new && mkdir -p $APP.new && tar -xf - -C $APP.new &&
    cp /root/settings-stock/icon.png /root/settings-stock/icon-mini.png /root/settings-stock/icon-large.png $APP.new/ &&
    . /etc/os-release && echo \"window.PS4_INFO = { os: '\$PRETTY_NAME' };\" > $APP.new/info.js &&
    sed -i 's#<script src=\"timezones.js\">#<script src=\"info.js\"></script><script src=\"timezones.js\">#' $APP.new/index.html &&
    ln -s /run/ps4-bt-connected.json $APP.new/bt-connected.json &&
    cat > $APP.new/appinfo.json <<'EOF'
{
	\"id\": \"com.palm.app.settings\",
	\"version\": \"2.0.0\",
	\"vendor\": \"PS4\",
	\"type\": \"web\",
	\"main\": \"index.html\",
	\"title\": \"Settings\",
	\"icon\": \"icon.png\",
	\"miniicon\": \"icon-mini.png\",
	\"largeIcon\": \"icon-large.png\",
	\"defaultWindowType\": \"card\",
	\"transparent\": false,
	\"visible\": true,
	\"noSplashOnLaunch\": true,
	\"spinnerOnLaunch\": false,
	\"handlesRelaunch\": true,
	\"trustLevel\": \"trusted\",
	\"requiredPermissions\": [\"application.launcher\", \"networkconnection.management\", \"networkconnection.query\",
		\"settings.management\", \"settings.query\", \"systemsettings.management\", \"systemsettings.query\",
		\"time.management\", \"time.query\", \"wifi.management\", \"wifi.query\",
		\"bluetooth.query\", \"bluetooth.operation\", \"bluetooth.management\",
		\"audio.query\", \"audio.operation\", \"audio.management\"]
}
EOF
    rm -rf $APP && mv $APP.new $APP"

$S "cat > $PERMS" <<'EOF'
{
    "com.palm.app.settings-*": [
        "application.launcher", "networkconnection.management", "networkconnection.query",
        "settings.management", "settings.query", "systemsettings.management", "systemsettings.query",
        "time.management", "time.query", "wifi.management", "wifi.query",
        "bluetooth.query", "bluetooth.operation", "bluetooth.management",
        "audio.query", "audio.operation", "audio.management", "private", "public"
    ]
}
EOF

# ps4-prefs: Settings app choices -> ps4-input and ps4-audio.
cat ../../tools/ps4-prefs | $S "cat > /usr/sbin/ps4-prefs && chmod 755 /usr/sbin/ps4-prefs"
cat ../../tools/ps4-prefs.service | $S "cat > /etc/systemd/system/ps4-prefs.service && systemctl daemon-reload && systemctl enable ps4-prefs >/dev/null 2>&1; systemctl restart ps4-prefs"
rescan
echo "PS4 Settings installed"
