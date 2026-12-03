# SKYLINK — Airline Reservation System

A full-stack student prototype built with HTML, CSS, JavaScript, Node.js, Express and PostgreSQL (Neon-ready).

## Features
- Flight search by origin, destination and date
- Live seat availability and seat selection
- Passenger details and demo payment flow
- Booking confirmation with unique PNR / e-ticket view
- Retrieve bookings by PNR or passenger email
- Booking cancellation (prototype; no real refund)
- Basic admin summary API protected by an optional demo key
- Responsive interface for desktop and mobile

## Important prototype limitations
- Payment is simulated. No real payment gateway is connected and no money is charged.
- This is an academic demonstration, not a production airline system.
- Customer accounts/login are intentionally not included.
- The admin summary API is a basic demo endpoint, not a complete secure admin portal.
- Seed flights use the database server's current date. Run the database initializer again only if you need to recreate the initial sample data; it does not delete existing records.

## Requirements
- Node.js 18 or newer
- npm
- A PostgreSQL database. Neon is recommended for cloud hosting.

## Run locally (Windows 11 / VS Code)

1. Extract the ZIP and open the `AirlineReservationSystem` folder in VS Code.
2. Open Terminal → New Terminal.
3. Install packages:

   ```powershell
   npm install
   ```

4. Copy `.env.example` to `.env` in the project root. In PowerShell:

   ```powershell
   Copy-Item .env.example .env
   ```

5. Create a free PostgreSQL database in Neon (or use an existing PostgreSQL database). Copy its connection string into `.env` as `DATABASE_URL`. Keep `?sslmode=require` in the connection string.
6. Initialize the database tables and sample flights:

   ```powershell
   npm run db:init
   ```

7. Start the app:

   ```powershell
   npm start
   ```

8. Open **http://localhost:3000** in your browser.

To stop the server, press `Ctrl + C` in the VS Code terminal.

## Database configuration

Your `.env` should look like:

```env
DATABASE_URL=postgresql://...your-Neon-connection-string...
PORT=3000
NODE_ENV=development
ADMIN_KEY=your-own-demo-admin-key
```

Do not share `.env`, passwords, or the database connection string. Never upload `.env` to GitHub.

## Deploy to Render

1. Push this project to a GitHub repository (excluding `.env` and `node_modules`).
2. In Render, create **New → Web Service** and connect the repository.
3. Runtime: Node. Build command: `npm install`. Start command: `npm start`.
4. In Render → Environment, add `DATABASE_URL` with your Neon connection string, `NODE_ENV=production`, and (optionally) `ADMIN_KEY`.
5. Deploy. In the Render shell or a local terminal configured with the same `DATABASE_URL`, run `npm run db:init` once to create the schema and sample data. Do not repeatedly run destructive setup scripts; this initializer uses `IF NOT EXISTS` and safe sample inserts.
6. Open the Render service URL.

## API overview

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Server/database health |
| GET | `/api/flights?from=Kolkata&to=Delhi&date=YYYY-MM-DD&passengers=1` | Search flights |
| GET | `/api/flights/:id/seats` | Seat availability |
| POST | `/api/bookings` | Create booking and demo payment |
| GET | `/api/bookings/:pnr` | Retrieve booking by PNR |
| GET | `/api/bookings?email=...` | Retrieve bookings by email |
| POST | `/api/bookings/:pnr/cancel` | Cancel booking |
| GET | `/api/admin/summary` | Admin summary; send `x-admin-key` header if `ADMIN_KEY` is configured |

## Troubleshooting

- **`DATABASE_URL is missing`**: ensure `.env` exists in the root and contains the Neon connection string.
- **`password authentication failed` / connection error**: re-copy the Neon connection string; ensure the password is correct and SSL mode is enabled.
- **`relation "flights" does not exist`**: run `npm run db:init`.
- **No flights found**: sample flights are dated to the database's current date. Search using today's date in the database timezone, or add flights using SQL.
- **Port already in use**: set a different `PORT` in `.env`, e.g. `PORT=3001`, then open that port in the browser.
