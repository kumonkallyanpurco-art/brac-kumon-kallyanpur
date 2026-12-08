"""Obtain a Google Drive read-only OAuth refresh token on the user's own PC.

Create a Google Cloud OAuth client of type Desktop app, enable the Google Drive API,
then run this script with GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET set in the shell.
The refresh token is printed once; copy it directly into GitHub Actions Secrets.
"""
from __future__ import annotations

import os
import secrets
import threading
import urllib.parse
import webbrowser
from http.server import BaseHTTPRequestHandler, HTTPServer

import requests

REDIRECT_URI = "http://localhost:8765"
SCOPE = "https://www.googleapis.com/auth/drive.readonly"
RESULT = {"code": None, "state": None, "error": None}
STATE = secrets.token_urlsafe(24)


class CallbackHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        query = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        RESULT["code"] = (query.get("code") or [None])[0]
        RESULT["state"] = (query.get("state") or [None])[0]
        RESULT["error"] = (query.get("error") or [None])[0]
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(b"<h2>Google Drive authorization received.</h2><p>You can close this tab and return to the terminal.</p>")

    def log_message(self, *_):
        return


def main():
    client_id = os.environ.get("GOOGLE_CLIENT_ID", "").strip()
    client_secret = os.environ.get("GOOGLE_CLIENT_SECRET", "").strip()
    if not client_id or not client_secret:
        raise SystemExit("Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET before running this script.")

    server = HTTPServer(("127.0.0.1", 8765), CallbackHandler)
    thread = threading.Thread(target=server.handle_request, daemon=True)
    thread.start()

    params = {
        "client_id": client_id,
        "redirect_uri": REDIRECT_URI,
        "response_type": "code",
        "scope": SCOPE,
        "access_type": "offline",
        "prompt": "consent",
        "include_granted_scopes": "true",
        "state": STATE,
    }
    auth_url = "https://accounts.google.com/o/oauth2/v2/auth?" + urllib.parse.urlencode(params)
    print("Opening Google authorization. Sign in to the Google account that owns the Excel files.")
    webbrowser.open(auth_url)
    thread.join(timeout=300)
    server.server_close()

    if RESULT["error"]:
        raise SystemExit("Google authorization failed: " + str(RESULT["error"]))
    if RESULT["state"] != STATE or not RESULT["code"]:
        raise SystemExit("Authorization timed out or state verification failed.")

    response = requests.post(
        "https://oauth2.googleapis.com/token",
        data={
            "code": RESULT["code"],
            "client_id": client_id,
            "client_secret": client_secret,
            "redirect_uri": REDIRECT_URI,
            "grant_type": "authorization_code",
        },
        timeout=30,
    )
    response.raise_for_status()
    refresh_token = response.json().get("refresh_token")
    if not refresh_token:
        raise SystemExit("Google did not return a refresh token. Revoke the app grant and authorize again with prompt=consent.")
    print("\nGOOGLE_REFRESH_TOKEN (copy directly to GitHub Actions Secrets):\n")
    print(refresh_token)
    print("\nDo not paste this token into ChatGPT or commit it to GitHub.")


if __name__ == "__main__":
    main()
