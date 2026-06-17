"""
NEXHOME — APP.PY
Flask REST API + session-based authentication
PostgreSQL-ready version using the normalized 3NF SQLAlchemy models.

Run:
  pip install -r requirements.txt
  python app.py

Open:
  http://127.0.0.1:5000

Default credentials after seed:
  admin / admin123
"""

import os
from functools import wraps
from datetime import datetime, date, timedelta

from dotenv import load_dotenv
from flask import Flask, jsonify, request, session, send_from_directory, Response, redirect
from flask_cors import CORS
from sqlalchemy.exc import IntegrityError

from models import (
    db,
    User, Theme,
    Device, DeviceType, Room, LightSetting, FanSetting, ACSetting,
    Schedule, ScheduleAction, DayOfWeek,
    SecuritySetting, SecurityMode,
    Alert, AlertType,
    ActivityLog, ActivityType,
    EnergyHourlyReading, EnergyWeeklyReading,
)


# ═══════════════════════════════════════════════
#  APP SETUP
# ═══════════════════════════════════════════════

load_dotenv()
BASE_DIR = os.path.dirname(os.path.abspath(__file__))

app = Flask(__name__)
app.config['SECRET_KEY'] = os.getenv('SECRET_KEY', 'nexhome-dev-secret-key')

DATABASE_URL = os.getenv(
    'DATABASE_URL',
    'postgresql+psycopg://nexhome_user:your_password@localhost:5432/nexhome_db'
)

# Some hosting platforms provide postgres:// instead of SQLAlchemy's preferred URL.
if DATABASE_URL.startswith('postgres://'):
    DATABASE_URL = DATABASE_URL.replace('postgres://', 'postgresql+psycopg://', 1)

app.config['SQLALCHEMY_DATABASE_URI'] = DATABASE_URL
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.config['SESSION_COOKIE_SAMESITE'] = 'Lax'

CORS(app, supports_credentials=True)
db.init_app(app)


# ═══════════════════════════════════════════════
#  HELPERS
# ═══════════════════════════════════════════════

def now_str():
    n = datetime.now()
    h = n.hour % 12 or 12
    m = str(n.minute).zfill(2)
    ap = 'AM' if n.hour < 12 else 'PM'
    return f'{h}:{m} {ap}'


def get_or_create(model, defaults=None, **filters):
    row = model.query.filter_by(**filters).first()
    if row:
        return row
    params = dict(filters)
    if defaults:
        params.update(defaults)
    row = model(**params)
    db.session.add(row)
    db.session.flush()
    return row


def get_theme(name='dark'):
    if name not in ('dark', 'light'):
        name = 'dark'
    return get_or_create(Theme, name=name)


def get_device_type(type_name='appliance'):
    icons = {
        'light': '💡',
        'fan': '🌀',
        'ac': '❄️',
        'appliance': '🔌',
        'security': '📷',
    }
    if type_name not in icons:
        type_name = 'appliance'
    return get_or_create(DeviceType, defaults={'default_icon': icons[type_name]}, name=type_name)


def get_room(room_name='Living Room'):
    return get_or_create(Room, name=room_name, defaults={'icon': '🏠', 'temp': 25.0, 'humidity': 60})


def get_schedule_action(action='on'):
    if action not in ('on', 'off'):
        action = 'on'
    return get_or_create(ScheduleAction, name=action)


def get_day(day_code):
    day_code = str(day_code).strip()[:3].title()
    default_days = {
        'Mon': ('Monday', 1),
        'Tue': ('Tuesday', 2),
        'Wed': ('Wednesday', 3),
        'Thu': ('Thursday', 4),
        'Fri': ('Friday', 5),
        'Sat': ('Saturday', 6),
        'Sun': ('Sunday', 7),
    }
    name, order = default_days.get(day_code, ('Monday', 1))
    return get_or_create(DayOfWeek, code=day_code, defaults={'name': name, 'sort_order': order})


def get_security_mode(mode='ARMED'):
    mode = str(mode).upper()
    if mode not in ('ARMED', 'AWAY', 'DISARMED'):
        mode = 'ARMED'
    return get_or_create(SecurityMode, name=mode)


def get_alert_type(type_name='warning'):
    if type_name not in ('critical', 'warning'):
        type_name = 'warning'
    return get_or_create(AlertType, name=type_name)


def get_activity_type(type_name='info'):
    if type_name not in ('on', 'off', 'sched', 'alert', 'info'):
        type_name = 'info'
    return get_or_create(ActivityType, name=type_name)


