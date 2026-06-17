"""
NEXHOME — SEED.PY
Populate the normalized PostgreSQL database with a default admin user and demo data.
"""

from datetime import datetime, date, time, timedelta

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


def seed_database():
    print('🌱  Seeding NexHome normalized database...')

    # ── LOOKUP TABLES ───────────────────────────
    dark = get_or_create(Theme, name='dark')
    get_or_create(Theme, name='light')

    device_types = {
        'light': get_or_create(DeviceType, name='light', defaults={'default_icon': '💡'}),
        'fan': get_or_create(DeviceType, name='fan', defaults={'default_icon': '🌀'}),
        'ac': get_or_create(DeviceType, name='ac', defaults={'default_icon': '❄️'}),
        'appliance': get_or_create(DeviceType, name='appliance', defaults={'default_icon': '🔌'}),
        'security': get_or_create(DeviceType, name='security', defaults={'default_icon': '📷'}),
    }

    actions = {
        'on': get_or_create(ScheduleAction, name='on'),
        'off': get_or_create(ScheduleAction, name='off'),
    }

    days_meta = [
        ('Mon', 'Monday', 1),
        ('Tue', 'Tuesday', 2),
        ('Wed', 'Wednesday', 3),
        ('Thu', 'Thursday', 4),
        ('Fri', 'Friday', 5),
        ('Sat', 'Saturday', 6),
        ('Sun', 'Sunday', 7),
    ]
    days = {
        code: get_or_create(DayOfWeek, code=code, defaults={'name': name, 'sort_order': order})
        for code, name, order in days_meta
    }

    modes = {
        'ARMED': get_or_create(SecurityMode, name='ARMED'),
        'AWAY': get_or_create(SecurityMode, name='AWAY'),
        'DISARMED': get_or_create(SecurityMode, name='DISARMED'),
    }

    alert_types = {
        'warning': get_or_create(AlertType, name='warning'),
        'critical': get_or_create(AlertType, name='critical'),
    }

    activity_types = {
        'on': get_or_create(ActivityType, name='on'),
        'off': get_or_create(ActivityType, name='off'),
        'sched': get_or_create(ActivityType, name='sched'),
        'alert': get_or_create(ActivityType, name='alert'),
        'info': get_or_create(ActivityType, name='info'),
    }

    # ── DEFAULT USER ────────────────────────────
    if not User.query.filter_by(username='admin').first():
        admin = User(
            username='admin',
            email='admin@nexhome.local',
            display_name='Admin',
            theme=dark,
        )
        admin.set_password('admin123')
        db.session.add(admin)

    # ── ROOMS ───────────────────────────────────
    rooms_seed = [
        ('Living Room', '🛋️', 24.0, 58),
        ('Bedroom', '🛏️', 26.0, 62),
        ('Kitchen', '🍳', 28.0, 55),
        ('Bathroom', '🚿', 27.0, 70),
        ('Garage', '🚗', 30.0, 50),
    ]
    rooms = {
        name: get_or_create(Room, name=name, defaults={'icon': icon, 'temp': temp, 'humidity': humidity})
        for name, icon, temp, humidity in rooms_seed
    }

    # ── DEVICES ─────────────────────────────────
    devices_seed = [
        dict(name='Living Room Light', type='light', room='Living Room', icon='💡', is_on=True, brightness=80, speed=3, temp=24, power=60),
        dict(name='Bedroom Light', type='light', room='Bedroom', icon='💡', is_on=False, brightness=100, speed=3, temp=24, power=60),
        dict(name='Kitchen Light', type='light', room='Kitchen', icon='💡', is_on=True, brightness=100, speed=3, temp=24, power=60),
        dict(name='Ceiling Fan', type='fan', room='Living Room', icon='🌀', is_on=True, brightness=100, speed=3, temp=24, power=75),
        dict(name='Bedroom Fan', type='fan', room='Bedroom', icon='🌀', is_on=False, brightness=100, speed=2, temp=24, power=75),
        dict(name='Living Room AC', type='ac', room='Living Room', icon='❄️', is_on=True, brightness=100, speed=3, temp=22, power=1500),
        dict(name='Bedroom AC', type='ac', room='Bedroom', icon='❄️', is_on=False, brightness=100, speed=3, temp=24, power=1200),
        dict(name='Refrigerator', type='appliance', room='Kitchen', icon='🧊', is_on=True, brightness=100, speed=3, temp=24, power=150),
        dict(name='Washing Machine', type='appliance', room='Bathroom', icon='🫧', is_on=False, brightness=100, speed=3, temp=24, power=500),
        dict(name='TV', type='appliance', room='Living Room', icon='📺', is_on=True, brightness=100, speed=3, temp=24, power=120),
        dict(name='Front Door Camera', type='security', room='Garage', icon='📷', is_on=True, brightness=100, speed=3, temp=24, power=10),
        dict(name='Smart Lock', type='security', room='Garage', icon='🔐', is_on=True, brightness=100, speed=3, temp=24, power=5),
    ]

    device_objs = []
    for dd in devices_seed:
        existing = Device.query.filter_by(name=dd['name'], room=rooms[dd['room']]).first()
        if existing:
            device_objs.append(existing)
            continue

        device = Device(
            name=dd['name'],
            device_type=device_types[dd['type']],
            room=rooms[dd['room']],
            icon=dd['icon'],
            is_on=dd['is_on'],
            power=dd['power'],
            watts=0,
        )
        db.session.add(device)
        db.session.flush()

        if dd['type'] == 'light':
            db.session.add(LightSetting(device=device, brightness=dd['brightness']))
        elif dd['type'] == 'fan':
            db.session.add(FanSetting(device=device, speed=dd['speed']))
        elif dd['type'] == 'ac':
            db.session.add(ACSetting(device=device, temp=dd['temp']))

        device_objs.append(device)

    db.session.flush()

    # ── SCHEDULES ───────────────────────────────
    schedules_seed = [
        dict(name='Morning Lights', device_idx=0, action='on', time='06:30', days=['Mon', 'Tue', 'Wed', 'Thu', 'Fri']),
        dict(name='Bedtime Off', device_idx=1, action='off', time='22:00', days=['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']),
        dict(name='Evening Fan', device_idx=3, action='on', time='18:00', days=['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']),
    ]
    for sd in schedules_seed:
        if Schedule.query.filter_by(name=sd['name']).first():
            continue
        schedule = Schedule(
            name=sd['name'],
            device=device_objs[sd['device_idx']],
            action=actions[sd['action']],
            time=sd['time'],
            is_active=True,
        )
        schedule.days = [days[d] for d in sd['days']]
        db.session.add(schedule)

    # ── SECURITY ─────────────────────────────────
    if not SecuritySetting.query.first():
        db.session.add(SecuritySetting(id=1, mode=modes['ARMED']))

    # ── ALERTS ───────────────────────────────────
    today = date.today()
    alerts_seed = [
        ('warning', 'Motion Detected', 'Front door camera — 7:45 AM', time(7, 45)),
        ('warning', 'New Security Device Added', 'Front Door Camera installed in Garage', time(6, 0)),
        ('warning', 'New Security Device Added', 'Smart Lock installed in Garage', time(6, 0)),
    ]
    if Alert.query.count() == 0:
        for type_name, title, detail, t in alerts_seed:
            db.session.add(Alert(
                alert_type=alert_types[type_name],
                title=title,
                detail=detail,
                created_at=datetime.combine(today, t),
            ))

    # ── ACTIVITY LOG ─────────────────────────────
    logs_seed = [
        ('on', '<strong>Living Room Light</strong> turned ON', time(8, 32)),
        ('sched', '<strong>Morning Lights</strong> schedule ran', time(6, 30)),
        ('alert', '<strong>Motion</strong> detected at Front Door', time(7, 45)),
        ('off', '<strong>Bedroom AC</strong> turned OFF', time(7, 0)),
        ('alert', '🔐 <strong>Security device</strong> "Front Door Camera" added to Garage', time(6, 0)),
    ]
    if ActivityLog.query.count() == 0:
        for type_name, text, t in logs_seed:
            db.session.add(ActivityLog(
                activity_type=activity_types[type_name],
                text=text,
                created_at=datetime.combine(today, t),
            ))

    # ── ENERGY — HOURLY ──────────────────────────
    hourly_vals = [
        0.3, 0.2, 0.2, 0.2, 0.4, 0.8, 1.2, 1.5,
        1.3, 1.0, 0.9, 0.8, 1.0, 1.1, 1.0, 0.9,
        1.0, 1.4, 1.6, 1.8, 1.7, 1.4, 1.0, 0.6,
    ]
    if EnergyHourlyReading.query.count() == 0:
        for hour, value in enumerate(hourly_vals):
            db.session.add(EnergyHourlyReading(reading_date=today, hour=hour, value=value))

    # ── ENERGY — WEEKLY ──────────────────────────
    weekly_vals = [
        ('Mon', 8.4), ('Tue', 9.1), ('Wed', 10.2),
        ('Thu', 8.7), ('Fri', 12.4), ('Sat', 14.1), ('Sun', 11.3),
    ]
    week_start = today - timedelta(days=today.weekday())
    if EnergyWeeklyReading.query.count() == 0:
        for code, value in weekly_vals:
            db.session.add(EnergyWeeklyReading(week_start_date=week_start, day=days[code], value=value))

    db.session.commit()
    print('✅  Database seeded successfully!')
    print('👤  Default user: admin / admin123')


if __name__ == '__main__':
    from app import app
    with app.app_context():
        db.drop_all()
        db.create_all()
        seed_database()
