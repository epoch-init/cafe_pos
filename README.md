# 🍸 Zemen POS (ዘመን ፖስ)
### Modern, Offline-First Hospitality Management & Point of Sale System

[![Build Standalone Executable with Nuitka](https://github.com/your-username/cafe_pos/actions/workflows/build-executable.yml/badge.svg)](https://github.com/your-username/cafe_pos/actions/workflows/build-executable.yml)
[![Python Version](https://img.shields.io/badge/python-3.11+-blue.svg)](https://www.python.org/)
[![Django](https://img.shields.io/badge/django-5.1.4-darkgreen.svg)](https://www.djangoproject.com/)
[![React](https://img.shields.io/badge/react-18.x-61dafb.svg)](https://react.dev/)
[![Tailwind CSS](https://img.shields.io/badge/tailwind-v4-38bdf8.svg)](https://tailwindcss.com/)
[![License](https://img.shields.io/badge/license-Proprietary-red.svg)]()

**Zemen POS** (ዘመን - *Modern Era*) is an offline-first, high-performance Point of Sale and venue management terminal designed for restaurants, cafes, bars, and lounges. Built to run reliably on local hardware without continuous internet access, it features native bilingual support (English and Tigrinya ትግርኛ), local currency (**Nfk**), automated zero-overhead shifts, portion-accurate inventory tracking, and hardware-locked DRM licensing.

---

## 🌟 Key Features

### 1. Front-of-House POS Terminal
- **Touch-Optimized Grid**: Instant menu navigation with categories, search (English & Tigrinya), and high-contrast tactile buttons.
- **Walk-in & Table Tabs**: Seamless switching between immediate walk-in transactions and table-side open tabs.
- **Serving Portions & Variants**: Supports portions (e.g. *Pint, Half-Pint, Single Shot, Double Shot, Bottle*) with proportional inventory deduction.
- **Multi-Station Order Routing (KOT)**: Dispatches drink tickets to the bar and food orders to prep kitchens automatically.
- **Fast Walk-in Checkout**: Calculates 15% sales tax, change due, and supports Cash, Card, and Bank/Mobile transfers.

### 2. Dining Floor & Table Management
- **Visual Floor Plan**: Real-time table occupancy status, assigned waiter, and live running tab balance.
- **Server Table Ownership**: Prevents order collision by locking active tables to the opening waiter while allowing manager overrides.
- **Shift Handover (`Transfer Tab`)**: Allows servers to transfer active tables to colleagues during shift changes without closing open orders.
- **One-Step Settlement**: Finalizes all open rounds, balances cash tendered, and frees the table in one action.

### 3. Personal Server Sales ("My Shift Sales")
- **Independent Server Ledger**: Dedicated dashboard for waitstaff and cashiers to review their sales for any shift.
- **Shift Selection**: Dropdown to inspect current or previous shifts with timestamps and active badges.
- **Personal KPIs**: Total sales revenue, orders served, average order value, and voided rounds.
- **80mm Cash-Out Reconciliation Slip**: One-click printing of server cash-out audit slips for shift reconciliation.

### 4. Back-Office Administration & Reporting
- **Executive Analytics Dashboard**: Revenue trends, sales volume, hourly heatmap, and top-selling products.
- **Dual-Scope Z-Reports**:
  - **Total Venue Aggregate**: Calculates Gross Sales, Voids/Comps, Net Sales, Operating Expenses, and Expected Cash Drawer balance.
  - **Per-Employee Scope**: Filters Z-Reports to individual staff members to reconcile their individual cash drawers.
  - **Itemized Sales Breakdown**: Quantities sold, unit prices, and revenue generated per item.
- **Product Sales & Inventory Audit (`/admin/products/:id`)**: Detailed performance report for any product with custom date range filtering, portion breakdown, and real-time inventory remaining.
- **Theoretical Portion & Pour Audit**: Tracks fractional shot/portion sales converted into whole base inventory units.
- **Team & Payroll**: Staff roster, 4-digit PIN management, pro-rated monthly salary calculations, and bonus/debt ledger adjustments.

### 5. Automated Shifts & Operating Expenses
- **Automated Shift Scheduler**: Super-admins can define recurring daily shift windows (e.g. *Morning: 08:00 – 14:00*, *Evening: 16:00 – 00:00*).
- **30-Minute Handover Grace Buffer**: Shifts without an immediately following shift remain active for an extra 30 minutes for drawer balancing before closing.
- **Default Off-Hours Shift**: Activity outside scheduled shifts is captured in a dedicated off-hours shift.
- **Zero-RAM Execution**: Evaluated on-demand in `< 2ms` with zero heavy background daemon or memory overhead.
- **Operating Expense Ledger**: Log daily venue cash outflows (supplies, ice, maintenance, rent).

### 6. Thermal Receipts & Vector PDF Engine
- **Vector PDF 1.4 Generator (`pdfReceiptGenerator.js`)**: Pure JavaScript, zero-dependency engine producing exact 80mm thermal receipts as standalone `.pdf` files.
- **Isolated Iframe Printing (`printUtils.js`)**: Eliminates blank-screen print issues across all modern browsers.
- **Instant Export**: Available for POS receipts, kitchen tickets, table settlement slips, Z-reports, and server cash-out slips.

### 7. DRM & Hardware-Locked Licensing
- **Machine Fingerprint**: Queries hardware metrics (Motherboard UUID, CPU ID, Disk serial, MAC address) into a clean Machine ID (`ZMN-XXXX-XXXX-XXXX`).
- **Trial Limitations**: Out-of-the-box installation operates in trial mode (max 5 products, max 2 portions per product).
- **One-Time Nonce Protection**: Each activation request generates an ephemeral cryptographic nonce preventing key replay attacks.
- **Mobile QR Activator App (`activator/index.html`)**: Offline mobile camera scanner using HMAC-SHA256 signing to generate a 16-character key (`XXXX-XXXX-XXXX-XXXX`) directly on your phone.

---

## 🛠️ Architecture & Tech Stack

```
┌────────────────────────────────────────────────────────┐
│                   VITE + REACT SPA                     │
│  - Zustand State Stores (Auth, Cart, Theme, Venue)     │
│  - Tailwind CSS v4 + Lucide Icons                      │
│  - i18next Bilingual Engine (English & Tigrinya)       │
│  - Pure JS Vector PDF 1.4 Generator                    │
└───────────────────────────┬────────────────────────────┘
                            │ REST API (JWT + Session)
┌───────────────────────────▼────────────────────────────┐
│                  DJANGO REST FRAMEWORK                 │
│  - Persistent SQLite Storage (PERSISTENT_DIR)          │
│  - RBAC: Super-Admin, Admin, Manager, Cashier, Waiter  │
│  - Hardware DRM & Nonce Signature Validation           │
│  - Event-Driven Shift Rotation Engine                  │
└───────────────────────────┬────────────────────────────┘
                            │
┌───────────────────────────▼────────────────────────────┐
│               STANDALONE NUITKA EXECUTABLE             │
│  - Compiled into single Windows binary (zemen-pos.exe) │
│  - Embedded Waitress WSGI Server on 0.0.0.0:8000       │
│  - Bundled React Assets & Mobile Activator Tool        │
└────────────────────────────────────────────────────────┘
```

---

## 📁 Repository Structure

```
├── .github/workflows/
│   └── build-executable.yml      # CI/CD: Builds React & compiles Windows .exe via Nuitka
├── activator/
│   └── index.html                # Standalone Mobile QR Activator PWA for vendor phone
├── api/
│   ├── migrations/               # Django database schema migrations
│   ├── models.py                 # Core models (Product, Sale, Table, Shift, User, Setting)
│   ├── permissions.py            # RBAC permissions (IsSuperAdminUser, IsAdminUserRole, etc.)
│   ├── serializers/              # DRF serializers (pos, sales, hr, accounting, auth)
│   ├── services/
│   │   ├── drm_service.py        # Hardware fingerprinting & HMAC-SHA256 validation
│   │   └── shift_service.py      # Automated shift rotation & grace period engine
│   ├── tests/                    # Pytest backend test suite
│   ├── urls.py                   # API route definitions
│   └── views/                    # ViewSets & API endpoints (pos, sales, reports, drm, etc.)
├── backend/
│   ├── settings.py               # Standalone-ready settings with PERSISTENT_DIR & zoneinfo
│   ├── urls.py                   # Media serving, static bundles, and SPA catch-all
│   └── wsgi.py                   # WSGI application entry
├── frontend/
│   ├── public/                   # Static icons & background graphics
│   ├── src/
│   │   ├── components/           # Modals (ProductForm, Activation, Receipt, Variant)
│   │   ├── lib/                  # axios, pdfReceiptGenerator, printUtils, salaryUtils
│   │   ├── locales/              # en.json and ti.json translations
│   │   ├── pages/                # POS, Tables, MySales, Settings, Login, Onboarding
│   │   │   └── admin/            # Dashboard, Products, ProductDetailReport, Reports, HR...
│   │   └── store/                # Zustand stores (authStore, cartStore, venueStore, themeStore)
│   └── package.json              # Vite & React dependencies
├── run.py                        # Standalone runner with auto-migration & browser launch
├── requirements.txt              # Backend runtime, compilation, and test dependencies
└── manage.py                     # Django administrative utility
```

---

## 🚀 Getting Started (Development)

### Prerequisites
- **Python 3.11+**
- **Node.js 20+ or 22 LTS** & **npm**

### 1. Backend Setup
```bash
# Clone the repository
git clone https://github.com/your-username/cafe_pos.git
cd cafe_pos

# Create and activate virtual environment
python -m venv venv
# On Windows:
.\venv\Scripts\activate
# On Linux/macOS:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Apply database migrations
python manage.py migrate

# (Optional) Run test suite
pytest -v
```

### 2. Frontend Setup
```bash
# From project root, navigate to frontend
cd frontend

# Install dependencies
npm install --legacy-peer-deps

# Start Vite development server
npm run dev
```

### 3. Launching the App
1. Start the Django backend:
   ```bash
   python manage.py runserver 127.0.0.1:8000
   ```
2. Open your browser to `http://localhost:5173/` (Vite) or `http://localhost:8000/`.
3. Complete the initial onboarding wizard to name your establishment and configure the master super-admin account.

---

## 📦 Building the Standalone Executable (.exe)

### Option A: Automated GitHub Actions Build (Recommended)
Every push to `main` or `master` automatically triggers `.github/workflows/build-executable.yml`:
1. Installs frontend dependencies and builds the production React bundle (`npm run build`).
2. Runs the full backend test suite (`pytest -v`).
3. Compiles the entire system into a single executable `zemen-pos.exe` using Nuitka on `windows-latest`.
4. Uploads the zip archive to the **Artifacts** section of the GitHub Actions run summary.

### Option B: Local Windows Build via PowerShell
Ensure you have MinGW64 or MSVC installed on your Windows development PC:
```powershell
# 1. Build the frontend production bundle
cd frontend
npm run build
cd ..

# 2. Compile via Nuitka
python -m nuitka `
    --standalone `
    --onefile `
    --enable-plugin=django `
    --django-settings-module=backend.settings `
    --include-data-dir=frontend/dist=frontend/dist `
    --include-data-dir=activator=activator `
    --include-package=django `
    --include-package-data=django `
    --include-package=rest_framework `
    --include-package-data=rest_framework `
    --include-package=rest_framework_simplejwt `
    --include-package=corsheaders `
    --include-package=waitress `
    --include-package=api `
    --include-package-data=api `
    --include-package=backend `
    --include-package-data=backend `
    --include-module=sqlite3 `
    --windows-console-mode=force `
    --assume-yes-for-downloads `
    --output-dir=build_output `
    --output-filename=zemen-pos.exe `
    run.py
```
The compiled executable will be located at `build_output/zemen-pos.exe`.

---

## 📱 Hardware Activation Workflow

When deployed on a customer machine:

1. **Trial Mode**: The customer can add up to 5 products and 2 portions per product.
2. **Limit Trigger**: Attempting to add a 6th product or 3rd portion opens the **Hardware License Activation** modal.
3. **Screen QR Code**: The screen displays an offline QR code containing the `Machine ID` and a one-time `Nonce`.
4. **Mobile Activation Tool**:
   - Open `activator/index.html` on your mobile phone browser (installable as an offline PWA).
   - Tap **Open Camera Scanner** and scan the QR code on the customer's POS screen.
   - The phone generates an offline HMAC-SHA256 key: `XXXX-XXXX-XXXX-XXXX`.
5. **Unlock**: Type the 16-character key into the customer's POS modal and tap **Activate Lifetime License**. The machine is permanently activated, the nonce is consumed, and all limits are removed forever.

---

## 🧪 Testing

The backend is backed by an automated test suite covering authentication, role isolation, table routing, portion math, shift evaluation, reports, and DRM:

```bash
# Run all tests
pytest -v

# Run specific suites
pytest api/tests/test_drm.py -v          # Hardware DRM & nonce validation
pytest api/tests/test_accounting.py -v   # Shifts & 30-min grace period
pytest api/tests/test_permissions.py -v  # Role-based access control
pytest api/tests/test_sales.py -v        # Checkout & server sales isolation
pytest api/tests/test_pos_inventory.py -v# Portions & stock deduction
```

---

## 🔒 User Roles & Permissions

| Role | Access Level | Permissions |
| :--- | :--- | :--- |
| **Super Admin** | Full Master Access | Unrestricted CRUD, DRM activation, user onboarding, shift scheduler, and report access. |
| **Admin** | Inspection & Analytics | Full read-only access to all reports, Z-reports, and catalog data. Mutating CRUD operations are blocked with `403 Forbidden`. |
| **Manager** | Front-of-House Lead | PIN authorization for voids, table overrides, and sales management. |
| **Waitstaff** | Server Terminal | Place table orders, manage assigned tables, table handover, and view personal sales (`/my-sales`). Blocked from back-office admin. |
| **Cashier** | Checkout Terminal | Quick walk-in checkout, billiards sales, table settlements, and personal sales (`/my-sales`). Blocked from back-office admin. |

---

## 📄 License
Proprietary software. Developed for offline hospitality operations. All rights reserved.
```

---

### Git Commit Message
```text
docs(readme): add comprehensive documentation covering architecture, Nuitka build, and DRM

- Document tech stack, repository structure, and development setup
- Detail offline QR mobile activation workflow and trial limitations
- Add instructions for automated GitHub Actions and local Windows Nuitka compilation
- Provide user roles matrix and automated pytest testing commands