def week_start_today():
    today = date.today()
    return today - timedelta(days=today.weekday())


def log_activity(type_, text):
    activity_type = get_activity_type(type_)
    db.session.add(ActivityLog(activity_type=activity_type, text=text))


def login_required(f):
    """Decorator — returns 401 JSON if not logged in."""
    @wraps(f)
    def decorated(*args, **kwargs):
        if 'user_id' not in session:
            return jsonify({'error': 'Authentication required'}), 401
        return f(*args, **kwargs)
    return decorated


# ═══════════════════════════════════════════════
#  HTML PAGE SERVING
# ═══════════════════════════════════════════════

def serve_html(filename):
    html_path = os.path.join(BASE_DIR, 'Template', filename)
    if not os.path.exists(html_path):
        return jsonify({'error': 'Page not found'}), 404
    with open(html_path, 'r', encoding='utf-8') as f:
        html = f.read()
    html = html.replace('../Static/', '/Static/')
    html = html.replace('../Style/', '/Style/')
    return Response(html, mimetype='text/html')


@app.route('/')
def root():
    """Login / register page. Redirect logged-in users to dashboard."""
    if 'user_id' in session:
        return redirect('/home')
    return serve_html('auth.html')


@app.route('/home')
@app.route('/index')
def home_page():
    """Dashboard — requires authentication."""
    if 'user_id' not in session:
        return redirect('/')
    return serve_html('index.html')


# ═══════════════════════════════════════════════
#  STATIC ASSET SERVING
# ═══════════════════════════════════════════════

@app.route('/Static/<path:filename>')
def serve_js(filename):
    return send_from_directory(os.path.join(BASE_DIR, 'Static'), filename)


@app.route('/Style/<path:filename>')
def serve_css(filename):
    return send_from_directory(os.path.join(BASE_DIR, 'Style'), filename)


@app.route('/favicon.ico')
def favicon():
    return Response('', status=204)


# ═══════════════════════════════════════════════
#  API — AUTHENTICATION
# ═══════════════════════════════════════════════

@app.route('/api/auth/register', methods=['POST'])
def register():
    data = request.get_json(silent=True) or {}
    username = (data.get('username') or '').strip().lower()
    email = (data.get('email') or '').strip().lower()
    display_name = (data.get('displayName') or username).strip()
    password = data.get('password', '')

    if not username or not email or not password:
        return jsonify({'error': 'Username, email and password are required'}), 400
    if len(password) < 6:
        return jsonify({'error': 'Password must be at least 6 characters'}), 400
    if User.query.filter_by(username=username).first():
        return jsonify({'error': 'Username already taken'}), 409
    if User.query.filter_by(email=email).first():
        return jsonify({'error': 'Email already registered'}), 409

    user = User(
        username=username,
        email=email,
        display_name=display_name or username,
        theme=get_theme('dark'),
    )
    user.set_password(password)
    db.session.add(user)
    db.session.commit()

    session['user_id'] = user.id
    return jsonify(user.to_dict()), 201


@app.route('/api/auth/login', methods=['POST'])
def login():
    data = request.get_json(silent=True) or {}
    username = (data.get('username') or '').strip().lower()
    password = data.get('password', '')

    user = User.query.filter_by(username=username).first()
    if not user or not user.check_password(password):
        return jsonify({'error': 'Invalid username or password'}), 401

    session['user_id'] = user.id
    return jsonify(user.to_dict())


@app.route('/api/auth/logout', methods=['POST'])
def logout():
    session.pop('user_id', None)
    return jsonify({'message': 'Logged out successfully'})


@app.route('/api/auth/me', methods=['GET'])
def get_me():
    user_id = session.get('user_id')
    if not user_id:
        return jsonify({'error': 'Not authenticated'}), 401
    user = db.session.get(User, user_id)
    if not user:
        session.pop('user_id', None)
        return jsonify({'error': 'User not found'}), 404
    return jsonify(user.to_dict())


@app.route('/api/auth/profile', methods=['PUT'])
@login_required
def update_profile():
    user = db.session.get(User, session['user_id'])
    data = request.get_json(silent=True) or {}

    if 'displayName' in data:
        name = data['displayName'].strip()
        if name:
            user.display_name = name

    if 'email' in data:
        email = data['email'].strip().lower()
        if email:
            existing = User.query.filter_by(email=email).first()
            if existing and existing.id != user.id:
                return jsonify({'error': 'Email already in use by another account'}), 409
            user.email = email

    db.session.commit()
    return jsonify(user.to_dict())


