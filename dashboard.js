/* NEXHOME — DASHBOARD.JS
   Quick controls, rooms, activity, env */

function renderQuickControls() {
  const grid = document.getElementById('quickGrid');
  if (!grid) return;
  const quick = AppState.devices.slice(0, 9);
  grid.innerHTML = quick.map(d => `
    <div class="quick-item ${d.on ? 'on' : ''}" onclick="quickToggle(${d.id})">
      <div class="quick-icon">${getDeviceIcon(d)}</div>
      <div class="quick-name">${d.name.split(' ').slice(-1)[0]}</div>
      <div class="quick-status">${d.on ? '● ON' : '○ OFF'}</div>
    </div>
  `).join('');
}

function quickToggle(id) {
  const d = AppState.getDevice(id); if (!d) return;
  toggleDevice(id, !d.on);
  renderQuickControls();
}

function renderRoomsList() {
  const list = document.getElementById('roomsList');
  if (!list) return;
  list.innerHTML = AppState.rooms.map(r => {
    const count = AppState.devices.filter(d => d.room === r.name && d.on).length;
    const total = AppState.devices.filter(d => d.room === r.name).length;
    return `
      <div class="room-row">
        <div class="room-icon">${r.icon}</div>
        <div class="room-info">
          <div class="room-name">${r.name}</div>
          <div class="room-devices">${count}/${total} devices active</div>
        </div>
        <div class="room-temp">${r.temp}°C</div>
      </div>`;
  }).join('');
}

function initDashboard() {
  renderQuickControls();
  renderRoomsList();
  renderActivityFeed();
  updateDashboardStats();
  updateAlertBadge();

  document.getElementById('clearLog')?.addEventListener('click', () => {
    AppState.activityLog = [];
    renderActivityFeed();
    showToast('Activity log cleared', 'info');
  });
}
