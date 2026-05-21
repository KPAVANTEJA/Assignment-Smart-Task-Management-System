# TaskFlow – Smart Task Management System

A full-stack task management web application built with Flask, PostgreSQL, WebSockets, Pandas/NumPy, and a responsive HTML/CSS frontend.

---

## Features

- **Authentication** – Register, Login, Logout with hashed passwords
- **REST API** – Full CRUD for tasks (Add, Update, Delete, Get All) with filtering
- **PostgreSQL** – Persistent storage for users and tasks with proper schema
- **Analytics** – Pandas & NumPy powered stats: total, completed, pending, completion %, priority breakdown, daily trends
- **WebSockets** – Live real-time task updates and notifications via Flask-SocketIO
- **Frontend** – Clean, dark-themed responsive UI with task list, filters, modals, and analytics charts

---

## Project Structure

```
task_manager/
├── app.py              # Flask app, routes, WebSocket events
├── database.py         # SQLAlchemy models (User, Task)
├── analytics.py        # Pandas & NumPy analytics module
├── schema.sql          # PostgreSQL schema & DDL
├── requirements.txt
├── README.md
├── templates/
│   ├── login.html
│   ├── register.html
│   └── dashboard.html
└── static/
    ├── css/style.css
    └── js/app.js
```

---

## Prerequisites

- Python 3.10+
- PostgreSQL 14+

---

## Setup Steps

### 1. Clone the repository

```bash
git clone https://github.com/yourusername/task-manager.git
cd task-manager
```

### 2. Create a virtual environment

```bash
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
```

### 3. Install dependencies

```bash
pip install -r requirements.txt
```

### 4. Set up PostgreSQL

```bash
# Create the database
psql -U postgres -c "CREATE DATABASE task_manager;"

# Apply the schema
psql -U postgres -d task_manager -f schema.sql
```

### 5. Configure environment variables

Create a `.env` file (or export directly):

```bash
export DATABASE_URL="postgresql://postgres:yourpassword@localhost:5432/task_manager"
export SECRET_KEY="your-random-secret-key"
```

Or on Windows:

```powershell
$env:DATABASE_URL="postgresql://postgres:yourpassword@localhost:5432/task_manager"
$env:SECRET_KEY="your-random-secret-key"
```

### 6. Run the application

```bash
python app.py
```

Visit **http://localhost:5000** in your browser.

---

## API Reference

### Auth

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Register a new user |
| POST | `/api/auth/login` | Login |
| POST | `/api/auth/logout` | Logout |
| GET  | `/api/auth/me` | Get current user |

**Register / Login payload:**
```json
{ "name": "Jane", "email": "jane@example.com", "password": "secret123" }
```

### Tasks

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET    | `/api/tasks` | Get all tasks (supports `?status=` & `?priority=`) |
| POST   | `/api/tasks` | Create a task |
| GET    | `/api/tasks/:id` | Get single task |
| PUT    | `/api/tasks/:id` | Update task |
| DELETE | `/api/tasks/:id` | Delete task |

**Task payload:**
```json
{
  "title": "Fix login bug",
  "description": "Optional details",
  "priority": "high",     // low | medium | high
  "status": "pending"     // pending | in_progress | completed
}
```

### Analytics

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/analytics` | Get task analytics for current user |

---

## WebSocket Events

| Event | Direction | Payload |
|-------|-----------|---------|
| `connected` | Server → Client | `{ message }` |
| `task_added` | Server → Client | Task object |
| `task_updated` | Server → Client | Task object |
| `task_deleted` | Server → Client | `{ id }` |
| `analytics_update` | Server → Client | Analytics object |
| `ping` | Client → Server | — |
| `pong` | Server → Client | `{ time }` |

---

## Evaluation Criteria Coverage

| Criteria | Coverage |
|----------|----------|
| Flask & REST APIs (25) | Full CRUD, auth routes, error handling, filtering |
| PostgreSQL Integration (20) | User + Task tables, FK, indexes, trigger |
| Code Quality (20) | Modular files, docstrings, validation, clean structure |
| Pandas & NumPy Usage (15) | DataFrame analytics, NumPy calculations, trend analysis |
| WebSocket Feature (10) | Real-time task & analytics updates via Flask-SocketIO |
| Frontend UI (10) | Responsive dark UI, charts, modals, live notifications |

---

## Production Deployment

```bash
gunicorn --worker-class eventlet -w 1 app:app
```

> Use 1 worker with `eventlet` for WebSocket support.

---

## License

MIT
