# EventHive Server

A modular RESTful backend API for **EventHive**, an event and ticket booking platform built with **Node.js**, **TypeScript (`strict: true`)**, **Express 5**, and **PostgreSQL** (`pg.Pool` with raw parameterized SQL queries).

---

## Overview & Core Features

- **Authentication & Role-Based Access Control (`attendee`, `organizer`):**
  - User registration with `bcrypt` password hashing (`10` salt rounds) and JWT-based authentication (`{ id, role }`).
  - Role enforcement (`organizer`-only event creation/management) and strict resource ownership checks (`404` existence check before `403` ownership check).
- **Public Event Browsing & Search:**
  - Public listing of all events ordered newest first (`created_at DESC`) with case-insensitive partial search (`ILIKE`) across `title` and `description`.
  - Single event details populated with nested `organizer` (`{ id, name, email }`).
- **Seat Inventory & Transaction Safety:**
  - `available_seats` initialized equal to `total_seats` on event creation and dynamically recalculated (`new_total_seats - sold`) on `total_seats` updates.
  - Event deletion blocked if confirmed bookings exist; cancelled bookings cascade delete with the event.
  - Atomic PostgreSQL transactions (`BEGIN` / `FOR UPDATE` / `COMMIT` / `ROLLBACK`) for ticket booking and cancellation, preventing race conditions and restoring seats automatically on cancel.
- **Centralized Error Handling:**
  - Custom `AppError` and Express 5 global error middleware returning consistent JSON responses without leaking stack traces or raw SQL errors.

---

## Live Deployment & Links

