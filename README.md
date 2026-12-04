# Smart Pharmacy Inventory and Stock Management System

## Project Description

A web-based pharmacy inventory system designed
to help pharmacy staff manage medicines, stock
quantities, expiry dates and stock movements.

## Current status

The application provides a medicine-management interface backed by a dedicated
MySQL database in the project's Docker Compose stack. The API supports listing,
creating, editing, and deleting medicine records. Earlier browser-only demo
records can be imported from the interface after startup.

## Technologies

- Node.js and Express.js
- HTML, CSS, and vanilla JavaScript
- MySQL 8.4 with the `mysql2` driver
- Docker Compose for the app, dedicated database, and phpMyAdmin
- Kubernetes manifests and a GitHub Actions image-publishing workflow

## Run with Docker Compose and phpMyAdmin

From the project root, run:

```powershell
Copy-Item .env.example .env
```

This local demo intentionally uses empty MySQL passwords. Start only the MySQL
server and phpMyAdmin first:

```powershell
docker compose up -d db mysql-cert-export phpmyadmin
```

Open `http://localhost:8080` and sign in as `root` with a blank password. On a
new volume, create a database named
`smart_pharmacy` with collation `utf8mb4_0900_ai_ci`, then import
`database/init.sql` using phpMyAdmin's **Import** tab. If that database already
exists, keep the existing volume and import the schema into it; do not remove
the volume just to repeat database creation. The schema uses
`CREATE ... IF NOT EXISTS`.

Create or update the passwordless application account from phpMyAdmin's SQL
tab:

```sql
CREATE USER IF NOT EXISTS 'pharmacy_app'@'%' IDENTIFIED BY '';
ALTER USER 'pharmacy_app'@'%' IDENTIFIED BY '';
GRANT SELECT, INSERT, UPDATE, DELETE ON smart_pharmacy.* TO 'pharmacy_app'@'%';
```

After the database and application account exist, start the app:

```powershell
docker compose --profile application up --build -d app
```

Run this from the repository root. Do not start `app/server.js` with `npm start`
for this Docker setup: that runs Node outside Compose, so it does not receive
the database environment or have access to the private `db` service.

Open `http://localhost:3000`. Check `http://localhost:3000/api/health` for the
application and database health. To see logs, run `docker compose logs -f app`.
The app and phpMyAdmin bind to the local machine only; MySQL is not published
to a host port. Stop services with `docker compose down`; the named MySQL
volume preserves the database. Do not run `docker compose down -v` unless you
intend to delete that volume and all stored inventory data. Authentication for
the application is not implemented, and both MySQL accounts have blank
passwords in this demo. The database is private to the Compose network and web
ports bind to localhost; do not use this setup on a shared host or production
deployment.

The database connection from phpMyAdmin uses TLS encryption on the private
Compose network. phpMyAdmin skips certificate verification because the stock
MySQL image generates a certificate whose name does not match the Compose
service name; the application still pins and validates the server certificate.
Keep phpMyAdmin bound to localhost and do not expose this stack to an untrusted
network.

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
`database/init.sql`. This workspace has no configured Kubernetes context, so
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
