#!/usr/bin/env python3
"""Local HTTP helper that lets the kiosk's /setup screen join Wi-Fi through nmcli.

Listens on 127.0.0.1:8790 and answers only the kiosk origin (KIOSK_URL) and its own
origin, which serves the offline Wi-Fi page Chrome opens when KIOSK_URL is unreachable.
With KIOSK_URL unset it still serves the offline page and Wi-Fi controls, but never
reports the kiosk as reachable.
"""

import json
import os
import subprocess
import sys
import urllib.error
import urllib.request
from http.client import HTTPException
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

HOST = "127.0.0.1"
PORT = 8790
ALLOWED_HOSTS = {f"127.0.0.1:{PORT}", f"localhost:{PORT}"}
OWN_ORIGINS = {f"http://{host}" for host in ALLOWED_HOSTS}
OFFLINE_PAGE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "offline-wifi.html")
CONNECTIVITY_STATES = {"full", "portal", "limited", "none", "unknown"}
MAX_BODY_BYTES = 4096
MAX_SSID_BYTES = 32
MAX_PASSWORD_LENGTH = 64
NMCLI_TIMEOUT_SECONDS = 20
CONNECT_WAIT_SECONDS = 40
KIOSK_CHECK_TIMEOUT_SECONDS = 5


class NmcliError(Exception):
    pass


def split_terse(line):
    fields, current, escaped = [], [], False
    for char in line:
        if escaped:
            current.append(char)
            escaped = False
        elif char == "\\":
            escaped = True
        elif char == ":":
            fields.append("".join(current))
            current = []
        else:
            current.append(char)
    fields.append("".join(current))
    return fields


def parse_wifi_device(output):
    devices = []
    for line in output.splitlines():
        fields = split_terse(line)
        if len(fields) >= 3 and fields[1] == "wifi":
            devices.append((fields[0], fields[2]))
    connected = [name for name, state in devices if state.startswith("connected")]
    if connected:
        return connected[0]
    return devices[0][0] if devices else None


def parse_networks(output):
    strongest = {}
    for line in output.splitlines():
        fields = split_terse(line)
        if len(fields) < 4:
            continue
        in_use, ssid, signal, security = fields[:4]
        if not ssid:
            continue
        network = {
            "ssid": ssid,
            "signal": max(0, min(100, int(signal))) if signal.isdigit() else 0,
            "secure": security not in ("", "--"),
            "inUse": in_use == "*",
        }
        known = strongest.get(ssid)
        if known is None:
            strongest[ssid] = network
        else:
            network["inUse"] = network["inUse"] or known["inUse"]
            if network["signal"] > known["signal"]:
                strongest[ssid] = network
            else:
                known["inUse"] = network["inUse"]
    return sorted(strongest.values(), key=lambda network: network["signal"], reverse=True)


def parse_wifi_connection_uuids(output):
    uuids = []
    for line in output.splitlines():
        fields = split_terse(line)
        if len(fields) >= 2 and fields[0] == "802-11-wireless":
            uuids.append(fields[1])
    return uuids


def parse_value(output):
    return split_terse(output.rstrip("\n"))[0]


def known_in_range(networks, saved_ssids):
    if not networks:
        return None
    return any(network["ssid"] in saved_ssids for network in networks)


def known_ssid(networks, saved_ssids):
    return next((network["ssid"] for network in networks if network["ssid"] in saved_ssids), None)


def parse_connectivity(output):
    state = output.strip().lower()
    return state if state in CONNECTIVITY_STATES else "unknown"


def classify_connect_error(message, secured_in_range):
    text = message.lower()
    if "no wi-fi device" in text or "no suitable device" in text:
        return "no_device"
    if "secrets were required" in text or "802-11-wireless-security.psk" in text:
        return "wrong_password"
    # NetworkManager reports a rejected key as a supplicant failure, or, on some drivers, as
    # "The Wi-Fi network could not be found". Only a fresh scan that still shows the secured
    # network tells that apart from a network that really went away.
    if secured_in_range and ("supplicant" in text or "could not be found" in text):
        return "wrong_password"
    if "no network with ssid" in text or "could not be found" in text:
        return "not_found"
    return "failed"


def nmcli(*args, timeout=NMCLI_TIMEOUT_SECONDS):
    try:
        result = subprocess.run(
            ["nmcli", *args], capture_output=True, text=True, timeout=timeout, check=False,
            env={**os.environ, "LC_ALL": "C"},
        )
    except subprocess.TimeoutExpired as error:
        raise NmcliError("nmcli timed out") from error
    except FileNotFoundError as error:
        raise NmcliError("nmcli is not installed") from error
    if result.returncode != 0:
        raise NmcliError((result.stderr or result.stdout).strip() or f"nmcli exited {result.returncode}")
    return result.stdout


