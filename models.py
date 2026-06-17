"""
NEXHOME — MODELS.PY
PostgreSQL-ready SQLAlchemy models normalized up to 3NF.

This version keeps the API output shape the same as the frontend expects:
- Device JSON still returns: type, room, brightness, speed, temp
- Schedule JSON still returns: days as a list

But internally the database is normalized:
- Device type, room, theme, actions, days, alert types, activity types and security modes use lookup tables
- Schedule days use a many-to-many bridge table
- Light/fan/AC-specific settings are stored in separate tables
- Hourly and weekly energy data are split into separate tables
"""

from datetime import datetime, date

from flask_sqlalchemy import SQLAlchemy
from werkzeug.security import generate_password_hash, check_password_hash


db = SQLAlchemy()


# ──────────────────────────────────────────────
#  HELPERS
# ──────────────────────────────────────────────

def time_label(value):
    """Return frontend-friendly time like 08:32 AM."""
    if not value:
        return ''
    return value.strftime('%I:%M %p').lstrip('0')


# ──────────────────────────────────────────────
#  LOOKUP TABLES
# ──────────────────────────────────────────────
class Theme(db.Model):
    __tablename__ = 'themes'

    id = db.Column('theme_id', db.Integer, primary_key=True)
    name = db.Column('theme_name', db.String(10), nullable=False, unique=True)


class DeviceType(db.Model):
    __tablename__ = 'device_types'

    id = db.Column('device_type_id', db.Integer, primary_key=True)
    name = db.Column('type_name', db.String(30), nullable=False, unique=True)
    default_icon = db.Column(db.String(10), nullable=False, default='🔌')


class ScheduleAction(db.Model):
    __tablename__ = 'schedule_actions'

    id = db.Column('action_id', db.Integer, primary_key=True)
    name = db.Column('action_name', db.String(20), nullable=False, unique=True)


class DayOfWeek(db.Model):
    __tablename__ = 'days_of_week'

    id = db.Column('day_id', db.Integer, primary_key=True)
    code = db.Column('day_code', db.String(3), nullable=False, unique=True)
    name = db.Column('day_name', db.String(10), nullable=False, unique=True)
    sort_order = db.Column(db.Integer, nullable=False, unique=True)


class SecurityMode(db.Model):
    __tablename__ = 'security_modes'

    id = db.Column('security_mode_id', db.Integer, primary_key=True)
    name = db.Column('mode_name', db.String(20), nullable=False, unique=True)


class AlertType(db.Model):
    __tablename__ = 'alert_types'

    id = db.Column('alert_type_id', db.Integer, primary_key=True)
    name = db.Column('type_name', db.String(20), nullable=False, unique=True)


class ActivityType(db.Model):
    __tablename__ = 'activity_types'

    id = db.Column('activity_type_id', db.Integer, primary_key=True)
    name = db.Column('type_name', db.String(20), nullable=False, unique=True)


# ──────────────────────────────────────────────
#  USER
# ──────────────────────────────────────────────
class User(db.Model):
    __tablename__ = 'users'

    id = db.Column('user_id', db.Integer, primary_key=True)
    username = db.Column(db.String(80), nullable=False, unique=True)
    email = db.Column(db.String(120), nullable=False, unique=True)
    display_name = db.Column(db.String(120), nullable=False)
    password_hash = db.Column(db.String(256), nullable=False)
    theme_id = db.Column(db.Integer, db.ForeignKey('themes.theme_id'), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)

    theme = db.relationship('Theme')

    def set_password(self, password):
        self.password_hash = generate_password_hash(password)

    def check_password(self, password):
        return check_password_hash(self.password_hash, password)

    def to_dict(self):
        return {
            'id': self.id,
            'username': self.username,
            'email': self.email,
            'displayName': self.display_name,
            'theme': self.theme.name if self.theme else 'dark',
        }

    def __repr__(self):
        return f'<User {self.id}: {self.username}>'


