require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const { Pool } = require("pg");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL ? { rejectUnauthorized: false } : false
});

const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

app.get("/api/health", asyncHandler(async (_req, res) => {
  if (!process.env.DATABASE_URL) {
    return res.json({ status: "ok", database: "not-configured", message: "Add DATABASE_URL to .env to enable database features." });
  }
  await pool.query("SELECT 1");
  res.json({ status: "ok", database: "connected" });
}));

app.get("/api/flights", asyncHandler(async (req, res) => {
  const { from = "", to = "", date = "", passengers = "1" } = req.query;
  const values = [];
  let sql = `SELECT f.*, 
    (SELECT COUNT(*)::int FROM seats s WHERE s.flight_id=f.id AND s.is_booked=false) AS available_seats
    FROM flights f WHERE f.is_active=true`;
  if (from.trim()) { values.push(`%${from.trim()}%`); sql += ` AND (f.origin ILIKE $${values.length} OR f.origin_code ILIKE $${values.length})`; }
  if (to.trim()) { values.push(`%${to.trim()}%`); sql += ` AND (f.destination ILIKE $${values.length} OR f.destination_code ILIKE $${values.length})`; }
  if (date) { values.push(date); sql += ` AND f.departure::date = $${values.length}::date`; }
  values.push(Math.max(1, Math.min(9, Number(passengers) || 1)));
  sql += ` AND (SELECT COUNT(*) FROM seats s WHERE s.flight_id=f.id AND s.is_booked=false) >= $${values.length}`;
  sql += " ORDER BY f.departure ASC";
  const result = await pool.query(sql, values);
  res.json(result.rows);
}));

app.get("/api/flights/:id/seats", asyncHandler(async (req, res) => {
  const result = await pool.query(
    "SELECT id, seat_number, seat_class, price, is_booked FROM seats WHERE flight_id=$1 ORDER BY seat_number",
    [req.params.id]
  );
  res.json(result.rows);
}));

app.post("/api/bookings", asyncHandler(async (req, res) => {
  const { flightId, seatIds, passenger, paymentMethod } = req.body;
  if (!flightId || !Array.isArray(seatIds) || seatIds.length < 1 || seatIds.length > 9 ||
      !passenger?.fullName || !passenger?.email || !passenger?.phone) {
    return res.status(400).json({ error: "Please provide a flight, 1–9 seats, passenger name, email and phone." });
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const seats = await client.query(
      "SELECT * FROM seats WHERE id = ANY($1::int[]) AND flight_id=$2 AND is_booked=false FOR UPDATE",
      [seatIds.map(Number), Number(flightId)]
    );
    if (seats.rows.length !== seatIds.length) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "One or more selected seats are no longer available. Please choose again." });
    }
    const flightResult = await client.query("SELECT * FROM flights WHERE id=$1 AND is_active=true", [flightId]);
    if (!flightResult.rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Flight not found." });
    }
    const total = seats.rows.reduce((sum, seat) => sum + Number(seat.price), 0);
    const pnr = "SKY" + Math.random().toString(36).slice(2, 8).toUpperCase();
    const bookingResult = await client.query(
      `INSERT INTO bookings (pnr, flight_id, passenger_name, passenger_email, passenger_phone, total_amount, payment_method, payment_status, booking_status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'PAID','CONFIRMED') RETURNING *`,
      [pnr, flightId, passenger.fullName.trim(), passenger.email.trim(), passenger.phone.trim(), total, paymentMethod || "Demo Card"]
    );
    const booking = bookingResult.rows[0];
    for (const seat of seats.rows) {
      await client.query("INSERT INTO booking_seats (booking_id, seat_id) VALUES ($1,$2)", [booking.id, seat.id]);
      await client.query("UPDATE seats SET is_booked=true WHERE id=$1", [seat.id]);
    }
    await client.query("COMMIT");
    res.status(201).json({ booking, flight: flightResult.rows[0], seats: seats.rows, message: "Demo payment successful. E-ticket generated." });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}));

