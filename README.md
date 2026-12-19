# Athenaeum — Library Management System (LMS)

A modern, full-stack **Library Management System** built with **Python, Django, Django REST Framework, React.js, Tailwind CSS, Lucide React, Recharts, JWT Authentication, and MySQL**.

---

## Architecture & Project Structure

```text
Library management system/
├── README.md
├── .gitignore
├── backend/
│   ├── .env.example
│   ├── requirements.txt
│   ├── manage.py
│   ├── lms_project/          # Django project settings, JWT config, root URLs, pagination
│   ├── accounts/             # User (Admin/Librarian/Student), Student, Librarian models & auth APIs
│   ├── catalog/              # Category, Author, Book models & inventory APIs
│   ├── circulation/          # BookIssue, BookReturn, Reservation, Fine, Transaction, Dashboard & Reports APIs
│   └── media/covers/         # Uploaded & seeded book cover images
└── frontend/
    ├── package.json
    ├── vite.config.js
    ├── index.html
    └── src/
        ├── api/              # Axios client with JWT bearer + refresh token interceptor
        ├── context/          # AuthContext & ToastContext
        ├── components/       # Layout, Sidebar, Modal, Pagination, StatCard, Badge, ProtectedRoute
        ├── pages/            # Login, Register, Dashboard, Books, Categories/Authors, Issue & Return,
        │                     # MyBooks, Reservations, Fines, Transactions, Students, Librarians, Reports, Profile
        └── utils/            # Currency, date, and status style helpers
```

---

## Key Features

### Role-Based Access Control (JWT)
- **Admin:** Full control over librarians, students, books (add/edit/delete), categories, authors, circulation, fines (including fee waivers), transactions, dashboard analytics, and reports.
- **Librarian:** Manage book inventory, categories, authors, student records, book issuing & returns, overdue tracking, reservations, fine collection, and reports.
- **Student:** Self-register and sign in, browse and search books (title, author, category, ISBN), view book details & availability, request/cancel reservations, track borrowed books & return deadlines, and check fines & transaction history.

### Core Modules
- **11 Relational Django Models:** `User`, `Student`, `Librarian`, `Category`, `Author`, `Book`, `BookIssue`, `BookReturn`, `Reservation`, `Fine`, and `Transaction`, protected by database constraints and atomic circulation transactions.
- **Automated Circulation & Fines:** Issuing automatically decrements `available_copies` and validates borrowing limits; returning automatically restores stock, computes overdue days (`LIBRARY_FINE_PER_DAY`, default `$2.00/day`), assesses fines, and writes immutable `Transaction` ledger records.
- **Interactive Dashboard & Reports:** Monthly circulation bar charts, category distribution charts, overdue alerts, and Daily/Weekly/Monthly/Custom-Range reports with CSV export.

---

## Prerequisites

- **Python** 3.11+
- **Node.js** 18+ and **npm**
- **MySQL Server** 8.0+

---

## Setup Instructions

### 1. Create the MySQL Database

Log into MySQL and create the database:

```sql
CREATE DATABASE library_management_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### 2. Backend Setup (Django + DRF + MySQL)

```bash
cd backend

# Optional: create and activate a virtual environment
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate

pip install -r requirements.txt
```

Create `backend/.env` from `backend/.env.example` and update your MySQL credentials:

```bash
cp .env.example .env
```

Edit `backend/.env`:

```env
DJANGO_SECRET_KEY=replace-with-a-long-random-secret-key
DJANGO_DEBUG=True
DB_ENGINE=mysql
DB_NAME=library_management_db
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_HOST=127.0.0.1
DB_PORT=3306
```

Run migrations, seed sample data, and start the Django server:

```bash
python manage.py migrate
python manage.py seed_library
python manage.py runserver
```

The backend API will run at `http://127.0.0.1:8000` (health check: `http://127.0.0.1:8000/api/health/`).

### 3. Frontend Setup (React + Vite + Tailwind CSS)

```bash
cd frontend
npm install
npm run dev
```

The frontend dev server will run at `http://localhost:5173` and proxies `/api` and `/media` to `http://127.0.0.1:8000`.

---

## Demo Credentials (created by `seed_library`)

| Role | Username | Password |
| --- | --- | --- |
| **Admin** | `admin` | `Admin@1234` |
| **Librarian** | `librarian1` | `Librarian@1234` |
| **Student** | `student1` | `Student@1234` |

---

## Running Tests

Run the Django REST API test suite (uses SQLite in-memory/test DB when `DB_ENGINE=sqlite`, or MySQL test DB if configured):

```bash
cd backend
# Windows PowerShell (without needing MySQL test DB permissions):
$env:DB_ENGINE="sqlite"; python manage.py test

# Or using MySQL directly:
python manage.py test
```

Build the React production bundle:

```bash
cd frontend
npm run build
```
