# Smart Pharmacy Inventory and Stock Management System

> **Evidence status:** The local application, Docker Compose stack, and browser
> workflow were verified in this workspace. The Ubuntu host administration and
> live kubeadm deployment have **not** been performed: no Kubernetes context is
> configured here. Those results and screenshots are explicitly marked pending;
> do not submit this report as evidence of a live cluster until those items are
> completed.

## 1. Student information

| Item | Details |
|---|---|
| Student name | `[Enter student name]` |
| Registration number | `[Enter registration number]` |
| Examination title | `[Enter the exact examination title]` |
| Submission date | `[Enter submission date]` |
| Git repository URL | <https://github.com/Angelyse/smart-pharmacy> |

## 2. Executive summary

This project is a medicine inventory application for pharmacy staff. It stores
medicine names, categories, optional SKUs, quantities, low-stock thresholds,
and expiry dates in a shared MySQL database. The web interface supports adding,
editing, searching, filtering, and removing records.

The application and MySQL database run locally with Docker Compose. Kubernetes
manifests prepare a two-replica web deployment, a single MySQL StatefulSet with
persistent storage, internal database networking, health probes, and a
NodePort for the web application. A GitHub Actions workflow is configured to
build and publish the application image to GitHub Container Registry.

Unit tests, Compose configuration, a live local container/database stack, API
CRUD operations, and a browser workflow passed verification. Native Ubuntu
administration and the kubeadm deployment still require execution on the
target Linux cluster; no results for those activities are claimed here.

## 3. Scenario description

An independent pharmacy needs a simple way for staff to monitor medicine stock
and expiry dates. Paper records and isolated browser data make it difficult to
share updates or identify low and expired stock consistently.

**Problem statement:** Provide a central inventory that staff can access
through a web interface, with medicine data retained in a database and an
architecture that can be deployed and verified on a small kubeadm cluster.

**Objectives**

- Maintain medicine records and stock/expiry information in MySQL.
- Provide a responsive web interface and validated HTTP API.
- Package the application and database for repeatable local operation.
- Prepare a Kubernetes deployment with persistent database storage and
  health-based workload management.
- Record implementation evidence without presenting unperformed work as done.

## 4. Project planning and design

### Requirements and infrastructure

- One Ubuntu kubeadm control-plane node and at least one worker node; reserve
  stable addresses for the nodes.
- A compatible CNI plugin, cluster DNS, and a default StorageClass capable of
  provisioning a 5 GiB `ReadWriteOnce` volume.
- Docker/BuildKit for local image builds and a reachable GitHub Container
  Registry package for cluster image pulls.
- An administrator workstation with `kubectl`, SSH access, and network access
  to the application NodePort.
- Restrict SSH and the Kubernetes API to administrator networks. Restrict
  NodePort 30080 to trusted client networks. Do not expose MySQL outside the
  cluster.
- Authentication is not implemented. This is a lab/assessment deployment, not
  a production-ready public pharmacy system.

### Proposed system architecture

```mermaid
flowchart LR
    Staff[Pharmacy staff browser] -->|HTTP :30080| NodePort[NodePort Service]
    NodePort --> AppSvc[Application Service :3000]
    AppSvc --> AppPods[Express app Deployment: 2 replicas]
    AppPods -->|TLS :3306| DbSvc[Internal MySQL ClusterIP Service]
    DbSvc --> Mysql[MySQL StatefulSet: 1 replica]
    Mysql --> PVC[5 GiB persistent volume]
    GitHub[GitHub Actions] -->|Build and publish| GHCR[GitHub Container Registry]
    GHCR --> AppPods
```

### Proposed network structure

The address ranges below are examples, not measured cluster values. Confirm
that they do not overlap the site LAN or VPN before configuring kubeadm and the
chosen CNI. Record the actual node addresses and CIDRs in the evidence table
after deployment.

| Component | Address/port | Access |
|---|---|---|
| Control-plane node | `[Reserved control-plane IP]` | SSH TCP 22 and Kubernetes API TCP 6443 from administrator networks only |
| Worker node(s) | `[Reserved worker IP(s)]` | NodePort TCP 30080 from approved staff networks; node traffic restricted to cluster requirements |
| Pod network | Example `10.244.0.0/16` | Internal CNI traffic; use the range required by the selected CNI |
| Service network | Example `10.96.0.0/12` | Internal Kubernetes virtual addresses |
| Application | Pod TCP 3000; NodePort TCP 30080 | Expose only through the NodePort |
| MySQL | ClusterIP TCP 3306 | Internal cluster traffic only; TLS required |

