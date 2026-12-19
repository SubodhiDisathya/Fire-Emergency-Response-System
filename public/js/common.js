// Approximate Kaduwela service-area box; confirm the official boundary before deployment.
const KADUWELA_CENTER = [6.9357, 79.9843];
const KADUWELA_BOUNDS = [[6.86, 79.90], [7.01, 80.08]];
const STATIONS = [
  { n: "Kotte Fire Brigade", a: "Kotte", source: "Google Maps", lat: 6.920489805, lng: 79.88745639 },
  { n: "CMC Sub Station 05", a: "Parliament Member Housing Complex, Sri Jayawardenepura Kotte", source: "Google Maps, CMC Official Website", lat: 6.878657425, lng: 79.92411385 },
  { n: "CMC Main Fire Station", a: "T.B. Jayah Mawatha, Colombo 10", source: "Google Maps, CMC Official Website", lat: 6.923504858, lng: 79.86285724 }
];
function isKaduwelaLocation(lat, lng) {
  return lat >= KADUWELA_BOUNDS[0][0] && lat <= KADUWELA_BOUNDS[1][0] &&
    lng >= KADUWELA_BOUNDS[0][1] && lng <= KADUWELA_BOUNDS[1][1];
}
function addKaduwelaBoundary(map) {
  return L.rectangle(KADUWELA_BOUNDS, {
    color: "#d9383d",
    weight: 1,
    dashArray: "6 5",
    fillColor: "#d9383d",
    fillOpacity: 0.035
  }).addTo(map);
}
function hav(a, b, c, d) {
  const R = 6371, r = Math.PI / 180, x = (c - a) * r, y = (d - b) * r;
  const h = Math.sin(x / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(y / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function nearest(lat, lng) {
  let best = null;
  STATIONS.forEach(s => { const d = hav(lat, lng, s.lat, s.lng); if (!best || d < best.d) best = { s, d }; });
  return best;
}
function esc(t) { const d = document.createElement('div'); d.textContent = t == null ? '' : t; return d.innerHTML; }
const $ = id => document.getElementById(id);
