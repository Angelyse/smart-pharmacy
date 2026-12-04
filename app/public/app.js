"use strict";

const LEGACY_STORAGE_KEY = "smart-pharmacy.medicines.v1";
const EXPIRY_WINDOW_DAYS = 30;

const addMedicineButton = document.querySelector("#addMedicineButton");
const emptyAddButton = document.querySelector("#emptyAddButton");
const medicineDialog = document.querySelector("#medicineDialog");
const medicineForm = document.querySelector("#medicineForm");
const medicineRows = document.querySelector("#medicineRows");
const medicineSearch = document.querySelector("#medicineSearch");
const statusFilter = document.querySelector("#statusFilter");
const emptyState = document.querySelector("#emptyState");
const emptyTitle = document.querySelector("#emptyTitle");
const emptyDescription = document.querySelector("#emptyDescription");
const appNotice = document.querySelector("#appNotice");
const appNoticeText = document.querySelector("#appNoticeText");
const importBrowserDataButton = document.querySelector("#importBrowserDataButton");
const formError = document.querySelector("#formError");
const saveMedicineButton = document.querySelector("#saveMedicineButton");
const loginPanel = document.querySelector("#loginPanel");
const applicationShell = document.querySelector("#applicationShell");
const loginForm = document.querySelector("#loginForm");
const loginError = document.querySelector("#loginError");
const setupNotice = document.querySelector("#setupNotice");
const loginButton = document.querySelector("#loginButton");
const accountControls = document.querySelector("#accountControls");
const accountLabel = document.querySelector("#accountLabel");
const logoutButton = document.querySelector("#logoutButton");
const usersPanel = document.querySelector("#usersPanel");
const userForm = document.querySelector("#userForm");
const userFormError = document.querySelector("#userFormError");
const createUserButton = document.querySelector("#createUserButton");
const userRows = document.querySelector("#userRows");
const teamNavButton = document.querySelector("#teamNavButton");
const dashboardAddButton = document.querySelector("#dashboardAddButton");
const quickAddButton = document.querySelector("#quickAddButton");
const attentionList = document.querySelector("#attentionList");
const dashboardDate = document.querySelector("#dashboardDate");
const pageNavButtons = [...document.querySelectorAll(".page-nav-button")];
let medicines = [];
let legacyMedicines = [];
let legacyReadError = "";
let apiConnected = false;
let migrationInProgress = false;
let currentUser = null;

function showNotice(message, canImport = false) {
    appNoticeText.textContent = message;
    importBrowserDataButton.hidden = !canImport;
    importBrowserDataButton.disabled = migrationInProgress;
    importBrowserDataButton.textContent = `Import ${legacyMedicines.length} browser records`;
    appNotice.hidden = !message;
}

function refreshNotice() {
    if (legacyReadError) {
        showNotice(legacyReadError);
    } else if (legacyMedicines.length > 0) {
        showNotice(
            `Found ${legacyMedicines.length} medicine record${legacyMedicines.length === 1 ? "" : "s"} from the browser demo. Import them into the shared database.`,
            apiConnected
        );
    } else {
        showNotice("");
    }
}

function isValidDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }

    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isMedicine(value) {
    return value !== null
        && typeof value === "object"
        && typeof value.id === "string"
        && typeof value.name === "string"
        && typeof value.category === "string"
        && typeof value.sku === "string"
        && Number.isInteger(value.quantity)
        && value.quantity >= 0
        && Number.isInteger(value.lowStockThreshold)
        && value.lowStockThreshold >= 1
        && isValidDate(value.expiryDate);
}

function readLegacyMedicines() {
    const savedValue = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (savedValue === null) {
        return [];
    }

    const parsedValue = JSON.parse(savedValue);
    if (!Array.isArray(parsedValue) || !parsedValue.every(isMedicine)) {
        throw new Error("The earlier browser-only records have an unexpected format.");
    }
    return parsedValue;
}

