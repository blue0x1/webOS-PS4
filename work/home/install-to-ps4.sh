#!/bin/sh
# Installs the Obsidian home screen on the PS4 in place of webOS's own home app.
# The original app is kept at /root/home-stock on the PS4; "./install-to-ps4.sh restore" puts it back.
set -e
cd "$(dirname "$0")"
S="ssh -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o LogLevel=ERROR -o ConnectTimeout=8 -o PreferredAuthentications=none,password -o PubkeyAuthentication=no root@192.168.1.100"
APP=/usr/palm/applications/com.webos.app.home
PERMS=/usr/share/luna-service2/client-permissions.d/com.webos.app.home.app.json

restart_home() {
    $S "ls-control scan-services >/dev/null 2>&1; systemctl restart sam; sleep 4;
        systemd-run --wait -q luna-send -n 1 luna://com.webos.service.applicationmanager/launch '{\"id\":\"com.webos.app.home\",\"params\":{\"displayAffinity\":0}}'"
}

if [ "$1" = restore ]; then
    $S "[ -d /root/home-stock ] && rm -rf $APP && cp -a /root/home-stock $APP && cp /root/home-stock.perms.json $PERMS"
    restart_home
    echo "original home restored"
    exit 0
fi

# Keep the original once.
$S "[ -d /root/home-stock ] || { cp -a $APP /root/home-stock && cp $PERMS /root/home-stock.perms.json; }"

tar -cf - index.html style.css app.js fonts | $S "rm -rf $APP.new && mkdir -p $APP.new && tar -xf - -C $APP.new &&
    cp /root/home-stock/icon.png /root/home-stock/icon-mini.png /root/home-stock/icon-large.png $APP.new/ &&
    cat > $APP.new/appinfo.json <<'EOF'
{
	\"id\": \"com.webos.app.home\",
	\"version\": \"1.0.0\",
	\"vendor\": \"PS4\",
	\"type\": \"web\",
	\"main\": \"index.html\",
	\"title\": \"Home\",
	\"icon\": \"icon.png\",
	\"miniicon\": \"icon-mini.png\",
	\"largeIcon\": \"icon-large.png\",
	\"defaultWindowType\": \"system_ui\",
	\"trustLevel\": \"trusted\",
	\"requiredPermissions\": [\"application.launcher\", \"application.operation\", \"applicationinstall.management\",
		\"database.operation\", \"networkconnection.query\", \"bluetooth.query\", \"systemsettings.query\", \"systemsettings.management\"],
	\"noSplashOnLaunch\": true,
	\"spinnerOnLaunch\": false,
	\"transparent\": false,
	\"visible\": false,
	\"handlesRelaunch\": true
}
EOF
    rm -rf $APP && mv $APP.new $APP"

$S "cat > $PERMS" <<'EOF'
{
    "com.webos.app.home-*": [
        "application.launcher",
        "application.operation",
        "applicationinstall.management",
        "database.operation",
        "networkconnection.query",
        "bluetooth.query",
        "systemsettings.query",
        "systemsettings.management",
        "private",
        "public"
    ]
}
EOF
restart_home
echo "Obsidian home installed"
