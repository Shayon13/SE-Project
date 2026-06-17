# 🏠 NexHome — Smart Home Management Dashboard

A full-stack smart home web application built with **Flask** (Python) and vanilla **JavaScript**.

---

## ✨ Features

| Feature | Details |
|---|---|
| 🔐 Authentication | Session-based login & registration |
| 🌙 Dark / Light Mode | Per-user theme, persisted in database |
| 👤 Profile Settings | Editable name, email, and password |
| 💡 Device Control | Lights, fans, AC, appliances, security |
| 📅 Automation | Time-based device schedules |
| 🔒 Security Center | Alerts triggered by camera/sensor addition |
| ⚡ Energy Analytics | Hourly & weekly charts, device breakdown |
| 🏠 Room Overview | Temperature & humidity per room |

---

## 📁 Project Structure

```
Project/
├── app.py              ← Flask app (entry point)
├── models.py           ← SQLAlchemy models
├── seed.py             ← Database seeder
├── requirements.txt    ← Python dependencies
├── nexhome.db          ← SQLite database (auto-created)
│
├── Template/
│   ├── auth.html       ← Login / Register page  (served at /)
│   └── index.html      ← Dashboard              (served at /home)
│
├── Static/
│   ├── api.js          ← Backend integration & auth
│   ├── app.js          ← Navigation & routing
│   ├── data.js         ← AppState (client-side state)
│   ├── dashboard.js    ← Dashboard widgets
│   ├── devices.js      ← Device control
│   ├── energy.js       ← Energy charts
│   ├── schedule.js     ← Automation schedules
│   ├── security.js     ← Security & alerts
│   └── utils.js        ← Shared helpers & theme
│
└── Style/
    ├── main.css        ← Layout, theme variables, profile panel
    ├── dashboard.css
    ├── devices.css
    ├── energy.css
    ├── schedule.css
    └── security.css
```

---

## 🚀 Setup & Run

### 1. Install Python dependencies

```bash
pip install -r requirements.txt
```

### 2. Run the application

```bash
python app.py
```

### 3. Open in browser

```
http://127.0.0.1:5000
```

---

## 🔑 Default Credentials

| Field | Value |
|---|---|
| Username | `admin` |
| Password | `admin123` |

> You can also click **Register** to create your own account.

---

## 🔄 Reset Database

To wipe and re-seed the database:

```bash
python seed.py
```

---

## 🔒 Security Alert Behaviour

Alerts are **not randomly generated**. They are created when:

1. A device of type **Security / Camera** is added via the Devices page
2. The **⚡ Simulate Alert** button is pressed on the Security page (manual testing)

The backend (`POST /api/devices`) automatically creates a persisted alert in the database whenever a security device is added, and the frontend mirrors this immediately in the UI.

---

## 🎨 Theme Toggle

- Click the **☀️ / 🌙 button** in the top-right of the dashboard to switch themes
- Or open **Profile Settings** (click your name in the sidebar) → Appearance
- Theme preference is saved to your account and restored on every login

---

## 📡 API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register` | Create account |
| POST | `/api/auth/login` | Sign in |
| POST | `/api/auth/logout` | Sign out |
| GET  | `/api/auth/me` | Current user info |
| PUT  | `/api/auth/profile` | Update name / email |
| PUT  | `/api/auth/password` | Change password |
| PUT  | `/api/auth/theme` | Save theme preference |
| GET  | `/api/devices` | List all devices |
| POST | `/api/devices` | Add device (+ auto-alert if security) |
| PUT  | `/api/devices/:id` | Update device state |
| DELETE | `/api/devices/:id` | Remove device |
| GET  | `/api/schedules` | List schedules |
| POST | `/api/schedules` | Create schedule |
| PUT  | `/api/schedules/:id` | Toggle schedule active |
| DELETE | `/api/schedules/:id` | Delete schedule |
| GET  | `/api/alerts` | List security alerts |
| POST | `/api/alerts` | Add alert |
| DELETE | `/api/alerts` | Clear all alerts |
| GET  | `/api/activity` | Activity log |
| DELETE | `/api/activity` | Clear activity log |
| GET  | `/api/rooms` | Room list with temp/humidity |
| GET  | `/api/energy` | Energy data + breakdown |
| GET  | `/api/security/mode` | Current security mode |
| PUT  | `/api/security/mode` | Set ARMED / AWAY / DISARMED |