```mermaid
flowchart TB
    Admin[Administrator workstation] -->|SSH :22, API :6443| CP[Control-plane node]
    Staff[Approved staff client network] -->|HTTP :30080| Worker[Worker node NodePort]
    Worker --> CNI[Pod network: example 10.244.0.0/16]
    CNI --> App[Application pods :3000]
    App -->|MySQL TLS :3306| DB[MySQL pod]
    DB -->|Persistent storage| Volume[PVC: 5 GiB]
    CP -. "Kubernetes service CIDR, example 10.96.0.0/12" .-> CNI
```

### Technology selection

| Technology | Reason for selection |
|---|---|
| Node.js and Express | Small HTTP API and static web application in one service |
| MySQL 8.4 | Relational storage for structured inventory and unique SKU constraints |
| Docker Compose | Repeatable local app/database setup and functional verification |
| Docker | Consistent application image; the container runs as a non-root user |
| Kubernetes with kubeadm | Matches the selected Ubuntu cluster target and demonstrates Deployments, Services, StatefulSets, Secrets, ConfigMaps, probes, and PVCs |
| Git and GitHub Actions | Source history and automated image publishing to GHCR |

## 5. Linux administration implementation

### Objective

Demonstrate Linux users/groups, ownership and permissions, service management,
host security, and shell-based evidence collection on the Ubuntu kubeadm nodes.

### Activities performed

The workspace used for this implementation is Windows and has no accessible
Ubuntu kubeadm host. Therefore, host-level user/group changes, Linux file
ownership, firewall changes, and `systemd` service operations were **not**
performed. The application container is configured to run as the non-root
`node` account; the Kubernetes pod additionally specifies UID/GID 1000 and a
read-only root filesystem.

The following are proposed commands to run on the target Ubuntu host, after
checking that the account names and paths do not already conflict:

```bash
getent group pharmacy || sudo groupadd --system pharmacy
id -u pharmacy >/dev/null 2>&1 || \
  sudo useradd --system --gid pharmacy \
    --home-dir /var/lib/smart-pharmacy --create-home \
    --shell /usr/sbin/nologin pharmacy
sudo install -d -o pharmacy -g pharmacy -m 0750 /opt/smart-pharmacy
sudo systemctl status containerd kubelet --no-pager
sudo ufw status verbose
```

The repository automation prepared for evidence collection is
[`scripts/verify-kubeadm-node.sh`](scripts/verify-kubeadm-node.sh); it records
the host name, user/groups, interfaces, routes, `containerd`/`kubelet` state,
firewall, listening ports, and Kubernetes nodes. The backup automation is
[`scripts/backup.sh`](scripts/backup.sh); it excludes environment files and
`node_modules`.

### Evidence

- **Pending:** Run the proposed commands and
  `bash scripts/verify-kubeadm-node.sh` on Ubuntu. Save the unedited terminal
  output and screenshots as Figure 2 or later.
- **Actual container security configuration:** the application image uses
  `USER node`; Kubernetes sets `runAsNonRoot: true`, UID/GID 1000,
  `readOnlyRootFilesystem: true`, drops capabilities, and disallows privilege
  escalation. See [`docker/Dockerfile`](docker/Dockerfile) and
  [`k8s/app.yaml`](k8s/app.yaml).
- **Pending screenshot:** Ubuntu account/group, ownership/permissions, service
  state, and firewall output.

### Results obtained

Container-level non-root settings are present in configuration. Linux host
administration results are pending and must be captured on the actual Ubuntu
node; no host command output is fabricated in this report.

### Verification performed

The configuration files were inspected locally. Host account/group state,
`systemd`, firewall rules, and the Linux evidence script have not been verified
on the target node. Complete that verification using the commands above and
retain their real output.

## 6. Networking implementation

### Objective

Plan node addressing and service exposure, keep database traffic internal,
and verify host connectivity, listening ports, and application availability.

### Activities performed

The proposed topology is documented in Section 4. Kubernetes exposes the web
application on NodePort 30080 and keeps MySQL on a ClusterIP service at 3306.
Docker Compose binds the local application and database ports to loopback
(`127.0.0.1:3000` and `127.0.0.1:3307`) rather than all host interfaces.

On Ubuntu, collect the actual host/network details and test the deployed
service with:

```bash
hostnamectl --static
ip -brief address
ip route
sudo ss -lntup
NODE_IP=<worker-node-ip> bash scripts/check-k8s-service.sh
```

