/* 
   NEXHOME — SCHEDULE.JS
   Schedule CRUD, day picker, form logic
   */

function renderScheduleList() {
  const list = document.getElementById('scheduleList');
  if (!list) return;
  if (!AppState.schedules.length) {
    list.innerHTML = `<div class="empty-state"><div class="empty-icon">📅</div>No schedules yet. Create one!</div>`;
    return;
  }
  list.innerHTML = AppState.schedules.map(s => {
    const dev = AppState.getDevice(s.deviceId);
    const daysHtml = s.days.map(d => `<span class="sched-day-chip">${d}</span>`).join('');
    return `
      <div class="sched-item" id="sched${s.id}">
        <div class="sched-time">${s.time}</div>
        <div class="sched-info">
          <div class="sched-name">${s.name}</div>
          <div class="sched-detail">${dev ? dev.name : 'Unknown'} → <strong style="color:var(--accent-blue)">${s.action.toUpperCase()}</strong></div>
          <div class="sched-days">${daysHtml}</div>
        </div>
        <div class="sched-item-right">
          <label class="toggle-switch">
            <input type="checkbox" ${s.active ? 'checked' : ''} onchange="toggleSched(${s.id}, this.checked)">
            <span class="toggle-slider"></span>
          </label>
          <button class="sched-delete" onclick="deleteSched(${s.id})" title="Delete">✕</button>
        </div>
      </div>`;
  }).join('');
}

function toggleSched(id, state) {
  const s = AppState.schedules.find(x => x.id === id);
  if (s) { s.active = state; showToast(`Schedule "${s.name}" ${state ? 'enabled' : 'disabled'}`, 'info'); }
}

function deleteSched(id) {
  const s = AppState.schedules.find(x => x.id === id);
  AppState.schedules = AppState.schedules.filter(x => x.id !== id);
  renderScheduleList();
  if (s) showToast(`Schedule "${s.name}" deleted`, 'warning');
}

function populateSchedDeviceSelect() {
  const sel = document.getElementById('schedDevice');
  if (!sel) return;
  sel.innerHTML = AppState.devices.map(d =>
    `<option value="${d.id}">${d.name} (${d.room})</option>`
  ).join('');
}

function initSchedule() {
  populateSchedDeviceSelect();
  renderScheduleList();

  // Day picker toggle
  document.getElementById('dayPicker')?.addEventListener('click', e => {
    const btn = e.target.closest('.day-btn');
    if (!btn) return;
    btn.classList.toggle('active');
  });

  document.getElementById('schedForm')?.addEventListener('submit', e => {
    e.preventDefault();
    const name   = document.getElementById('schedName').value.trim();
    const devId  = parseInt(document.getElementById('schedDevice').value);
    const action = document.getElementById('schedAction').value;
    const time   = document.getElementById('schedTime').value;
    const days   = [...document.querySelectorAll('.day-btn.active')].map(b => b.dataset.day);
    if (!name || !days.length) { showToast('Please fill all fields', 'error'); return; }

    const newSched = { id: AppState.nextSchedId++, name, deviceId: devId, action, time, days, active: true };
    AppState.schedules.push(newSched);
    renderScheduleList();
    logActivity('sched', `<strong>${name}</strong> schedule created`);
    showToast(`Schedule "${name}" created!`, 'success');
    document.getElementById('schedForm').reset();
    document.querySelectorAll('.day-btn').forEach(b => b.classList.remove('active'));
  });

  // Simulate schedule execution every minute
  setInterval(checkSchedules, 60000);
}

function checkSchedules() {
  const now = new Date();
  const hm = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
  const dayNames = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const today = dayNames[now.getDay()];

  AppState.schedules.filter(s => s.active && s.time === hm && s.days.includes(today)).forEach(s => {
    const d = AppState.getDevice(s.deviceId); if (!d) return;
    if (s.action === 'on')    toggleDevice(s.deviceId, true);
    if (s.action === 'off')   toggleDevice(s.deviceId, false);
    if (s.action === 'dim50') { d.brightness = 50; }
    logActivity('sched', `<strong>${s.name}</strong> executed automatically`);
    showToast(`Schedule "${s.name}" ran!`, 'success');
  });
}
