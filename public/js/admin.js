let token = null;
let reports = [];
let selectedId = null;
let activeView = 'dash';
let lastSnapshot = '';
let pollTimer = null;
let simulationFrame = null;
let routeMapInstance = null;
let stationMapInstance = null;

try { token = sessionStorage.getItem('tk'); } catch (error) {}

function setToken(value) {
  token = value;
  try {
    if (token) sessionStorage.setItem('tk', token);
    else sessionStorage.removeItem('tk');
  } catch (error) {
    const message = $('login-message');
    if (message) message.textContent = 'Could not save your sign-in for this browser session.';
  }
}

function logout() {
  setToken(null);
  reports = [];
  selectedId = null;
  lastSnapshot = '';
  render();
}

async function api(url, options) {
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + token,
      ...(options && options.headers ? options.headers : {})
    }
  });
  if (response.status === 401) {
    logout();
    throw new Error('Your session expired. Please sign in again.');
  }
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result.error || 'The request could not be completed.');
  }
  return response.json();
}

function render() {
  if (!token || activeView !== 'dash') clearRouteMap();
  if (!token || activeView !== 'stations') clearStationMap();
  $('lo').hidden = !token;
  if (!token) {
    $('app').innerHTML =
      '<section class="panel admin-login-card">' +
        '<div class="login-badge">↗</div>' +
        '<span class="admin-kicker">AUTHORIZED ACCESS</span>' +
        '<h1>Driver dashboard</h1>' +
        '<p>Sign in to review Kaduwela emergency reports, locate the approximate response point, and update response status.</p>' +
        '<form id="login-form">' +
          '<label class="field"><span>Admin password</span><input id="pw" type="password" autocomplete="current-password" placeholder="Enter dashboard password" required></label>' +
          '<button class="button button-primary" id="lg" type="submit">Sign in <span aria-hidden="true">→</span></button>' +
        '</form>' +
        '<p class="form-message" id="login-message" role="status" aria-live="polite"></p>' +
        '<p class="form-disclaimer">Demo access is protected by a server-side password. Change the default before using beyond a local demo.</p>' +
      '</section>';
    $('login-form').addEventListener('submit', login);
    return;
  }

  $('app').innerHTML =
    '<section class="admin-welcome">' +
      '<div><span class="admin-kicker"><i></i> KADUWELA FIRE RESPONSE</span><h1>Fire Engine Driver Dashboard</h1><p>Review alerts, assigned incidents, and response route information.</p></div>' +
    '</section>' +
    '<nav class="admin-tabs" aria-label="Dashboard sections">' +
      '<a href="#" data-view="dash" class="' + (activeView === 'dash' ? 'active' : '') + '">🚨 Alerts</a>' +
      '<a href="#" data-view="report" class="' + (activeView === 'report' ? 'active' : '') + '">Reports</a>' +
      '<a href="#" data-view="stations" class="' + (activeView === 'stations' ? 'active' : '') + '">Fire stations</a>' +
    '</nav><div id="admin-content"></div>';

  document.querySelectorAll('[data-view]').forEach(link => {
    link.addEventListener('click', event => {
      event.preventDefault();
      activeView = link.dataset.view;
      render();
    });
  });
  drawCurrentView();
}

async function login(event) {
  event.preventDefault();
  const button = $('lg');
  const message = $('login-message');
  button.disabled = true;
  message.textContent = 'Signing in…';
  message.classList.remove('error');
  try {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: $('pw').value })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error === 'bad password' ? 'Incorrect password. Please try again.' : 'Sign-in failed.');
    setToken(result.token);
    lastSnapshot = '';
    render();
    await poll(true);
  } catch (error) {
    message.textContent = error.message || 'Sign-in failed. Check the server and try again.';
    message.classList.add('error');
  } finally {
    if ($('lg')) $('lg').disabled = false;
  }
}

function drawCurrentView() {
  if (!token) return;
  if (activeView === 'dash') drawDashboard();
  else if (activeView === 'report') drawReports();
  else drawStations();
}