async function requestJson(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        headers: {
            Accept: "application/json",
            ...(options.body ? { "Content-Type": "application/json" } : {}),
            ...options.headers
        }
    });
    const text = await response.text();
    let payload = null;
    if (text) {
        try {
            payload = JSON.parse(text);
        } catch (error) {
            throw new Error("The server returned an invalid response.");
        }
    }
    if (!response.ok) {
        const error = new Error(payload && payload.error ? payload.error : `Request failed (${response.status}).`);
        error.status = response.status;
        if (response.status === 401 && !url.startsWith("/api/auth/")) {
            showLogin("");
        }
        throw error;
    }
    return payload;
}

function showLogin(message = "") {
    currentUser = null;
    applicationShell.hidden = true;
    loginPanel.hidden = false;
    accountControls.hidden = true;
    loginError.textContent = message;
    loginError.hidden = !message;
}

function showApplication(user) {
    currentUser = user;
    loginPanel.hidden = true;
    applicationShell.hidden = false;
    accountControls.hidden = false;
    accountLabel.textContent = `${user.email} · ${user.role === "admin" ? "Administrator" : "Pharmacist"}`;
    usersPanel.hidden = user.role !== "admin";
    teamNavButton.hidden = user.role !== "admin";
    navigateToPage("overviewPage");
}

function navigateToPage(pageId) {
    if (pageId === "teamPage" && (!currentUser || currentUser.role !== "admin")) {
        return;
    }

    const targetPage = document.getElementById(pageId);
    if (!targetPage || !targetPage.classList.contains("app-page")) {
        return;
    }

    document.querySelectorAll(".app-page").forEach((page) => {
        page.hidden = page !== targetPage;
    });
    pageNavButtons.forEach((button) => {
        const isCurrent = button.dataset.pageTarget === pageId;
        button.classList.toggle("is-active", isCurrent);
        if (isCurrent) {
            button.setAttribute("aria-current", "page");
        } else {
            button.removeAttribute("aria-current");
        }
    });
}

async function loadInventory() {
    apiConnected = false;
    try {
        const loadedMedicines = await requestJson("/api/medicines");
        if (!Array.isArray(loadedMedicines) || !loadedMedicines.every(isMedicine)) {
            throw new Error("The server returned medicine data in an unexpected format.");
        }
        medicines = loadedMedicines;
        apiConnected = true;
        legacyReadError = "";
        try {
            legacyMedicines = readLegacyMedicines();
        } catch (error) {
            legacyMedicines = [];
            legacyReadError = `Could not read earlier browser-only records: ${error.message}`;
        }
        refreshNotice();
    } catch (error) {
        medicines = [];
        legacyMedicines = [];
        showNotice(`Could not load the shared inventory: ${error.message}`);
    }
    render();
}

function startOfToday() {
    return new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
}

function daysUntilExpiry(expiryDate) {
    const expiry = new Date(`${expiryDate}T00:00:00Z`);
    return Math.floor((expiry.getTime() - startOfToday().getTime()) / 86400000);
}

function medicineStatus(medicine) {
    const daysLeft = daysUntilExpiry(medicine.expiryDate);
    if (daysLeft < 0) {
        return { label: "Expired", className: "stock-out" };
    }
    if (medicine.quantity <= medicine.lowStockThreshold) {
        return { label: "Low stock", className: "stock-low" };
    }
    if (daysLeft <= EXPIRY_WINDOW_DAYS) {
        return { label: "Expiring soon", className: "stock-low" };
    }
    return { label: "In stock", className: "stock-ok" };
}

function isExpiringSoon(medicine) {
    const daysLeft = daysUntilExpiry(medicine.expiryDate);
    return daysLeft >= 0 && daysLeft <= EXPIRY_WINDOW_DAYS;
}

function formatExpiryDate(value) {
    return new Intl.DateTimeFormat(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC"
    }).format(new Date(`${value}T00:00:00Z`));
}

