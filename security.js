/*
   NEXHOME — SECURITY.JS
   Security mode, alerts panel.
   NOTE: Auto-alerts are NOT randomly generated here.
   Alerts are created when a security/camera device is
   added via the Devices page (handled in devices.js + backend).
*/

function setSecMode(mode) {
  AppState.securityMode = mode;
  const el   = document.getElementById('secMode');
  const card = document.getElementById('secStatusCard');
  if (el) {
    el.textContent = mode;
    el.className   = `sec-mode ${mode}`;
  }
  card?.classList.remove('alarm');
  logActivity('alert', `Security mode set to <strong>${mode}</strong>`);
  showToast(`Security: ${mode}`, mode === 'DISARMED' ? 'warning' : 'success');
}

/* Pool of manual simulation messages (Simulate Alert button only) */
const alertMessages = [
  { type: 'critical', title: 'Motion Detected',    detail: 'Front Door Camera' },
  { type: 'warning',  title: 'Door Opened',         detail: 'Back entrance' },
  { type: 'critical', title: 'Unknown Device',      detail: 'New device on network' },
  { type: 'warning',  title: 'Smoke Sensor',        detail: 'Kitchen area — low reading' },
  { type: 'critical', title: 'Perimeter Breach',    detail: 'Backyard sensor triggered' },
  { type: 'warning',  title: 'Smart Lock Tampered', detail: 'Front door lock' },
];

function addAlert(alert) {
  alert.id   = AppState.nextAlertId++;
  alert.time = nowStr();
  AppState.alerts.unshift(alert);
  if (AppState.alerts.length > 20) AppState.alerts.pop();
  updateAlertBadge();
  renderAlertsList();
  logActivity('alert', `🚨 <strong>${alert.title}</strong> — ${alert.detail}`);
  showToast(`Alert: ${alert.title}`, 'error', 4000);

  // Trigger alarm pulse if armed and critical
  if (AppState.securityMode === 'ARMED' && alert.type === 'critical') {
    const card = document.getElementById('secStatusCard');
    if (card) {
      card.classList.add('alarm');
      setTimeout(() => card.classList.remove('alarm'), 5000);
    }
  }
}

function renderAlertsList() {
  const list = document.getElementById('alertsList');
  if (!list) return;
  if (!AppState.alerts.length) {
    list.innerHTML = `<div class="empty-state"><div class="empty-icon">🛡️</div>No alerts. All clear!</div>`;
    return;
  }
  const icons = { critical: '🚨', warning: '⚠️' };
  list.innerHTML = AppState.alerts.slice(0, 15).map(a => `
    <div class="alert-item ${a.type}">
      <div class="alert-icon">${icons[a.type] || '⚠️'}</div>
      <div class="alert-text">
        <strong>${a.title}</strong>
        ${a.detail}
      </div>
      <div class="alert-time">${a.time}</div>
    </div>
  `).join('');
}

function initSecurity() {
  renderAlertsList();
  updateAlertBadge();

  // Manual simulate button — for demo / testing only
  document.getElementById('simulateAlert')?.addEventListener('click', () => {
    const rand = alertMessages[Math.floor(Math.random() * alertMessages.length)];
    addAlert({ ...rand });
  });

  document.getElementById('clearAlerts')?.addEventListener('click', () => {
    AppState.alerts = [];
    renderAlertsList();
    updateAlertBadge();
    showToast('Alerts cleared', 'info');
  });

  // ── NOTE ──────────────────────────────────────────────────────────
  // Random automatic alerts have been REMOVED.
  // Security alerts are now generated ONLY when a device of type
  // 'security' (camera / sensor / lock) is added via the Devices page.
  // The backend (POST /api/devices) also persists this alert to the DB.
  // ─────────────────────────────────────────────────────────────────
}
