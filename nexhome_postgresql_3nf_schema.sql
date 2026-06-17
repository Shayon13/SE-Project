-- ============================================================
-- NexHome PostgreSQL Database Schema
-- Normalized up to Third Normal Form (1NF, 2NF, 3NF)
-- ============================================================
-- How to run:
--   createdb nexhome_db
--   psql -d nexhome_db -f nexhome_postgresql_3nf_schema.sql
-- ============================================================

DROP SCHEMA IF EXISTS nexhome CASCADE;
CREATE SCHEMA nexhome;
CREATE EXTENSION IF NOT EXISTS citext WITH SCHEMA public;
SET search_path TO nexhome, public;

-- ============================================================
-- 1. LOOKUP / REFERENCE TABLES
-- These remove repeated text values and help maintain 3NF.
-- ============================================================

CREATE TABLE themes (
    theme_id      SMALLSERIAL PRIMARY KEY,
    theme_name    VARCHAR(10) NOT NULL UNIQUE,
    CONSTRAINT chk_theme_name CHECK (theme_name IN ('dark', 'light'))
);

CREATE TABLE device_types (
    device_type_id SMALLSERIAL PRIMARY KEY,
    type_name      VARCHAR(30) NOT NULL UNIQUE,
    default_icon   VARCHAR(10) NOT NULL
);

CREATE TABLE rooms (
    room_id          BIGSERIAL PRIMARY KEY,
    room_name        VARCHAR(100) NOT NULL UNIQUE,
    icon             VARCHAR(10) NOT NULL DEFAULT '🏠',
    current_temp_c   NUMERIC(4,1) NOT NULL DEFAULT 25.0,
    current_humidity SMALLINT NOT NULL DEFAULT 60,
    CONSTRAINT chk_room_humidity CHECK (current_humidity BETWEEN 0 AND 100)
);

CREATE TABLE schedule_actions (
    action_id    SMALLSERIAL PRIMARY KEY,
    action_name  VARCHAR(20) NOT NULL UNIQUE,
    CONSTRAINT chk_action_name CHECK (action_name IN ('on', 'off'))
);

CREATE TABLE days_of_week (
    day_id     SMALLINT PRIMARY KEY,
    day_code   VARCHAR(3) NOT NULL UNIQUE,
    day_name   VARCHAR(10) NOT NULL UNIQUE,
    sort_order SMALLINT NOT NULL UNIQUE,
    CONSTRAINT chk_day_id CHECK (day_id BETWEEN 1 AND 7)
);

CREATE TABLE security_modes (
    security_mode_id SMALLSERIAL PRIMARY KEY,
    mode_name        VARCHAR(20) NOT NULL UNIQUE,
    CONSTRAINT chk_security_mode CHECK (mode_name IN ('ARMED', 'AWAY', 'DISARMED'))
);

CREATE TABLE alert_types (
    alert_type_id SMALLSERIAL PRIMARY KEY,
    type_name     VARCHAR(20) NOT NULL UNIQUE,
    CONSTRAINT chk_alert_type CHECK (type_name IN ('critical', 'warning'))
);

CREATE TABLE activity_types (
    activity_type_id SMALLSERIAL PRIMARY KEY,
    type_name        VARCHAR(20) NOT NULL UNIQUE,
    CONSTRAINT chk_activity_type CHECK (type_name IN ('on', 'off', 'sched', 'alert', 'info'))
);

-- ============================================================
-- 2. USERS
-- ============================================================