function createCell(className, value) {
    const cell = document.createElement("td");
    if (className) {
        cell.className = className;
    }
    cell.textContent = value;
    return cell;
}

function createMedicineRow(medicine) {
    const row = document.createElement("tr");
    const medicineCell = document.createElement("td");
    const medicineInfo = document.createElement("div");
    medicineInfo.className = "medicine-name-cell";
    const name = document.createElement("strong");
    name.textContent = medicine.name;
    medicineInfo.append(name);

    if (medicine.sku) {
        const sku = document.createElement("span");
        sku.className = "medicine-sku";
        sku.textContent = `SKU ${medicine.sku}`;
        medicineInfo.append(sku);
    }
    medicineCell.append(medicineInfo);
    row.append(medicineCell);
    row.append(createCell("", medicine.category));
    row.append(createCell("quantity-cell", `${medicine.quantity} units`));
    row.append(createCell("", formatExpiryDate(medicine.expiryDate)));

    const status = medicineStatus(medicine);
    const statusCell = document.createElement("td");
    const badge = document.createElement("span");
    badge.className = `stock-status ${status.className}`;
    badge.textContent = status.label;
    statusCell.append(badge);
    row.append(statusCell);

    const actions = document.createElement("td");
    actions.className = "row-actions";
    const editButton = document.createElement("button");
    editButton.className = "button button-quiet";
    editButton.type = "button";
    editButton.textContent = "Edit";
    editButton.setAttribute("aria-label", `Edit ${medicine.name}`);
    editButton.addEventListener("click", () => openMedicineDialog(medicine));

    actions.append(editButton);
    if (currentUser && currentUser.role === "admin") {
        const deleteButton = document.createElement("button");
        deleteButton.className = "button button-quiet button-danger";
        deleteButton.type = "button";
        deleteButton.textContent = "Delete";
        deleteButton.setAttribute("aria-label", `Delete ${medicine.name}`);
        deleteButton.addEventListener("click", () => deleteMedicine(medicine));
        actions.append(deleteButton);
    }
    row.append(actions);
    return row;
}

function matchesFilter(medicine, filter) {
    if (filter === "low-stock") {
        return medicine.quantity <= medicine.lowStockThreshold;
    }
    if (filter === "expiring") {
        return isExpiringSoon(medicine);
    }
    if (filter === "expired") {
        return daysUntilExpiry(medicine.expiryDate) < 0;
    }
    return true;
}

function render() {
    const query = medicineSearch.value.trim().toLocaleLowerCase();
    const filter = statusFilter.value;
    const visibleMedicines = medicines
        .filter((medicine) => {
            const searchText = `${medicine.name} ${medicine.category} ${medicine.sku}`.toLocaleLowerCase();
            return searchText.includes(query) && matchesFilter(medicine, filter);
        })
        .sort((first, second) => first.name.localeCompare(second.name));

    medicineRows.replaceChildren(...visibleMedicines.map(createMedicineRow));
    document.querySelector("#totalMedicines").textContent = String(medicines.length);
    document.querySelector("#totalUnits").textContent = String(
        medicines.reduce((total, medicine) => total + medicine.quantity, 0)
    );
    document.querySelector("#lowStockCount").textContent = String(
        medicines.filter((medicine) => medicine.quantity <= medicine.lowStockThreshold).length
    );
    document.querySelector("#expiringCount").textContent = String(
        medicines.filter(isExpiringSoon).length
    );
    document.querySelector("#recordCount").textContent =
        `${visibleMedicines.length} ${visibleMedicines.length === 1 ? "record" : "records"}`;

    const hasVisibleMedicines = visibleMedicines.length > 0;
    emptyState.hidden = hasVisibleMedicines;
    if (!hasVisibleMedicines) {
        const hasInventory = medicines.length > 0;
        emptyTitle.textContent = hasInventory ? "No medicines match" : "Your inventory is ready";
        emptyDescription.textContent = hasInventory
            ? "Try a different search or filter."
            : apiConnected
                ? "Add a medicine to the shared inventory to get started."
                : "The shared inventory is unavailable. Check the server and database, then reload.";
        emptyAddButton.hidden = hasInventory || !apiConnected;
    }
    addMedicineButton.disabled = !apiConnected;
    dashboardAddButton.disabled = !apiConnected;
    quickAddButton.disabled = !apiConnected;
    renderDashboard();
}

