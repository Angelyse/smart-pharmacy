# Smart Pharmacy Inventory and Stock Management System

## Project Description

A web-based pharmacy inventory system designed
to help pharmacy staff manage medicines, stock
quantities, expiry dates and stock movements.

## Current status

The application provides a medicine-management interface backed by a dedicated
MySQL database in the project's Docker Compose stack. Users sign in as an
administrator or pharmacist. Both roles can view and update inventory;
administrators can also delete medicine records and manage user accounts.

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
the volume just to repeat database creation. For an existing database, import
`database/migrations/002_auth.sql` to add the authentication tables. These
schema scripts use `CREATE ... IF NOT EXISTS`.

Create or update the passwordless application account from phpMyAdmin's SQL
tab:

```sql
CREATE USER IF NOT EXISTS 'pharmacy_app'@'%' IDENTIFIED BY '';
ALTER USER 'pharmacy_app'@'%' IDENTIFIED BY '';
GRANT SELECT, INSERT, UPDATE, DELETE ON smart_pharmacy.* TO 'pharmacy_app'@'%';
```

Before starting the app for the first time, set these values in the local
`.env` file. Use a unique password with at least 12 characters; `.env` is
ignored by Git.

```dotenv
BOOTSTRAP_ADMIN_EMAIL=your-admin-email@example.com
BOOTSTRAP_ADMIN_PASSWORD=choose-a-long-unique-password
```

The app creates this administrator only when no admin account exists. After
the first successful startup, remove the bootstrap password from `.env`.
Administrators can create pharmacist or additional administrator accounts in
the **User accounts** section. Pharmacists can view, add, and edit medicines,
but only administrators can delete medicines or manage accounts.

For a localhost-only demo, `ALLOW_WEAK_BOOTSTRAP_PASSWORD=true` allows an
initial bootstrap password as short as 5 characters. This applies only to
first-admin creation; passwords for accounts created in the app still require
12 characters. Do not enable this on shared hosts or production deployments.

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
intend to delete that volume and all stored inventory data. Application login
is implemented, but both MySQL accounts have blank passwords in this demo.
The database is private to the Compose network and web
ports bind to localhost; do not use this setup on a shared host or production
deployment. User passwords are stored as scrypt hashes; sign-in uses an
HttpOnly, SameSite session cookie. Set `SESSION_COOKIE_SECURE=true` when
serving the app over HTTPS.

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

The split manifests in `kubernetes/` are the active set for Minikube or kubeadm.
The earlier consolidated manifests in `k8s/` are retained for reference; do not
apply both sets to the same cluster. The app image is published to GitHub
Container Registry by `.github/workflows/publish-image.yml` after a push to
`main`. The app Deployment defaults to a local `smart-pharmacy:local` image so
Minikube does not depend on anonymous access to GHCR. Build it from the
repository root before applying the app Deployment:

```sh
minikube image build -t smart-pharmacy:local -f docker/Dockerfile .
```

For a remote kubeadm cluster, change the app image to
`ghcr.io/angelyse/smart-pharmacy:latest` and configure an `imagePullSecret` if
the GHCR package is private. All clusters need a default StorageClass.

The application has two replicas; MySQL runs as a single-replica StatefulSet
with a 5 GiB `ReadWriteOnce` claim and an internal-only Service. MySQL requires
TLS. The app Secret mounts both the CA certificate and the exact server
certificate because the Node.js client validates the CA and pins the server
certificate. The local Compose demo's blank database passwords are not used in
Kubernetes; create non-empty credentials in Kubernetes Secrets instead.

Create the namespace and secrets first. Keep the source files in `.secrets/`
and `kubernetes/certs/` out of Git; `kubernetes/secret.yaml` documents the
required Secret names and keys but intentionally contains no secret values.
Provide a CA certificate plus a MySQL server certificate whose DNS SAN includes
`mysql`, and its private key. The server certificate must be signed by the
provided CA. The credential files should contain only the raw value (no
trailing newline). The following examples assume those files have been
created securely:

On a trusted Linux shell, create the ignored directories and a CA-signed
certificate for the MySQL Service:

```sh
mkdir -p .secrets kubernetes/certs
chmod 700 .secrets kubernetes/certs
openssl genrsa -out kubernetes/certs/ca.key 4096
openssl req -x509 -new -key kubernetes/certs/ca.key -sha256 -days 3650 -subj "/CN=smart-pharmacy-ca" -out kubernetes/certs/ca.crt
openssl genrsa -out kubernetes/certs/server.key 2048
openssl req -new -key kubernetes/certs/server.key -subj "/CN=mysql" -out kubernetes/certs/server.csr
printf "subjectAltName=DNS:mysql,DNS:mysql.smart-pharmacy.svc,DNS:mysql.smart-pharmacy.svc.cluster.local\nextendedKeyUsage=serverAuth\n" > kubernetes/certs/server.ext
openssl x509 -req -in kubernetes/certs/server.csr -CA kubernetes/certs/ca.crt -CAkey kubernetes/certs/ca.key -CAcreateserial -out kubernetes/certs/server.crt -days 825 -sha256 -extfile kubernetes/certs/server.ext
chmod 600 kubernetes/certs/*.key
```

Create `.secrets/db-username`, `.secrets/db-password`, and
`.secrets/db-root-password` with non-empty database credentials. For initial
administrator provisioning, also create `.secrets/bootstrap-admin-email` and
`.secrets/bootstrap-admin-password`; omit the `smart-pharmacy-auth` creation
command after the first administrator has been set up.

```sh
kubectl apply -f kubernetes/namespace.yaml
kubectl create secret generic smart-pharmacy-db -n smart-pharmacy --from-file=username=.secrets/db-username --from-file=password=.secrets/db-password --from-file=root-password=.secrets/db-root-password --dry-run=client -o yaml | kubectl apply -f -
kubectl create secret generic mysql-server-tls -n smart-pharmacy --from-file=ca.crt=kubernetes/certs/ca.crt --from-file=tls.crt=kubernetes/certs/server.crt --from-file=tls.key=kubernetes/certs/server.key --dry-run=client -o yaml | kubectl apply -f -
kubectl create secret generic smart-pharmacy-auth -n smart-pharmacy --from-file=bootstrap-admin-email=.secrets/bootstrap-admin-email --from-file=bootstrap-admin-password=.secrets/bootstrap-admin-password --dry-run=client -o yaml | kubectl apply -f -
kubectl create configmap mysql-init -n smart-pharmacy --from-file=init.sql=database/init.sql --dry-run=client -o yaml | kubectl apply -f -
```

Apply the remaining resources in dependency order:

```sh
kubectl apply -f kubernetes/configmap.yaml
kubectl apply -f kubernetes/mysql-pvc.yaml
kubectl apply -f kubernetes/mysql-service.yaml
kubectl apply -f kubernetes/mysql-deployment.yaml
kubectl apply -f kubernetes/app-deployment.yaml
kubectl apply -f kubernetes/app-service.yaml
kubectl -n smart-pharmacy rollout status statefulset/mysql
kubectl -n smart-pharmacy rollout status deployment/smart-pharmacy
kubectl -n smart-pharmacy get deployments,pods,services,pvc
```

Use `http://<node-ip>:30080` for a kubeadm NodePort. With Minikube, run
`minikube service smart-pharmacy -n smart-pharmacy --url` and leave that
terminal open; it prints a tunneled localhost URL. From another terminal, curl
the printed URL with `/api/health` and verify `"database":"connected"`. To
demonstrate scaling, run
`kubectl -n smart-pharmacy scale deployment/smart-pharmacy --replicas=3`.
If GHCR is private, configure an `imagePullSecret` on the app Pod template.
Enable `SESSION_COOKIE_SECURE=true` when the service is placed behind HTTPS.
NodePort traffic is not guaranteed to be reachable at `localhost:30080` from
every host/WSL setup. Before deploying to another cluster, confirm its context,
StorageClass, TLS Secret, and image-pull access.

## Current features

- Sign in with administrator or pharmacist roles
- Admin-only user account and role management
- Protected medicine APIs with admin-only delete permissions
- Add, edit, search, filter, and remove medicine records
- Track category, optional SKU, quantity, low-stock threshold, and expiry date
- View total medicines, total units, low-stock count, and medicines expiring
  within 30 days
- Flag low-stock, expiring, and expired medicines
- Import records saved by the earlier browser-only prototype

## Suggested next steps

- Add stock movement history and audit logs
- Deploy the manifests to the Ubuntu kubeadm cluster and capture real evidence
- Add automated API integration tests

## Run tests

```powershell
npm --prefix app test
```