- **Live API Base URL:** [https://eventhive-server-sage.vercel.app](https://eventhive-server-sage.vercel.app)
- **Health Check Endpoint:** [https://eventhive-server-sage.vercel.app/health](https://eventhive-server-sage.vercel.app/health)
- **GitHub Repository:** [https://github.com/OnikTechHub/Eventhive-Server](https://github.com/OnikTechHub/Eventhive-Server)
- **Technical Interview Video:** https://drive.google.com/file/d/1rbfjxjuiplww4RX1jbG-0dynAPWdZWVn/view?usp=drive_link

---

## Tech Stack & Architecture

| Layer / Tool | Choice |
| --- | --- |
| **Runtime** | Node.js (LTS 22.x / 24.x) |
| **Language** | TypeScript (`strict: true`) |
| **Framework** | Express `5.x` |
| **Database** | PostgreSQL (NeonDB in production) via native `pg` (`Pool`) — no ORM |
| **SQL Safety** | Raw parameterized queries (`$1, $2, ...`) for every query |
| **Password Hashing** | `bcrypt` (10 salt rounds) |
| **Auth Tokens** | `jsonwebtoken` (JWT) |
| **Validation** | `zod` request validation |
| **Architecture** | Feature-based modular layered design (`route → controller → service` + `validation`) |
| **Deployment** | Vercel (`@vercel/node`) |

---

## Database Schema Summary

Tables are automatically initialized if missing (`CREATE TABLE IF NOT EXISTS`) during server startup and serverless cold starts (`initDatabase()`).

### 1. `users`
| Column | Constraints | Notes |
| --- | --- | --- |
| `id` | `SERIAL PRIMARY KEY` | Auto-increment user ID |
| `name` | `VARCHAR(150) NOT NULL` | Full display name |
| `email` | `VARCHAR(255) NOT NULL UNIQUE` | Lowercased unique login email |
| `password` | `TEXT NOT NULL` | `bcrypt` hashed password (never returned in API responses) |
| `role` | `VARCHAR(20) NOT NULL DEFAULT 'attendee' CHECK (role IN ('attendee', 'organizer'))` | Access control role |
| `created_at` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` | Auto creation timestamp |
| `updated_at` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` | Auto update timestamp |

### 2. `events`
| Column | Constraints | Notes |
| --- | --- | --- |
| `id` | `SERIAL PRIMARY KEY` | Auto-increment event ID |
| `title` | `VARCHAR(200) NOT NULL` | Event title |
| `description` | `TEXT NOT NULL` | Detailed description |
| `category` | `VARCHAR(100) NOT NULL` | Category tag (e.g., `tech`, `music`, `workshop`) |
| `date` | `TIMESTAMPTZ NOT NULL` | Scheduled date & time |
| `location` | `VARCHAR(255) NOT NULL` | Venue or online link |
| `total_seats` | `INTEGER NOT NULL CHECK (total_seats > 0)` | Maximum ticket capacity |
| `available_seats` | `INTEGER NOT NULL CHECK (available_seats >= 0)` | Current available seats (`chk_available_le_total: available_seats <= total_seats`) |
| `price` | `NUMERIC(10, 2) NOT NULL CHECK (price >= 0)` | Price per ticket |
| `organizer_id` | `INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE` | Creator user ID |
| `created_at` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` | Auto creation timestamp |
| `updated_at` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` | Updated on event updates and seat changes |

### 3. `bookings`
| Column | Constraints | Notes |
| --- | --- | --- |
| `id` | `SERIAL PRIMARY KEY` | Auto-increment booking ID |
| `event_id` | `INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE` | Linked event (`cancelled` bookings cascade delete with event) |
| `attendee_id` | `INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE` | Booking owner user ID |
| `tickets_booked` | `INTEGER NOT NULL CHECK (tickets_booked > 0)` | Number of reserved seats |
| `total_price` | `NUMERIC(10, 2) NOT NULL CHECK (total_price >= 0)` | Calculated as `tickets_booked * event.price` |
| `status` | `VARCHAR(20) NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled'))` | Booking state |
| `created_at` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` | Auto creation timestamp |
| `updated_at` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` | Updated on cancellation |

---

## Local Setup & Environment Variables

### 1. Clone & Install
```bash
git clone https://github.com/OnikTechHub/Eventhive-Server.git
cd Eventhive-Server
npm install
```

### 2. Configure Environment Variables
Create a `.env` file in the project root (see [.env.example](./.env.example)):

```env
PORT=5000
DATABASE_URL=postgresql://username:password@localhost:5432/eventhive
JWT_SECRET=your_super_secret_jwt_key
JWT_EXPIRES_IN=7d
```

| Variable | Required | Description |
| --- | --- | --- |
| `PORT` | Optional (default `5000`) | Local HTTP server port (`1–65535`) |
| `DATABASE_URL` | Required | PostgreSQL connection string (`postgres://` or `postgresql://`) |
| `JWT_SECRET` | Required | Secret key used to sign and verify JWT tokens |
| `JWT_EXPIRES_IN` | Optional (default `7d`) | JWT expiration duration (e.g., `7d`, `24h`) |

### 3. Run Locally & Build
```bash
# Development mode (hot reload with tsx)
npm run dev

# Type-check & compile TypeScript to dist/
npm run build

# Run compiled production build
npm start
```

---

## Authentication & Error Handling Rules

- **JWT Payload:** `{ "id": <user_id>, "role": "attendee" | "organizer" }`
- **Authorization Header:** Every protected endpoint accepts both formats:
  - `Authorization: Bearer <JWT_TOKEN>`
  - `Authorization: <JWT_TOKEN>`
- **Order of Checks on `:id` Endpoints:** Resource existence is checked first (`404 Not Found`), followed by ownership/permission (`403 Forbidden`).

### Response Formats

**Success Response:**
```json
{
  "success": true,
  "message": "Operation description",
  "data": {}
}
```

**Validation Error Response:**
```json
{
  "success": false,
  "message": "Validation Error",
  "errors": [
    {
      "field": "tickets_booked",
      "message": "Tickets booked must be greater than 0"
    }
  ]
}
```

**Business / Auth Error Response:**
```json
{
  "success": false,
  "message": "Insufficient available seats for this event"
}
```

### HTTP Status Codes

| Code | Meaning |
| --- | --- |
| `200` | Successful `GET`, `PATCH`, or `DELETE` request |
| `201` | Successful `POST` resource creation |
| `400` | Validation error, invalid ID/input, past event date, insufficient seats, `total_seats` below sold tickets, or deleting an event with confirmed bookings |
| `401` | Missing, malformed, expired, or invalid JWT token, or invalid login credentials |
| `403` | Valid token with insufficient role permissions, organizer booking own event, or modifying another user's resource |
| `404` | Event or booking not found |
| `409` | Duplicate email on signup or cancelling an already cancelled booking |
| `500` | Unexpected server or database error (stack traces and raw SQL errors are never exposed) |

---

## API Endpoints Documentation

Base URL (Production): `https://eventhive-server-sage.vercel.app`  
Base URL (Local): `http://localhost:5000`

> Utility endpoints: `GET /` returns `{ success: true, message: "Eventhive Server is running" }` (`200`), and `GET /health` verifies PostgreSQL connectivity (`200` / `503`).

---

### Authentication Module

#### 1. User Registration
- **Endpoint:** `POST /api/v1/auth/signup`
- **Access:** Public
- **Request Body:** (`role` is optional and defaults to `attendee`; only `attendee` or `organizer` accepted)
```json
{
  "name": "Sarah Connor",
  "email": "sarah@eventhive.com",
  "password": "securePassword123",
  "role": "organizer"
}
```
- **Success Response (`201 Created`):**
```json
{
  "success": true,
  "message": "User registered successfully",
  "data": {
    "id": 1,
    "name": "Sarah Connor",
    "email": "sarah@eventhive.com",
    "role": "organizer",
    "created_at": "2026-11-15T09:00:00.000Z",
    "updated_at": "2026-11-15T09:00:00.000Z"
  }
}
```
- **Error Cases:** `400` Validation failure · `409` Email already registered

---

#### 2. User Login
- **Endpoint:** `POST /api/v1/auth/login`
- **Access:** Public
- **Request Body:**
```json
{
  "email": "sarah@eventhive.com",
  "password": "securePassword123"
}
```
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "id": 1,
      "name": "Sarah Connor",
      "email": "sarah@eventhive.com",
      "role": "organizer"
    }
  }
}
```
- **Error Cases:** `400` Validation failure · `401` Invalid email or password (same message for both wrong email and wrong password)

---

### Events Module

#### 3. Create Event
- **Endpoint:** `POST /api/v1/events`
- **Access:** Protected (`organizer` role only)
- **Headers:** `Authorization: Bearer <JWT_TOKEN>` (or `Authorization: <JWT_TOKEN>`)
- **Request Body:** (`organizer_id` is extracted from `req.user.id`, `available_seats` is initialized equal to `total_seats`)
```json
{
  "title": "TypeScript Advanced Architecture",
  "description": "Deep dive into enterprise TS patterns and modular design.",
  "category": "tech",
  "date": "2026-12-10T10:00:00.000Z",
  "location": "Dhaka Tech Hub",
  "total_seats": 50,
  "price": 1500.00
}
```
- **Success Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Event created successfully",
  "data": {
    "id": 1,
    "title": "TypeScript Advanced Architecture",
    "description": "Deep dive into enterprise TS patterns and modular design.",
    "category": "tech",
    "date": "2026-12-10T10:00:00.000Z",
    "location": "Dhaka Tech Hub",
    "total_seats": 50,
    "available_seats": 50,
    "price": "1500.00",
    "organizer_id": 1,
    "created_at": "2026-11-15T10:30:00.000Z",
    "updated_at": "2026-11-15T10:30:00.000Z"
  }
}
```
- **Error Cases:** `400` Validation failure · `401` Unauthorized · `403` Forbidden (not an organizer)

