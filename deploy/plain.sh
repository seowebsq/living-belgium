#!/bin/sh
# Deploy or update on a server that runs its sites without Docker: Node as a systemd service, behind a Caddy that is
# already there.   deploy/plain.sh user@server your.domain
# Builds the page here, sends the committed code, the build and the baked city, installs what the server needs to run
# it, and (re)starts the service living-<city>. The first time it also makes the service and adds the site to Caddy,
# after keeping a copy of the Caddyfile and checking the new one. Everything on the server that is not this city's is
# left alone. Needs on the server: Node 22.12 or newer, npm, systemd, Caddy, and root (or sudo without a password).
#   PORT=8787       the port the service listens on, on the server itself only
#   TRUST=proxy     who is in front: "proxy" for Caddy alone, "cloudflare" when Cloudflare is in front of Caddy
# Secrets go from this machine's .env (keys only: CITY, PORT, HOST, PUBLIC_URL, TRUST_PROXY and DATA_DIR are set here).
set -e
cd "$(dirname "$0")/.."; . tools/city.sh; H=$1; SITE=$2; PORT=${PORT:-8787}; TRUST=${TRUST:-proxy}; D=/opt/living-$CITY; S=living-$CITY
[ -n "$H" ] && [ -n "$SITE" ] || { sed -n '2,4p' "$0"; exit 1; }
case "$SITE" in *[!a-z0-9.-]*|"") echo "the domain may hold only letters, digits, dots and hyphens: $SITE"; exit 1;; esac
V=$(sed -n 's/.*"v":"\([0-9a-f]*\)".*/\1/p' "$TILES/meta.json"); [ -n "$V" ] && [ "$(tiles_city)" = "$CITY" ] || { echo "no baked $CITY in $TILES: npm run bake"; exit 1; }
[ -z "$(git status --porcelain)" ] || echo "note: uncommitted changes are not deployed"
echo "building the page"; CITY=$CITY npm run build >/dev/null
ssh "$H" "command -v node >/dev/null && node -e 'const [a,b]=process.versions.node.split(\".\").map(Number);process.exit(a>22||(a===22&&b>=12)?0:1)'" || { echo "the server needs Node 22.12 or newer"; exit 1; }
ssh "$H" "id -u living >/dev/null 2>&1 || useradd --system --home-dir /nonexistent --shell /usr/sbin/nologin living; mkdir -p $D/data $D/web/public && chown living: $D/data"
echo "sending the code and the build"
# ponytail: the archive adds and replaces files and removes none, so a file a later commit takes away stays on the
# server. deploy/push.sh has the careful version; bring it over when a feed is ever moved or dropped.
git archive HEAD | ssh "$H" "tar -xf - -C $D"
tar -cf - dist | ssh "$H" "rm -rf $D/dist && tar -xf - -C $D"
# the city: whenever the server has another version, or one of the small layers beside the tiles has changed
SUM=$(find "$TILES" -maxdepth 2 \( -name meta.json -o -name maps.json -o -name routes.json -o -name graph.json.gz -o -name under.json -o -name streets.json.gz -o -name terraces.json.gz -o -name heritage.json.gz \) -exec cat {} + | sha256sum | cut -c1-16)
if [ "$(ssh "$H" "cat $D/web/public/.city-sum 2>/dev/null")" != "$SUM" ]; then
  echo "sending the city ($(du -sh "$TILES" | cut -f1))"
  tar -cf - -C "$(dirname "$TILES")" city | ssh "$H" "rm -rf $D/web/public/city.new && mkdir $D/web/public/city.new && tar -xf - -C $D/web/public/city.new --strip-components=1 && rm -rf $D/web/public/city && mv $D/web/public/city.new $D/web/public/city && chmod -R a+rX $D/web/public/city && echo $SUM > $D/web/public/.city-sum"
fi
# the server's .env: this machine's keys, and the settings that belong to the server
{ grep -vE '^(CITY|PORT|HOST|PUBLIC_URL|TRUST_PROXY|DATA_DIR|TILES_DIR)=|^[[:space:]]*(#|$)' .env 2>/dev/null | tr -d '\r' || true
  printf 'CITY=%s\nPORT=%s\nHOST=127.0.0.1\nDATA_DIR=data\nPUBLIC_URL=https://%s\nTRUST_PROXY=%s\n' "$CITY" "$PORT" "$SITE" "$TRUST"; } | ssh "$H" "umask 077; cat > $D/.env && chown living: $D/.env"
echo "installing what it needs to run"
# the database package comes with a ready-made build for the server's Node; where npm has not fetched it, it is asked to
ssh "$H" "cd $D && npm ci --omit=dev --no-audit --no-fund >/dev/null && T=\"require('better-sqlite3')(':memory:').close()\" && { node -e \"\$T\" 2>/dev/null || { npm rebuild better-sqlite3 >/dev/null 2>&1; node -e \"\$T\"; }; }" || { echo "the packages did not install on the server (better-sqlite3 needs its ready-made build, or a compiler)"; exit 1; }
ssh "$H" "cat > /etc/systemd/system/$S.service" <<UNIT
[Unit]
Description=Living $CITY
After=network-online.target
Wants=network-online.target

[Service]
User=living
WorkingDirectory=$D
Environment=NODE_ENV=production NODE_OPTIONS=--max-old-space-size=640
ExecStart=/usr/bin/env node --import tsx server/src/main.ts
Restart=always
RestartSec=3
MemoryMax=1G
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=$D/data

[Install]
WantedBy=multi-user.target
UNIT
ssh "$H" "systemctl daemon-reload && systemctl enable -q $S && systemctl restart $S"
echo "waiting for health"; ssh "$H" "for i in \$(seq 1 20); do curl -fsS -m 3 localhost:$PORT/api/health && break; sleep 3; done; echo" || { echo "the service did not answer: journalctl -u $S -n 50"; exit 1; }
# the site in Caddy, once: the old file is kept, and the new one is checked before Caddy is asked to read it
if ssh "$H" "grep -q '^$SITE[ {]' /etc/caddy/Caddyfile"; then echo "$SITE is already in the Caddyfile: left as it is"
else
  ssh "$H" "cp -p /etc/caddy/Caddyfile /etc/caddy/Caddyfile.before-$S && printf '\n%s {\n\treverse_proxy 127.0.0.1:%s {\n\t\tflush_interval -1\n\t}\n}\n' '$SITE' '$PORT' >> /etc/caddy/Caddyfile && if caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1; then systemctl reload caddy && echo 'added $SITE to Caddy'; else cp -p /etc/caddy/Caddyfile.before-$S /etc/caddy/Caddyfile; echo 'the new Caddyfile did not pass its check: the old one is back, and Caddy was not touched'; exit 1; fi"
fi
echo "deployed: https://$SITE (point its DNS at the server if it is not yet)"