Replace `<worker-node-ip>` with the real address before running the command.
Restrict TCP 22 and 6443 to administrators and TCP 30080 to approved client
networks, while allowing only the required control-plane, kubelet, and CNI
traffic between cluster nodes. Do not create a public MySQL firewall rule.

### Evidence

- **Actual local verification:** Compose published the app at
  `127.0.0.1:3000` and MySQL at `127.0.0.1:3307`; both containers reported
  `healthy`.
- **Pending:** actual node IPs, routes, firewall rules, NodePort reachability,
  and cluster connectivity output from the Ubuntu network.
- The service check script validates TCP 30080 and requires the API health
  response to report `"database":"connected"`.

### Results obtained

Local loopback service exposure and the API/database health endpoint passed.
Node addressing, inter-node connectivity, firewall configuration, and the
external NodePort check remain pending because no Ubuntu cluster is available
from this workspace.

### Verification performed

`docker compose ... ps` showed the application and database healthy on loopback.
`kubectl` could not contact a cluster: no current context is configured, and
the default `localhost:8080` endpoint refused the connection. Do not treat
local Docker connectivity as proof of kubeadm network connectivity.

## 7. Version control implementation

### Objective

Maintain the project in Git, inspect commit history, and demonstrate branches
and merge operations with traceable evidence.

### Activities performed

The repository remote and active branch were inspected. The current branch was
`main`; the remote was
`https://github.com/Angelyse/smart-pharmacy.git`. The inspected application
history included:

```text
bcebe61 third  commit on app development
2b9767f second commit on app
f92b9d8 feat: add medicine management documentation
494577f initialize smart pharmacy project
```

The full history can be collected with:

```bash
git log --oneline --graph --all
git branch -avv
git remote -v
git status --short
```

No deliberate branch creation, merge, or push was performed while preparing
this report. For the assessment, create a task branch, commit the reviewed
work, merge it into `main`, and capture the resulting history; do not claim a
merge until it appears in the actual Git output.

### Evidence

- **Actual:** repository URL and `main` branch were confirmed; the commit
  history excerpt above came from `git log --oneline --graph --all`.
- **Pending:** screenshots/output showing a task branch, its commits, and a
  completed merge.
- **Pending:** capture the final clean/expected `git status --short` after
  deciding which files to commit.

### Results obtained

The project has an existing Git repository, remote, and recorded commit
history. Branch-management and merge-operation evidence is still required for
the assessment.

### Verification performed

The remote, current branch, and history were inspected locally. No unrecorded
claim of a push or merge is made.

## 8. Containerization implementation

### Objective

Build the application image, deploy the app and MySQL containers, and verify
container health and application behavior.

### Activities performed

The Dockerfile uses `node:22-alpine`, installs production dependencies, copies
the application, runs as the non-root `node` user, and defines an HTTP health
check. Compose runs the app and MySQL 8.4 with named storage, health
dependencies, and local-only port bindings. MySQL TLS material is exported
into a separate read-only volume; the Node.js client validates the CA and pins
the expected server certificate rather than enabling insecure RSA key
retrieval.

The following isolated validation stack was built and run with the sample
development environment:

```powershell
docker compose -p reportcheck --env-file .env.example up --build -d
docker compose -p reportcheck --env-file .env.example ps
docker compose -p reportcheck --env-file .env.example down -v
```

The final command stops and removes only the named `reportcheck` validation
stack and its test volumes; do not run it against a different project name
whose data must be retained. Do not use the sample `.env.example` passwords
for a shared or production environment.

### Evidence

Actual Compose status during verification:

```text
NAME                IMAGE             SERVICE   STATUS                   PORTS
reportcheck-app-1   reportcheck-app   app       Up (healthy)             127.0.0.1:3000->3000/tcp
reportcheck-db-1    mysql:8.4         db        Up (healthy)             127.0.0.1:3307->3306/tcp
```

The local image build completed successfully. The image configuration is in
[`docker/Dockerfile`](docker/Dockerfile); service and TLS configuration is in
[`docker-compose.yml`](docker-compose.yml).

### Results obtained

Both Compose services became healthy. API liveness and database health passed.
The API successfully created a test medicine, returned it in the list,
updated its quantity from 18 to 20, and deleted it with HTTP 204. The test
record was removed after verification.

### Verification performed

`docker compose ... config --quiet` completed successfully. `docker compose
... ps` reported both containers healthy. The one-sample local health request
took approximately 5.73 ms; this is an observation, not a load test or
performance guarantee. The temporary validation stack is to be stopped after
final verification so it does not occupy local ports.

