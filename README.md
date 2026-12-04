# Smart Pharmacy Inventory and Stock Management System

## Project Description

A web-based pharmacy inventory system designed
to help pharmacy staff manage medicines, stock
quantities, expiry dates and stock movements.

## Current status

The application provides a medicine-management interface backed by a shared
MySQL database. The API supports listing, creating, editing, and deleting
medicine records. Earlier browser-only demo records can be imported from the
interface after startup.

## Technologies

- Node.js and Express.js
- HTML, CSS, and vanilla JavaScript
- MySQL 8.4 with the `mysql2` driver
- Docker Compose for the app and database
- Kubernetes manifests and a GitHub Actions image-publishing workflow

## Run with Docker Compose

From the project root, run:

```powershell
Copy-Item .env.example .env
docker compose up --build -d
```

For a shared machine, change the sample passwords in `.env` before starting.
Open `http://localhost:3000`. Check `http://localhost:3000/api/health` for the
application and database health. To see logs, run `docker compose logs -f app`.
Stop the services with `docker compose down`; the named MySQL volume keeps
inventory data between restarts. The app and database ports bind to the local
machine only. Authentication is not implemented yet, so do not expose this
development setup to an untrusted network.

Earlier browser-only demo records remain in that browser until you use the
“Import browser records” button. The browser copy is removed only after the
database import succeeds.

## Kubernetes deployment

The kubeadm deployment manifests are in `k8s/`; the app image is published to
GitHub Container Registry by `.github/workflows/publish-image.yml` after a push
to `main`. The cluster must have a default StorageClass and be able to pull
`ghcr.io/angelyse/smart-pharmacy:latest`.

The Kubernetes manifests expect credentials and TLS certificates to be created
as Kubernetes Secrets, and the database schema ConfigMap to be generated from
`database/init.sql`. Follow the command-by-command evidence and deployment
notes in `REPORT.md`. This workspace has no configured Kubernetes context, so
the manifests have not been applied to a live kubeadm cluster.

## Current features

- Add, edit, search, filter, and remove medicine records
- Track category, optional SKU, quantity, low-stock threshold, and expiry date
- View total medicines, total units, low-stock count, and medicines expiring
  within 30 days
- Flag low-stock, expiring, and expired medicines
- Import records saved by the earlier browser-only prototype

## Suggested next steps

- Add stock movement history and user authentication
- Deploy the manifests to the Ubuntu kubeadm cluster and capture real evidence
- Add automated API integration tests

## Run tests

```powershell
npm --prefix app test
```
