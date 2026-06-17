/*
   NEXHOME — APP.JS
   Navigation, page routing, initialization
*/

const pageTitles = {
  dashboard: 'Dashboard',
  devices:   'Devices',
  schedule:  'Schedule',
  security:  'Security',
  energy:    'Energy',
};

let currentPage = 'dashboard';

function navigateTo(page) {
  // Update nav
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.page === page);
  });
  // Update pages
  document.querySelectorAll('.page').forEach(p => {
    p.classList.toggle('active', p.id === `page-${page}`);
  });
  // Update topbar title
  const titleEl = document.getElementById('pageTitle');
  if (titleEl) titleEl.textContent = pageTitles[page] || page;

  currentPage = page;

  // Page-specific re-renders
  if (page === 'dashboard') {
    renderQuickControls();
    renderRoomsList();
    renderActivityFeed();
    updateDashboardStats();
  }
  if (page === 'devices') {
    renderDevicesGrid(currentFilter);
  }
  if (page === 'schedule') {
    populateSchedDeviceSelect();
    renderScheduleList();
  }
  if (page === 'security') {
    renderAlertsList();
    updateAlertBadge();
  }
  if (page === 'energy') {
    updateEnergyStats();
    renderDeviceBreakdown();
    setTimeout(() => { drawHourlyChart(); drawWeeklyChart(); }, 80);
  }

  // Close sidebar on mobile
  if (window.innerWidth <= 900) {
    document.getElementById('sidebar').classList.remove('open');
  }
}

function initNavigation() {
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => navigateTo(btn.dataset.page));
  });

  // Sidebar toggle (mobile)
  document.getElementById('sidebarToggle')?.addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
  });

  // Notification bell → go to Security page
  document.getElementById('notifBtn')?.addEventListener('click', () => {
    navigateTo('security');
  });
}

/* ============================================
   BOOT
   ============================================ */
document.addEventListener('DOMContentLoaded', () => {
  // Apply saved theme immediately (before API responds) to avoid flash
  loadThemeFromStorage();

  // Core utils
  startClock();
  updateGreeting();
  startEnvSimulation();

  // Init all modules
  initDashboard();
  initAddDevice();
  initFilterTabs();
  initSchedule();
  initSecurity();
  initEnergy();

  // Navigation
  initNavigation();

  // Start on dashboard
  navigateTo('dashboard');

  // Welcome toast (after slight delay)
  setTimeout(() => showToast('Welcome to NexHome! 🏠', 'success'), 1000);

  console.log('%c NexHome Loaded ', 'background:#3de0ff;color:#000;font-weight:bold;padding:4px 10px;border-radius:4px;');
});
