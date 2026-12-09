#!/bin/bash
#
# Picks the session GDM logs the booth user into automatically:
#   ./switch-session.sh kiosk    GNOME Kiosk, only the kiosk on screen (the default)
#   ./switch-session.sh desktop  Ubuntu's normal GNOME desktop, for maintenance
# Takes effect at the next login: sudo systemctl restart gdm3, or reboot.

set -euo pipefail

fail() { echo "✗ $1" >&2; exit 1; }

case "${1:-}" in
  kiosk) SESSION="gnome-kiosk-script-wayland" ;;
  desktop) SESSION="ubuntu" ;;
  *) fail "Usage: $0 kiosk|desktop" ;;
esac

[ "$(id -u)" -ne 0 ] || fail "Run this as the kiosk user, not as root: it uses sudo where needed."
[ -f "/usr/share/wayland-sessions/$SESSION.desktop" ] || fail "Session $SESSION is not installed. Run install-booth.sh first."

sudo busctl call org.freedesktop.Accounts "/org/freedesktop/Accounts/User$(id -u)" \
  org.freedesktop.Accounts.User SetSession s "$SESSION"
echo "    $(id -un) logs into $SESSION from the next login (sudo systemctl restart gdm3, or reboot)"