@app.route('/api/auth/password', methods=['PUT'])
@login_required
def change_password():
    user = db.session.get(User, session['user_id'])
    data = request.get_json(silent=True) or {}
    current = data.get('current', '')
    new_pass = data.get('new', '')

    if not user.check_password(current):
        return jsonify({'error': 'Current password is incorrect'}), 400
    if len(new_pass) < 6:
        return jsonify({'error': 'New password must be at least 6 characters'}), 400

    user.set_password(new_pass)
    db.session.commit()
    return jsonify({'message': 'Password updated successfully'})


@app.route('/api/auth/theme', methods=['PUT'])
@login_required
def update_theme():
    user = db.session.get(User, session['user_id'])
    data = request.get_json(silent=True) or {}
    theme = data.get('theme', 'dark')
    if theme not in ('dark', 'light'):
        return jsonify({'error': 'Theme must be "dark" or "light"'}), 400

    user.theme = get_theme(theme)
    db.session.commit()
    return jsonify({'theme': user.theme.name})


# ═══════════════════════════════════════════════
#  API — DEVICES
# ═══════════════════════════════════════════════

@app.route('/api/devices', methods=['GET'])
@login_required
def get_devices():
    return jsonify([d.to_dict() for d in Device.query.order_by(Device.id).all()])


@app.route('/api/devices', methods=['POST'])
@login_required
def add_device():
    data = request.get_json(silent=True) or {}
    name = (data.get('name') or '').strip()
    if not name:
        return jsonify({'error': 'Device name is required'}), 400

    d_type_name = data.get('type', 'appliance')
    room_name = data.get('room', 'Living Room')
    device_type = get_device_type(d_type_name)
    room = get_room(room_name)

    device = Device(
        name=name,
        device_type=device_type,
        room=room,
        icon=device_type.default_icon,
        is_on=False,
        power=max(1, int(data.get('power') or 60)),
        watts=0,
    )
    db.session.add(device)
    db.session.flush()

    if device_type.name == 'light':
        db.session.add(LightSetting(device=device, brightness=100))
    elif device_type.name == 'fan':
        db.session.add(FanSetting(device=device, speed=3))
    elif device_type.name == 'ac':
        db.session.add(ACSetting(device=device, temp=24))

    # Auto-generate security alert when a camera/sensor/security device is added.
    if device_type.name == 'security':
        db.session.add(Alert(
            alert_type=get_alert_type('warning'),
            title='New Security Device Added',
            detail=f'{name} installed in {room.name}',
        ))
        log_activity('alert', f'🔐 <strong>Security device</strong> "{name}" added to {room.name}')
    else:
        log_activity('on', f'<strong>{name}</strong> added to system')

    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify({'error': 'A device with this name already exists in this room'}), 409

    return jsonify(device.to_dict()), 201


@app.route('/api/devices/<int:device_id>', methods=['PUT'])
@login_required
def update_device(device_id):
    device = db.get_or_404(Device, device_id)
    data = request.get_json(silent=True) or {}

    if 'on' in data:
        device.is_on = bool(data['on'])
        state = 'ON' if device.is_on else 'OFF'
        log_activity('on' if device.is_on else 'off', f'<strong>{device.name}</strong> turned {state}')

    if 'brightness' in data:
        if not device.light_setting:
            device.light_setting = LightSetting(brightness=100)
        device.light_setting.brightness = max(1, min(100, int(data['brightness'])))

    if 'speed' in data:
        if not device.fan_setting:
            device.fan_setting = FanSetting(speed=3)
        device.fan_setting.speed = max(1, min(5, int(data['speed'])))

    if 'temp' in data:
        if not device.ac_setting:
            device.ac_setting = ACSetting(temp=24)
        device.ac_setting.temp = max(16, min(30, int(data['temp'])))

    db.session.commit()
    return jsonify(device.to_dict())


@app.route('/api/devices/<int:device_id>', methods=['DELETE'])
@login_required
def delete_device(device_id):
    device = db.get_or_404(Device, device_id)
    name = device.name
    db.session.delete(device)
    log_activity('off', f'<strong>{name}</strong> removed from system')
    db.session.commit()
    return jsonify({'message': f'{name} deleted'})


# ═══════════════════════════════════════════════
#  API — SCHEDULES
# ═══════════════════════════════════════════════

@app.route('/api/schedules', methods=['GET'])
@login_required
def get_schedules():
    return jsonify([s.to_dict() for s in Schedule.query.order_by(Schedule.id).all()])