app.get("/api/bookings/:pnr", asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT b.*, f.airline, f.flight_number, f.origin, f.origin_code, f.destination, f.destination_code, f.departure, f.arrival,
      COALESCE(json_agg(json_build_object('seat_number',s.seat_number,'seat_class',s.seat_class))
      FILTER (WHERE s.id IS NOT NULL), '[]') AS seats
     FROM bookings b JOIN flights f ON f.id=b.flight_id
     LEFT JOIN booking_seats bs ON bs.booking_id=b.id LEFT JOIN seats s ON s.id=bs.seat_id
     WHERE b.pnr=$1 GROUP BY b.id, f.id`,
    [req.params.pnr.toUpperCase()]
  );
  if (!result.rows.length) return res.status(404).json({ error: "Booking not found. Check the PNR and try again." });
  res.json(result.rows[0]);
}));

app.get("/api/bookings", asyncHandler(async (req, res) => {
  const email = String(req.query.email || "").trim();
  if (!email) return res.status(400).json({ error: "Enter the passenger email address." });
  const result = await pool.query(
    `SELECT b.*, f.airline, f.flight_number, f.origin, f.origin_code, f.destination, f.destination_code, f.departure, f.arrival,
      COALESCE(json_agg(json_build_object('seat_number',s.seat_number)) FILTER (WHERE s.id IS NOT NULL), '[]') AS seats
     FROM bookings b JOIN flights f ON f.id=b.flight_id
     LEFT JOIN booking_seats bs ON bs.booking_id=b.id LEFT JOIN seats s ON s.id=bs.seat_id
     WHERE lower(b.passenger_email)=lower($1) GROUP BY b.id, f.id ORDER BY b.created_at DESC`,
    [email]
  );
  res.json(result.rows);
}));

app.post("/api/bookings/:pnr/cancel", asyncHandler(async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const found = await client.query("SELECT * FROM bookings WHERE pnr=$1 FOR UPDATE", [req.params.pnr.toUpperCase()]);
    if (!found.rows.length) { await client.query("ROLLBACK"); return res.status(404).json({ error: "Booking not found." }); }
    if (found.rows[0].booking_status === "CANCELLED") { await client.query("ROLLBACK"); return res.status(409).json({ error: "This booking is already cancelled." }); }
    await client.query("UPDATE bookings SET booking_status='CANCELLED' WHERE id=$1", [found.rows[0].id]);
    await client.query("UPDATE seats SET is_booked=false WHERE id IN (SELECT seat_id FROM booking_seats WHERE booking_id=$1)", [found.rows[0].id]);
    await client.query("COMMIT");
    res.json({ message: "Booking cancelled. This is a prototype; no real refund was processed." });
  } catch (e) { await client.query("ROLLBACK"); throw e; }
  finally { client.release(); }
}));

app.get("/api/admin/summary", asyncHandler(async (req, res) => {
  if (process.env.ADMIN_KEY && req.headers["x-admin-key"] !== process.env.ADMIN_KEY) {
    return res.status(401).json({ error: "Invalid admin key." });
  }
  const [flights, bookings, revenue] = await Promise.all([
    pool.query("SELECT COUNT(*)::int AS count FROM flights"),
    pool.query("SELECT COUNT(*)::int AS count FROM bookings"),
    pool.query("SELECT COALESCE(SUM(total_amount),0)::numeric(12,2) AS total FROM bookings WHERE payment_status='PAID' AND booking_status='CONFIRMED'")
  ]);
  res.json({ flights: flights.rows[0].count, bookings: bookings.rows[0].count, revenue: revenue.rows[0].total });
}));

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: "Server error. Check the terminal logs and database configuration." });
});

app.listen(PORT, "0.0.0.0", () => console.log(`SKYLINK server running on port ${PORT}`));
