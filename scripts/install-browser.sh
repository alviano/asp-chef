#!/usr/bin/env bash
# Installs a browser of Playwright, and what it needs, for the tests on GitHub: install-browser.sh chromium|firefox|webkit
# It takes about 30 seconds, but sometimes the download hangs: it is stopped after LIMIT seconds, and tried again.
set -u
limit=${LIMIT:-180}
for attempt in 1 2 3; do
    timeout --kill-after=10 "$limit" npx playwright install --with-deps "$1" && exit 0
    echo "::warning::Installation of $1 failed or stopped after $limit seconds (attempt $attempt of 3)"
    # apt-get runs as root and survives: it would hold the lock of dpkg, and the next attempts would fail at once
    if [ "${GITHUB_ACTIONS:-}" = true ]; then
        sudo pkill -x 'apt-get|dpkg'
        sleep 5
        sudo pkill -KILL -x 'apt-get|dpkg'
        sudo dpkg --configure -a
    fi
    sleep 5
done
exit 1