@app.route('/api/schedules', methods=['POST'])
@login_required
def add_schedule():
    data = request.get_json(silent=True) or {}
    name = (data.get('name') or '').strip()
    days = data.get('days', [])
    device_id = int(data.get('deviceId') or 0)

    if not name or not days:
        return jsonify({'error': 'Name and at least one day are required'}), 400
    if not db.session.get(Device, device_id):
        return jsonify({'error': 'Device not found'}), 404

    schedule = Schedule(
        name=name,
        device_id=device_id,
        action=get_schedule_action(data.get('action', 'on')),
        time=data.get('time', '08:00'),
        is_active=True,
    )
    schedule.days = [get_day(day_code) for day_code in days]
    db.session.add(schedule)
    log_activity('sched', f'<strong>{name}</strong> schedule created')
    db.session.commit()
    return jsonify(schedule.to_dict()), 201


@app.route('/api/schedules/<int:sched_id>', methods=['PUT'])
@login_required
def update_schedule(sched_id):
    schedule = db.get_or_404(Schedule, sched_id)
    data = request.get_json(silent=True) or {}
    if 'active' in data:
        schedule.is_active = bool(data['active'])
    db.session.commit()
    return jsonify(schedule.to_dict())


@app.route('/api/schedules/<int:sched_id>', methods=['DELETE'])
@login_required
def delete_schedule(sched_id):
    schedule = db.get_or_404(Schedule, sched_id)
    name = schedule.name
    db.session.delete(schedule)
    db.session.commit()
    return jsonify({'message': f'Schedule "{name}" deleted'})


# ═══════════════════════════════════════════════
#  API — SECURITY MODE
# ═══════════════════════════════════════════════

@app.route('/api/security/mode', methods=['GET'])
@login_required
def get_security_mode_api():
    setting = SecuritySetting.query.first()
    if not setting:
        setting = SecuritySetting(id=1, mode=get_security_mode('ARMED'))
        db.session.add(setting)
        db.session.commit()
    return jsonify(setting.to_dict())


@app.route('/api/security/mode', methods=['PUT'])
@login_required
def set_security_mode():
    data = request.get_json(silent=True) or {}
    mode_name = (data.get('mode') or '').upper()
    if mode_name not in ('ARMED', 'AWAY', 'DISARMED'):
        return jsonify({'error': 'Mode must be ARMED, AWAY, or DISARMED'}), 400

    setting = SecuritySetting.query.first()
    if not setting:
        setting = SecuritySetting(id=1, mode=get_security_mode('ARMED'))
        db.session.add(setting)
    setting.mode = get_security_mode(mode_name)
    log_activity('alert', f'Security mode set to <strong>{mode_name}</strong>')
    db.session.commit()
    return jsonify(setting.to_dict())


# ═══════════════════════════════════════════════
#  API — ALERTS
# ═══════════════════════════════════════════════

@app.route('/api/alerts', methods=['GET'])
@login_required
def get_alerts():
    rows = Alert.query.order_by(Alert.created_at.desc()).limit(20).all()
    return jsonify([a.to_dict() for a in rows])


@app.route('/api/alerts', methods=['POST'])
@login_required
def add_alert():
    data = request.get_json(silent=True) or {}
    title = (data.get('title') or '').strip()
    if not title:
        return jsonify({'error': 'Alert title is required'}), 400

    alert = Alert(
        alert_type=get_alert_type(data.get('type', 'warning')),
        title=title,
        detail=data.get('detail', ''),
    )
    db.session.add(alert)
    log_activity('alert', f'🚨 <strong>{title}</strong> — {alert.detail}')
    db.session.commit()
    return jsonify(alert.to_dict()), 201


@app.route('/api/alerts', methods=['DELETE'])
@login_required
def clear_alerts():
    Alert.query.delete()
    db.session.commit()
    return jsonify({'message': 'All alerts cleared'})


# ═══════════════════════════════════════════════
#  API — ACTIVITY LOG
# ═══════════════════════════════════════════════

@app.route('/api/activity', methods=['GET'])
@login_required
def get_activity():
    rows = ActivityLog.query.order_by(ActivityLog.created_at.desc()).limit(50).all()
    return jsonify([l.to_dict() for l in rows])


@app.route('/api/activity', methods=['DELETE'])
@login_required
def clear_activity():
    ActivityLog.query.delete()
    db.session.commit()
    return jsonify({'message': 'Activity log cleared'})


# ═══════════════════════════════════════════════
#  API — ROOMS
# ═══════════════════════════════════════════════

@app.route('/api/rooms', methods=['GET'])
@login_required
def get_rooms():
    return jsonify([r.to_dict() for r in Room.query.order_by(Room.id).all()])