function drawDashboard() {
  const content = $('admin-content');
  if (!content) return;
  clearRouteMap();
  if (selectedId === null && reports.length) {
    const newest = reports.find(report => report.st === 'new') || reports[0];
    selectedId = newest.id;
  }
  const newCount = reports.filter(report => report.st === 'new').length;
  const notification = newCount
    ? '<div class="emergency-alert-banner"><span>!</span><b>NEW FIRE EMERGENCY ALERT!</b></div><p class="notification-copy">' +
      newCount + (newCount === 1 ? ' new report needs review.' : ' new reports need review.') + '</p>'
    : '<div class="notification-empty">No new fire alerts. New user reports will appear here.</div>';
  content.innerHTML =
    '<div class="driver-overview">' +
      '<section class="panel driver-notifications">' +
        '<div class="driver-section-head"><h2>Emergency Notifications</h2><span class="status-tag">LIVE</span></div>' +
        notification +
        '<p class="notification-help">Reports submitted from the User page are shown in this dashboard.</p>' +
      '</section>' +
      '<section class="panel driver-assigned">' +
        '<div class="driver-section-head"><div><h2>Assigned Fire Incidents</h2><p id="alert-count">Loading…</p></div></div>' +
        '<div class="assigned-list" id="assigned-list"></div>' +
      '</section>' +
    '</div>' +
    '<section class="panel driver-detail-panel" id="incident-detail"><div class="admin-empty">Select an incident to view its report and response route.</div></section>';
  drawList();
  if (selectedId !== null) drawDetail(selectedId);
}

function drawList() {
  const box = $('assigned-list');
  if (!box) return;
  const count = $('alert-count');
  if (count) count.textContent = reports.length + (reports.length === 1 ? ' report received' : ' reports received');
  if (!reports.length) {
    box.innerHTML = '<div class="admin-empty">No assigned incidents yet.</div>';
    return;
  }

  box.innerHTML = '';
  reports.forEach(report => {
    const station = nearest(report.lat, report.lng);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'assigned-incident-row' + (report.id === selectedId ? ' selected' : '');
    button.innerHTML =
      '<span class="assigned-incident-top"><strong>' + esc(report.tp || 'Fire incident') + '</strong>' +
        '<span class="status-tag ' + (report.st === 'sent' ? 'sent' : '') + '">' + (report.st === 'sent' ? 'DISPATCHED' : 'NEW') + '</span></span>' +
      '<small>' + esc(report.nm) + ' · ' + esc(report.ph) + '</small>' +
      '<small>Nearest response point: ' + esc(station.s.n) + ' · ' + station.d.toFixed(1) + ' km</small>' +
      '<small>Received ' + esc(new Date(report.t).toLocaleString()) + '</small>';
    button.addEventListener('click', () => {
      selectedId = report.id;
      drawDashboard();
    });
    box.appendChild(button);
  });
}