## 9. Kubernetes orchestration implementation

### Objective

Prepare Kubernetes resources for the web application and database, including
replicas, service discovery, persistent storage, configuration, secrets,
health probes, and verification steps.

### Activities performed

The manifests define:

- Namespace `smart-pharmacy`.
- Two application replicas, resource requests/limits, startup/liveness/readiness
  probes, and a PodDisruptionBudget.
- NodePort 30080 for the app; MySQL remains internal on ClusterIP TCP 3306.
- A one-replica MySQL StatefulSet and 5 GiB `ReadWriteOnce` PVC.
- A ConfigMap for non-secret app settings; Kubernetes Secrets for credentials
  and TLS material.
- A GitHub Actions workflow that publishes `ghcr.io/angelyse/smart-pharmacy`
  on pushes to `main` and version tags.

The following deployment procedure is prepared for the Ubuntu kubeadm cluster.
Run it from the repository root only after the image is available in GHCR and
`kubectl` points to the intended cluster:

```bash
kubectl apply -f k8s/00-namespace.yaml

read -r -s -p 'MySQL application password: ' DB_PASSWORD; printf '\n'
read -r -s -p 'MySQL root password: ' MYSQL_ROOT_PASSWORD; printf '\n'
kubectl -n smart-pharmacy create secret generic smart-pharmacy-db \
  --from-literal=username=pharmacy_app \
  --from-literal=password="$DB_PASSWORD" \
  --from-literal=root-password="$MYSQL_ROOT_PASSWORD" \
  --dry-run=client -o yaml | kubectl apply -f -
unset DB_PASSWORD MYSQL_ROOT_PASSWORD

kubectl -n smart-pharmacy create configmap mysql-init \
  --from-file=001-init.sql=database/init.sql \
  --dry-run=client -o yaml | kubectl apply -f -

tls_dir="$(mktemp -d)"
trap 'rm -rf "$tls_dir"' EXIT
openssl req -x509 -nodes -newkey rsa:3072 -days 365 \
  -keyout "$tls_dir/tls.key" -out "$tls_dir/tls.crt" \
  -subj "/CN=mysql.smart-pharmacy.svc" \
  -addext "subjectAltName=DNS:mysql,DNS:mysql.smart-pharmacy.svc,DNS:mysql.smart-pharmacy.svc.cluster.local" \
  -addext "basicConstraints=critical,CA:TRUE" \
  -addext "keyUsage=critical,digitalSignature,keyEncipherment,keyCertSign" \
  -addext "extendedKeyUsage=serverAuth"
kubectl -n smart-pharmacy create secret tls mysql-server-tls \
  --cert="$tls_dir/tls.crt" --key="$tls_dir/tls.key" \
  --dry-run=client -o yaml | kubectl apply -f -
kubectl -n smart-pharmacy create secret generic mysql-ca-cert \
  --from-file=ca.crt="$tls_dir/tls.crt" \
  --dry-run=client -o yaml | kubectl apply -f -

kubectl apply -f k8s/
kubectl -n smart-pharmacy rollout status statefulset/mysql
kubectl -n smart-pharmacy rollout status deployment/smart-pharmacy
kubectl -n smart-pharmacy get deployments,pods,services,pvc -o wide
```

The self-signed certificate is used as both the MySQL server certificate and
the pinned CA certificate expected by the app configuration. For a private
GHCR package, create a `docker-registry` pull Secret using a scoped
read-packages token and add it under `spec.template.spec.imagePullSecrets` in
the Deployment. Never commit passwords, tokens, private keys, or generated
Secret YAML. Kubernetes Secret data is base64-encoded, not automatically
encrypted at rest; apply appropriate etcd encryption and RBAC controls for a
real environment.

### Evidence

- The three manifest files parsed locally as valid YAML: namespace (1
  document), app (4 documents), MySQL (3 documents).
- **Pending:** image publication/pull, namespace resources, rollout status,
  PVC binding, pod readiness, and NodePort HTTP health from the live cluster.
- **Pending screenshot:** `kubectl get deployments,pods,services,pvc -o wide`,
  successful rollouts, and browser access through a real node IP.

### Results obtained

Kubernetes resource definitions and deployment commands are prepared, but no
live Kubernetes resources were created. The target needs a working kubeadm
context, a StorageClass, TLS/credential Secrets, the schema ConfigMap, and a
pullable application image.

### Verification performed

