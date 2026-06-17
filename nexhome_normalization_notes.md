# NexHome PostgreSQL Database Normalization Notes

This database design converts the current NexHome SQLite/SQLAlchemy structure into a PostgreSQL schema normalized up to **Third Normal Form (3NF)**.

## Main Problems Fixed

1. `schedules.days` was stored as JSON/text.  
   Fixed by creating `schedule_days(schedule_id, day_id)`.

2. `devices.room` was stored as repeated text.  
   Fixed by creating `rooms` and using `devices.room_id`.

3. `devices.type`, `schedule.action`, `alerts.type`, `activity_log.type`, and `security_settings.mode` were stored as repeated text.  
   Fixed by creating lookup/reference tables.

4. `energy_data` mixed hourly and weekly data in one table with nullable columns.  
   Fixed by creating `energy_hourly_readings` and `energy_weekly_readings`.

5. Device-specific fields were mixed into one table: brightness, fan speed, and AC temperature.  
   Fixed by splitting them into `light_settings`, `fan_settings`, and `ac_settings`.

## 1NF

A table is in 1NF when each column contains atomic values and no repeating groups.

Applied in this design:

- No JSON list for schedule days.
- Each schedule day is stored as one row in `schedule_days`.
- Device, room, alert, activity, and energy data are stored in separate atomic fields.

## 2NF

A table is in 2NF when it is already in 1NF and every non-key field depends on the whole primary key.

Applied in this design:

- The many-to-many table `schedule_days` has a composite primary key: `(schedule_id, day_id)`.
- It contains no extra fields that depend only on `schedule_id` or only on `day_id`.
- Device details stay in `devices`, while room details stay in `rooms`.

## 3NF

A table is in 3NF when it is already in 2NF and no non-key field depends on another non-key field.

Applied in this design:

- Room name, icon, temperature, and humidity are stored in `rooms`, not repeated inside `devices`.
- Device type name and default icon are stored in `device_types`, not repeated inside `devices`.
- Day labels are stored in `days_of_week`, not repeated in weekly energy rows.
- Alert type, activity type, schedule action, theme, and security mode are all stored in lookup tables.

## Important Tables

| Table | Purpose |
|---|---|
| `users` | User login/profile/theme data |
| `themes` | Dark/light theme lookup |
| `rooms` | Room details |
| `device_types` | Device category lookup |
| `devices` | Common device data |
| `light_settings` | Light brightness |
| `fan_settings` | Fan speed |
| `ac_settings` | AC temperature |
| `schedules` | Automation schedule master table |
| `schedule_days` | Days attached to each schedule |
| `security_settings` | Current security mode |
| `alerts` | Security alerts |
| `activity_log` | User/system activity log |
| `energy_hourly_readings` | Hourly energy chart data |
| `energy_weekly_readings` | Weekly energy chart data |

## PostgreSQL Driver Requirement

Add a PostgreSQL driver to `requirements.txt`, for example:

```txt
psycopg2-binary
```

Then change the Flask database URI from SQLite to PostgreSQL:

```python
app.config['SQLALCHEMY_DATABASE_URI'] = 'postgresql+psycopg2://nexhome_user:your_password@localhost:5432/nexhome_db'
```