# ──────────────────────────────────────────────
#  ROOM
# ──────────────────────────────────────────────
class Room(db.Model):
    __tablename__ = 'rooms'

    id = db.Column('room_id', db.Integer, primary_key=True)
    name = db.Column('room_name', db.String(100), nullable=False, unique=True)
    icon = db.Column(db.String(10), default='🏠', nullable=False)
    temp = db.Column('current_temp_c', db.Float, default=25.0, nullable=False)
    humidity = db.Column('current_humidity', db.Integer, default=60, nullable=False)

    devices = db.relationship('Device', back_populates='room')

    def to_dict(self):
        return {
            'name': self.name,
            'icon': self.icon,
            'temp': round(float(self.temp), 1),
            'humidity': self.humidity,
        }


# ──────────────────────────────────────────────
#  DEVICE + TYPE-SPECIFIC SETTINGS
# ──────────────────────────────────────────────
class Device(db.Model):
    __tablename__ = 'devices'
    __table_args__ = (
        db.UniqueConstraint('room_id', 'device_name', name='uq_device_per_room'),
    )

    id = db.Column('device_id', db.Integer, primary_key=True)
    name = db.Column('device_name', db.String(120), nullable=False)
    device_type_id = db.Column(db.Integer, db.ForeignKey('device_types.device_type_id'), nullable=False)
    room_id = db.Column(db.Integer, db.ForeignKey('rooms.room_id'), nullable=False)
    icon = db.Column(db.String(10), default='🔌', nullable=False)
    is_on = db.Column(db.Boolean, default=False, nullable=False)
    power = db.Column('rated_power_watts', db.Integer, default=60, nullable=False)
    watts = db.Column('live_watts', db.Integer, default=0, nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)

    device_type = db.relationship('DeviceType')
    room = db.relationship('Room', back_populates='devices')
    schedules = db.relationship('Schedule', back_populates='device', cascade='all, delete-orphan')

    light_setting = db.relationship('LightSetting', back_populates='device', uselist=False, cascade='all, delete-orphan')
    fan_setting = db.relationship('FanSetting', back_populates='device', uselist=False, cascade='all, delete-orphan')
    ac_setting = db.relationship('ACSetting', back_populates='device', uselist=False, cascade='all, delete-orphan')

    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'type': self.device_type.name if self.device_type else 'appliance',
            'room': self.room.name if self.room else '',
            'icon': self.icon,
            'on': self.is_on,
            'brightness': self.light_setting.brightness if self.light_setting else 100,
            'speed': self.fan_setting.speed if self.fan_setting else 3,
            'temp': self.ac_setting.temp if self.ac_setting else 24,
            'power': self.power,
            'watts': self.watts,
        }

    def __repr__(self):
        return f'<Device {self.id}: {self.name}>'


class LightSetting(db.Model):
    __tablename__ = 'light_settings'

    device_id = db.Column(db.Integer, db.ForeignKey('devices.device_id', ondelete='CASCADE'), primary_key=True)
    brightness = db.Column(db.Integer, nullable=False, default=100)

    device = db.relationship('Device', back_populates='light_setting')


class FanSetting(db.Model):
    __tablename__ = 'fan_settings'

    device_id = db.Column(db.Integer, db.ForeignKey('devices.device_id', ondelete='CASCADE'), primary_key=True)
    speed = db.Column(db.Integer, nullable=False, default=3)

    device = db.relationship('Device', back_populates='fan_setting')


class ACSetting(db.Model):
    __tablename__ = 'ac_settings'

    device_id = db.Column(db.Integer, db.ForeignKey('devices.device_id', ondelete='CASCADE'), primary_key=True)
    temp = db.Column('temperature_c', db.Integer, nullable=False, default=24)

    device = db.relationship('Device', back_populates='ac_setting')


# ──────────────────────────────────────────────
#  SCHEDULES + BRIDGE TABLE
# ──────────────────────────────────────────────
schedule_days = db.Table(
    'schedule_days',
    db.Column('schedule_id', db.Integer, db.ForeignKey('schedules.schedule_id', ondelete='CASCADE'), primary_key=True),
    db.Column('day_id', db.Integer, db.ForeignKey('days_of_week.day_id'), primary_key=True),
)


