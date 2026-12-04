#!/bin/bash

echo "===== SMART PHARMACY SERVER HEALTH CHECK ====="

echo "Date and time:"
date

echo "Current user:"
whoami

echo "Disk usage:"
df -h /

echo "Memory usage:"
free -h

echo "Hostname:"
hostname

echo "===== HEALTH CHECK COMPLETED ====="
