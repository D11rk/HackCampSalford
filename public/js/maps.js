// Small wrapper around Leaflet so every page draws maps the same way.
// Pages put their data in <script type="application/json" id="..."> and call these.
window.DipMap = (function () {
  function readJson(id) {
    const el = document.getElementById(id);
    return el ? JSON.parse(el.textContent) : null;
  }

  function create(elId, fallbackCenter) {
    const map = L.map(elId, { scrollWheelZoom: false }).setView(fallbackCenter || [51.5074, -0.1278], 14);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);
    return map;
  }

  // kind: '' (dip location), 'done', 'off', 'hb' (homebase), 'fin' (finish)
  function pin(map, lat, lng, label, kind, popupHtml) {
    const icon = L.divIcon({
      className: '',
      html: '<div class="map-pin ' + (kind || '') + '" style="width:28px;height:28px">' + label + '</div>',
      iconSize: [28, 28],
      iconAnchor: [14, 14]
    });
    const m = L.marker([lat, lng], { icon }).addTo(map);
    if (popupHtml) m.bindPopup(popupHtml);
    return m;
  }

  function circle(map, lat, lng, radius) {
    return L.circle([lat, lng], { radius, color: '#e11d2e', weight: 1, fillOpacity: 0.08 }).addTo(map);
  }

  function fit(map, points) {
    if (points.length === 1) map.setView(points[0], 16);
    else if (points.length > 1) map.fitBounds(points, { padding: [30, 30] });
  }

  // Clicking the map fills the given lat/lng inputs and moves a marker there
  function picker(map, latInput, lngInput) {
    let marker = null;
    const place = (lat, lng) => {
      if (marker) marker.setLatLng([lat, lng]);
      else marker = pin(map, lat, lng, '+', '');
    };
    const lat0 = parseFloat(latInput.value);
    const lng0 = parseFloat(lngInput.value);
    if (Number.isFinite(lat0) && Number.isFinite(lng0)) place(lat0, lng0);
    map.on('click', (e) => {
      latInput.value = e.latlng.lat.toFixed(6);
      lngInput.value = e.latlng.lng.toFixed(6);
      place(e.latlng.lat, e.latlng.lng);
    });
  }

  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  return { readJson, create, pin, circle, fit, picker, esc };
})();
