/*
   NEXHOME — UTILS.JS
   Shared helpers: toast, time, format, theme, activity
*/

/* ── TOAST NOTIFICATIONS ──────────────────────── */
function showToast(msg, type = 'info', duration = 3000) {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const icons = { success: '✅', warning: '⚠️', error: '🚨', info: 'ℹ️' };
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span>${icons[type] || 'ℹ️'}</span><span>${msg}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.animation   = 'none';
    toast.style.opacity     = '0';
    toast.style.transform   = 'translateX(20px)';
    toast.style.transition  = '0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

/* ── CLOCK ────────────────────────────────────── */
function startClock() {
  function tick() {
    const now = new Date();
    const h = String(now.getHours()).padStart(2,'0');
    const m = String(now.getMinutes()).padStart(2,'0');
    const s = String(now.getSeconds()).padStart(2,'0');
    const el = document.getElementById('liveClock');
    if (el) el.textContent = `${h}:${m}:${s}`;
  }
  tick();
  setInterval(tick, 1000);
}
/* ── REAL-TIME GREETING / APPRECIATION ───────── */
function updateGreeting() {
  const now = new Date();
  const h = now.getHours();

  const greetingEl = document.getElementById('timeGreeting');
  const messageEl = document.getElementById('greetingMessage');

  if (!greetingEl) return;

  let greeting = '';
  let message = '';

  if (h >= 5 && h < 12) {
    greeting = 'Good Morning';
    message = 'A fresh day has started. Your smart home is ready for you.';
  } 
  else if (h >= 12 && h < 17) {
    greeting = 'Good Afternoon';
    message = 'Hope your day is going well. Your home systems are running smoothly.';
  } 
  else if (h >= 17 && h < 21) {
    greeting = 'Good Evening';
    message = 'Welcome back. Your home is active, secure, and comfortable.';
  } 
  else {
    greeting = 'Good Night';
    message = 'Time to relax. NexHome is monitoring your home while you rest.';
  }

  greetingEl.textContent = greeting;

  if (messageEl) {
    messageEl.textContent = message;
  }
}


/* ── TIME STRING ──────────────────────────────── */
function nowStr() {
  const now = new Date();
  let h     = now.getHours();
  const m   = String(now.getMinutes()).padStart(2,'0');
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m} ${ampm}`;
}

/* ── ACTIVITY LOG ─────────────────────────────── */
function logActivity(type, html) {
  AppState.activityLog.unshift({ type, text: html, time: nowStr() });
  if (AppState.activityLog.length > 50) AppState.activityLog.pop();
  renderActivityFeed();
}

function renderActivityFeed() {
  const feed = document.getElementById('activityFeed');
  if (!feed) return;
  feed.innerHTML = AppState.activityLog.slice(0, 12).map(a => `
    <div class="activity-item">
      <div class="act-dot ${a.type}"></div>
      <div class="act-text">${a.text}</div>
      <div class="act-time">${a.time}</div>
    </div>
  `).join('');
}

/* ── ALERT BADGE ──────────────────────────────── */
function updateAlertBadge() {
  const count   = AppState.alerts.length;
  const badge   = document.getElementById('alertBadge');
  const dot     = document.getElementById('notifDot');
  const countEl = document.getElementById('alertCount');
  if (badge)   { badge.textContent = count; badge.classList.toggle('visible', count > 0); }
  if (dot)     { dot.classList.toggle('visible', count > 0); }
  if (countEl) countEl.textContent = count;
}

/* ── STAT UPDATES ─────────────────────────────── */
function updateDashboardStats() {
  const active = AppState.getActiveDevices().length;
  const power  = AppState.getTotalPower().toFixed(1);
  const actEl  = document.getElementById('activeDevices');
  const pwEl   = document.getElementById('totalPower');
  const totEl  = document.getElementById('totalDevices');
  if (actEl) actEl.textContent = active;
  if (pwEl)  pwEl.textContent  = `${power} kW`;
  if (totEl) totEl.textContent = AppState.devices.length;
}

/* ── GAUGE UPDATER ────────────────────────────── */
function setGaugeOffset(circleEl, value, min, max) {
  const circumference = 251;
  const pct    = (value - min) / (max - min);
  const offset = circumference - pct * circumference;
  circleEl.setAttribute('stroke-dashoffset', offset.toFixed(1));
}

/* ── ENV SIMULATION ───────────────────────────── */
/* ── REAL WORLD WEATHER API ───────────────────── */
const WEATHER_REGION = {
  name: 'Chattogram, BD',
  latitude: 22.3569,
  longitude: 91.7832,
  timezone: 'Asia/Dhaka'
};

function weatherIcon(code) {
  if (code === 0) return '☀️';
  if ([1, 2, 3].includes(code)) return '⛅';
  if ([45, 48].includes(code)) return '🌫️';
  if ([51, 53, 55, 56, 57].includes(code)) return '🌦️';
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return '🌧️';
  if ([95, 96, 99].includes(code)) return '⛈️';
  return '🌤️';
}

async function fetchRealWeather() {
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast` +
      `?latitude=${WEATHER_REGION.latitude}` +
      `&longitude=${WEATHER_REGION.longitude}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code` +
      `&timezone=${WEATHER_REGION.timezone}`;

    const res = await fetch(url);
    if (!res.ok) throw new Error('Weather API failed');

    const data = await res.json();
    const current = data.current;

    const temp = current.temperature_2m;
    const humidity = current.relative_humidity_2m;
    const feelsLike = current.apparent_temperature;
    const code = current.weather_code;

    const tEl = document.getElementById('tempVal');
    const hEl = document.getElementById('humVal');
    const sideTemp = document.getElementById('sideTemp');
    const weatherLoc = document.querySelector('.weather-loc');
    const weatherIconEl = document.querySelector('.weather-icon');

    if (tEl) tEl.textContent = Number(temp).toFixed(1);
    if (hEl) hEl.textContent = Number(humidity).toFixed(0);
    if (sideTemp) sideTemp.textContent = `${Number(temp).toFixed(0)}°C`;
    if (weatherLoc) weatherLoc.textContent = WEATHER_REGION.name;
    if (weatherIconEl) weatherIconEl.textContent = weatherIcon(code);

    const tempCircle = document.querySelector('#tempGauge svg circle:last-child');
    const humCircle  = document.querySelector('#humGauge svg circle:last-child');

    if (tempCircle) setGaugeOffset(tempCircle, temp, 18, 42);
    if (humCircle) setGaugeOffset(humCircle, humidity, 30, 95);

    console.log(
      `Weather updated: ${WEATHER_REGION.name}, ${temp}°C, humidity ${humidity}%, feels like ${feelsLike}°C`
    );
  } catch (err) {
    console.error('Real weather update failed:', err);
  }
}