function drawDetail(id) {
  const report = reports.find(item => item.id === id);
  const detail = $('incident-detail');
  if (!report || !detail) return;
  if (simulationFrame !== null) {
    cancelAnimationFrame(simulationFrame);
    simulationFrame = null;
  }
  const station = nearest(report.lat, report.lng);
  const eta = Math.max(1, Math.round(station.d * 1.3 / 40 * 60));
  detail.innerHTML =
    '<div class="driver-detail">' +
      '<div class="driver-section-head detail-heading"><div><span class="admin-kicker">NEW EMERGENCY REPORT</span><h2>' + esc(report.tp || 'Fire incident') + '</h2></div>' +
        '<span class="status-tag ' + (report.st === 'sent' ? 'sent' : '') + '">' + (report.st === 'sent' ? 'DISPATCHED' : 'NEW FIRE EMERGENCY') + '</span></div>' +
      '<div class="incident-information">' +
        '<div class="reporter-information">' +
          '<div class="detail-fact"><small>REPORTER</small><b>' + esc(report.nm) + '</b></div>' +
          '<div class="detail-fact"><small>CONTACT NUMBER</small><b><a href="tel:' + esc(report.ph) + '">' + esc(report.ph) + '</a></b></div>' +
          '<div class="detail-fact"><small>INCIDENT LOCATION</small><b>' + report.lat.toFixed(5) + ', ' + report.lng.toFixed(5) + '</b></div>' +
          '<div class="detail-fact"><small>DESCRIPTION</small><b>' + (report.ds ? esc(report.ds) : 'No additional description provided.') + '</b></div>' +
        '</div>' +
        '<aside class="response-summary"><span class="nearest-icon">✦</span><small>NEAREST APPROXIMATE RESPONSE POINT</small><b>' + esc(station.s.n) + '</b><span>Approx. ' + station.d.toFixed(1) + ' km away</span></aside>' +
      '</div>' +
      '<section class="route-section"><div class="driver-section-head"><div><h2>Incident Response Route</h2><p>Approximate route from response point to incident</p></div></div>' +
        '<div class="route-metrics"><div><small>STRAIGHT-LINE DISTANCE</small><b>' + station.d.toFixed(1) + ' km</b></div><div><small>ESTIMATED TRAVEL TIME</small><b>' + eta + ' min</b></div><div><small>ROUTE STATUS</small><b>' + (report.st === 'sent' ? 'Response dispatched' : 'Response pending') + '</b></div></div>' +
        '<div id="route-map" class="admin-route-map" role="application" aria-label="Map showing the response point and fire incident"></div>' +
        '<p class="route-note">Map and travel estimate are illustrative only; this is not live road navigation or an automatic dispatch.</p>' +
        '<div class="driver-actions"><button class="button button-primary dispatch-action" id="simulate" type="button">Start Fire Engine Simulation</button>' +
          '<button class="button button-outline" id="dispatch" type="button" ' + (report.st === 'sent' ? 'disabled' : '') + '>' + (report.st === 'sent' ? 'Response marked as dispatched' : 'Mark as dispatched') + '</button>' +
          '<a class="button button-outline" href="/live-map.html">View Public Map</a></div>' +
        '<p class="form-message" id="simulation-message" role="status" aria-live="polite"></p><p class="form-message" id="dispatch-message" role="status"></p>' +
      '</section>' +
    '</div>';
  const route = renderRouteMap(report, station.s);
  const simulate = $('simulate');
  if (simulate && route) {
    simulate.addEventListener('click', () => {
      if (simulationFrame !== null) cancelAnimationFrame(simulationFrame);
      simulate.disabled = true;
      $('simulation-message').textContent = 'Fire engine is moving to the incident… (simulation only)';
      const duration = 8000;
      let startedAt = null;
      const step = timestamp => {
        if (startedAt === null) startedAt = timestamp;
        const progress = Math.min(1, (timestamp - startedAt) / duration);
        route.truck.setLatLng([
          route.start[0] + (route.end[0] - route.start[0]) * progress,
          route.start[1] + (route.end[1] - route.start[1]) * progress
        ]);
        if (progress < 1) simulationFrame = requestAnimationFrame(step);
        else {
          simulationFrame = null;
          simulate.disabled = false;
          simulate.textContent = 'Run Simulation Again';
          $('simulation-message').textContent = 'Simulation complete. No real vehicle was dispatched.';
        }
      };
      simulationFrame = requestAnimationFrame(step);
    });
  }
  const dispatch = $('dispatch');
  if (dispatch && report.st !== 'sent') {
    dispatch.addEventListener('click', async () => {
      dispatch.disabled = true;
      $('dispatch-message').textContent = 'Updating report…';
      try {
        await api('/api/reports/' + report.id + '/dispatch', { method: 'POST' });
        report.st = 'sent';
        drawList();
        drawDetail(report.id);
      } catch (error) {
        const message = $('dispatch-message');
        if (message) {
          message.textContent = error.message;
          message.classList.add('error');
        }
        if ($('dispatch')) $('dispatch').disabled = false;
      }
    });
  }
}

function renderRouteMap(report, station) {
  const element = $('route-map');
  if (!element || !window.L) {
    if (element) element.textContent = 'The map library did not load. Check your internet connection.';
    return null;
  }
  clearRouteMap();
  const map = L.map(element, { scrollWheelZoom: false, minZoom: 8 });
  routeMapInstance = map;
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors'
  }).addTo(map);
  addKaduwelaBoundary(map);
  const start = [station.lat, station.lng];
  const end = [report.lat, report.lng];
  const stationIcon = L.divIcon({
    className: '',
    html: '<span class="route-pin station">S</span>',
    iconSize: [32, 38],
    iconAnchor: [16, 35]
  });
  const incidentIcon = L.divIcon({
    className: '',
    html: '<span class="route-pin incident">!</span>',
    iconSize: [32, 38],
    iconAnchor: [16, 35]
  });
  const truckIcon = L.divIcon({
    className: '',
    html: '<span class="truck-map-marker">🚒</span>',
    iconSize: [32, 32],
    iconAnchor: [16, 16]
  });
  L.marker(start, { icon: stationIcon }).addTo(map).bindPopup(esc(station.n));
  L.marker(end, { icon: incidentIcon }).addTo(map).bindPopup('Fire incident location');
  L.polyline([start, end], { color: '#d9383d', dashArray: '7 8', weight: 4 }).addTo(map);
  const truck = L.marker(start, { icon: truckIcon, zIndexOffset: 500 }).addTo(map);
  map.fitBounds([start, end], { padding: [35, 35], maxZoom: 13 });
  setTimeout(() => map.invalidateSize(), 0);
  return { map, truck, start, end };
}