---

#### 4. Get All Events
- **Endpoint:** `GET /api/v1/events` (optional query: `GET /api/v1/events?search=TypeScript`)
- **Access:** Public
- **Query Parameters:**
  - `search` *(optional)*: Case-insensitive partial match (`ILIKE`) on `title` or `description`. Omitting `search` returns all events ordered by `created_at DESC`.
- **Success Response (`200 OK`):** (`data: []` when no events match)
```json
{
  "success": true,
  "message": "Events retrieved successfully",
  "data": [
    {
      "id": 1,
      "title": "TypeScript Advanced Architecture",
      "description": "Deep dive into enterprise TS patterns and modular design.",
      "category": "tech",
      "date": "2026-12-10T10:00:00.000Z",
      "location": "Dhaka Tech Hub",
      "total_seats": 50,
      "available_seats": 50,
      "price": "1500.00",
      "organizer_id": 1,
      "created_at": "2026-11-15T10:30:00.000Z",
      "updated_at": "2026-11-15T10:30:00.000Z"
    }
  ]
}
```

---

#### 5. Get Single Event by ID
- **Endpoint:** `GET /api/v1/events/:id`
- **Access:** Public
- **Path Parameter:** `id` (positive integer)
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Event retrieved successfully",
  "data": {
    "id": 1,
    "title": "TypeScript Advanced Architecture",
    "description": "Deep dive into enterprise TS patterns and modular design.",
    "category": "tech",
    "date": "2026-12-10T10:00:00.000Z",
    "location": "Dhaka Tech Hub",
    "total_seats": 50,
    "available_seats": 50,
    "price": "1500.00",
    "organizer_id": 1,
    "created_at": "2026-11-15T10:30:00.000Z",
    "updated_at": "2026-11-15T10:30:00.000Z",
    "organizer": {
      "id": 1,
      "name": "Sarah Connor",
      "email": "sarah@eventhive.com"
    }
  }
}
```
- **Error Cases:** `400` Invalid event ID · `404` Event not found

---

#### 6. Update Event
- **Endpoint:** `PATCH /api/v1/events/:id`
- **Access:** Protected (`organizer` who created the event)
- **Headers:** `Authorization: Bearer <JWT_TOKEN>` (or `Authorization: <JWT_TOKEN>`)
- **Updatable Fields:** `title`, `description`, `category`, `date`, `location`, `total_seats`, `price` *(at least one field required)*
- **Business Rules:**
  - Dynamic parameterized `SET` updates only provided fields plus `updated_at = NOW()`.
  - If `total_seats` is updated, `available_seats = new_total_seats - sold` (sum of `tickets_booked` for `confirmed` bookings). Rejected with `400` if `available_seats < 0`.
  - Updating `price` only affects future bookings; existing bookings keep their original `total_price`.
- **Request Body:**
```json
{
  "title": "TypeScript Masterclass",
  "total_seats": 60
}
```
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Event updated successfully",
  "data": {
    "id": 1,
    "title": "TypeScript Masterclass",
    "description": "Deep dive into enterprise TS patterns and modular design.",
    "category": "tech",
    "date": "2026-12-10T10:00:00.000Z",
    "location": "Dhaka Tech Hub",
    "total_seats": 60,
    "available_seats": 60,
    "price": "1500.00",
    "organizer_id": 1,
    "created_at": "2026-11-15T10:30:00.000Z",
    "updated_at": "2026-11-15T11:00:00.000Z"
  }
}
```
- **Error Cases:** `400` Validation failure / empty body / `total_seats` below sold tickets · `401` Unauthorized · `403` Not the event owner · `404` Event not found

