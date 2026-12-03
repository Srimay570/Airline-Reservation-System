CREATE TABLE IF NOT EXISTS flights (
  id SERIAL PRIMARY KEY,
  airline VARCHAR(100) NOT NULL,
  flight_number VARCHAR(20) NOT NULL,
  origin VARCHAR(100) NOT NULL,
  origin_code VARCHAR(5) NOT NULL,
  destination VARCHAR(100) NOT NULL,
  destination_code VARCHAR(5) NOT NULL,
  departure TIMESTAMP NOT NULL,
  arrival TIMESTAMP NOT NULL,
  duration VARCHAR(30) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (flight_number, departure)
);

CREATE TABLE IF NOT EXISTS seats (
  id SERIAL PRIMARY KEY,
  flight_id INTEGER NOT NULL REFERENCES flights(id) ON DELETE CASCADE,
  seat_number VARCHAR(5) NOT NULL,
  seat_class VARCHAR(20) NOT NULL DEFAULT 'Economy',
  price NUMERIC(10,2) NOT NULL,
  is_booked BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (flight_id, seat_number)
);

CREATE TABLE IF NOT EXISTS bookings (
  id SERIAL PRIMARY KEY,
  pnr VARCHAR(12) NOT NULL UNIQUE,
  flight_id INTEGER NOT NULL REFERENCES flights(id),
  passenger_name VARCHAR(150) NOT NULL,
  passenger_email VARCHAR(200) NOT NULL,
  passenger_phone VARCHAR(30) NOT NULL,
  total_amount NUMERIC(10,2) NOT NULL,
  payment_method VARCHAR(40) NOT NULL DEFAULT 'Demo Card',
  payment_status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  booking_status VARCHAR(20) NOT NULL DEFAULT 'CONFIRMED',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS booking_seats (
  booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  seat_id INTEGER NOT NULL REFERENCES seats(id),
  PRIMARY KEY (booking_id, seat_id),
  UNIQUE (seat_id)
);

INSERT INTO flights (airline, flight_number, origin, origin_code, destination, destination_code, departure, arrival, duration)
VALUES
('SkyLink Airways','SL 101','Kolkata','CCU','Delhi','DEL', CURRENT_DATE + TIME '07:30', CURRENT_DATE + TIME '09:55','2h 25m'),
('SkyLink Airways','SL 205','Kolkata','CCU','Mumbai','BOM', CURRENT_DATE + TIME '10:15', CURRENT_DATE + TIME '13:10','2h 55m'),
('SkyLink Airways','SL 309','Delhi','DEL','Bengaluru','BLR', CURRENT_DATE + TIME '14:00', CURRENT_DATE + TIME '16:50','2h 50m'),
('SkyLink Airways','SL 411','Mumbai','BOM','Kolkata','CCU', CURRENT_DATE + TIME '18:20', CURRENT_DATE + TIME '20:55','2h 35m')
ON CONFLICT (flight_number, departure) DO NOTHING;

INSERT INTO seats (flight_id, seat_number, seat_class, price)
SELECT f.id, seat_no,
       CASE WHEN left(seat_no,1) IN ('1','2') THEN 'Business' ELSE 'Economy' END,
       CASE WHEN left(seat_no,1) IN ('1','2') THEN 8500 ELSE 4200 END
FROM flights f
CROSS JOIN (VALUES
('1A'),('1B'),('1C'),('1D'),('1E'),('1F'),
('2A'),('2B'),('2C'),('2D'),('2E'),('2F'),
('3A'),('3B'),('3C'),('3D'),('3E'),('3F'),
('4A'),('4B'),('4C'),('4D'),('4E'),('4F'),
('5A'),('5B'),('5C'),('5D'),('5E'),('5F'),
('6A'),('6B'),('6C'),('6D'),('6E'),('6F'),
('7A'),('7B'),('7C'),('7D'),('7E'),('7F'),
('8A'),('8B'),('8C'),('8D'),('8E'),('8F')
) AS seat_list(seat_no)
ON CONFLICT (flight_id, seat_number) DO NOTHING;
