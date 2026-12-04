# Medicine Management Feature

The application allows a user to:

1. Add, view, update, and remove medicine records.
2. Search by medicine name, category, or SKU.
3. Filter low-stock, expiring-soon, and expired medicines.
4. Track quantity, a low-stock threshold, and expiry date.
5. View inventory totals and stock/expiry summary counts.

Medicine records are stored in the project's MySQL database in Docker Compose.
Use the Compose phpMyAdmin service to create and administer that database.
Existing records from the earlier browser-local prototype can be imported
through the interface; the browser copy is removed only after the database
import succeeds. Stock-movement history remains future work.
