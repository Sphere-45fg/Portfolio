#!/usr/bin/env python3
"""
Automated Security & Reliability Test Suite for backend/server.py
and projects/dns_resolver.py.
"""

from __future__ import annotations

import http.client
import http.cookies
import json
import os
import sqlite3
import sys
import tempfile
import threading
import unittest
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
sys.path.insert(0, str(ROOT / "projects"))

import dns_resolver  # noqa: E402
import server as srv  # noqa: E402


class BackendSecurityAndApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls._tmp = tempfile.TemporaryDirectory()
        cls.db_path = Path(cls._tmp.name) / "test_portfolio.db"
        cls._orig_db = srv.DB_PATH
        srv.DB_PATH = cls.db_path
        srv.RATE_LIMITER = srv.SlidingWindowRateLimiter()

        # Configure real scrypt hash for test password
        cls.test_password = "Strong-Test-Password!2026"
        cls.test_hash = srv.hash_password_scrypt(cls.test_password)
        cls._orig_env_hash = os.environ.get("REIGN_ADMIN_PASSWORD_HASH")
        cls._orig_env_pw = os.environ.get("REIGN_ADMIN_PASSWORD")
        cls._orig_env_totp = os.environ.get("REIGN_TOTP_SECRET")
        os.environ["REIGN_ADMIN_PASSWORD_HASH"] = cls.test_hash
        os.environ.pop("REIGN_ADMIN_PASSWORD", None)
        os.environ.pop("REIGN_TOTP_SECRET", None)
        os.environ["QUIET_LOGS"] = "1"

        srv.init_db(cls.db_path)
        cls.httpd = ThreadingHTTPServer(("127.0.0.1", 0), srv.PortfolioHandler)
        cls.port = cls.httpd.server_address[1]
        cls.thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.httpd.shutdown()
        cls.httpd.server_close()
        srv.DB_PATH = cls._orig_db
        if cls._orig_env_hash is None:
            os.environ.pop("REIGN_ADMIN_PASSWORD_HASH", None)
        else:
            os.environ["REIGN_ADMIN_PASSWORD_HASH"] = cls._orig_env_hash
        if cls._orig_env_pw is not None:
            os.environ["REIGN_ADMIN_PASSWORD"] = cls._orig_env_pw
        if cls._orig_env_totp is not None:
            os.environ["REIGN_TOTP_SECRET"] = cls._orig_env_totp
        cls._tmp.cleanup()

    def setUp(self) -> None:
        srv.RATE_LIMITER = srv.SlidingWindowRateLimiter()
        with srv.db_connect(self.db_path) as conn:
            conn.execute("DELETE FROM auth_lockouts")

    def request(
        self,
        method: str,
        path: str,
        body: dict | str | bytes | None = None,
        headers: dict[str, str] | None = None,
    ) -> tuple[int, dict[str, str], bytes]:
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        req_headers = dict(headers or {})
        payload: bytes | None = None
        if isinstance(body, dict):
            payload = json.dumps(body).encode("utf-8")
            req_headers.setdefault("Content-Type", "application/json")
        elif isinstance(body, str):
            payload = body.encode("utf-8")
        elif isinstance(body, bytes):
            payload = body
        conn.request(method, path, body=payload, headers=req_headers)
        resp = conn.getresponse()
        raw = resp.read()
        hdrs = {k.lower(): v for k, v in resp.getheaders()}
        conn.close()
        return resp.status, hdrs, raw

    # 1. SQLite WAL, indexes, server-side v1 seed & removed /api/resume/seed
    def test_sqlite_wal_indexes_and_server_seed(self) -> None:
        with srv.db_connect(self.db_path) as conn:
            mode = conn.execute("PRAGMA journal_mode;").fetchone()[0]
            self.assertEqual(mode.lower(), "wal")
            indexes = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='index'").fetchall()}
            self.assertIn("idx_resume_versions_active_num", indexes)
            self.assertIn("idx_auth_otps_email_used", indexes)
            self.assertIn("idx_auth_sessions_expires", indexes)
            self.assertIn("idx_analytics_event_type", indexes)

        status, _, raw = self.request("GET", "/api/resume/current")
        self.assertEqual(status, 200)
        data = json.loads(raw)
        self.assertTrue(data["seeded"])
        self.assertGreaterEqual(data["version"]["versionNumber"], 1)
        with srv.db_connect(self.db_path) as conn:
            v1 = conn.execute("SELECT * FROM resume_versions WHERE version_number = 1").fetchone()
            self.assertIsNotNone(v1)
            self.assertNotIn("Phone number :", v1["html"])
            self.assertIn("ASIIMWE JORDAN REIGN", v1["html"])

        # Unauthenticated /api/resume/seed must be gone (410)
        seed_status, _, _ = self.request("POST", "/api/resume/seed", {"html": "<script>alert(1)</script>"})
        self.assertEqual(seed_status, 410)

    # 2. Scrypt verification + zero OTP leakage + HttpOnly cookie + CSRF + XSS sanitization
    def test_server_mfa_no_otp_leak_cookie_csrf_and_xss_sanitization(self) -> None:
        captured_otps: list[str] = []

        def fake_dispatch(email_to: str, otp_code: str, client_ip: str) -> tuple[bool, str]:
            captured_otps.append(otp_code)
            return True, "test-capture"

        with mock.patch.object(srv, "dispatch_otp_server_side", side_effect=fake_dispatch):
            st, _, raw = self.request(
                "POST",
                "/api/auth/request-otp",
                {"email": srv.AUTHORIZED_EMAIL, "password": self.test_password},
            )
            self.assertEqual(st, 200)
            resp_json = json.loads(raw)
            self.assertTrue(resp_json["ok"])
            # Critical P0-1 regression check: OTP code MUST NEVER appear in HTTP response
            self.assertNotIn("otpForEmailJs", resp_json)
            self.assertNotIn("otp", resp_json)
            self.assertEqual(len(captured_otps), 1)
            self.assertNotIn(captured_otps[0], raw.decode("utf-8"))

        # Verify OTP issues HttpOnly; SameSite=Strict cookie + csrfToken
        st, hdrs, raw = self.request("POST", "/api/auth/verify-otp", {"otp": captured_otps[0]})
        self.assertEqual(st, 200)
        set_cookie = hdrs.get("set-cookie", "")
        self.assertIn("HttpOnly", set_cookie)
        self.assertIn("SameSite=Strict", set_cookie)
        verify_json = json.loads(raw)
        csrf_token = verify_json["csrfToken"]
        self.assertTrue(csrf_token)

        jar = http.cookies.SimpleCookie()
        jar.load(set_cookie)
        cookie_hdr = f"{srv.SESSION_COOKIE_NAME}={jar[srv.SESSION_COOKIE_NAME].value}"

        # Missing CSRF header with cookie must be rejected
        st_no_csrf, _, _ = self.request(
            "POST",
            "/api/resume/versions",
            {"html": "<p>Test</p>"},
            {"Cookie": cookie_hdr},
        )
        self.assertEqual(st_no_csrf, 401)

        # Save resume containing malicious XSS vectors -> sanitized on save & read
        dirty_html = (
            '<h1>Jordan</h1><script>alert("xss")</script>'
            '<img src=x onerror=alert(1)>'
            '<p onclick="evil()">Clean text <a href="javascript:alert(1)">BadLink</a> '
            '<a href="https://github.com/sphere-45fg" target="_blank">GoodLink</a></p>'
        )
        st_save, _, raw_save = self.request(
            "POST",
            "/api/resume/versions",
            {"html": dirty_html, "label": "Sanitized Test"},
            {"Cookie": cookie_hdr, "X-CSRF-Token": csrf_token},
        )
        self.assertEqual(st_save, 201)
        saved_html = json.loads(raw_save)["version"]["html"]
        self.assertNotIn("<script", saved_html.lower())
        self.assertNotIn("onerror", saved_html.lower())
        self.assertNotIn("onclick", saved_html.lower())
        self.assertNotIn("javascript:", saved_html.lower())
        self.assertIn("https://github.com/sphere-45fg", saved_html)
        self.assertIn('rel="noopener noreferrer"', saved_html)

        # Malformed targetIndex returns 400, NOT 500
        st_bad_idx, _, _ = self.request(
            "POST",
            "/api/resume/rollback",
            {"targetIndex": "not-an-int"},
            {"Cookie": cookie_hdr, "X-CSRF-Token": csrf_token},
        )
        self.assertEqual(st_bad_idx, 400)

        # Logout revokes session
        st_out, _, _ = self.request(
            "POST",
            "/api/auth/logout",
            {},
            {"Cookie": cookie_hdr, "X-CSRF-Token": csrf_token},
        )
        self.assertEqual(st_out, 200)
        st_after, _, _ = self.request("GET", "/api/resume/versions", headers={"Cookie": cookie_hdr})
        self.assertEqual(st_after, 401)

    # 3. Brute-force account lockout
    def test_auth_lockout_after_five_failures(self) -> None:
        for _ in range(5):
            st, _, _ = self.request(
                "POST",
                "/api/auth/request-otp",
                {"email": srv.AUTHORIZED_EMAIL, "password": "wrong-password"},
            )
            self.assertEqual(st, 403)
        st_locked, _, _ = self.request(
            "POST",
            "/api/auth/request-otp",
            {"email": srv.AUTHORIZED_EMAIL, "password": self.test_password},
        )
        self.assertEqual(st_locked, 429)

    # 4. SSRF protection (private IPs, non-standard ports, userinfo, and live 302 redirect bypass)
    def test_ssrf_blocks_private_ports_userinfo_and_redirects(self) -> None:
        blocked_urls = [
            "http://127.0.0.1/api/inquiries",
            "http://localhost:8000/",
            "http://169.254.169.254/latest/meta-data/",
            "http://0.0.0.0/",
            "http://[::1]/",
            "https://user:pass@example.com/",
            "https://example.com:8443/test",
            "file:///etc/passwd",
        ]
        for u in blocked_urls:
            ok, _ = srv.is_safe_public_url(u)
            self.assertFalse(ok, f"Expected SSRF block for {u}")

        # Spin up a local server returning 302 -> http://169.254.169.254/latest/meta-data/ (port 80 cloud metadata SSRF!)
        class RedirectHandler(BaseHTTPRequestHandler):
            def do_GET(self) -> None:
                self.send_response(302)
                self.send_header("Location", "http://169.254.169.254/latest/meta-data/")
                self.end_headers()

            def log_message(self, fmt: str, *args) -> None:
                return

        redir_srv = ThreadingHTTPServer(("127.0.0.1", 0), RedirectHandler)
        redir_port = redir_srv.server_address[1]
        t = threading.Thread(target=redir_srv.serve_forever, daemon=True)
        t.start()
        try:
            # Allow hop 0 to hit our local redirector, then verify hop 1 is blocked by real validator
            real_validate = srv.validate_public_url
            call_count = {"n": 0}

            def allow_first_hop_only(raw_url: str):
                call_count["n"] += 1
                if call_count["n"] == 1:
                    parsed = urllib.parse.urlparse(raw_url)
                    return True, "", parsed, "127.0.0.1"
                return real_validate(raw_url)

            with mock.patch.object(srv, "validate_public_url", side_effect=allow_first_hop_only):
                with self.assertRaises(ValueError) as ctx:
                    srv.fetch_url_bytes(f"http://127.0.0.1:{redir_port}/redir")
                self.assertIn("blocked", str(ctx.exception).lower())
        finally:
            redir_srv.shutdown()
            redir_srv.server_close()

    # 5. Static path hardening, directory listing disabled, security headers & 413 payload limit
    def test_static_hardening_headers_and_413(self) -> None:
        for blocked in (
            "/backend/server.py",
            "/backend%5Cserver.py",
            "/.env",
            "/.env.example",
            "/backend/portfolio.db-wal",
            "/CODE_REVIEW_AND_IMPROVEMENT_AUDIT.md",
            "/start-portfolio.ps1",
            "/assets/",
        ):
            st, hdrs, _ = self.request("GET", blocked)
            self.assertEqual(st, 403, f"Expected 403 for {blocked}, got {st}")
            self.assertIn("content-security-policy", hdrs)
            self.assertEqual(hdrs.get("x-frame-options"), "DENY")
            self.assertEqual(hdrs.get("x-content-type-options"), "nosniff")
            self.assertIn("permissions-policy", hdrs)

        # Oversized /api/chat (>16 KB) returns 413 Payload Too Large
        big_payload = json.dumps({"messages": [{"role": "user", "content": "a" * 20_000}]}).encode("utf-8")
        st_big, _, _ = self.request("POST", "/api/chat", big_payload, {"Content-Type": "application/json"})
        self.assertEqual(st_big, 413)

        # Invalid temperature ("hot" / NaN) returns 400 (never 500)
        st_temp, _, _ = self.request(
            "POST",
            "/api/chat",
            {"messages": [{"role": "user", "content": "hello"}], "temperature": "hot"},
        )
        self.assertEqual(st_temp, 400)

    # 6. Inquiries validation & honeypot
    def test_inquiries_validation_and_honeypot(self) -> None:
        st_bad_email, _, _ = self.request(
            "POST",
            "/api/inquiries",
            {"name": "Alex", "email": "not-an-email", "message": "Hello"},
        )
        self.assertEqual(st_bad_email, 400)

        # Honeypot silently accepts without storing
        st_bot, _, _ = self.request(
            "POST",
            "/api/inquiries",
            {"name": "Bot", "email": "bot@spam.example", "message": "Buy now", "website": "http://spam.tld"},
        )
        self.assertEqual(st_bot, 201)
        with srv.db_connect(self.db_path) as conn:
            cnt = conn.execute("SELECT COUNT(*) FROM inquiries WHERE email = 'bot@spam.example'").fetchone()[0]
            self.assertEqual(cnt, 0)

    # 7. Fixed projects/dns_resolver.py validation & deduplication
    def test_dns_resolver_dedup_and_validation(self) -> None:
        with self.assertRaises(ValueError):
            dns_resolver.validate_hostname("bad host!")
        with self.assertRaises(ValueError):
            dns_resolver.validate_hostname("")

        fake_infos = [
            (2, 1, 6, "", ("104.16.132.229", 0)),
            (2, 1, 6, "", ("104.16.132.229", 0)),
            (2, 1, 6, "", ("104.16.133.229", 0)),
        ]
        with mock.patch("socket.getaddrinfo", return_value=fake_infos):
            ips = dns_resolver.resolve_ipv4("cloudflare.com.")
            self.assertEqual(ips, ["104.16.132.229", "104.16.133.229"])

    # 8. RFC 6238 Authenticator App TOTP MFA + Replay Protection
    def test_totp_mfa_and_replay_protection(self) -> None:
        import base64
        import hashlib
        import hmac
        import struct
        import time

        secret = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP"
        orig_totp = os.environ.get("REIGN_TOTP_SECRET")
        os.environ["REIGN_TOTP_SECRET"] = secret
        try:
            st_h, _, raw_h = self.request("GET", "/api/health")
            self.assertEqual(st_h, 200)
            self.assertEqual(json.loads(raw_h)["mfaType"], "totp")

            st_req, _, raw_req = self.request(
                "POST",
                "/api/auth/request-otp",
                {"email": srv.AUTHORIZED_EMAIL, "password": self.test_password},
            )
            self.assertEqual(st_req, 200)
            self.assertEqual(json.loads(raw_req)["delivery"], "totp")

            # Compute valid 6-digit TOTP code for current 30s counter
            key = base64.b32decode(secret, casefold=True)
            counter = int(time.time() // 30)
            digest = hmac.new(key, struct.pack(">Q", counter), hashlib.sha1).digest()
            offset = digest[-1] & 0x0F
            code = f"{(struct.unpack('>I', digest[offset : offset + 4])[0] & 0x7FFFFFFF) % 1_000_000:06d}"

            st_ok, hdrs, raw_ok = self.request(
                "POST",
                "/api/auth/verify-otp",
                {"email": srv.AUTHORIZED_EMAIL, "password": self.test_password, "otp": code},
            )
            self.assertEqual(st_ok, 200)
            self.assertIn("HttpOnly", hdrs.get("set-cookie", ""))
            self.assertTrue(json.loads(raw_ok)["csrfToken"])

            # Replaying the exact same TOTP code in the same 30s step must fail
            st_replay, _, _ = self.request(
                "POST",
                "/api/auth/verify-otp",
                {"email": srv.AUTHORIZED_EMAIL, "password": self.test_password, "otp": code},
            )
            self.assertEqual(st_replay, 403)
        finally:
            if orig_totp is None:
                os.environ.pop("REIGN_TOTP_SECRET", None)
            else:
                os.environ["REIGN_TOTP_SECRET"] = orig_totp


if __name__ == "__main__":
    unittest.main()