def wifi_device():
    return parse_wifi_device(nmcli("-t", "-f", "DEVICE,TYPE,STATE", "device", "status"))


def list_networks(device, rescan):
    return nmcli(
        "-t", "-f", "IN-USE,SSID,SIGNAL,SECURITY",
        "device", "wifi", "list", "ifname", device, "--rescan", rescan,
    )


def connectivity():
    try:
        return parse_connectivity(nmcli("networking", "connectivity", "check"))
    except NmcliError:
        return "unknown"


def wifi_connection_uuids():
    return parse_wifi_connection_uuids(nmcli("-t", "-f", "TYPE,UUID", "connection", "show"))


def saved_wifi_ssids():
    return {parse_value(nmcli("-g", "802-11-wireless.ssid", "connection", "show", "uuid", uuid))
            for uuid in wifi_connection_uuids()}


def wifi_status():
    device = wifi_device()
    ssid = None
    known = None
    known_name = None
    if device:
        networks = parse_networks(list_networks(device, "no"))
        in_use = [network for network in networks if network["inUse"]]
        ssid = in_use[0]["ssid"] if in_use else None
        try:
            saved_ssids = saved_wifi_ssids()
        except NmcliError:
            saved_ssids = None
        if saved_ssids is not None:
            known = known_in_range(networks, saved_ssids)
            known_name = known_ssid(networks, saved_ssids)
    return {
        "device": device,
        "ssid": ssid,
        "connectivity": connectivity(),
        "knownInRange": known,
        "knownSsid": known_name,
    }


def kiosk_reachable(kiosk_origin, opener=urllib.request.urlopen):
    if not kiosk_origin:
        return False
    try:
        with opener(f"{kiosk_origin}/", timeout=KIOSK_CHECK_TIMEOUT_SECONDS) as response:
            return 200 <= response.status < 400
    except (urllib.error.URLError, HTTPException, OSError, ValueError):
        return False


def wifi_networks(device):
    try:
        output = list_networks(device, "yes")
    except NmcliError as error:
        sys.stderr.write(f"Wi-Fi rescan failed, using the cached list: {error}\n")
        # NetworkManager refuses a rescan right after another one; the cached list is still current.
        output = list_networks(device, "no")
    return parse_networks(output)


class ConnectError(Exception):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code


def secured_in_range(device, ssid):
    try:
        return any(network["ssid"] == ssid and network["secure"] for network in wifi_networks(device))
    except NmcliError:
        return False


def delete_profiles_added_since(uuids_before):
    try:
        for uuid in wifi_connection_uuids():
            if uuid not in uuids_before:
                nmcli("connection", "delete", "uuid", uuid)
    except NmcliError:
        pass


def wifi_connect(device, ssid, password):
    args = ["--wait", str(CONNECT_WAIT_SECONDS), "device", "wifi", "connect", ssid]
    if password:
        args += ["password", password]
    args += ["ifname", device]
    try:
        uuids_before = set(wifi_connection_uuids())
    except NmcliError:
        uuids_before = None
    try:
        nmcli(*args, timeout=CONNECT_WAIT_SECONDS + 10)
    except NmcliError as error:
        # A profile left behind by a failed attempt holds the rejected password, and the
        # booth would retry it at every boot. One that existed before is never touched.
        if uuids_before is not None:
            delete_profiles_added_since(uuids_before)
        code = classify_connect_error(str(error), bool(password) and secured_in_range(device, ssid))
        raise ConnectError(code, str(error)) from error


CONNECT_ERROR_STATUS = {"wrong_password": 401, "not_found": 404, "no_device": 503, "failed": 502}
CONNECT_ERROR_MESSAGES = {
    "wrong_password": "The password was rejected.",
    "not_found": "That network is not in range.",
    "no_device": "This booth has no Wi-Fi adapter.",
    "failed": "Could not connect to the network.",
}


def validate_connect_body(raw):
    try:
        body = json.loads(raw)
    except (ValueError, UnicodeDecodeError):
        return None, "The body must be JSON."
    if not isinstance(body, dict):
        return None, "The body must be a JSON object."
    ssid, password = body.get("ssid"), body.get("password")
    if not isinstance(ssid, str) or not ssid or len(ssid.encode()) > MAX_SSID_BYTES:
        return None, f"ssid must be a string of 1 to {MAX_SSID_BYTES} bytes."
    if password is not None and (not isinstance(password, str) or len(password) > MAX_PASSWORD_LENGTH):
        return None, f"password must be null or a string of up to {MAX_PASSWORD_LENGTH} characters."
    return (ssid, password or None), None