function renderDashboard() {
    dashboardDate.textContent = new Intl.DateTimeFormat(undefined, {
        weekday: "long",
        month: "long",
        day: "numeric"
    }).format(new Date()).toUpperCase();

    const alerts = [];
    for (const medicine of medicines) {
        const daysLeft = daysUntilExpiry(medicine.expiryDate);
        if (daysLeft < 0) {
            alerts.push({
                priority: 0,
                icon: "!",
                title: medicine.name,
                detail: `Expired ${formatExpiryDate(medicine.expiryDate)}`,
                label: "Expired",
                className: "alert-danger"
            });
        }
        if (medicine.quantity <= medicine.lowStockThreshold) {
            alerts.push({
                priority: 1,
                icon: "↓",
                title: medicine.name,
                detail: `${medicine.quantity} units left · threshold ${medicine.lowStockThreshold}`,
                label: "Low stock",
                className: "alert-warning"
            });
        }
        if (daysLeft >= 0 && daysLeft <= EXPIRY_WINDOW_DAYS) {
            alerts.push({
                priority: 2,
                icon: "◷",
                title: medicine.name,
                detail: daysLeft === 0 ? "Expires today" : `Expires in ${daysLeft} days`,
                label: "Expiring",
                className: "alert-info"
            });
        }
    }

    alerts.sort((first, second) => first.priority - second.priority);
    const visibleAlerts = alerts.slice(0, 5).map((alert) => {
        const row = document.createElement("article");
        row.className = "attention-item";

        const icon = document.createElement("span");
        icon.className = `attention-icon ${alert.className}`;
        icon.setAttribute("aria-hidden", "true");
        icon.textContent = alert.icon;

        const details = document.createElement("div");
        details.className = "attention-details";
        const title = document.createElement("strong");
        title.textContent = alert.title;
        const description = document.createElement("span");
        description.textContent = alert.detail;
        details.append(title, description);

        const badge = document.createElement("span");
        badge.className = `attention-badge ${alert.className}`;
        badge.textContent = alert.label;
        row.append(icon, details, badge);
        return row;
    });

    if (visibleAlerts.length === 0) {
        const empty = document.createElement("div");
        empty.className = "attention-empty";
        const mark = document.createElement("span");
        mark.className = "attention-empty-mark";
        mark.setAttribute("aria-hidden", "true");
        mark.textContent = "✓";
        const message = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = "Everything looks clear";
        const detail = document.createElement("p");
        detail.textContent = "No low-stock or upcoming expiry alerts right now.";
        message.append(title, detail);
        empty.append(mark, message);
        visibleAlerts.push(empty);
    }
    attentionList.replaceChildren(...visibleAlerts);
}

function showUserFormError(message) {
    userFormError.textContent = message;
    userFormError.hidden = !message;
}

