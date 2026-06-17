/*
   NEXHOME — ENERGY.JS
   Real-time energy usage based on actual device ON time.
   No random guessing.
*/

/* Change this rate if needed. Example: 8.50 = Tk 8.50 per kWh */
const ENERGY_RATE_PER_KWH = 8.50;
const ENERGY_STORAGE_KEY = 'nexhome_energy_meter_v1';

function getLocalDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function emptyHourlyArray() {
  return Array.from({ length: 24 }, () => 0);
}

function loadEnergyMeter() {
  const today = getLocalDateKey();
  try {
    const saved = JSON.parse(localStorage.getItem(ENERGY_STORAGE_KEY) || '{}');
    if (saved.date === today) {
      return {
        date: saved.date,
        kwh: Number(saved.kwh) || 0,
        hourly: Array.isArray(saved.hourly) && saved.hourly.length === 24 ? saved.hourly.map(Number) : emptyHourlyArray(),
        lastTs: Number(saved.lastTs) || Date.now(),
        lastPowerKw: Number(saved.lastPowerKw) || 0,
      };
    }
  } catch (err) {
    console.warn('Energy meter storage reset:', err);
  }

  return {
    date: today,
    kwh: 0,
    hourly: emptyHourlyArray(),
    lastTs: Date.now(),
    lastPowerKw: 0,
  };
}

let EnergyMeter = loadEnergyMeter();

function saveEnergyMeter() {
  localStorage.setItem(ENERGY_STORAGE_KEY, JSON.stringify(EnergyMeter));
}

function getDeviceLiveWatts(d) {
  if (!d || !d.on) return 0;

  const ratedWatts = Number(d.power) || 0;

  // Light uses less power when brightness is low
  if (d.type === 'light') {
    const brightness = Math.max(1, Math.min(100, Number(d.brightness) || 100));
    return ratedWatts * (brightness / 100);
  }

  // Fan uses less power at lower speed
  if (d.type === 'fan') {
    const speed = Math.max(1, Math.min(5, Number(d.speed) || 3));
    return ratedWatts * (speed / 5);
  }

  // AC usage is estimated from set temperature.
  // Lower temperature means compressor works harder.
  if (d.type === 'ac') {
    const temp = Math.max(16, Math.min(30, Number(d.temp) || 24));
    const loadFactor = Math.max(0.55, Math.min(1, (30 - temp) / 14));
    return ratedWatts * loadFactor;
  }

  return ratedWatts;
}

function getCurrentPowerKw() {
  const totalWatts = AppState.devices.reduce((sum, d) => sum + getDeviceLiveWatts(d), 0);
  return totalWatts / 1000;
}

function resetMeterForNewDay(now) {
  EnergyMeter = {
    date: getLocalDateKey(now),
    kwh: 0,
    hourly: emptyHourlyArray(),
    lastTs: now.getTime(),
    lastPowerKw: getCurrentPowerKw(),
  };
  saveEnergyMeter();
}

function addEnergyBetween(startMs, endMs, powerKw) {
  let cursor = startMs;

  while (cursor < endMs) {
    const current = new Date(cursor);

    // If a new day starts, reset today's meter
    if (getLocalDateKey(current) !== EnergyMeter.date) {
      resetMeterForNewDay(current);
    }

    const nextHour = new Date(current);
    nextHour.setMinutes(60, 0, 0);

    const segmentEnd = Math.min(endMs, nextHour.getTime());
    const deltaHours = Math.max(0, (segmentEnd - cursor) / 3600000);
    const deltaKwh = powerKw * deltaHours;
    const hour = current.getHours();

    EnergyMeter.kwh += deltaKwh;
    EnergyMeter.hourly[hour] = (Number(EnergyMeter.hourly[hour]) || 0) + deltaKwh;

    cursor = segmentEnd;
  }
}

function updateEnergyMeter() {
  const now = new Date();
  const nowMs = now.getTime();

  if (EnergyMeter.date !== getLocalDateKey(now)) {
    resetMeterForNewDay(now);
    return;
  }

  const elapsedMs = Math.max(0, nowMs - EnergyMeter.lastTs);

  // Use the previous power for the time that has passed since last update
  addEnergyBetween(EnergyMeter.lastTs, nowMs, EnergyMeter.lastPowerKw);

  EnergyMeter.lastTs = nowMs;
  EnergyMeter.lastPowerKw = getCurrentPowerKw();

  saveEnergyMeter();

  // Update chart data from real accumulated usage
  AppState.energy.hourly = EnergyMeter.hourly.map(v => Number(v.toFixed(4)));

  const todayIndex = new Date().getDay(); // Sun=0, Mon=1...
  const weekMap = [6, 0, 1, 2, 3, 4, 5]; // convert to AppState labels Mon..Sun
  const appWeekIndex = weekMap[todayIndex];
  if (Array.isArray(AppState.energy.weekly) && AppState.energy.weekly.length === 7) {
    AppState.energy.weekly[appWeekIndex] = Number(EnergyMeter.kwh.toFixed(2));
  }

  return elapsedMs;
}