class Schedule(db.Model):
    __tablename__ = 'schedules'

    id = db.Column('schedule_id', db.Integer, primary_key=True)
    name = db.Column('schedule_name', db.String(120), nullable=False)
    device_id = db.Column(db.Integer, db.ForeignKey('devices.device_id', ondelete='CASCADE'), nullable=False)
    action_id = db.Column(db.Integer, db.ForeignKey('schedule_actions.action_id'), nullable=False)
    time = db.Column('run_time', db.String(5), nullable=False, default='08:00')
    is_active = db.Column(db.Boolean, default=True, nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)

    device = db.relationship('Device', back_populates='schedules')
    action = db.relationship('ScheduleAction')
    days = db.relationship('DayOfWeek', secondary=schedule_days, order_by='DayOfWeek.sort_order')

    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'deviceId': self.device_id,
            'action': self.action.name if self.action else 'on',
            'time': self.time,
            'days': [d.code for d in self.days],
            'active': self.is_active,
        }


# ──────────────────────────────────────────────
#  SECURITY SETTING
# ──────────────────────────────────────────────
class SecuritySetting(db.Model):
    __tablename__ = 'security_settings'

    id = db.Column('setting_id', db.Integer, primary_key=True, default=1)
    security_mode_id = db.Column(db.Integer, db.ForeignKey('security_modes.security_mode_id'), nullable=False)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    mode = db.relationship('SecurityMode')

    def to_dict(self):
        return {'mode': self.mode.name if self.mode else 'ARMED'}


# ──────────────────────────────────────────────
#  ALERT
# ──────────────────────────────────────────────
class Alert(db.Model):
    __tablename__ = 'alerts'

    id = db.Column('alert_id', db.Integer, primary_key=True)
    alert_type_id = db.Column(db.Integer, db.ForeignKey('alert_types.alert_type_id'), nullable=False)
    title = db.Column(db.String(120), nullable=False)
    detail = db.Column(db.String(250), default='', nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)

    alert_type = db.relationship('AlertType')

    def to_dict(self):
        return {
            'id': self.id,
            'type': self.alert_type.name if self.alert_type else 'warning',
            'title': self.title,
            'detail': self.detail,
            'time': time_label(self.created_at),
        }


# ──────────────────────────────────────────────
#  ACTIVITY LOG
# ──────────────────────────────────────────────
class ActivityLog(db.Model):
    __tablename__ = 'activity_log'

    id = db.Column('activity_id', db.Integer, primary_key=True)
    activity_type_id = db.Column(db.Integer, db.ForeignKey('activity_types.activity_type_id'), nullable=False)
    text = db.Column('activity_text', db.Text, nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)

    activity_type = db.relationship('ActivityType')

    def to_dict(self):
        return {
            'id': self.id,
            'type': self.activity_type.name if self.activity_type else 'info',
            'text': self.text,
            'time': time_label(self.created_at),
        }


# ──────────────────────────────────────────────
#  ENERGY DATA — SPLIT TABLES
# ──────────────────────────────────────────────
class EnergyHourlyReading(db.Model):
    __tablename__ = 'energy_hourly_readings'
    __table_args__ = (
        db.UniqueConstraint('reading_date', 'reading_hour', name='uq_hourly_reading'),
    )

    id = db.Column('reading_id', db.Integer, primary_key=True)
    reading_date = db.Column(db.Date, default=date.today, nullable=False)
    hour = db.Column('reading_hour', db.Integer, nullable=False)
    value = db.Column('kwh', db.Float, default=0.0, nullable=False)


class EnergyWeeklyReading(db.Model):
    __tablename__ = 'energy_weekly_readings'
    __table_args__ = (
        db.UniqueConstraint('week_start_date', 'day_id', name='uq_weekly_reading'),
    )

    id = db.Column('reading_id', db.Integer, primary_key=True)
    week_start_date = db.Column(db.Date, nullable=False)
    day_id = db.Column(db.Integer, db.ForeignKey('days_of_week.day_id'), nullable=False)
    value = db.Column('kwh', db.Float, default=0.0, nullable=False)

    day = db.relationship('DayOfWeek')
