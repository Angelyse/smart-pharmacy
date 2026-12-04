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
- Kubernetes configuration is not implemented yet

## Run with Docker Compose

1. Copy `.env.example` to `.env` in the project root.
2. Change the sample database passwords in `.env` if the machine is shared.
3. From the project root, run:

```powershell
docker compose up --build -d
```

Open `http://localhost:3000`. Check `http://localhost:3000/api/health` for the
application and database health. To see logs, run `docker compose logs -f app`.
Stop the services with `docker compose down`; the named MySQL volume keeps
inventory data between restarts.

## Current features

- Add, edit, search, filter, and remove medicine records
- Track category, optional SKU, quantity, low-stock threshold, and expiry date
- View total medicines, total units, low-stock count, and medicines expiring
  within 30 days
- Flag low-stock, expiring, and expired medicines
- Import records saved by the earlier browser-only prototype

## Suggested next steps

- Add stock movement history and user authentication
- Add API integration tests and Kubernetes deployment configuration

## Run tests

```powershell
npm --prefix app test
```
