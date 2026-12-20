#!/usr/bin/env python3
"""
dns_resolver.py — Multi-Address Forward DNS Resolver CLI
Author: Asiimwe Jordan Reign

Performs forward hostname-to-IPv4 resolution using socket.getaddrinfo() with:
  - RFC-aware hostname input validation
  - Multi-address retrieval and deterministic duplicate IP filtering
  - Graceful exception handling for NXDOMAIN, DNS timeouts, and invalid input
"""

from __future__ import annotations

import re
import socket
import sys

HOSTNAME_RE = re.compile(
    r"^(?=.{1,253}$)(?!-)[A-Za-z0-9-]{1,63}(?<!-)(\.(?!-)[A-Za-z0-9-]{1,63}(?<!-))*$"
)


def validate_hostname(raw_hostname: str) -> str:
    """Normalize and validate a hostname string before querying DNS."""
    cleaned = raw_hostname.strip().rstrip(".")
    if not cleaned:
        raise ValueError("Hostname cannot be empty.")
    if not HOSTNAME_RE.match(cleaned):
        raise ValueError(f"Invalid hostname syntax: {raw_hostname!r}")
    return cleaned


def resolve_ipv4(hostname: str) -> list[str]:
    """Resolve a hostname to a deduplicated list of IPv4 addresses."""
    cleaned = validate_hostname(hostname)
    try:
        addr_infos = socket.getaddrinfo(
            cleaned,
            None,
            family=socket.AF_INET,
            type=socket.SOCK_STREAM,
        )
    except socket.gaierror as exc:
        raise RuntimeError(f"DNS lookup failed (NXDOMAIN / name not resolved): {exc}") from exc
    except OSError as exc:
        raise RuntimeError(f"Network error during DNS lookup: {exc}") from exc

    # Preserve resolver ordering while removing duplicate IPv4 entries
    unique_ips = list(dict.fromkeys(info[4][0] for info in addr_infos if info[4]))
    if not unique_ips:
        raise RuntimeError("No IPv4 A records returned for hostname.")
    return unique_ips


def run_lookup(domain: str) -> int:
    try:
        ips = resolve_ipv4(domain)
        plural = "record" if len(ips) == 1 else "records"
        print(f"[OK]  {domain.strip().rstrip('.')} -> {', '.join(ips)} ({len(ips)} unique IPv4 {plural})")
        return 0
    except (ValueError, RuntimeError) as err:
        print(f"[ERR] {domain.strip() or '(empty)'} -> {err}")
        return 1


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    print("DNS Resolver (IPv4 Multi-Address · socket.getaddrinfo)")
    if args:
        exit_code = 0
        for host in args:
            if run_lookup(host) != 0:
                exit_code = 1
        return exit_code

    try:
        domain = input("Enter a domain name (e.g., cloudflare.com): ").strip()
    except (EOFError, KeyboardInterrupt):
        print("\nCancelled.")
        return 130
    return run_lookup(domain)


if __name__ == "__main__":
    raise SystemExit(main())