function renderUsers(users) {
    userRows.replaceChildren(...users.map((user) => {
        const row = document.createElement("tr");
        row.append(createCell("", user.email));

        const roleCell = document.createElement("td");
        const roleBadge = document.createElement("span");
        roleBadge.className = `role-badge role-${user.role}`;
        roleBadge.textContent = user.role === "admin" ? "Administrator" : "Pharmacist";
        roleCell.append(roleBadge);
        row.append(roleCell);

        const actions = document.createElement("td");
        actions.className = "row-actions";
        const editor = document.createElement("div");
        editor.className = "role-editor";
        const roleSelect = document.createElement("select");
        roleSelect.setAttribute("aria-label", `Role for ${user.email}`);
        for (const role of ["admin", "pharmacist"]) {
            const option = document.createElement("option");
            option.value = role;
            option.textContent = role === "admin" ? "Administrator" : "Pharmacist";
            roleSelect.append(option);
        }
        roleSelect.value = user.role;

        const saveButton = document.createElement("button");
        saveButton.className = "button button-quiet";
        saveButton.type = "button";
        saveButton.textContent = "Update";
        saveButton.addEventListener("click", async () => {
            saveButton.disabled = true;
            showUserFormError("");
            try {
                await requestJson(`/api/users/${encodeURIComponent(user.id)}/role`, {
                    method: "PATCH",
                    body: JSON.stringify({ role: roleSelect.value })
                });
                await loadUsers();
            } catch (error) {
                showUserFormError(`Could not update ${user.email}: ${error.message}`);
            } finally {
                saveButton.disabled = false;
            }
        });
        editor.append(roleSelect, saveButton);
        actions.append(editor);
        row.append(actions);
        return row;
    }));
}

async function loadUsers() {
    if (!currentUser || currentUser.role !== "admin") {
        userRows.replaceChildren();
        return;
    }
    renderUsers(await requestJson("/api/users"));
}

function setFormError(message) {
    formError.textContent = message;
    formError.hidden = !message;
}

function openMedicineDialog(medicine) {
    if (!apiConnected) {
        return;
    }

    medicineForm.reset();
    setFormError("");
    document.querySelector("#medicineId").value = medicine ? medicine.id : "";
    document.querySelector("#dialogTitle").textContent = medicine ? "Edit medicine" : "Add medicine";
    saveMedicineButton.textContent = medicine ? "Save changes" : "Save medicine";

    if (medicine) {
        medicineForm.elements.name.value = medicine.name;
        medicineForm.elements.category.value = medicine.category;
        medicineForm.elements.sku.value = medicine.sku;
        medicineForm.elements.quantity.value = String(medicine.quantity);
        medicineForm.elements.lowStockThreshold.value = String(medicine.lowStockThreshold);
        medicineForm.elements.expiryDate.value = medicine.expiryDate;
    }
    medicineDialog.showModal();
    medicineForm.elements.name.focus();
}

async function deleteMedicine(medicine) {
    if (!apiConnected || !window.confirm(`Delete ${medicine.name} from the shared inventory?`)) {
        return;
    }

    try {
        await requestJson(`/api/medicines/${encodeURIComponent(medicine.id)}`, { method: "DELETE" });
        medicines = medicines.filter((item) => item.id !== medicine.id);
        refreshNotice();
        render();
    } catch (error) {
        showNotice(`Could not delete ${medicine.name}: ${error.message}`);
    }
}

async function importBrowserRecords() {
    if (!apiConnected || migrationInProgress || legacyMedicines.length === 0) {
        return;
    }

    const existingIds = new Set(medicines.map((medicine) => medicine.id));
    const recordsToImport = legacyMedicines.filter((medicine) => !existingIds.has(medicine.id));
    migrationInProgress = true;
    showNotice("Importing browser records into the shared inventory...");

    try {
        let imported = 0;
        if (recordsToImport.length > 0) {
            const result = await requestJson("/api/medicines/import", {
                method: "POST",
                body: JSON.stringify({ medicines: recordsToImport })
            });
            imported = result.imported;
        }
        window.localStorage.removeItem(LEGACY_STORAGE_KEY);
        legacyMedicines = [];
        legacyReadError = "";
        await loadInventory();
        showNotice(
            imported > 0
                ? `Imported ${imported} browser record${imported === 1 ? "" : "s"} into the shared inventory.`
                : "These browser records were already imported."
        );
    } catch (error) {
        showNotice(`Could not import browser records: ${error.message}`, true);
    } finally {
        migrationInProgress = false;
        if (legacyMedicines.length > 0) {
            importBrowserDataButton.disabled = false;
        }
    }
}

