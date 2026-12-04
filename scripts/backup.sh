#!/bin/bash

# Smart Pharmacy Backup Script

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
BACKUP_DIR="$PROJECT_DIR/backups"

mkdir -p "$BACKUP_DIR"

# Generate backup filename using current date and time
DATE=$(date +"%Y%m%d_%H%M%S")
BACKUP_FILE="$BACKUP_DIR/smart-pharmacy-$DATE.tar.gz"

echo "Starting Smart Pharmacy backup..."


tar -czf "$BACKUP_FILE" \
    --exclude='node_modules' \
    --exclude='*/node_modules' \
    --exclude='.env*' \
    --exclude='*/.env*' \
    -C "$PROJECT_DIR" \
    app database scripts config docs docker k8s .github \
    README.md REPORT.md .gitignore .dockerignore docker-compose.yml

if [ $? -eq 0 ]; then
    echo "Backup completed successfully!"
    echo "Backup location: $BACKUP_FILE"
else
    echo "Backup failed!"
    exit 1
fi
