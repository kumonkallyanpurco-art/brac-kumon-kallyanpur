from __future__ import annotations

import getpass
import secrets
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlencode, urlparse, parse_qs

import requests

REDIRECT_URI = "http://localhost:8765/callback"


class CallbackHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        parsed = urlparse(self.path)
        params = parse_qs(parsed.query)
        expected_state = self.server.expected_state
        received_state = params.get("state", [""])[0]

        if parsed.path != "/callback" or received_state != expected_state:
            self.server.oauth_error = "The Dropbox callback state did not match."
            self._respond("Authorization could not be verified. You can close this tab.")
            return

        if "error" in params:
            self.server.oauth_error = params.get("error_description", params["error"])[0]
            self._respond("Dropbox authorization was not completed. You can close this tab.")
            return

        self.server.authorization_code = params.get("code", [""])[0]
        self._respond("Dropbox authorization received. Return to the terminal window.")

    def _respond(self, message: str):
        body = (
            "<!doctype html><html><head><meta charset='utf-8'><title>Dropbox authorization</title>"
            "</head><body style='font:16px system-ui;padding:40px'>"
            f"<h2>{message}</h2></body></html>"
        ).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format, *args):
        # Do not log callback query strings or authorization codes.
        return


def main():
    print("Dropbox read-only refresh-token setup")
    print("This helper runs a temporary listener on your own PC (localhost only).")
    app_key = input("Dropbox App key: ").strip()
    app_secret = getpass.getpass("Dropbox App secret (hidden): ").strip()
    if not app_key or not app_secret:
        raise SystemExit("App key and app secret are required.")

    state = secrets.token_urlsafe(32)
    server = HTTPServer(("127.0.0.1", 8765), CallbackHandler)
    server.expected_state = state
    server.authorization_code = None
    server.oauth_error = None
    server.timeout = 240

    params = {
        "client_id": app_key,
        "response_type": "code",
        "token_access_type": "offline",
        "redirect_uri": REDIRECT_URI,
        "state": state,
    }
    auth_url = "https://www.dropbox.com/oauth2/authorize?" + urlencode(params)
    print("\nOpening Dropbox authorization in your browser...")
    print("If the browser does not open, copy this URL into your browser:")
    print(auth_url)
    webbrowser.open(auth_url, new=2)

    try:
        server.handle_request()
    finally:
        server.server_close()

    if server.oauth_error:
        raise SystemExit("Dropbox authorization failed: " + server.oauth_error)
    if not server.authorization_code:
        raise SystemExit("No authorization callback was received within four minutes.")

    response = requests.post(
        "https://api.dropbox.com/oauth2/token",
        auth=(app_key, app_secret),
        data={
            "code": server.authorization_code,
            "grant_type": "authorization_code",
            "redirect_uri": REDIRECT_URI,
        },
        timeout=30,
    )
    response.raise_for_status()
    payload = response.json()
    refresh_token = payload.get("refresh_token")
    if not refresh_token:
        raise SystemExit("Dropbox did not return a refresh token. Check offline access settings.")

    print("\nSUCCESS. Copy this refresh token directly into GitHub Actions Secret:")
    print("DROPBOX_REFRESH_TOKEN")
    print(refresh_token)
    print("\nDo not send this token in chat, email, or commit it to GitHub files.")


if __name__ == "__main__":
    main()