addMedicineButton.addEventListener("click", () => openMedicineDialog(null));
dashboardAddButton.addEventListener("click", () => openMedicineDialog(null));
quickAddButton.addEventListener("click", () => openMedicineDialog(null));
emptyAddButton.addEventListener("click", () => openMedicineDialog(null));
document.querySelector("#closeDialogButton").addEventListener("click", () => medicineDialog.close());
document.querySelector("#cancelDialogButton").addEventListener("click", () => medicineDialog.close());
medicineSearch.addEventListener("input", render);
statusFilter.addEventListener("change", render);
importBrowserDataButton.addEventListener("click", importBrowserRecords);
document.querySelectorAll("[data-page-target]").forEach((button) => {
    button.addEventListener("click", () => navigateToPage(button.dataset.pageTarget));
});
logoutButton.addEventListener("click", async () => {
    let message = "";
    try {
        await requestJson("/api/auth/logout", { method: "POST" });
    } catch (error) {
        message = `Could not end the session cleanly: ${error.message}`;
    } finally {
        showLogin(message);
    }
});

loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    loginError.textContent = "";
    loginError.hidden = true;
    if (!loginForm.reportValidity()) {
        return;
    }

    loginButton.disabled = true;
    const formData = new FormData(loginForm);
    try {
        const result = await requestJson("/api/auth/login", {
            method: "POST",
            body: JSON.stringify({
                email: String(formData.get("email")),
                password: String(formData.get("password"))
            })
        });
        loginForm.reset();
        showApplication(result.user);
        await loadInventory();
        await loadUsers();
    } catch (error) {
        loginError.textContent = error.message;
        loginError.hidden = false;
    } finally {
        loginButton.disabled = false;
    }
});

userForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    showUserFormError("");
    if (!userForm.reportValidity()) {
        return;
    }

    createUserButton.disabled = true;
    const formData = new FormData(userForm);
    try {
        await requestJson("/api/users", {
            method: "POST",
            body: JSON.stringify({
                email: String(formData.get("email")),
                password: String(formData.get("password")),
                role: String(formData.get("role"))
            })
        });
        userForm.reset();
        await loadUsers();
    } catch (error) {
        showUserFormError(error.message);
    } finally {
        createUserButton.disabled = false;
    }
});

medicineForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    setFormError("");

    if (!apiConnected || !medicineForm.reportValidity()) {
        return;
    }

    const formData = new FormData(medicineForm);
    const medicine = {
        name: String(formData.get("name")).trim(),
        category: String(formData.get("category")),
        sku: String(formData.get("sku")).trim(),
        quantity: Number(formData.get("quantity")),
        lowStockThreshold: Number(formData.get("lowStockThreshold")),
        expiryDate: String(formData.get("expiryDate"))
    };
    const id = String(formData.get("id"));

    saveMedicineButton.disabled = true;
    try {
        const savedMedicine = await requestJson(
            id ? `/api/medicines/${encodeURIComponent(id)}` : "/api/medicines",
            {
                method: id ? "PUT" : "POST",
                body: JSON.stringify(medicine)
            }
        );
        medicines = id
            ? medicines.map((item) => item.id === id ? savedMedicine : item)
            : [...medicines, savedMedicine];
        medicineDialog.close();
        refreshNotice();
        render();
    } catch (error) {
        setFormError(error.message);
    } finally {
        saveMedicineButton.disabled = false;
    }
});

async function initializeApp() {
    try {
        const result = await requestJson("/api/auth/me");
        showApplication(result.user);
        await loadInventory();
        await loadUsers();
    } catch (error) {
        if (error.status === 401) {
            showLogin("");
            try {
                const setupStatus = await requestJson("/api/auth/setup-status");
                setupNotice.hidden = setupStatus.configured;
            } catch (setupError) {
                loginError.textContent = `Could not check account setup: ${setupError.message}`;
                loginError.hidden = false;
            }
            return;
        }
        showLogin(`Could not connect to the application: ${error.message}`);
    }
}

render();
initializeApp();