PyYAML parsed all manifest documents locally. A Kubernetes API validation or
rollout could not be performed: `kubectl config current-context` reported
`error: current-context is not set`; `kubectl cluster-info` attempted
`localhost:8080` and failed to connect. Re-run validation against the actual
cluster before claiming deployment success.

## 10. Testing and validation

### Objective

Verify request validation, local service availability, API behavior, browser
workflow, Compose configuration, and Kubernetes manifest syntax.

### Activities performed

- Ran the Node.js unit tests.
- Built and started the Compose app and database.
- Checked `/api/live` and `/api/health`.
- Performed create/list/update/delete API operations on a temporary medicine.
- Added, searched, and removed a temporary medicine in the browser.
- Parsed the Kubernetes YAML locally and attempted to check for a live cluster.

### Evidence

Unit test output:

```text
> app@1.0.0 test
> node --test

✔ normalizes valid medicine fields
✔ accepts an omitted SKU as no SKU
✔ rejects invalid quantities, categories, and calendar dates
✔ preserves valid prototype IDs during migration
ℹ tests 4
ℹ pass 4
ℹ fail 0
```

API verification output:

```text
GET /api/live
{"status":"alive"}

GET /api/health
{"status":"healthy","application":"Smart Pharmacy","version":"1.0.0","database":"connected"}

Medicine CRUD: created; listed (1 record); updated quantity to 20; DELETE returned HTTP 204.
Single local health-request sample: approximately 5.73 ms.
```

**Figure 1 — Local Compose-backed inventory UI with a temporary test record.**
The record was deleted after the screenshot.

![Figure 1: Smart Pharmacy local inventory dashboard](docs/evidence/01-app-dashboard.png)

The Kubernetes manifests parsed as 1 namespace document, 4 app documents, and
3 MySQL documents. This validates YAML parsing only; it is not evidence that
the API server accepted the resources.

### Results obtained

All four unit tests passed. Compose configuration was valid; the app and MySQL
containers were healthy. API liveness, database health, CRUD operations, and
the browser add/search/delete workflow passed. The one health latency sample
is too small to characterize performance. No load or concurrency benchmark
was run. Kubernetes live deployment tests remain pending.

### Verification performed

The temporary browser and API records were removed. The local Compose stack
must be stopped after evidence collection with the scoped `reportcheck`
project command in Section 8. To complete validation, run the rollout and
service checks in Section 9, then run
`NODE_IP=<worker-node-ip> bash scripts/check-k8s-service.sh` and retain its
actual output.

## 11. Challenges encountered and solutions applied

- **MySQL TLS authentication:** MySQL 8.4 uses `caching_sha2_password`. The
  local setup requires TLS rather than insecure public-key retrieval. Compose
  exports the generated CA/server certificate to a separate read-only volume;
  the Node client validates the CA and pins the expected certificate.
- **Shared inventory:** the initial browser-only prototype could not share
  records. The application now uses a MySQL-backed API and offers an explicit
  import path for old browser records.
- **Cluster evidence availability:** the Windows workspace has no configured
  Kubernetes context. The manifests can be syntax-checked, but live rollouts
  and Ubuntu networking/admin evidence require access to the target cluster.
- **No fabricated outputs:** Linux host and kubeadm verification are marked
  pending rather than represented as successful.

## 12. Reflection and lessons learned

Moving from browser-only storage to a shared API/database makes inventory
updates consistent between clients, but also makes database availability and
backup procedures important. Health and readiness checks should distinguish an
application process from a usable database-backed service. TLS validation and
non-root containers improve the baseline security posture, while missing
authentication remains a clear limitation.

Container health and local API tests do not prove that a kubeadm cluster is
correctly configured. Real node addresses, firewall policy, StorageClass
behavior, image pulls, certificate mounting, and service reachability must be
tested on the actual Linux hosts. Evidence should be captured at the time of
each operation, with secrets removed from screenshots and terminal history.

## 13. Conclusion

The Smart Pharmacy application and local container deployment are implemented
and verified, and Kubernetes manifests and deployment instructions are
prepared. The repository includes a traceable Git history, automated unit
tests, a local Compose environment, and evidence-collection scripts.

Before final submission, complete the student details, run and document the
Ubuntu administration and networking activities, publish or otherwise make
the image pullable, deploy the manifests on the kubeadm cluster, verify the
NodePort and persistent volume, and add real terminal screenshots and outputs
for those activities. Until then, this report documents a prepared deployment,
not a completed live Kubernetes rollout.
