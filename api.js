/*
  NEXHOME — API.JS
  ─────────────────────────────────────────────
  Backend integration layer.
  Handles:
    1. Auth check on load → redirect to / if not logged in
    2. Full DB sync → populates AppState
    3. Wraps mutation functions to persist changes
    4. Profile update / password change / theme toggle
    5. Periodic sensor sync
  ─────────────────────────────────────────────
*/

'use strict';

/* ════════════════════════════════════════════
   TINY HTTP HELPER
   ════════════════════════════════════════════ */
const NexAPI = {
  BASE: '',   // Same origin — Flask serves everything

  async _req(method, path, body = null) {
    const opts = {
      method,
      headers:     { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
    };
    if (body !== null) opts.body = JSON.stringify(body);
    try {
      const res = await fetch(this.BASE + '/api' + path, opts);
      // Session expired → redirect to login
      if (res.status === 401) {
        window.location.href = '/';
        return null;
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        console.warn(`[NexAPI] ${method} ${path} → ${res.status}`, err);
        return { _error: true, status: res.status, ...(err || {}) };
      }
      return await res.json();
    } catch (err) {
      console.error(`[NexAPI] ${method} ${path} failed:`, err);
      return null;
    }
  },

  get:    (p)    => NexAPI._req('GET',    p),
  post:   (p, b) => NexAPI._req('POST',   p, b),
  put:    (p, b) => NexAPI._req('PUT',    p, b),
  delete: (p)    => NexAPI._req('DELETE', p),
};


/* ════════════════════════════════════════════
   STEP 1 — CHECK AUTH + LOAD USER
   ════════════════════════════════════════════ */
async function loadCurrentUser() {
  const user = await NexAPI.get('/auth/me');
  if (!user || user._error) {
    window.location.href = '/';
    return null;
  }

  // Apply server-stored theme (overrides localStorage if different)
  applyTheme(user.theme || 'dark');

  // Update sidebar user info
  const displayName = user.displayName || user.username || 'Admin';
  const initial     = displayName.charAt(0).toUpperCase();

  document.getElementById('userDisplayName') ?.setAttribute && null; // noop
  const nameEl  = document.getElementById('userDisplayName');
  const avatarEl = document.getElementById('userAvatar');
  const greetEl  = document.getElementById('greetName');
  const pNameEl  = document.getElementById('profileUserName');
  const pEmailEl = document.getElementById('profileUserEmail');
  const pAvatarEl = document.getElementById('profileBigAvatar');

  if (nameEl)   nameEl.textContent   = displayName;
  if (avatarEl) avatarEl.textContent = initial;
  if (greetEl)  greetEl.textContent  = displayName;
  if (pNameEl)  pNameEl.textContent  = displayName;
  if (pEmailEl) pEmailEl.textContent = user.email || '';
  if (pAvatarEl) pAvatarEl.textContent = initial;

  // Pre-fill edit fields
  const editName  = document.getElementById('editDisplayName');
  const editEmail = document.getElementById('editEmail');
  if (editName)  editName.value  = displayName;
  if (editEmail) editEmail.value = user.email || '';

  return user;
}


/* ════════════════════════════════════════════
   STEP 2 — LOAD ALL DATA FROM FLASK → AppState
   ════════════════════════════════════════════ */
async function syncFromAPI() {
  const results = await Promise.allSettled([
    NexAPI.get('/devices'),
    NexAPI.get('/schedules'),
    NexAPI.get('/alerts'),
    NexAPI.get('/activity'),
    NexAPI.get('/rooms'),
    NexAPI.get('/energy'),
    NexAPI.get('/security/mode'),
  ]);

  const [devices, schedules, alerts, activity, rooms, energy, sec] =
    results.map(r => (r.status === 'fulfilled' ? r.value : null));

  if (devices   && !devices._error)   AppState.devices     = devices;
  if (schedules && !schedules._error) AppState.schedules   = schedules;
  if (alerts    && !alerts._error)    AppState.alerts      = alerts;
  if (activity  && !activity._error)  AppState.activityLog = activity;
  if (rooms     && !rooms._error)     AppState.rooms       = rooms;
  if (energy    && !energy._error) {
    AppState.energy.hourly     = energy.hourly;
    AppState.energy.weekly     = energy.weekly;
    AppState.energy.weekLabels = energy.weekLabels;
    AppState.energy.breakdown  = energy.breakdown;
  }
  if (sec && !sec._error) AppState.securityMode = sec.mode;

  console.log(
    '%c ✓ NexHome — DB Sync Complete ',
    'background:#39ff9a;color:#000;font-weight:bold;padding:4px 12px;border-radius:4px;'
  );
}


/* ════════════════════════════════════════════
   STEP 3 — FUNCTION PATCHES
   Wraps existing JS functions so every action
   also calls the Flask REST API.
   ════════════════════════════════════════════ */
function applyAPIPatches() {

  /* ── DEVICES ──────────────────────────────── */

  const _toggleDevice = window.toggleDevice;
  window.toggleDevice = function(id, state) {
    _toggleDevice(id, state);
    NexAPI.put(`/devices/${id}`, { on: state });
  };

  const _deleteDevice = window.deleteDevice;
  window.deleteDevice = function(id) {
    _deleteDevice(id);
    NexAPI.delete(`/devices/${id}`);
  };

  const _updateBrightness = window.updateBrightness;
  window.updateBrightness = function(id, val) {
    _updateBrightness(id, val);
    NexAPI.put(`/devices/${id}`, { brightness: +val });
  };

  const _updateFanSpeed = window.updateFanSpeed;
  window.updateFanSpeed = function(id, val) {
    _updateFanSpeed(id, val);
    NexAPI.put(`/devices/${id}`, { speed: +val });
  };

  const _updateACTemp = window.updateACTemp;
  window.updateACTemp = function(id, val) {
    _updateACTemp(id, val);
    NexAPI.put(`/devices/${id}`, { temp: +val });
  };

  /* ── QUICK TOGGLE (dashboard) ─────────────── */
  const _quickToggle = window.quickToggle;
  if (_quickToggle) {
    window.quickToggle = function(id) {
      _quickToggle(id);
      const d = AppState.getDevice(id);
      if (d) NexAPI.put(`/devices/${id}`, { on: d.on });
    };
  }

  /* ── SCHEDULES ────────────────────────────── */

  const _deleteSched = window.deleteSched;
  window.deleteSched = function(id) {
    _deleteSched(id);
    NexAPI.delete(`/schedules/${id}`);
  };

  const _toggleSched = window.toggleSched;
  window.toggleSched = function(id, state) {
    _toggleSched(id, state);
    NexAPI.put(`/schedules/${id}`, { active: state });
  };

  /* ── SECURITY MODE ────────────────────────── */

  const _setSecMode = window.setSecMode;
  window.setSecMode = function(mode) {
    _setSecMode(mode);
    NexAPI.put('/security/mode', { mode });
  };

  const _addAlert = window.addAlert;
  window.addAlert = function(alert) {
    _addAlert(alert);
    NexAPI.post('/alerts', {
      type:   alert.type,
      title:  alert.title,
      detail: alert.detail,
    });
  };

  /* ── ADD DEVICE FORM ──────────────────────── */
  const addDeviceForm = document.getElementById('addDeviceForm');
  if (addDeviceForm) {
    addDeviceForm.addEventListener('submit', async () => {
      // Original handler already pushed to AppState.
      // Grab the last item and replace its local ID with the server ID.
      const local = AppState.devices[AppState.devices.length - 1];
      if (!local) return;
      const srv = await NexAPI.post('/devices', {
        name:  local.name,
        type:  local.type,
        room:  local.room,
        power: local.power,
      });
      if (srv && !srv._error) {
        local.id = srv.id;

        // If the server auto-created a security alert, sync alerts
        if (local.type === 'security') {
          const freshAlerts = await NexAPI.get('/alerts');
          if (freshAlerts && !freshAlerts._error) {
            AppState.alerts = freshAlerts;
            updateAlertBadge();
            renderAlertsList();
          }
        }
      }
    });
  }

  /* ── ADD SCHEDULE FORM ────────────────────── */
  const schedForm = document.getElementById('schedForm');
  if (schedForm) {
    schedForm.addEventListener('submit', async () => {
      const local = AppState.schedules[AppState.schedules.length - 1];
      if (!local) return;
      const srv = await NexAPI.post('/schedules', {
        name:     local.name,
        deviceId: local.deviceId,
        action:   local.action,
        time:     local.time,
        days:     local.days,
      });
      if (srv && !srv._error) local.id = srv.id;
    });
  }

  /* ── CLEAR BUTTONS ────────────────────────── */

  const clearLogBtn = document.getElementById('clearLog');
  if (clearLogBtn) {
    clearLogBtn.addEventListener('click', () => NexAPI.delete('/activity'));
  }

  const clearAlertsBtn = document.getElementById('clearAlerts');
  if (clearAlertsBtn) {
    clearAlertsBtn.addEventListener('click', () => NexAPI.delete('/alerts'));
  }
}


/* ════════════════════════════════════════════
   PROFILE PANEL LOGIC
   ════════════════════════════════════════════ */
function initProfilePanel() {
  const overlay    = document.getElementById('profileOverlay');
  const openBtn    = document.getElementById('openProfile');
  const closeBtn   = document.getElementById('closeProfile');

  function openPanel() {
    overlay.classList.add('open');
    // Clear feedback messages
    document.getElementById('profileSuccess').classList.remove('show');
    document.getElementById('profileError').classList.remove('show');
  }
  function closePanel() {
    overlay.classList.remove('open');
  }

  openBtn?.addEventListener('click', openPanel);
  closeBtn?.addEventListener('click', closePanel);
  overlay?.addEventListener('click', e => {
    if (e.target === overlay) closePanel();
  });

  /* ── Save profile info ─────────────────── */
  document.getElementById('saveProfileBtn')?.addEventListener('click', async () => {
    const displayName = document.getElementById('editDisplayName')?.value.trim();
    const email       = document.getElementById('editEmail')?.value.trim();
    const successEl   = document.getElementById('profileSuccess');
    const errorEl     = document.getElementById('profileError');
    successEl.classList.remove('show');
    errorEl.classList.remove('show');

    if (!displayName && !email) return;

    const res = await NexAPI.put('/auth/profile', { displayName, email });
    if (!res || res._error) {
      errorEl.textContent = res?.error || 'Failed to update profile.';
      errorEl.classList.add('show');
      return;
    }

    // Update sidebar / greeting
    const nameEl   = document.getElementById('userDisplayName');
    const avatarEl = document.getElementById('userAvatar');
    const greetEl  = document.getElementById('greetName');
    const pNameEl  = document.getElementById('profileUserName');
    const pEmailEl = document.getElementById('profileUserEmail');
    const pAvatarEl = document.getElementById('profileBigAvatar');
    const initial  = (res.displayName || '?').charAt(0).toUpperCase();

    if (nameEl)   nameEl.textContent    = res.displayName;
    if (avatarEl) avatarEl.textContent  = initial;
    if (greetEl)  greetEl.textContent   = res.displayName;
    if (pNameEl)  pNameEl.textContent   = res.displayName;
    if (pEmailEl) pEmailEl.textContent  = res.email;
    if (pAvatarEl) pAvatarEl.textContent = initial;

    successEl.textContent = 'Profile updated successfully!';
    successEl.classList.add('show');
    setTimeout(() => successEl.classList.remove('show'), 3000);
    showToast('Profile updated', 'success');
  });

  /* ── Change password ───────────────────── */
  document.getElementById('savePasswordBtn')?.addEventListener('click', async () => {
    const current   = document.getElementById('currentPassword')?.value;
    const newPass   = document.getElementById('newPassword')?.value;
    const successEl = document.getElementById('profileSuccess');
    const errorEl   = document.getElementById('profileError');
    successEl.classList.remove('show');
    errorEl.classList.remove('show');

    if (!current || !newPass) {
      errorEl.textContent = 'Please fill both password fields.';
      errorEl.classList.add('show');
      return;
    }

    const res = await NexAPI.put('/auth/password', { current, new: newPass });
    if (!res || res._error) {
      errorEl.textContent = res?.error || 'Failed to update password.';
      errorEl.classList.add('show');
      return;
    }

    document.getElementById('currentPassword').value = '';
    document.getElementById('newPassword').value     = '';
    successEl.textContent = 'Password changed successfully!';
    successEl.classList.add('show');
    setTimeout(() => successEl.classList.remove('show'), 3000);
    showToast('Password updated', 'success');
  });
}


/* ════════════════════════════════════════════
   LOGOUT
   ════════════════════════════════════════════ */
function initLogout() {
  document.getElementById('logoutBtn')?.addEventListener('click', async () => {
    await NexAPI.post('/auth/logout', {});
    localStorage.removeItem('nexhome_theme');
    window.location.href = '/';
  });
}


/* ════════════════════════════════════════════
   THEME TOGGLE BUTTON (topbar)
   ════════════════════════════════════════════ */
function initThemeToggleBtn() {
  document.getElementById('themeToggleBtn')?.addEventListener('click', () => {
    toggleTheme();
  });
}


/* ════════════════════════════════════════════
   PERIODIC SYNC — rooms + current energy hour
   ════════════════════════════════════════════ */
function startPeriodicSync() {
  setInterval(() => {
    AppState.rooms.forEach(r => {
      NexAPI.put(`/rooms/${encodeURIComponent(r.name)}`, {
        temp:     parseFloat(r.temp)   || 25,
        humidity: parseInt(r.humidity) || 60,
      });
    });

    const h = new Date().getHours();
    const v = AppState.energy.hourly[h];
    if (v !== undefined) {
      NexAPI.put('/energy/hourly', { hour: h, value: v });
    }
  }, 30_000);
}


/* ════════════════════════════════════════════
   BOOT — runs after all other scripts load
   ════════════════════════════════════════════ */
window.addEventListener('load', async () => {
  // Apply cached theme immediately (no flash)
  loadThemeFromStorage();

  // 1. Verify session and load user data
  const user = await loadCurrentUser();
  if (!user) return;   // redirected to /

  // 2. Sync all data from DB → AppState
  await syncFromAPI();

  // 3. Patch all mutation functions AFTER sync so IDs are correct
  applyAPIPatches();

  // 4. Wire up profile panel & logout
  initProfilePanel();
  initLogout();
  initThemeToggleBtn();

  // 5. Start background sensor sync
  startPeriodicSync();

  // 6. Re-render current page with fresh DB data
  navigateTo('dashboard');
  updateAlertBadge();
  updateDashboardStats();
});