@app.route('/api/rooms/<path:room_name>', methods=['PUT'])
@login_required
def update_room(room_name):
    room = Room.query.filter_by(name=room_name).first_or_404()
    data = request.get_json(silent=True) or {}
    if 'temp' in data:
        room.temp = float(data['temp'])
    if 'humidity' in data:
        room.humidity = int(data['humidity'])
    db.session.commit()
    return jsonify(room.to_dict())


# ═══════════════════════════════════════════════
#  API — ENERGY
# ═══════════════════════════════════════════════

@app.route('/api/energy', methods=['GET'])
@login_required
def get_energy():
    hourly = EnergyHourlyReading.query.order_by(EnergyHourlyReading.hour).all()
    weekly = (EnergyWeeklyReading.query
              .join(DayOfWeek)
              .order_by(DayOfWeek.sort_order)
              .all())

    active = Device.query.filter_by(is_on=True).all()
    total_w = sum(d.power for d in active) or 1
    type_w = {'ac': 0, 'appliance': 0, 'fan': 0, 'light': 0, 'security': 0}

    for d in active:
        key = d.device_type.name if d.device_type and d.device_type.name in type_w else 'appliance'
        type_w[key] += d.power

    breakdown = [
        {'name': 'Air Conditioners', 'pct': round(type_w['ac'] / total_w * 100), 'color': 'blue'},
        {'name': 'Appliances', 'pct': round(type_w['appliance'] / total_w * 100), 'color': 'orange'},
        {'name': 'Fans', 'pct': round(type_w['fan'] / total_w * 100), 'color': 'green'},
        {'name': 'Lights', 'pct': round(type_w['light'] / total_w * 100), 'color': 'purple'},
        {'name': 'Security', 'pct': round(type_w['security'] / total_w * 100), 'color': 'red'},
    ]

    return jsonify({
        'hourly': [e.value for e in hourly],
        'weekly': [e.value for e in weekly],
        'weekLabels': [e.day.code for e in weekly],
        'breakdown': breakdown,
        'currentPower': round(sum(d.power for d in active) / 1000, 2),
    })


@app.route('/api/energy/hourly', methods=['PUT'])
@login_required
def update_energy_hourly():
    data = request.get_json(silent=True) or {}
    hour = max(0, min(23, int(data.get('hour', 0))))
    value = max(0, float(data.get('value', 0)))

    entry = EnergyHourlyReading.query.filter_by(reading_date=date.today(), hour=hour).first()
    if not entry:
        entry = EnergyHourlyReading(reading_date=date.today(), hour=hour, value=0)
        db.session.add(entry)
    entry.value = round(value, 3)
    db.session.commit()
    return jsonify({'hour': hour, 'value': entry.value})


# ═══════════════════════════════════════════════
#  API — DASHBOARD STATS
# ═══════════════════════════════════════════════

@app.route('/api/dashboard/stats', methods=['GET'])
@login_required
def get_dashboard_stats():
    total = Device.query.count()
    active = Device.query.filter_by(is_on=True).all()
    power = round(sum(d.power for d in active) / 1000, 1)
    alerts = Alert.query.count()
    return jsonify({
        'totalDevices': total,
        'activeDevices': len(active),
        'totalPower': power,
        'alertCount': alerts,
    })


# ═══════════════════════════════════════════════
#  ERROR HANDLERS
# ═══════════════════════════════════════════════

@app.errorhandler(404)
def not_found(e):
    return jsonify({'error': 'Resource not found'}), 404


@app.errorhandler(500)
def server_error(e):
    return jsonify({'error': 'Internal server error', 'detail': str(e)}), 500


# ═══════════════════════════════════════════════
#  ENTRY POINT
# ═══════════════════════════════════════════════

def initialize_database_if_needed():
    """
    Creates normalized tables and seeds demo data.

    Set AUTO_CREATE_TABLES=false in .env if you want to manage PostgreSQL tables
    manually from pgAdmin/psql instead.
    """
    auto_create = os.getenv('AUTO_CREATE_TABLES', 'true').lower() in ('1', 'true', 'yes')
    if not auto_create:
        return

    db.create_all()
    if User.query.count() == 0:
        from seed import seed_database
        seed_database()


if __name__ == '__main__':
    with app.app_context():
        initialize_database_if_needed()

    print('✅  NexHome running → http://127.0.0.1:5000')
    print('📋  Default credentials: admin / admin123')
    app.run(debug=True, host='0.0.0.0', port=5000)
