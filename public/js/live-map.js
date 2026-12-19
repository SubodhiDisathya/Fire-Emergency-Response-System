const map = L.map('public-map', { minZoom: 11, maxBounds: KADUWELA_BOUNDS, maxBoundsViscosity: 1 }).setView(KADUWELA_CENTER, 12);
const incidentLayer = L.layerGroup().addTo(map);
const incidentIcon = L.divIcon({
  className: '',
  html: '<span class="map-pin-marker"><span>!</span></span>',
  iconSize: [28, 28],
  iconAnchor: [14, 26],
  popupAnchor: [0, -24]
});

L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; OpenStreetMap contributors'
}).addTo(map);
addKaduwelaBoundary(map);

function formatTime(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Time unavailable' : date.toLocaleString();
}

async function loadIncidents() {
  const message = $('map-message');
  try {
    const response = await fetch('/api/public/reports', { cache: 'no-store' });
    if (!response.ok) throw new Error('Unable to load reported incidents.');
    const reports = await response.json();
    incidentLayer.clearLayers();
    reports.forEach(report => {
      const marker = L.marker([report.lat, report.lng], { icon: incidentIcon });
      marker.bindPopup(
        '<div class="popup-title">' + esc(report.tp || 'Fire incident') + '</div>' +
        '<div class="popup-meta">' + esc(report.st === 'sent' ? 'Response in progress' : 'New report') +
        '<br>' + esc(formatTime(report.t)) + '</div>'
      );
      marker.addTo(incidentLayer);
    });
    $('map-count').textContent = reports.length + (reports.length === 1 ? ' reported incident' : ' reported incidents');
    message.textContent = reports.length ? '' : 'No incidents have been reported yet.';
    message.classList.remove('error');
  } catch (error) {
    message.textContent = error.message;
    message.classList.add('error');
    $('map-count').textContent = 'Reports unavailable';
  }
}

loadIncidents();
window.setInterval(loadIncidents, 15000);
setTimeout(() => map.invalidateSize(), 0);