function drawHourlyChart() {
  const canvas = document.getElementById('hourlyChart');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  canvas.width = canvas.offsetWidth || 500;
  canvas.height = 200;

  const data  = AppState.energy.hourly;
  const W = canvas.width, H = canvas.height;
  const pad = { top: 20, right: 16, bottom: 36, left: 40 };
  const cW = W - pad.left - pad.right;
  const cH = H - pad.top - pad.bottom;
  const max = Math.max(0.01, ...data) * 1.15;
  const step = cW / (data.length - 1);

  ctx.clearRect(0, 0, W, H);

  // Grid lines
  ctx.strokeStyle = 'rgba(99,200,255,0.06)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = pad.top + cH - (i / 4) * cH;
    ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(W - pad.right, y); ctx.stroke();
    ctx.fillStyle = 'rgba(122,156,184,0.6)';
    ctx.font = '10px DM Sans'; ctx.textAlign = 'right';
    ctx.fillText((max * i / 4).toFixed(2), pad.left - 6, y + 4);
  }

  // Area fill
  const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + cH);
  grad.addColorStop(0, 'rgba(61,224,255,0.25)');
  grad.addColorStop(1, 'rgba(61,224,255,0.01)');

  ctx.beginPath();
  data.forEach((v, i) => {
    const x = pad.left + i * step;
    const y = pad.top + cH - (v / max) * cH;
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  });
  ctx.lineTo(pad.left + (data.length - 1) * step, pad.top + cH);
  ctx.lineTo(pad.left, pad.top + cH);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Line
  ctx.beginPath();
  ctx.strokeStyle = '#3de0ff';
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  data.forEach((v, i) => {
    const x = pad.left + i * step;
    const y = pad.top + cH - (v / max) * cH;
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  });
  ctx.stroke();

  // Dots
  const now = new Date().getHours();
  data.forEach((v, i) => {
    const x = pad.left + i * step;
    const y = pad.top + cH - (v / max) * cH;
    ctx.beginPath();
    ctx.arc(x, y, i === now ? 4 : 2.5, 0, Math.PI * 2);
    ctx.fillStyle = i === now ? '#ff8c42' : '#3de0ff';
    ctx.fill();
  });

  // X labels
  ctx.fillStyle = 'rgba(122,156,184,0.7)';
  ctx.font = '9px DM Sans'; ctx.textAlign = 'center';
  [0,3,6,9,12,15,18,21,23].forEach(i => {
    const x = pad.left + i * step;
    ctx.fillText(`${i}h`, x, H - 8);
  });
}

function drawWeeklyChart() {
  const canvas = document.getElementById('weeklyChart');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  canvas.width = canvas.offsetWidth || 700;
  canvas.height = 160;

  const { weekly, weekLabels } = AppState.energy;
  const W = canvas.width, H = canvas.height;
  const pad = { top: 16, right: 16, bottom: 36, left: 44 };
  const cW = W - pad.left - pad.right;
  const cH = H - pad.top - pad.bottom;
  const max = Math.max(0.1, ...weekly) * 1.2;
  const barW = cW / weekly.length * 0.55;
  const gap   = cW / weekly.length;

  ctx.clearRect(0, 0, W, H);

  // Grid
  ctx.strokeStyle = 'rgba(99,200,255,0.05)'; ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = pad.top + cH - (i / 4) * cH;
    ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(W - pad.right, y); ctx.stroke();
    ctx.fillStyle = 'rgba(122,156,184,0.5)';
    ctx.font = '10px DM Sans'; ctx.textAlign = 'right';
    ctx.fillText((max * i / 4).toFixed(1), pad.left - 6, y + 4);
  }

  const todayIndex = new Date().getDay();
  const weekMap = [6, 0, 1, 2, 3, 4, 5];
  const appTodayIndex = weekMap[todayIndex];

  // Bars
  weekly.forEach((v, i) => {
    const x = pad.left + i * gap + (gap - barW) / 2;
    const barH = (v / max) * cH;
    const y = pad.top + cH - barH;

    const grad = ctx.createLinearGradient(0, y, 0, y + barH);
    const isToday = i === appTodayIndex;
    grad.addColorStop(0, isToday ? 'rgba(255,140,66,0.8)' : 'rgba(61,224,255,0.6)');
    grad.addColorStop(1, isToday ? 'rgba(255,140,66,0.1)' : 'rgba(61,224,255,0.05)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x, y, barW, barH, [4,4,0,0]) : ctx.rect(x, y, barW, barH);
    ctx.fill();

    // Value on top
    ctx.fillStyle = isToday ? '#ff8c42' : 'rgba(122,156,184,0.8)';
    ctx.font = `${isToday ? 'bold ' : ''}10px DM Sans`;
    ctx.textAlign = 'center';
    ctx.fillText(v.toFixed(2), x + barW / 2, y - 6);

    // Label
    ctx.fillStyle = isToday ? '#ff8c42' : 'rgba(122,156,184,0.6)';
    ctx.font = `${isToday ? '600 ' : ''}11px DM Sans`;
    ctx.fillText(weekLabels[i], x + barW / 2, H - 10);
  });
}

