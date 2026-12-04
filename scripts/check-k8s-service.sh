#!/usr/bin/env bash
set -euo pipefail

: "${NODE_IP:?Set NODE_IP to the Kubernetes node address}"

if ! command -v nc >/dev/null 2>&1; then
    echo "Install netcat-openbsd to verify the NodePort." >&2
    exit 1
fi

echo "Checking NodePort 30080 on ${NODE_IP}..."
nc -zvw3 "$NODE_IP" 30080
echo "Checking the application and database health endpoint..."
response="$(curl --fail --show-error --silent "http://${NODE_IP}:30080/api/health")"
printf '%s\n' "$response"
if ! printf '%s' "$response" | grep -q '"database":"connected"'; then
    echo "The application did not report a connected database." >&2
    exit 1
fi

echo "Checking cluster workloads..."
kubectl -n smart-pharmacy get deployments,pods,services,pvc
