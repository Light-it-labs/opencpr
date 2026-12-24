<!-- cspell:ignore dialout udev udevadm gsettings journalctl loginctl systemctl ModemManager XWayland DevTools unclutter noerrdialogs infobars autoplay FQBN sudoer EEPROM nmcli polkit wpctl busctl gdm3 unmute -->

# Booth computer: Ubuntu 24.04

The recommended booth: a small Linux mini PC running Ubuntu 24.04 LTS Desktop, a touchscreen, the Arduino with the compression sensor, and Google Chrome in kiosk mode under a systemd user service inside a [GNOME Kiosk](https://gitlab.gnome.org/GNOME/gnome-kiosk) session. Hardware requirements and the platform overview are in the [booth README](../README.md); this page is the Ubuntu setup.

| File | What it is |
| --- | --- |
| `install-booth.sh` | One-time, idempotent setup of a fresh Ubuntu install: packages, Chrome, arduino-cli, groups, udev rule, Chrome policy, auto-login into the GNOME Kiosk session, GNOME settings, the kiosk service and the Wi-Fi helper |
| `start-kiosk.sh` | What the service runs: starts Chrome fullscreen at once on the helper's local page, which opens the kiosk's address as soon as the booth is online |
| `update-firmware.sh` | Flashes `hardware/arduino.ino` onto the board while the kiosk shows its maintenance screen |
| `opencpr-kiosk.service` | systemd user unit template installed to `~/.config/systemd/user/` |
| `gnome-kiosk-script` | What the GNOME Kiosk session runs, installed to `~/.local/bin/gnome-kiosk-script`: starts `opencpr-kiosk.service` |
| `switch-session.sh` | Switches auto-login between the GNOME Kiosk session (`kiosk`) and Ubuntu's normal desktop (`desktop`) for maintenance |
| `wifi_helper.py` | Local Wi-Fi helper the kiosk's `/setup` screen calls to list and join networks; also serves the local start page |
| `offline-wifi.html` | The local start page Chrome opens first (connection state and the Wi-Fi list), served by the helper |
| `opencpr-wifi-helper.service` | systemd user unit template for the Wi-Fi helper, installed to `~/.config/systemd/user/` |
| `50-opencpr-wifi.rules` | polkit rule template letting the kiosk user scan and join Wi-Fi, installed to `/etc/polkit-1/rules.d/` |
| `99-opencpr-arduino.rules` | udev rule for the Arduino, installed to `/etc/udev/rules.d/` |
| `chrome-policy.template.json` | Chrome policy template installed to `/etc/opt/chrome/policies/managed/opencpr.json` |

The scripts and the Wi-Fi helper read `~/.config/opencpr/booth.env`, created from the shared [`../booth.env.example`](../booth.env.example). Without it, or with an empty `KIOSK_URL`, `start-kiosk.sh` and `update-firmware.sh` print what to do and exit. `install-booth.sh` is the exception: it installs its packages and creates `booth.env` first, and only then stops on an empty `KIOSK_URL`. The variables are listed in the [booth README](../README.md#the-configuration-file); on Ubuntu `CHROME` defaults to `google-chrome`.

## Install Ubuntu

1. Install **Ubuntu 24.04 LTS Desktop** from a USB stick, with the touchscreen connected as the display.
2. Pick the **minimal** installation and **erase the disk**.
3. Name the first user `kiosk`. It is the account the kiosk runs under and the sudoer the installer runs as. Leave auto-login off here: the installer configures it.
4. In the BIOS, turn on power-on after power loss.

## One-time setup

```sh
sudo apt-get install -y git
git clone https://github.com/Light-it-labs/opencpr.git ~/opencpr
cd ~/opencpr/scripts/booth/ubuntu
./install-booth.sh                 # creates ~/.config/opencpr/booth.env and stops
nano ~/.config/opencpr/booth.env   # set KIOSK_URL
./install-booth.sh                 # finishes the setup
sudo reboot
```

The installer prints every path it writes and ends with a checklist. After the reboot, the computer logs in as `kiosk` into the GNOME Kiosk session and the kiosk opens on its own. A booth with no network yet starts on the [local Wi-Fi page](#at-start-and-offline-the-local-wi-fi-page), where the venue's Wi-Fi can be joined by touch.

First run **with a keyboard attached**: complete `/setup`, pick the location and Arduino mode, and grant the serial port once if Chrome asks. The permission is stored in the kiosk's Chrome profile; with the policy in place Chrome grants Arduino boards without asking. Then flash the board once, as in [Updating the firmware](#updating-the-firmware), so it runs the firmware from this clone. Confirm the booth shows up in the admin portal, then remove the keyboard.

Optional, for maintainers who update the booth over ssh: Ubuntu Desktop does not include an ssh server, so install one.

```sh
sudo apt install openssh-server
```

## What runs on the booth

- **Session.** GDM logs the booth user in automatically into the **Kiosk Script Session** of GNOME Kiosk (`gnome-kiosk` and `gnome-kiosk-script-session` from Ubuntu's universe), chosen through AccountsService (`Session=gnome-kiosk-script-wayland`). GNOME Kiosk is a compositor with no panel, dock, overview, notifications, gestures or window tiling: the only thing on screen is Chrome, fullscreen. Its only app is `~/.local/bin/gnome-kiosk-script`, which starts `opencpr-kiosk.service` and then sleeps; GNOME Kiosk restarts the script if it ever exits.
- **Service.** `opencpr-kiosk.service` is a systemd user unit tied to `graphical-session.target` and started by the kiosk script, so Chrome runs only in the kiosk session, and the unit restarts Chrome three seconds after it exits for any reason. `start-kiosk.sh` does not wait for the network: it waits up to ten seconds for the Wi-Fi helper and starts Chrome on its [local start page](#at-start-and-offline-the-local-wi-fi-page), which opens `KIOSK_URL` once the booth is online. If the helper does not answer, Chrome opens `KIOSK_URL` directly.
- **Chrome flags**, in plain words: kiosk mode (fullscreen, no browser UI) in its own profile; no first-run or error dialogs; no "Restore pages?" bubble after a power cut (the launcher marks the previous exit as clean, since Chrome removed the flag for this); no pinch zoom and no swipe-to-go-back on the touchscreen; the metronome may play without a tap first; a plain-text password store so auto-login never shows a keyring unlock prompt; the DevTools HTTP interface on `127.0.0.1:9222`, which the firmware updater uses to switch pages without restarting Chrome.
- **Policy.** `/etc/opt/chrome/policies/managed/opencpr.json` lets `KIOSK_URL` open any Arduino USB serial device (vendor id 9025, so an Uno and a Mega both match) without a prompt, lets it call the Wi-Fi helper on `127.0.0.1` without Chrome's local network access prompt (`LocalNetworkAccessAllowedForUrls`, Chrome 139 and later), and turns off notifications, the password manager, translation, sign-in, the default-browser prompt and metrics.
- **udev.** `/etc/udev/rules.d/99-opencpr-arduino.rules` makes Arduino ports writable by the `dialout` group and keeps ModemManager from probing them. The `kiosk` user is in `dialout`, `audio` and `video`.
- **Wi-Fi helper.** See [Joining a venue's Wi-Fi](#joining-a-venues-wi-fi).
- **Screen.** The kiosk session runs no screensaver, lock screen or power management. The installer still turns off blanking, locking and suspend in GNOME's settings, for the maintenance desktop, and skips the welcome tour.
- **Popups and upgrades.** Update and crash-report popups are kept out of the kiosk session (copies of their autostart entries in `~/.config/autostart` exclude it) and still show in the maintenance desktop. Ubuntu release upgrades are never offered (`/etc/update-manager/release-upgrades`).

## Joining a venue's Wi-Fi

Staff join a venue's network by touch from the kiosk's `/setup` screen. A browser cannot change Wi-Fi, so `wifi_helper.py` does it with `nmcli`: it lists nearby networks, joins one with its password and reports the connectivity NetworkManager sees (`portal` means the venue wants a login page). It runs as `opencpr-wifi-helper.service`, a systemd user unit that restarts on failure.

- It listens on `127.0.0.1:8790` only, so nothing outside the booth can reach it, and answers only requests from `KIOSK_URL` (read from `booth.env`) and from its own page on `http://127.0.0.1:8790`; other origins get a 403. With `KIOSK_URL` unset it still serves its own page and Wi-Fi controls, but never opens the kiosk.
- `GET /wifi/status`, `GET /wifi/networks` and `POST /wifi/connect` (`{"ssid": "...", "password": "..." | null}`) answer JSON. `/wifi/status` reports `device`, `ssid`, `connectivity`, `knownInRange` (whether a saved Wi-Fi network is in the last scan; `null` before the first scan) and `knownSsid` (the strongest saved network in that scan, which the offline page names while NetworkManager joins it; `null` when none). The password goes to `nmcli` and is never logged.
- `GET /kiosk/check` answers `{"reachable": true}` only when `KIOSK_URL/` answers with a 2xx or 3xx within five seconds. The local page uses it before opening the kiosk; a browser cannot read the status of a cross-origin answer, so an error page from the host would otherwise look like a working site.
- The polkit rule `/etc/polkit-1/rules.d/50-opencpr-wifi.rules` lets only the kiosk user use NetworkManager's `network-control`, `wifi.scan`, `settings.modify.system` and `settings.modify.own`; a user service runs outside the GNOME session, where NetworkManager would otherwise ask for a password.
- A failed join deletes the connection profile it created, so a rejected password is not retried at every boot; profiles saved before are never touched.
- Check it: `curl -s 127.0.0.1:8790/wifi/status` and `curl -s 127.0.0.1:8790/wifi/networks`.
- Logs: `journalctl --user -u opencpr-wifi-helper -f`. Restart: `systemctl --user restart opencpr-wifi-helper`.

### At start and offline: the local Wi-Fi page

`/setup` lives on `KIOSK_URL`, so a booth with no saved network could never reach it. `start-kiosk.sh` therefore always opens Chrome on `http://127.0.0.1:8790/` first: a page the helper serves itself, with no internet needed. It follows the browser's language: Spanish when Chrome runs in Spanish, English otherwise.

- It shows the connection state and the nearby networks from the start, with the current step in a large modal on top: checking the connection, starting the adapter, looking for networks, **Connecting to “…”…** (a saved or a picked network), waiting for the internet or opening the training. **Choose another network** closes the modal and leaves the list.
- While the list is empty, the page says **Starting the Wi-Fi adapter…** when there is no Wi-Fi device yet and **Searching for networks…** when the device has no scan results, and it scans again every five seconds. After a minute without networks (`WIFI_STUCK_MS`: a missing adapter, or a stuck driver) it says the adapter does not respond and asks for a power cycle.
- Tap a network; an open one connects at once, a secured one asks for its password on the page's own keyboard (Chrome in kiosk mode has no system keyboard). The password is visible while it is typed; **Hide** masks it. **⇧** capitalizes the next letter, a double tap keeps capitals on, **123** and **#+=** switch to numbers and symbols. **Refresh** scans again.
- A wrong password and a network out of range each say so on screen. A network picked while another picked one is still connecting waits for that attempt to end.
- Once the booth is online and `KIOSK_URL` answers three checks in a row, the page opens `KIOSK_URL` plus the `next` path `start-kiosk.sh` passed it (`/` by default, `/maintenance` while the firmware updater runs). Opening sooner can show Chrome's error page for a moment while a VPN is still connecting. With internet but no answer from `KIOSK_URL` (site down, blocked), it stays on the page, says so, and keeps checking. It never opens the kiosk while a password is being typed.
- If the venue's network wants a login page (connectivity `portal`), the page says so: the booth cannot fill one in, so ask the venue for a network without one.
- **Go to the training**, a small link under the list, opens the kiosk by hand once `KIOSK_URL` answers, for when NetworkManager's connectivity check is wrong. It is hidden while the booth has no connection at all.
- The page is the helper's own origin, so its calls to the helper are same-origin and need no Chrome policy. If the helper is not answering either, Chrome opens `KIOSK_URL` as before.

## Day to day

- The kiosk polls its web build and reloads itself from the attract screen when a new one lands, so deploys need nobody at the booth.
- Recovery: over ssh, or on a keyboard with Ctrl+Alt+F3 (log in as `kiosk`; Ctrl+Alt+F1 returns to the screen), run `systemctl --user restart opencpr-kiosk`. Or power-cycle the booth: the kiosk comes back on its own.
- Logs: `journalctl --user -u opencpr-kiosk -f`.

### The normal desktop, for maintenance

The kiosk session has no desktop to work in. To get Ubuntu's normal GNOME desktop, from ssh or Ctrl+Alt+F3 as `kiosk`:

```sh
~/opencpr/scripts/booth/ubuntu/switch-session.sh desktop
sudo systemctl restart gdm3
```

GDM logs in again into the desktop, without the kiosk: start it by hand there with `systemctl --user start opencpr-kiosk` if needed. Back to the kiosk, the same way:

```sh
~/opencpr/scripts/booth/ubuntu/switch-session.sh kiosk
sudo systemctl restart gdm3
```

The choice survives reboots. Running `install-booth.sh` again also switches back to the kiosk session.

## Updating the firmware

From ssh or a TTY, as `kiosk`:

```sh
~/opencpr/scripts/booth/ubuntu/update-firmware.sh
```

It fast-forwards the clone to `origin/main` when the clone is clean and on `main` (and re-runs itself after pulling new commits), installs the Arduino AVR core and the pinned libraries, compiles `hardware/arduino.ino` for `ARDUINO_FQBN`, or for both the Uno and the Mega when it is not set, and only then touches the booth: it switches the kiosk to `/maintenance` through DevTools (new tab, old tab closed, which releases the serial port), falling back to writing `/maintenance` into `~/.config/opencpr/next-path` and restarting the service. It finds the board (without `ARDUINO_FQBN`, whichever Uno or Mega `arduino-cli board list` shows, refusing none or more than one), uploads, waits for the board to calibrate, and sends the kiosk back the same way. The device ID lives in EEPROM and survives the upload.

## Troubleshooting

- **Chrome asks for the serial port, or finds none.** Check the three layers: the policy (`chrome://policy` on a keyboard must list `SerialAllowUsbDevicesForUrls` with the exact `KIOSK_URL`), the udev rule (`ls -l /dev/ttyACM*` must show group `dialout` and mode `crw-rw----`), and the group (`groups` must include `dialout`; it takes a re-login). A clone board with a non-Arduino USB chip (vendor id other than 9025) is not covered by the policy or the rule: grant it once by hand from `/setup`.
- **Board not found by the updater.** `ls -l /dev/ttyACM*` shows nothing: try another cable or port. It shows a port but `arduino-cli board list` does not identify it: a clone board; set `ARDUINO_FQBN` and `SERIAL_PORT` in `booth.env`. **More than one Arduino is connected:** unplug all but the booth's board. ModemManager holding the port right after plugging in: wait ten seconds, or check `sudo udevadm info /dev/ttyACM0 | grep ID_MM`.
- **No sound.** The kiosk session has no GNOME Settings, so pick the output with `wpctl` from ssh or Ctrl+Alt+F3 as `kiosk`: `wpctl status` lists the outputs under **Sinks** (HDMI or the 3.5 mm jack) with their ids, `wpctl set-default <id>` picks one and is remembered, and `wpctl set-mute @DEFAULT_AUDIO_SINK@ 0` and `wpctl set-volume @DEFAULT_AUDIO_SINK@ 100%` unmute it and set the volume. Autoplay is allowed by a Chrome flag, so no tap is needed.
- **Screen blanks or locks.** The maintenance desktop may be the auto-login session: `busctl get-property org.freedesktop.Accounts /org/freedesktop/Accounts/User$(id -u) org.freedesktop.Accounts.User Session` must say `gnome-kiosk-script-wayland`; if not, run `switch-session.sh kiosk` and `sudo systemctl restart gdm3`. Re-run `install-booth.sh` for the maintenance desktop's settings. A monitor with its own power saving needs that turned off in its menu.
- **Error page instead of the local Wi-Fi page.** The helper was not answering when the kiosk started: `systemctl --user status opencpr-wifi-helper`, then `systemctl --user restart opencpr-kiosk`.
- **`/setup` says Wi-Fi setup is not available on this device.** `systemctl --user status opencpr-wifi-helper` and its journal show why. Chrome blocking the call shows in `chrome://policy`: `LocalNetworkAccessAllowedForUrls` must list the exact `KIOSK_URL`. A `not authorized` error from `nmcli` in the journal means the polkit rule is missing or names another user: re-run `install-booth.sh`.
- **Service not starting.** `journalctl --user -u opencpr-kiosk` shows why, and `journalctl --user -u org.gnome.Kiosk.Script` whether the kiosk script ran. `systemctl --user status opencpr-kiosk` says `inactive` right after a reboot until the kiosk session is up, and always in the maintenance desktop; if `loginctl show-user kiosk -p Linger` is not `yes`, run `sudo loginctl enable-linger kiosk`.
- **Cursor visible.** `unclutter` only works on X11 sessions; on the default Wayland session GNOME hides the cursor on touch and shows it again when a mouse moves.