function renderDeviceBreakdown() {
  const el = document.getElementById('deviceBreakdown');
  if (!el) return;

  const colorMap = {
    light: 'purple',
    fan: 'green',
    ac: 'blue',
    appliance: 'orange',
    security: 'red',
  };

  const rows = AppState.devices
    .map(d => ({ ...d, liveWatts: getDeviceLiveWatts(d) }))
    .filter(d => d.liveWatts > 0)
    .sort((a, b) => b.liveWatts - a.liveWatts);

  const totalWatts = rows.reduce((sum, d) => sum + d.liveWatts, 0);

  if (!rows.length || totalWatts <= 0) {
    el.innerHTML = `<div class="empty-state"><div class="empty-icon">⚡</div>No active power usage</div>`;
    return;
  }

  el.innerHTML = rows.map(d => {
    const pct = Math.round((d.liveWatts / totalWatts) * 100);
    return `
      <div class="breakdown-item">
        <div class="breakdown-label">
          <span>${d.name}</span>
          <span>${pct}% · ${Math.round(d.liveWatts)}W</span>
        </div>
        <div class="breakdown-bar-bg">
          <div class="breakdown-bar ${colorMap[d.type] || 'blue'}" style="width: 0%" data-target="${pct}%"></div>
        </div>
      </div>
    `;
  }).join('');

  // Animate bars
  requestAnimationFrame(() => {
    document.querySelectorAll('.breakdown-bar').forEach(bar => {
      bar.style.width = bar.dataset.target;
    });
  });
}

function updateEnergyStats() {
  updateEnergyMeter();

  const currentPowerKw = getCurrentPowerKw();
  const todayKwh = EnergyMeter.kwh;
  const todayCost = todayKwh * ENERGY_RATE_PER_KWH;

  const todayEl = document.getElementById('todayUsage');
  const costEl  = document.getElementById('monthlyCost');

  if (todayEl) todayEl.textContent = `${todayKwh.toFixed(3)} kWh`;
  if (costEl)  costEl.textContent  = `৳ ${todayCost.toFixed(2)}`;

  // The original label says Estimated Bill. Change it because now it is actual today's running cost.
  const costLabel = costEl?.closest('.e-stat-card')?.querySelector('.e-stat-label');
  if (costLabel) costLabel.textContent = `Today's Cost @ ৳${ENERGY_RATE_PER_KWH}/kWh`;

  // Optional: show live power in browser console for testing
  console.log(`Live power: ${currentPowerKw.toFixed(3)} kW | Today: ${todayKwh.toFixed(3)} kWh | Cost: ৳${todayCost.toFixed(2)}`);
}

function initEnergy() {
  renderDeviceBreakdown();
  updateEnergyStats();

  // Draw charts when page becomes visible
  setTimeout(() => { drawHourlyChart(); drawWeeklyChart(); }, 100);
  window.addEventListener('resize', () => { drawHourlyChart(); drawWeeklyChart(); });

  // Real-time update every second. No random values.
  setInterval(() => {
    updateEnergyStats();
    renderDeviceBreakdown();

    const energyPage = document.getElementById('page-energy');
    if (energyPage && energyPage.classList.contains('active')) {
      drawHourlyChart();
      drawWeeklyChart();
    }
  }, 1000);
}