---

#### 7. Delete Event
- **Endpoint:** `DELETE /api/v1/events/:id`
- **Access:** Protected (`organizer` who created the event)
- **Headers:** `Authorization: Bearer <JWT_TOKEN>` (or `Authorization: <JWT_TOKEN>`)
- **Business Rules:**
  - Blocked with `400` if the event has any `confirmed` bookings.
  - Otherwise deletes the event (and any `cancelled` bookings via `ON DELETE CASCADE`).
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Event deleted successfully",
  "data": null
}
```
- **Error Cases:** `400` Invalid ID / event has confirmed bookings · `401` Unauthorized · `403` Not the event owner · `404` Event not found

---

### Bookings Module

#### 8. Book Event Tickets
- **Endpoint:** `POST /api/v1/bookings`
- **Access:** Protected (`attendee` or `organizer`, except organizing own event)
- **Headers:** `Authorization: Bearer <JWT_TOKEN>` (or `Authorization: <JWT_TOKEN>`)
- **Request Body:**
```json
{
  "event_id": 1,
  "tickets_booked": 2
}
```
- **Business Rules:**
  - Rejects with `404` if event does not exist, `403` if organizer attempts to book their own event, `400` if event date has passed or `available_seats < tickets_booked`.
  - Runs in an atomic transaction (`FOR UPDATE`), calculates `total_price = event.price * tickets_booked`, decrements `available_seats`, and creates booking with `status: "confirmed"`.
- **Success Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Tickets booked successfully",
  "data": {
    "id": 1,
    "event_id": 1,
    "attendee_id": 2,
    "tickets_booked": 2,
    "total_price": "3000.00",
    "status": "confirmed",
    "created_at": "2026-11-15T11:15:00.000Z",
    "updated_at": "2026-11-15T11:15:00.000Z"
  }
}
```
- **Error Cases:** `400` Validation failure / event already passed / insufficient seats · `401` Unauthorized · `403` Organizer booking own event · `404` Event not found