/* Keep same function name so app.js does not need change */
function startEnvSimulation() {
  fetchRealWeather();

  // Update every 10 minutes
  setInterval(fetchRealWeather, 10 * 60 * 1000);
}

/* ══════════════════════════════════════════════
   THEME MANAGEMENT
   ══════════════════════════════════════════════ */

/**
 * Apply a theme ('dark' | 'light') immediately.
 * Updates body class, topbar icon, profile pill, localStorage.
 */
function applyTheme(theme) {
  const isDark = theme !== 'light';
  document.body.classList.toggle('light', !isDark);

  // Topbar icon: moon when dark, sun when light
  const moonIcon = document.querySelector('.icon-moon');
  const sunIcon  = document.querySelector('.icon-sun');
  if (moonIcon) moonIcon.style.display = isDark  ? '' : 'none';
  if (sunIcon)  sunIcon.style.display  = !isDark ? '' : 'none';

  localStorage.setItem('nexhome_theme', theme);
}

/**
 * Toggle between dark and light, persist to DB via API.
 */
function toggleTheme() {
  const currentlyLight = document.body.classList.contains('light');
  const newTheme = currentlyLight ? 'dark' : 'light';
  applyTheme(newTheme);
  // Persist to server
  NexAPI.put('/auth/theme', { theme: newTheme });
}

/**
 * Load saved theme from localStorage immediately (before API response).
 */
function loadThemeFromStorage() {
  const saved = localStorage.getItem('nexhome_theme') || 'dark';
  applyTheme(saved);
}
