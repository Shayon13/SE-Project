/*
   NEXHOME — DEVICES.JS
   Device rendering, toggle, slider, add, delete.
   Security alert is fired when a camera/sensor device is added.
*/

const typeColors = {
  light:     '#f0c040',
  fan:       '#3de0ff',
  ac:        '#38bdf8',
  appliance: '#b66dff',
  security:  '#39ff9a',
};

function getDeviceIcon(d) {
  const icons = { light: '💡', fan: '🌀', ac: '❄️', appliance: '🔌', security: '📷' };
  return d.icon || icons[d.type] || '🔲';
}

function renderDevicesGrid(filter = 'all') {
  const grid = document.getElementById('devicesGrid');
  if (!grid) return;
  const list = filter === 'all'
    ? AppState.devices
    : AppState.devices.filter(d => d.type === filter);

  grid.innerHTML = list.map((d, idx) => {
    const isOn = d.on;
    let sliderHtml = '';

    if (d.type === 'light') {
      sliderHtml = `
        <div class="device-slider-wrap">
          <div class="device-slider-label"><span>Brightness</span><span id="bVal${d.id}">${d.brightness}%</span></div>
          <input type="range" class="device-slider" min="1" max="100" value="${d.brightness}"
            oninput="updateBrightness(${d.id}, this.value)" ${!d.on ? 'disabled' : ''}>
        </div>`;
    } else if (d.type === 'fan') {
      sliderHtml = `
        <div class="device-slider-wrap">
          <div class="device-slider-label"><span>Speed</span><span id="sVal${d.id}">${d.speed}/5</span></div>
          <input type="range" class="device-slider green" min="1" max="5" value="${d.speed}"
            oninput="updateFanSpeed(${d.id}, this.value)" ${!d.on ? 'disabled' : ''}>
        </div>`;
    } else if (d.type === 'ac') {
      sliderHtml = `
        <div class="device-slider-wrap">
          <div class="device-slider-label"><span>Temp</span><span id="acVal${d.id}">${d.temp}°C</span></div>
          <input type="range" class="device-slider" min="16" max="30" value="${d.temp}"
            oninput="updateACTemp(${d.id}, this.value)" ${!d.on ? 'disabled' : ''}>
        </div>`;
    }

    return `
      <div class="device-card ${isOn ? 'on' : ''}" id="dcard${d.id}"
        style="animation-delay:${idx * 0.04}s; --accent-color:${typeColors[d.type] || 'var(--accent-blue)'}">
        <button class="device-delete-btn" onclick="deleteDevice(${d.id})" title="Remove">✕</button>
        <div class="device-card-top">
          <div class="device-type-icon">${getDeviceIcon(d)}</div>
          <label class="toggle-switch">
            <input type="checkbox" ${isOn ? 'checked' : ''}
              onchange="toggleDevice(${d.id}, this.checked)">
            <span class="toggle-slider"></span>
          </label>
        </div>
        <div class="device-name">${d.name}</div>
        <div class="device-room">📍 ${d.room}</div>
        ${sliderHtml}
        <div class="device-power-info">
          <span class="power-badge">${d.power}W</span>
          <span class="device-status-text">${isOn ? 'ON' : 'OFF'}</span>
        </div>
      </div>`;
  }).join('');
}

function toggleDevice(id, state) {
  const d = AppState.getDevice(id);
  if (!d) return;
  d.on = state;
  const card = document.getElementById(`dcard${id}`);
  if (card) {
    card.classList.toggle('on', state);
    const statusTxt = card.querySelector('.device-status-text');
    if (statusTxt) statusTxt.textContent = state ? 'ON' : 'OFF';
    card.querySelectorAll('input[type="range"]').forEach(s => s.disabled = !state);
  }
  logActivity(state ? 'on' : 'off', `<strong>${d.name}</strong> turned ${state ? 'ON' : 'OFF'}`);
  updateDashboardStats();
  renderQuickControls();
  renderRoomsList();
  showToast(`${d.name} turned ${state ? 'ON' : 'OFF'}`, state ? 'success' : 'info');
}

function updateBrightness(id, val) {
  const d = AppState.getDevice(id); if (!d) return;
  d.brightness = parseInt(val);
  const el = document.getElementById(`bVal${id}`);
  if (el) el.textContent = `${val}%`;
}

function updateFanSpeed(id, val) {
  const d = AppState.getDevice(id); if (!d) return;
  d.speed = parseInt(val);
  const el = document.getElementById(`sVal${id}`);
  if (el) el.textContent = `${val}/5`;
}

function updateACTemp(id, val) {
  const d = AppState.getDevice(id); if (!d) return;
  d.temp = parseInt(val);
  const el = document.getElementById(`acVal${id}`);
  if (el) el.textContent = `${val}°C`;
}

function deleteDevice(id) {
  const d = AppState.getDevice(id); if (!d) return;
  AppState.devices = AppState.devices.filter(x => x.id !== id);
  renderDevicesGrid(currentFilter);
  updateDashboardStats();
  renderQuickControls();
  logActivity('off', `<strong>${d.name}</strong> removed`);
  showToast(`${d.name} removed`, 'warning');
}

function initAddDevice() {
  document.getElementById('addDeviceBtn').addEventListener('click', () => {
    document.getElementById('addDeviceModal').classList.add('open');
  });
  document.getElementById('closeModal').addEventListener('click', () => {
    document.getElementById('addDeviceModal').classList.remove('open');
  });
  document.getElementById('addDeviceModal').addEventListener('click', e => {
    if (e.target === document.getElementById('addDeviceModal'))
      document.getElementById('addDeviceModal').classList.remove('open');
  });

  document.getElementById('addDeviceForm').addEventListener('submit', e => {
    e.preventDefault();
    const name  = document.getElementById('newDeviceName').value.trim();
    const type  = document.getElementById('newDeviceType').value;
    const room  = document.getElementById('newDeviceRoom').value;
    const power = parseInt(document.getElementById('newDevicePower').value) || 60;
    if (!name) return;

    const icons = { light: '💡', fan: '🌀', ac: '❄️', appliance: '🔌', security: '📷' };
    const newDev = {
      id: AppState.nextId++, name, type, room,
      icon: icons[type], on: false,
      brightness: 100, speed: 3, temp: 24, power,
    };
    AppState.devices.push(newDev);
    renderDevicesGrid(currentFilter);
    updateDashboardStats();
    renderQuickControls();

    document.getElementById('addDeviceModal').classList.remove('open');
    document.getElementById('addDeviceForm').reset();

    logActivity('on', `<strong>${name}</strong> added to system`);
    showToast(`${name} added!`, 'success');

    // ── SECURITY ALERT on camera/sensor add ─────────────────────────
    // Fires immediately in the frontend state so the user sees it
    // right away; the backend (POST /api/devices) also persists it.
    if (type === 'security') {
      addAlert({
        type:   'warning',
        title:  'New Security Device Added',
        detail: `${name} installed in ${room}`,
      });
      showToast(`🔐 Security alert: ${name} added`, 'warning', 4500);
    }
  });
}

let currentFilter = 'all';
function initFilterTabs() {
  document.getElementById('filterTabs').addEventListener('click', e => {
    const btn = e.target.closest('.ftab');
    if (!btn) return;
    document.querySelectorAll('.ftab').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = btn.dataset.filter;
    renderDevicesGrid(currentFilter);
  });
}