---

#### 9. Get User Bookings
- **Endpoint:** `GET /api/v1/bookings`
- **Access:** Protected (any authenticated user; returns only `req.user.id`'s bookings, newest first)
- **Headers:** `Authorization: Bearer <JWT_TOKEN>` (or `Authorization: <JWT_TOKEN>`)
- **Success Response (`200 OK`):** (`data: []` when user has no bookings)
```json
{
  "success": true,
  "message": "Bookings retrieved successfully",
  "data": [
    {
      "id": 1,
      "event": {
        "id": 1,
        "title": "TypeScript Masterclass",
        "date": "2026-12-10T10:00:00.000Z",
        "location": "Dhaka Tech Hub"
      },
      "tickets_booked": 2,
      "total_price": "3000.00",
      "status": "confirmed",
      "created_at": "2026-11-15T11:15:00.000Z"
    }
  ]
}
```
- **Error Cases:** `401` Missing or invalid token

---

#### 10. Cancel Booking
- **Endpoint:** `PATCH /api/v1/bookings/:id/cancel`
- **Access:** Protected (booking owner only)
- **Headers:** `Authorization: Bearer <JWT_TOKEN>` (or `Authorization: <JWT_TOKEN>`)
- **Business Rules:**
  - Checks booking existence (`404`) and ownership (`403`).
  - Rejects with `409` if already `cancelled`, or `400` if the event date has already passed.
  - Updates booking `status` to `"cancelled"` and restores `tickets_booked` back to `events.available_seats` inside a transaction.
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Booking cancelled successfully",
  "data": {
    "id": 1,
    "event_id": 1,
    "attendee_id": 2,
    "tickets_booked": 2,
    "total_price": "3000.00",
    "status": "cancelled",
    "created_at": "2026-11-15T11:15:00.000Z",
    "updated_at": "2026-11-15T12:00:00.000Z"
  }
}
```
- **Error Cases:** `400` Invalid booking ID / event already passed · `401` Unauthorized · `403` Not the booking owner · `404` Booking not found · `409` Booking is already cancelled

---

## Folder Structure

```text
Eventhive-Server/
├── .env.example
├── .gitignore
├── LICENSE
├── README.md
├── package.json
├── package-lock.json
├── tsconfig.json
├── vercel.json
└── src/
    ├── app.ts
    ├── server.ts
    ├── config/
    │   ├── db.ts
    │   └── env.ts
    ├── middleware/
    │   ├── auth.middleware.ts
    │   └── error.middleware.ts
    ├── modules/
    │   ├── auth/
    │   │   ├── auth.controller.ts
    │   │   ├── auth.route.ts
    │   │   ├── auth.service.ts
    │   │   └── auth.validation.ts
    │   ├── event/
    │   │   ├── event.controller.ts
    │   │   ├── event.route.ts
    │   │   ├── event.service.ts
    │   │   └── event.validation.ts
    │   └── booking/
    │       ├── booking.controller.ts
    │       ├── booking.route.ts
    │       ├── booking.service.ts
    │       └── booking.validation.ts
    ├── types/
    │   └── express.d.ts
    └── utils/
        └── appError.ts
```