def origin_allowed(origin, kiosk_origin):
    return origin is None or origin == kiosk_origin or origin in OWN_ORIGINS


def render_offline_page(template, kiosk_origin):
    # json.dumps alone would let a "</script>" in KIOSK_URL close the script element.
    return template.replace("__KIOSK_URL__", json.dumps(kiosk_origin).replace("<", "\\u003c"))


class Handler(BaseHTTPRequestHandler):
    kiosk_origin = None
    server_version = "opencpr-wifi-helper"
    sys_version = ""

    def log_message(self, format, *args):
        sys.stderr.write(f"{self.address_string()} {format % args}\n")

    def do_OPTIONS(self):
        if not self.request_allowed():
            return
        self.send_response(204)
        self.send_cors_headers()
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Access-Control-Max-Age", "600")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        if not self.request_allowed():
            return
        if urlsplit(self.path).path == "/":
            self.send_offline_page()
            return
        try:
            if self.path == "/wifi/status":
                self.send_json(200, wifi_status())
            elif self.path == "/kiosk/check":
                self.send_json(200, {"reachable": kiosk_reachable(self.kiosk_origin)})
            elif self.path == "/wifi/networks":
                device = wifi_device()
                self.send_json(200, {"networks": wifi_networks(device) if device else []})
            else:
                self.send_error_json(404, "failed", "Not found.")
        except NmcliError as error:
            self.log_message("nmcli failed: %s", error)
            self.send_error_json(502, "failed", "NetworkManager did not answer.")

    def do_POST(self):
        if not self.request_allowed():
            return
        if self.path != "/wifi/connect":
            self.send_error_json(404, "failed", "Not found.")
            return
        if self.headers.get("Content-Type", "").split(";")[0].strip() != "application/json":
            self.send_error_json(415, "failed", "The body must be application/json.")
            return
        try:
            length = int(self.headers.get("Content-Length", ""))
        except ValueError:
            self.send_error_json(411, "failed", "Content-Length is required.")
            return
        if length < 0 or length > MAX_BODY_BYTES:
            self.send_error_json(413, "failed", "The body is too large.")
            return
        parsed, problem = validate_connect_body(self.rfile.read(length))
        if problem:
            self.send_error_json(400, "failed", problem)
            return
        ssid, password = parsed
        try:
            device = wifi_device()
            if not device:
                raise ConnectError("no_device", "no Wi-Fi device")
            wifi_connect(device, ssid, password)
        except ConnectError as error:
            self.log_message("connect failed (%s): %s", error.code, error)
            self.send_error_json(CONNECT_ERROR_STATUS[error.code], error.code, CONNECT_ERROR_MESSAGES[error.code])
            return
        except NmcliError as error:
            self.log_message("nmcli failed: %s", error)
            self.send_error_json(502, "failed", CONNECT_ERROR_MESSAGES["failed"])
            return
        self.send_json(200, {"ok": True})

    def request_allowed(self):
        if self.headers.get("Host") not in ALLOWED_HOSTS:
            self.send_error_json(403, "failed", "Unexpected Host.", cors=False)
            return False
        if not origin_allowed(self.headers.get("Origin"), self.kiosk_origin):
            self.send_error_json(403, "failed", "Origin not allowed.", cors=False)
            return False
        return True

    def send_offline_page(self):
        try:
            with open(OFFLINE_PAGE, encoding="utf-8") as file:
                body = render_offline_page(file.read(), self.kiosk_origin).encode()
        except OSError as error:
            self.log_message("offline page unreadable: %s", error)
            self.send_error_json(500, "failed", "The offline page is missing.")
            return
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def send_cors_headers(self):
        if self.kiosk_origin:
            self.send_header("Access-Control-Allow-Origin", self.kiosk_origin)
        self.send_header("Vary", "Origin")

    def send_json(self, status, payload, cors=True):
        body = json.dumps(payload).encode()
        self.send_response(status)
        if cors:
            self.send_cors_headers()
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def send_error_json(self, status, code, message, cors=True):
        self.send_json(status, {"error": code, "message": message}, cors=cors)


def main():
    Handler.kiosk_origin = os.environ.get("KIOSK_URL", "").strip().rstrip("/") or None
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    if Handler.kiosk_origin:
        sys.stderr.write(f"Listening on http://{HOST}:{PORT} for {Handler.kiosk_origin}\n")
    else:
        sys.stderr.write(f"Listening on http://{HOST}:{PORT}; KIOSK_URL is unset, so only the offline page can use it\n")
    server.serve_forever()


if __name__ == "__main__":
    main()
