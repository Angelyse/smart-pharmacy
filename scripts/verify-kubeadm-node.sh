#!/usr/bin/env bash
set -euo pipefail

echo "===== KUBEADM NODE / LINUX EVIDENCE ====="
printf 'Date: '
date --iso-8601=seconds
printf 'Hostname: '
hostnamectl --static
printf 'User and groups: '
id

echo "Network addresses:"
ip -brief address
echo "Routes:"
ip route

echo "Required service state:"
for service in containerd kubelet; do
    if systemctl is-active --quiet "$service"; then
        printf '%s: active\n' "$service"
    else
        printf '%s: inactive\n' "$service"
    fi
done

echo "Firewall status:"
if command -v ufw >/dev/null 2>&1; then
    sudo ufw status verbose
else
    echo "UFW is not installed; verify the host firewall using its configured tool."
fi

echo "Listening TCP/UDP ports:"
sudo ss -lntup

echo "Kubernetes nodes:"
kubectl get nodes -o wide
echo "===== END EVIDENCE ====="
