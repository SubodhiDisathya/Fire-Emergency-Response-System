const DEFAULT_LOCATION = KADUWELA_CENTER;
let selectedLocation = null;
let locationMarker = null;

const map = L.map('report-map', { minZoom: 11, maxBounds: KADUWELA_BOUNDS, maxBoundsViscosity: 1 }).setView(DEFAULT_LOCATION, 12);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; OpenStreetMap contributors'
}).addTo(map);
addKaduwelaBoundary(map);

function updateLocation(lat, lng, accuracy) {
  if (!isKaduwelaLocation(lat, lng)) {
    selectedLocation = null;
    if (locationMarker) {
      map.removeLayer(locationMarker);
      locationMarker = null;
    }
    $('location-value').value = 'No location selected';
    $('nearest-station').textContent = 'Select a location on the map';
    $('location-status').textContent = 'This report is outside the Kaduwela service area. Select a location inside the outlined area.';
    $('location-status').classList.add('error');
    return false;
  }
  selectedLocation = { lat, lng };
  $('location-status').classList.remove('error');
  if (locationMarker) locationMarker.setLatLng([lat, lng]);
  else locationMarker = L.marker([lat, lng]).addTo(map);
  locationMarker.bindPopup('Selected fire incident location');
  $('location-value').value = lat.toFixed(5) + ', ' + lng.toFixed(5);
  $('location-status').textContent = 'Selected location: ' + lat.toFixed(5) + ', ' + lng.toFixed(5) +
    (accuracy ? ' (GPS accuracy ±' + Math.round(accuracy) + ' m)' : '');
  const station = nearest(lat, lng);
  $('nearest-station').textContent = station.s.n + ' · approximately ' + station.d.toFixed(1) + ' km away';
  return true;
}

map.on('click', event => updateLocation(event.latlng.lat, event.latlng.lng));

$('use-location').addEventListener('click', () => {
  const button = $('use-location');
  const status = $('location-status');
  if (!navigator.geolocation) {
    status.textContent = 'This browser does not support GPS. Click the map to select the incident location.';
    status.classList.add('error');
    return;
  }
  button.disabled = true;
  status.classList.remove('error');
  status.textContent = 'Finding your current location…';
  navigator.geolocation.getCurrentPosition(position => {
    const lat = position.coords.latitude;
    const lng = position.coords.longitude;
    if (updateLocation(lat, lng, position.coords.accuracy)) map.setView([lat, lng], 15);
    button.disabled = false;
  }, error => {
    const message = error.code === error.PERMISSION_DENIED
        ? 'Location permission was denied. Allow location access or click the map to set the incident location.'
        : 'Could not get your location. Click the map to set the incident location.';
    status.textContent = message;
    status.classList.add('error');
    button.disabled = false;
  }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 });
});

$('report-form').addEventListener('submit', async event => {
  event.preventDefault();
  const message = $('ms');
  const submit = $('sb');
  const name = $('nm').value.trim();
  const phone = $('ph').value.trim();
  if (!selectedLocation) {
    message.textContent = 'Please select the incident location on the map or use your current location.';
    message.classList.add('error');
    return;
  }

  submit.disabled = true;
  message.classList.remove('error');
  message.textContent = 'Sending your report…';
  try {
    const response = await fetch('/api/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nm: name,
        ph: phone,
        tp: $('tp').value,
        ds: $('ds').value.trim(),
        lat: selectedLocation.lat,
        lng: selectedLocation.lng
      })
    });
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      throw new Error(result.error || 'Could not submit report. Please try again.');
    }
    const station = nearest(selectedLocation.lat, selectedLocation.lng);
    message.textContent = 'Report submitted. ' + station.s.n + ' is the nearest approximate response point; your report is now available in the Kaduwela dashboard. This demo does not send an automatic dispatch.';
    $('report-form').reset();
    selectedLocation = null;
    if (locationMarker) {
      map.removeLayer(locationMarker);
      locationMarker = null;
    }
    $('location-value').value = 'No location selected';
    $('location-status').textContent = 'Kaduwela service area is outlined on the map. Click inside the outline or use your current location.';
    $('nearest-station').textContent = 'Select a location on the map';
  } catch (error) {
    message.textContent = error.message || 'Could not submit report. Please try again.';
    message.classList.add('error');
  } finally {
    submit.disabled = false;
  }
});

setTimeout(() => map.invalidateSize(), 0);
