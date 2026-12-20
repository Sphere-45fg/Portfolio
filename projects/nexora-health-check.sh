#!/usr/bin/env bash
# ============================================================================
# nexora-health-check.sh — Nexora Linux System Health Checker
# Author: Asiimwe Jordan Reign
# ============================================================================
# Fixes:
#   - Accurate CPU utilization via /proc/stat 0.5s delta sampling
#   - Accurate Memory & Swap percentage directly from `free -m`
#   - Filters out `ps` and this script's own PID from Top Processes so ps never
#     reports transient self-measurement spikes (e.g., 300%)
# ============================================================================

set -euo pipefail

CPU_WARN=80
MEM_WARN=80
DISK_WARN=85
SWAP_WARN=50

# Upfront dependency validation
for dep in awk df free ps uname hostname uptime; do
  if ! command -v "$dep" >/dev/null 2>&1; then
    echo "ERROR: Missing required Linux utility: $dep" >&2
    exit 1
  fi
done

status_badge() {
  local value="$1"
  local warn="$2"
  if (( value >= warn )); then
    printf "[WARN]"
  else
    printf "[OK]"
  fi
}

# Accurate CPU usage via /proc/stat delta (fallback to 0 if unavailable)
read_cpu_usage() {
  if [[ ! -r /proc/stat ]]; then
    echo "0"
    return
  fi
  local cpu1 a1 b1 c1 idle1 iowait1 f1 g1 h1
  local cpu2 a2 b2 c2 idle2 iowait2 f2 g2 h2
  read -r cpu1 a1 b1 c1 idle1 iowait1 f1 g1 h1 _ < /proc/stat
  sleep 0.5
  read -r cpu2 a2 b2 c2 idle2 iowait2 f2 g2 h2 _ < /proc/stat

  local idle_delta=$(( (idle2 + iowait2) - (idle1 + iowait1) ))
  local total1=$(( a1 + b1 + c1 + idle1 + iowait1 + f1 + g1 + h1 ))
  local total2=$(( a2 + b2 + c2 + idle2 + iowait2 + f2 + g2 + h2 ))
  local total_delta=$(( total2 - total1 ))

  if (( total_delta <= 0 )); then
    echo "0"
  else
    echo $(( (100 * (total_delta - idle_delta)) / total_delta ))
  fi
}

# Accurate RAM & Swap metrics from free -m (consistent with free -h display)
read -r MEM_TOTAL_MB MEM_USED_MB <<< "$(free -m | awk '/^Mem:/ {print $2, $3}')"
MEM_PCT=$(( MEM_TOTAL_MB > 0 ? (MEM_USED_MB * 100) / MEM_TOTAL_MB : 0 ))
MEM_HUMAN="$(free -h | awk '/^Mem:/ {print $3 " / " $2}')"

read -r SWAP_TOTAL_MB SWAP_USED_MB <<< "$(free -m | awk '/^Swap:/ {print $2, $3}')"
SWAP_PCT=$(( SWAP_TOTAL_MB > 0 ? (SWAP_USED_MB * 100) / SWAP_TOTAL_MB : 0 ))

DISK_PCT="$(df -P / | awk 'NR==2 {gsub(/%/, "", $5); print $5}')"
DISK_HUMAN="$(df -h / | awk 'NR==2 {print $4 " available / " $2}')"

CPU_PCT="$(read_cpu_usage)"
LOAD_AVG="$(awk '{print $1, $2, $3}' /proc/loadavg 2>/dev/null || echo 'N/A')"
CPU_COUNT="$(nproc 2>/dev/null || echo '1')"
OS_PRETTY="$(awk -F= '/^PRETTY_NAME=/ {gsub(/"/, "", $2); print $2}' /etc/os-release 2>/dev/null || uname -s)"
LOCAL_IP="$(hostname -I 2>/dev/null | awk '{print $1}' || echo 'N/A')"

if ping -c 1 -W 2 1.1.1.1 >/dev/null 2>&1; then
  NET_STATUS="ONLINE"
else
  NET_STATUS="OFFLINE"
fi

# Exclude `ps` itself and this shell PID to avoid transient self-measurement noise
TOP_CPU="$(ps -eo pid=,comm=,%cpu= --sort=-%cpu | awk -v self="$$" '$1 != self && $2 != "ps" && $2 != "awk" {printf "%s (PID %s, %s%%)", $2, $1, $3; exit}')"
TOP_MEM="$(ps -eo pid=,comm=,%mem= --sort=-%mem | awk -v self="$$" '$1 != self && $2 != "ps" && $2 != "awk" {printf "%s (PID %s, %s%%)", $2, $1, $3; exit}')"

OVERALL="HEALTHY"
if (( CPU_PCT >= CPU_WARN || MEM_PCT >= MEM_WARN || DISK_PCT >= DISK_WARN || SWAP_PCT >= SWAP_WARN )) || [[ "$NET_STATUS" != "ONLINE" ]]; then
  OVERALL="ATTENTION REQUIRED"
fi

cat <<EOF
                NEXORA SYSTEM HEALTH CHECKER
==================================================================

SYSTEM INFORMATION
------------------------------------------------------------------
Hostname               : $(hostname)
Operating System       : ${OS_PRETTY}
Kernel                 : $(uname -r)
Architecture           : $(uname -m)
Shell                  : ${SHELL:-/bin/bash}
Uptime                 : $(uptime -p 2>/dev/null || uptime)
CPU Count              : ${CPU_COUNT}
Load Average           : ${LOAD_AVG}

RESOURCE HEALTH
------------------------------------------------------------------
CPU Usage              : ${CPU_PCT}%      $(status_badge "$CPU_PCT" "$CPU_WARN")
Memory Usage           : ${MEM_PCT}%      $(status_badge "$MEM_PCT" "$MEM_WARN")
Disk Usage (/)         : ${DISK_PCT}%       $(status_badge "$DISK_PCT" "$DISK_WARN")
Swap Usage             : ${SWAP_PCT}%       $(status_badge "$SWAP_PCT" "$SWAP_WARN")
Memory                 : ${MEM_HUMAN}
Disk                   : ${DISK_HUMAN}

NETWORK
------------------------------------------------------------------
Local IP               : ${LOCAL_IP}
Internet Connectivity  : ${NET_STATUS}

TOP PROCESSES
------------------------------------------------------------------
Highest CPU Usage      : ${TOP_CPU:-N/A}
Highest Memory Usage   : ${TOP_MEM:-N/A}

==================================================================
SYSTEM STATUS: ${OVERALL}
==================================================================
EOF
