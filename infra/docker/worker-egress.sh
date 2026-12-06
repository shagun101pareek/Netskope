#!/bin/sh
# Optional network-level SSRF guard for the browser worker.
#
# Application URL policy remains the primary control. When EGRESS_GUARD=1 this
# script allows Postgres/Redis by resolved address, then rejects RFC1918,
# loopback, link-local, CGNAT, and cloud-metadata ranges on outbound traffic.
#
# Requires NET_ADMIN (Compose already adds it on the worker service).
#
#   EGRESS_GUARD=1 docker compose -f docker-compose.prod.yml up worker

set -eu

if [ "${EGRESS_GUARD:-0}" != "1" ]; then
  exec "$@"
fi

if ! command -v iptables >/dev/null 2>&1; then
  echo "EGRESS_GUARD=1 but iptables is not installed; continuing without firewall rules" >&2
  exec "$@"
fi

allow_host() {
  host="$1"
  if command -v getent >/dev/null 2>&1; then
    getent ahosts "$host" 2>/dev/null | awk '/STREAM/ { print $1; exit }'
  else
    # Busybox / minimal images.
    nslookup "$host" 2>/dev/null | awk '/^Address: / { print $2; exit }'
  fi
}

echo "Applying worker egress guard"

iptables -C OUTPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT 2>/dev/null \
  || iptables -A OUTPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
iptables -C OUTPUT -o lo -j ACCEPT 2>/dev/null || iptables -A OUTPUT -o lo -j ACCEPT
iptables -C OUTPUT -p udp --dport 53 -j ACCEPT 2>/dev/null || iptables -A OUTPUT -p udp --dport 53 -j ACCEPT
iptables -C OUTPUT -p tcp --dport 53 -j ACCEPT 2>/dev/null || iptables -A OUTPUT -p tcp --dport 53 -j ACCEPT

for host in postgres redis; do
  ip="$(allow_host "$host" || true)"
  if [ -n "${ip:-}" ]; then
    iptables -C OUTPUT -d "$ip" -j ACCEPT 2>/dev/null || iptables -A OUTPUT -d "$ip" -j ACCEPT
    echo "Allowed internal host $host -> $ip"
  else
    echo "Warning: could not resolve $host for egress allowlist" >&2
  fi
done

reject_cidr() {
  cidr="$1"
  iptables -C OUTPUT -d "$cidr" -j REJECT 2>/dev/null || iptables -A OUTPUT -d "$cidr" -j REJECT
}

reject_cidr "0.0.0.0/8"
reject_cidr "10.0.0.0/8"
reject_cidr "100.64.0.0/10"
reject_cidr "127.0.0.0/8"
reject_cidr "169.254.0.0/16"
reject_cidr "172.16.0.0/12"
reject_cidr "192.0.0.0/24"
reject_cidr "192.0.2.0/24"
reject_cidr "192.168.0.0/16"
reject_cidr "198.18.0.0/15"
reject_cidr "198.51.100.0/24"
reject_cidr "203.0.113.0/24"
reject_cidr "224.0.0.0/4"
reject_cidr "240.0.0.0/4"

exec "$@"
