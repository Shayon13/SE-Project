/* 
   NEXHOME — DATA.JS
   Central state for all smart home simulation
    */

const AppState = {

  devices: [
    { id: 1,  name: 'Living Room Light',  type: 'light',    room: 'Living Room', icon: '💡', on: true,  brightness: 80,  power: 60,  watts: 0 },
    { id: 2,  name: 'Bedroom Light',      type: 'light',    room: 'Bedroom',     icon: '💡', on: false, brightness: 100, power: 60,  watts: 0 },
    { id: 3,  name: 'Kitchen Light',      type: 'light',    room: 'Kitchen',     icon: '💡', on: true,  brightness: 100, power: 60,  watts: 0 },
    { id: 4,  name: 'Ceiling Fan',        type: 'fan',      room: 'Living Room', icon: '🌀', on: true,  speed: 3,        power: 75,  watts: 0 },
    { id: 5,  name: 'Bedroom Fan',        type: 'fan',      room: 'Bedroom',     icon: '🌀', on: false, speed: 2,        power: 75,  watts: 0 },
    { id: 6,  name: 'Living Room AC',     type: 'ac',       room: 'Living Room', icon: '❄️', on: true,  temp: 22,        power: 1500, watts: 0 },
    { id: 7,  name: 'Bedroom AC',         type: 'ac',       room: 'Bedroom',     icon: '❄️', on: false, temp: 24,        power: 1200, watts: 0 },
    { id: 8,  name: 'Refrigerator',       type: 'appliance',room: 'Kitchen',     icon: '🧊', on: true,  power: 150, watts: 0 },
    { id: 9,  name: 'Washing Machine',    type: 'appliance',room: 'Bathroom',    icon: '🫧', on: false, power: 500, watts: 0 },
    { id: 10, name: 'TV',                 type: 'appliance',room: 'Living Room', icon: '📺', on: true,  power: 120, watts: 0 },
    { id: 11, name: 'Front Door Camera',  type: 'security', room: 'Garage',      icon: '📷', on: true,  power: 10,  watts: 0 },
    { id: 12, name: 'Smart Lock',         type: 'security', room: 'Garage',      icon: '🔐', on: true,  power: 5,   watts: 0 },
  ],

  schedules: [
    { id: 1, name: 'Morning Lights',   deviceId: 1, action: 'on',  time: '06:30', days: ['Mon','Tue','Wed','Thu','Fri'], active: true },
    { id: 2, name: 'Bedtime Off',      deviceId: 2, action: 'off', time: '22:00', days: ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'], active: true },
    { id: 3, name: 'Evening Fan',      deviceId: 4, action: 'on',  time: '18:00', days: ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'], active: true },
  ],

  securityMode: 'ARMED',

  alerts: [
    { id: 1, type: 'warning',  title: 'Motion Detected',   detail: 'Front door camera — 7:45 AM',   time: '07:45' },
    { id: 2, type: 'critical', title: 'Unknown Device',    detail: 'New device on network',          time: '06:12' },
  ],

  activityLog: [
    { type: 'on',   text: '<strong>Living Room Light</strong> turned ON',  time: '08:32 AM' },
    { type: 'sched',text: '<strong>Morning Lights</strong> schedule ran',  time: '06:30 AM' },
    { type: 'alert',text: '<strong>Motion</strong> detected at Front Door', time: '07:45 AM' },
    { type: 'off',  text: '<strong>Bedroom AC</strong> turned OFF',        time: '07:00 AM' },
  ],

  rooms: [
    { name: 'Living Room', icon: '🛋️', temp: 24, humidity: 58 },
    { name: 'Bedroom',     icon: '🛏️', temp: 26, humidity: 62 },
    { name: 'Kitchen',     icon: '🍳', temp: 28, humidity: 55 },
    { name: 'Bathroom',    icon: '🚿', temp: 27, humidity: 70 },
    { name: 'Garage',      icon: '🚗', temp: 30, humidity: 50 },
  ],

  energy: {
    hourly: [0.3, 0.2, 0.2, 0.2, 0.4, 0.8, 1.2, 1.5, 1.3, 1.0, 0.9, 0.8,
             1.0, 1.1, 1.0, 0.9, 1.0, 1.4, 1.6, 1.8, 1.7, 1.4, 1.0, 0.6],
    weekly: [8.4, 9.1, 10.2, 8.7, 12.4, 14.1, 11.3],
    weekLabels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    breakdown: [
      { name: 'Air Conditioners', pct: 45, color: 'blue' },
      { name: 'Appliances',       pct: 25, color: 'orange' },
      { name: 'Fans',             pct: 12, color: 'green' },
      { name: 'Lights',           pct: 10, color: 'purple' },
      { name: 'Security',         pct: 8,  color: 'red' },
    ],
  },

  nextId: 13,
  nextSchedId: 4,
  nextAlertId: 3,

  /* helpers */
  getDevice(id) { return this.devices.find(d => d.id === id); },
  getActiveDevices() { return this.devices.filter(d => d.on); },
  getTotalPower() {
    return this.devices.filter(d => d.on)
      .reduce((s, d) => s + d.power, 0) / 1000;
  },
};