CREATE TABLE users (
    user_id       BIGSERIAL PRIMARY KEY,
    username      CITEXT NOT NULL UNIQUE,
    email         CITEXT NOT NULL UNIQUE,
    display_name  VARCHAR(120) NOT NULL,
    password_hash VARCHAR(256) NOT NULL,
    theme_id      SMALLINT NOT NULL REFERENCES themes(theme_id),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================
-- 3. DEVICES
-- Common device data is stored in devices.
-- Type-specific data is stored in separate setting tables.
-- This avoids storing AC temperature for lights, fan speed for cameras, etc.
-- ============================================================

CREATE TABLE devices (
    device_id         BIGSERIAL PRIMARY KEY,
    device_name       VARCHAR(120) NOT NULL,
    device_type_id    SMALLINT NOT NULL REFERENCES device_types(device_type_id),
    room_id           BIGINT NOT NULL REFERENCES rooms(room_id) ON UPDATE CASCADE,
    icon              VARCHAR(10) NOT NULL DEFAULT '🔌',
    is_on             BOOLEAN NOT NULL DEFAULT FALSE,
    rated_power_watts INTEGER NOT NULL DEFAULT 60,
    live_watts        INTEGER NOT NULL DEFAULT 0,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_rated_power CHECK (rated_power_watts > 0),
    CONSTRAINT chk_live_watts CHECK (live_watts >= 0),
    CONSTRAINT uq_device_per_room UNIQUE (room_id, device_name)
);

CREATE TABLE light_settings (
    device_id  BIGINT PRIMARY KEY REFERENCES devices(device_id) ON DELETE CASCADE,
    brightness SMALLINT NOT NULL DEFAULT 100,
    CONSTRAINT chk_light_brightness CHECK (brightness BETWEEN 1 AND 100)
);

CREATE TABLE fan_settings (
    device_id BIGINT PRIMARY KEY REFERENCES devices(device_id) ON DELETE CASCADE,
    speed     SMALLINT NOT NULL DEFAULT 3,
    CONSTRAINT chk_fan_speed CHECK (speed BETWEEN 1 AND 5)
);

CREATE TABLE ac_settings (
    device_id     BIGINT PRIMARY KEY REFERENCES devices(device_id) ON DELETE CASCADE,
    temperature_c SMALLINT NOT NULL DEFAULT 24,
    CONSTRAINT chk_ac_temperature CHECK (temperature_c BETWEEN 16 AND 30)
);

-- ============================================================
-- 4. SCHEDULES
-- schedule_days fixes the old JSON/list style days field.
-- One schedule can run on many days, and one day can belong to many schedules.
-- ============================================================

CREATE TABLE schedules (
    schedule_id BIGSERIAL PRIMARY KEY,
    schedule_name VARCHAR(120) NOT NULL,
    device_id   BIGINT NOT NULL REFERENCES devices(device_id) ON DELETE CASCADE,
    action_id   SMALLINT NOT NULL REFERENCES schedule_actions(action_id),
    run_time    TIME NOT NULL,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE schedule_days (
    schedule_id BIGINT NOT NULL REFERENCES schedules(schedule_id) ON DELETE CASCADE,
    day_id      SMALLINT NOT NULL REFERENCES days_of_week(day_id),
    PRIMARY KEY (schedule_id, day_id)
);

-- ============================================================
-- 5. SECURITY AND ALERTS
-- ============================================================

CREATE TABLE security_settings (
    setting_id       SMALLINT PRIMARY KEY DEFAULT 1,
    security_mode_id SMALLINT NOT NULL REFERENCES security_modes(security_mode_id),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT single_security_setting CHECK (setting_id = 1)
);

CREATE TABLE alerts (
    alert_id      BIGSERIAL PRIMARY KEY,
    alert_type_id SMALLINT NOT NULL REFERENCES alert_types(alert_type_id),
    title         VARCHAR(120) NOT NULL,
    detail        VARCHAR(250) NOT NULL DEFAULT '',
    created_at    TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE activity_log (
    activity_id      BIGSERIAL PRIMARY KEY,
    activity_type_id SMALLINT NOT NULL REFERENCES activity_types(activity_type_id),
    activity_text    TEXT NOT NULL,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================
-- 6. ENERGY ANALYTICS
-- Hourly and weekly readings are split to avoid nullable mixed-purpose columns.
-- day label is stored once in days_of_week, not repeated in energy rows.
-- ============================================================

CREATE TABLE energy_hourly_readings (
    reading_id   BIGSERIAL PRIMARY KEY,
    reading_date DATE NOT NULL DEFAULT CURRENT_DATE,
    reading_hour SMALLINT NOT NULL,
    kwh          NUMERIC(8,3) NOT NULL DEFAULT 0,
    CONSTRAINT chk_reading_hour CHECK (reading_hour BETWEEN 0 AND 23),
    CONSTRAINT chk_hourly_kwh CHECK (kwh >= 0),
    CONSTRAINT uq_hourly_reading UNIQUE (reading_date, reading_hour)
);

CREATE TABLE energy_weekly_readings (
    reading_id      BIGSERIAL PRIMARY KEY,
    week_start_date DATE NOT NULL,
    day_id          SMALLINT NOT NULL REFERENCES days_of_week(day_id),
    kwh             NUMERIC(8,3) NOT NULL DEFAULT 0,
    CONSTRAINT chk_weekly_kwh CHECK (kwh >= 0),
    CONSTRAINT uq_weekly_reading UNIQUE (week_start_date, day_id)
);

-- ============================================================
-- 7. INDEXES
-- ============================================================

CREATE INDEX idx_devices_room_id ON devices(room_id);
CREATE INDEX idx_devices_type_id ON devices(device_type_id);
CREATE INDEX idx_schedules_device_id ON schedules(device_id);
CREATE INDEX idx_schedule_days_day_id ON schedule_days(day_id);
CREATE INDEX idx_alerts_created_at ON alerts(created_at DESC);
CREATE INDEX idx_activity_created_at ON activity_log(created_at DESC);
CREATE INDEX idx_energy_hourly_date ON energy_hourly_readings(reading_date);
CREATE INDEX idx_energy_weekly_date ON energy_weekly_readings(week_start_date);

-- ============================================================
-- 8. API-FRIENDLY VIEWS
-- These views make it easier to return data in the same shape your JS expects.
-- ============================================================

CREATE VIEW v_devices_api AS
SELECT
    d.device_id AS id,
    d.device_name AS name,
    dt.type_name AS type,
    r.room_name AS room,
    d.icon,
    d.is_on AS on,
    COALESCE(ls.brightness, 100) AS brightness,
    COALESCE(fs.speed, 3) AS speed,
    COALESCE(acs.temperature_c, 24) AS temp,
    d.rated_power_watts AS power,
    d.live_watts AS watts
FROM devices d
JOIN device_types dt ON d.device_type_id = dt.device_type_id
JOIN rooms r ON d.room_id = r.room_id
LEFT JOIN light_settings ls ON d.device_id = ls.device_id
LEFT JOIN fan_settings fs ON d.device_id = fs.device_id
LEFT JOIN ac_settings acs ON d.device_id = acs.device_id;

CREATE VIEW v_schedules_api AS
SELECT
    s.schedule_id AS id,
    s.schedule_name AS name,
    s.device_id AS "deviceId",
    sa.action_name AS action,
    TO_CHAR(s.run_time, 'HH24:MI') AS time,
    ARRAY_AGG(dw.day_code ORDER BY dw.sort_order) AS days,
    s.is_active AS active
FROM schedules s
JOIN schedule_actions sa ON s.action_id = sa.action_id
JOIN schedule_days sd ON s.schedule_id = sd.schedule_id
JOIN days_of_week dw ON sd.day_id = dw.day_id
GROUP BY s.schedule_id, s.schedule_name, s.device_id, sa.action_name, s.run_time, s.is_active;

CREATE VIEW v_rooms_api AS
SELECT
    room_name AS name,
    icon,
    current_temp_c AS temp,
    current_humidity AS humidity
FROM rooms;

CREATE VIEW v_alerts_api AS
SELECT
    a.alert_id AS id,
    at.type_name AS type,
    a.title,
    a.detail,
    TO_CHAR(a.created_at, 'HH12:MI AM') AS time,
    a.created_at
FROM alerts a
JOIN alert_types at ON a.alert_type_id = at.alert_type_id;

CREATE VIEW v_activity_api AS
SELECT
    l.activity_id AS id,
    act.type_name AS type,
    l.activity_text AS text,
    TO_CHAR(l.created_at, 'HH12:MI AM') AS time,
    l.created_at
FROM activity_log l
JOIN activity_types act ON l.activity_type_id = act.activity_type_id;

-- ============================================================
-- 9. SEED DATA
-- Based on your existing NexHome seed.py demo data.
-- ============================================================

INSERT INTO themes (theme_name) VALUES ('dark'), ('light');

INSERT INTO device_types (type_name, default_icon) VALUES
('light', '💡'),
('fan', '🌀'),
('ac', '❄️'),
('appliance', '🔌'),
('security', '📷');

INSERT INTO schedule_actions (action_name) VALUES ('on'), ('off');

INSERT INTO days_of_week (day_id, day_code, day_name, sort_order) VALUES
(1, 'Mon', 'Monday', 1),
(2, 'Tue', 'Tuesday', 2),
(3, 'Wed', 'Wednesday', 3),
(4, 'Thu', 'Thursday', 4),
(5, 'Fri', 'Friday', 5),
(6, 'Sat', 'Saturday', 6),
(7, 'Sun', 'Sunday', 7);

INSERT INTO security_modes (mode_name) VALUES ('ARMED'), ('AWAY'), ('DISARMED');
INSERT INTO alert_types (type_name) VALUES ('critical'), ('warning');
INSERT INTO activity_types (type_name) VALUES ('on'), ('off'), ('sched'), ('alert'), ('info');

INSERT INTO users (username, email, display_name, password_hash, theme_id)
VALUES (
    'admin',
    'admin@nexhome.local',
    'Admin',
    'REPLACE_WITH_WERKZEUG_HASH_FOR_admin123',
    (SELECT theme_id FROM themes WHERE theme_name = 'dark')
);

INSERT INTO rooms (room_name, icon, current_temp_c, current_humidity) VALUES
('Living Room', '🛋️', 24.0, 58),
('Bedroom', '🛏️', 26.0, 62),
('Kitchen', '🍳', 28.0, 55),
('Bathroom', '🚿', 27.0, 70),
('Garage', '🚗', 30.0, 50);

-- Devices
INSERT INTO devices (device_name, device_type_id, room_id, icon, is_on, rated_power_watts) VALUES
('Living Room Light', (SELECT device_type_id FROM device_types WHERE type_name='light'), (SELECT room_id FROM rooms WHERE room_name='Living Room'), '💡', TRUE, 60),
('Bedroom Light', (SELECT device_type_id FROM device_types WHERE type_name='light'), (SELECT room_id FROM rooms WHERE room_name='Bedroom'), '💡', FALSE, 60),
('Kitchen Light', (SELECT device_type_id FROM device_types WHERE type_name='light'), (SELECT room_id FROM rooms WHERE room_name='Kitchen'), '💡', TRUE, 60),
('Ceiling Fan', (SELECT device_type_id FROM device_types WHERE type_name='fan'), (SELECT room_id FROM rooms WHERE room_name='Living Room'), '🌀', TRUE, 75),
('Bedroom Fan', (SELECT device_type_id FROM device_types WHERE type_name='fan'), (SELECT room_id FROM rooms WHERE room_name='Bedroom'), '🌀', FALSE, 75),
('Living Room AC', (SELECT device_type_id FROM device_types WHERE type_name='ac'), (SELECT room_id FROM rooms WHERE room_name='Living Room'), '❄️', TRUE, 1500),
('Bedroom AC', (SELECT device_type_id FROM device_types WHERE type_name='ac'), (SELECT room_id FROM rooms WHERE room_name='Bedroom'), '❄️', FALSE, 1200),
('Refrigerator', (SELECT device_type_id FROM device_types WHERE type_name='appliance'), (SELECT room_id FROM rooms WHERE room_name='Kitchen'), '🧊', TRUE, 150),
('Washing Machine', (SELECT device_type_id FROM device_types WHERE type_name='appliance'), (SELECT room_id FROM rooms WHERE room_name='Bathroom'), '🫧', FALSE, 500),
('TV', (SELECT device_type_id FROM device_types WHERE type_name='appliance'), (SELECT room_id FROM rooms WHERE room_name='Living Room'), '📺', TRUE, 120),
('Front Door Camera', (SELECT device_type_id FROM device_types WHERE type_name='security'), (SELECT room_id FROM rooms WHERE room_name='Garage'), '📷', TRUE, 10),
('Smart Lock', (SELECT device_type_id FROM device_types WHERE type_name='security'), (SELECT room_id FROM rooms WHERE room_name='Garage'), '🔐', TRUE, 5);

INSERT INTO light_settings (device_id, brightness)
SELECT device_id, CASE device_name WHEN 'Living Room Light' THEN 80 ELSE 100 END
FROM devices
WHERE device_name IN ('Living Room Light', 'Bedroom Light', 'Kitchen Light');

INSERT INTO fan_settings (device_id, speed)
SELECT device_id, CASE device_name WHEN 'Bedroom Fan' THEN 2 ELSE 3 END
FROM devices
WHERE device_name IN ('Ceiling Fan', 'Bedroom Fan');

INSERT INTO ac_settings (device_id, temperature_c)
SELECT device_id, CASE device_name WHEN 'Living Room AC' THEN 22 ELSE 24 END
FROM devices
WHERE device_name IN ('Living Room AC', 'Bedroom AC');

-- Schedules with normalized days
WITH new_schedule AS (
    INSERT INTO schedules (schedule_name, device_id, action_id, run_time, is_active)
    VALUES (
        'Morning Lights',
        (SELECT device_id FROM devices WHERE device_name='Living Room Light'),
        (SELECT action_id FROM schedule_actions WHERE action_name='on'),
        '06:30',
        TRUE
    ) RETURNING schedule_id
)
INSERT INTO schedule_days (schedule_id, day_id)
SELECT schedule_id, day_id
FROM new_schedule, days_of_week
WHERE day_code IN ('Mon', 'Tue', 'Wed', 'Thu', 'Fri');

WITH new_schedule AS (
    INSERT INTO schedules (schedule_name, device_id, action_id, run_time, is_active)
    VALUES (
        'Bedtime Off',
        (SELECT device_id FROM devices WHERE device_name='Bedroom Light'),
        (SELECT action_id FROM schedule_actions WHERE action_name='off'),
        '22:00',
        TRUE
    ) RETURNING schedule_id
)
INSERT INTO schedule_days (schedule_id, day_id)
SELECT schedule_id, day_id
FROM new_schedule, days_of_week
WHERE day_code IN ('Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun');

WITH new_schedule AS (
    INSERT INTO schedules (schedule_name, device_id, action_id, run_time, is_active)
    VALUES (
        'Evening Fan',
        (SELECT device_id FROM devices WHERE device_name='Ceiling Fan'),
        (SELECT action_id FROM schedule_actions WHERE action_name='on'),
        '18:00',
        TRUE
    ) RETURNING schedule_id
)
INSERT INTO schedule_days (schedule_id, day_id)
SELECT schedule_id, day_id
FROM new_schedule, days_of_week
WHERE day_code IN ('Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun');

INSERT INTO security_settings (setting_id, security_mode_id)
VALUES (1, (SELECT security_mode_id FROM security_modes WHERE mode_name='ARMED'));

INSERT INTO alerts (alert_type_id, title, detail, created_at) VALUES
((SELECT alert_type_id FROM alert_types WHERE type_name='warning'), 'Motion Detected', 'Front door camera — 7:45 AM', CURRENT_DATE + TIME '07:45'),
((SELECT alert_type_id FROM alert_types WHERE type_name='warning'), 'New Security Device Added', 'Front Door Camera installed in Garage', CURRENT_DATE + TIME '06:00'),
((SELECT alert_type_id FROM alert_types WHERE type_name='warning'), 'New Security Device Added', 'Smart Lock installed in Garage', CURRENT_DATE + TIME '06:00');

INSERT INTO activity_log (activity_type_id, activity_text, created_at) VALUES
((SELECT activity_type_id FROM activity_types WHERE type_name='on'), '<strong>Living Room Light</strong> turned ON', CURRENT_DATE + TIME '08:32'),
((SELECT activity_type_id FROM activity_types WHERE type_name='sched'), '<strong>Morning Lights</strong> schedule ran', CURRENT_DATE + TIME '06:30'),
((SELECT activity_type_id FROM activity_types WHERE type_name='alert'), '<strong>Motion</strong> detected at Front Door', CURRENT_DATE + TIME '07:45'),
((SELECT activity_type_id FROM activity_types WHERE type_name='off'), '<strong>Bedroom AC</strong> turned OFF', CURRENT_DATE + TIME '07:00'),
((SELECT activity_type_id FROM activity_types WHERE type_name='alert'), '🔐 <strong>Security device</strong> "Front Door Camera" added to Garage', CURRENT_DATE + TIME '06:00');

-- Energy seed data
INSERT INTO energy_hourly_readings (reading_hour, kwh) VALUES
(0,0.3),(1,0.2),(2,0.2),(3,0.2),(4,0.4),(5,0.8),
(6,1.2),(7,1.5),(8,1.3),(9,1.0),(10,0.9),(11,0.8),
(12,1.0),(13,1.1),(14,1.0),(15,0.9),(16,1.0),(17,1.4),
(18,1.6),(19,1.8),(20,1.7),(21,1.4),(22,1.0),(23,0.6);

INSERT INTO energy_weekly_readings (week_start_date, day_id, kwh)
SELECT DATE_TRUNC('week', CURRENT_DATE)::DATE, day_id, value::NUMERIC(8,3)
FROM (VALUES
    ('Mon',8.4),('Tue',9.1),('Wed',10.2),('Thu',8.7),('Fri',12.4),('Sat',14.1),('Sun',11.3)
) AS seed(day_code, value)
JOIN days_of_week USING (day_code);

-- ============================================================
-- 10. QUICK TEST QUERIES
-- ============================================================
-- SELECT * FROM v_devices_api ORDER BY id;
-- SELECT * FROM v_schedules_api ORDER BY id;
-- SELECT * FROM v_rooms_api;
-- SELECT * FROM v_alerts_api ORDER BY created_at DESC;
-- SELECT * FROM v_activity_api ORDER BY created_at DESC;