function clearRouteMap() {
  if (simulationFrame !== null) {
    cancelAnimationFrame(simulationFrame);
    simulationFrame = null;
  }
  if (routeMapInstance) {
    routeMapInstance.remove();
    routeMapInstance = null;
  }
}

function clearStationMap() {
  if (stationMapInstance) {
    stationMapInstance.remove();
    stationMapInstance = null;
  }
}

function drawReports() {
  const content = $('admin-content');
  let html = '<section class="panel"><div class="admin-panel-head"><div><h2>All reports</h2><p>Contact details are visible only in this authorized dashboard.</p></div></div>';
  if (!reports.length) html += '<div class="admin-empty">No reports to display.</div>';
  else {
    html += '<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Received</th><th>Incident</th><th>Reporter</th><th>Nearest response point</th><th>Status</th></tr></thead><tbody>';
    reports.forEach(report => {
      html += '<tr><td>' + esc(new Date(report.t).toLocaleString()) + '</td><td>' + esc(report.tp || 'Fire incident') + '</td>' +
        '<td>' + esc(report.nm) + '<br>' + esc(report.ph) + '</td><td>' + esc(nearest(report.lat, report.lng).s.n) + '</td>' +
        '<td>' + (report.st === 'sent' ? 'Dispatched' : 'New') + '</td></tr>';
    });
    html += '</tbody></table></div>';
  }
  html += '<div class="admin-toolbar" style="padding:13px 15px"><span class="route-note">Reports are stored on this server.</span><button class="button button-outline" id="clear-reports" type="button">Clear all reports</button></div></section>';
  content.innerHTML = html;
  $('clear-reports').addEventListener('click', async () => {
    if (!reports.length || !window.confirm('Delete all reports? This cannot be undone.')) return;
    const button = $('clear-reports');
    button.disabled = true;
    try {
      await api('/api/reports', { method: 'DELETE' });
      selectedId = null;
      await poll(true);
    } catch (error) {
      const notice = document.createElement('p');
      notice.className = 'admin-error';
      notice.textContent = error.message;
      content.prepend(notice);
      button.disabled = false;
    }
  });
}

function drawStations() {
  const content = $('admin-content');
  clearStationMap();
  let html = '<section class="panel"><div class="admin-panel-head"><div><h2>Fire stations</h2><p>Locations from the supplied station list. Confirm availability with local response teams.</p></div></div><div id="stations-map" class="admin-route-map" role="application" aria-label="Map of fire station locations"></div><div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Fire station</th><th>Address</th><th>Latitude</th><th>Longitude</th><th>Source</th><th>Reports assigned by distance</th></tr></thead><tbody>';
  STATIONS.forEach(station => {
    const assigned = reports.filter(report => nearest(report.lat, report.lng).s === station).length;
    html += '<tr><td>' + esc(station.n) + '</td><td>' + esc(station.a) + '</td><td>' + station.lat.toFixed(5) + '</td><td>' + station.lng.toFixed(5) + '</td><td>' + esc(station.source) + '</td><td>' + assigned + '</td></tr>';
  });
  content.innerHTML = html + '</tbody></table></div></section>';
  const element = $('stations-map');
  if (!window.L) {
    element.textContent = 'The map library did not load. Check your internet connection.';
    return;
  }
  const map = L.map(element, { scrollWheelZoom: false, minZoom: 8 });
  stationMapInstance = map;
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors'
  }).addTo(map);
  const bounds = [];
  STATIONS.forEach(station => {
    const position = [station.lat, station.lng];
    bounds.push(position);
    L.marker(position).addTo(map).bindPopup('<b>' + esc(station.n) + '</b><br>' + esc(station.a));
  });
  map.fitBounds(bounds, { padding: [30, 30], maxZoom: 12 });
  setTimeout(() => map.invalidateSize(), 0);
}

async function poll(force) {
  if (!token) return;
  try {
    const data = await api('/api/reports');
    const snapshot = JSON.stringify(data);
    reports = data;
    if (selectedId !== null && !reports.some(report => report.id === selectedId)) selectedId = null;
    if (snapshot !== lastSnapshot || force) {
      lastSnapshot = snapshot;
      drawCurrentView();
    }
  } catch (error) {
    if (error.message !== 'Your session expired. Please sign in again.' && token) {
      const content = $('admin-content');
      if (content && !content.querySelector('.admin-error')) {
        const notice = document.createElement('p');
        notice.className = 'admin-error';
        notice.textContent = 'Could not refresh reports: ' + error.message;
        content.prepend(notice);
      }
    }
  }
}

$('lo').addEventListener('click', logout);
render();
poll(true);
pollTimer = window.setInterval(() => poll(false), 5000);
