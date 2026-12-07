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

  // ---------- "You are here" ----------
  // Follows this device's GPS: blue dot + pale circle showing how accurate the fix is,
  // and a button on the map that jumps to you. onUpdate(pos) runs on every new fix.
  function trackMe(map, onUpdate, onError) {
    let dot = null;
    let ring = null;
    let last = null;
    let follow = false;

    const LocateControl = L.Control.extend({
      options: { position: 'topright' },
      onAdd() {
        const b = L.DomUtil.create('button', 'locate-btn');
        b.type = 'button';
        b.title = 'Show my location';
        b.setAttribute('aria-label', 'Show my location');
        b.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
        L.DomEvent.disableClickPropagation(b);
        L.DomEvent.on(b, 'click', () => {
          follow = true;
          b.classList.add('on');
          if (last) map.setView([last.lat, last.lng], Math.max(map.getZoom(), 17));
          else b.classList.add('waiting');
        });
        map.on('dragstart', () => { follow = false; b.classList.remove('on'); });
        this._btn = b;
        return b;
      }
    });
    const control = new LocateControl().addTo(map);

    if (!navigator.geolocation) {
      if (onError) onError('This browser cannot share its location.');
      return { stop() {} };
    }
    const id = navigator.geolocation.watchPosition(
      (p) => {
        last = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy) };
        const ll = [last.lat, last.lng];
        if (!dot) {
          ring = L.circle(ll, { radius: last.accuracy, color: '#2563eb', weight: 1, fillColor: '#2563eb', fillOpacity: 0.12, interactive: false }).addTo(map);
          dot = L.marker(ll, { icon: L.divIcon({ className: '', html: '<div class="me-dot"></div>', iconSize: [20, 20], iconAnchor: [10, 10] }), zIndexOffset: 1000 })
            .addTo(map).bindPopup('You are here');
        } else {
          dot.setLatLng(ll);
          ring.setLatLng(ll).setRadius(last.accuracy);
        }
        control._btn.classList.remove('waiting');
        if (follow) map.panTo(ll);
        if (onUpdate) onUpdate(last);
      },
      (err) => {
        control._btn.classList.remove('waiting');
        if (onError) onError(err.code === 1 ? 'Location is blocked. Allow location for this site in your browser settings.' : 'Waiting for a GPS signal…');
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
    );
    return { stop: () => navigator.geolocation.clearWatch(id), last: () => last };
  }

  // ---------- Other people's live positions ----------
  // Polls `url` (returns { players: [...] }) and keeps one marker per player.
  const TEAM_COLOURS = ['#e11d2e', '#2563eb', '#16a34a', '#9333ea', '#ea580c', '#0891b2', '#ca8a04', '#db2777'];
  function liveLayer(map, url, everyMs, onData) {
    const markers = {};
    async function refresh() {
      let data;
      try { data = await (await fetch(url, { headers: { Accept: 'application/json' } })).json(); } catch { return; }
      const seen = new Set();
      (data.players || []).forEach((p) => {
        seen.add(p.user_id);
        const colour = TEAM_COLOURS[(p.team_id || 0) % TEAM_COLOURS.length];
        const initials = esc(p.username.slice(0, 2).toUpperCase());
        const html = '<div class="live-pin" style="background:' + colour + '">' + initials + '</div>';
        const popup = '<b>' + esc(p.username) + '</b>' + (p.team ? '<br>' + esc(p.team) : '') +
          '<br><span style="color:#6b7280">' + ago(p.age_s) + (p.accuracy_m ? ' · ±' + p.accuracy_m + ' m' : '') + '</span>';
        if (markers[p.user_id]) {
          markers[p.user_id].setLatLng([p.latitude, p.longitude]).setPopupContent(popup);
          markers[p.user_id].setIcon(L.divIcon({ className: '', html, iconSize: [30, 30], iconAnchor: [15, 15] }));
        } else {
          markers[p.user_id] = L.marker([p.latitude, p.longitude], {
            icon: L.divIcon({ className: '', html, iconSize: [30, 30], iconAnchor: [15, 15] }), zIndexOffset: 500
          }).addTo(map).bindPopup(popup);
        }
      });
      Object.keys(markers).forEach((id) => {
        if (!seen.has(Number(id))) { map.removeLayer(markers[id]); delete markers[id]; }
      });
      if (onData) onData(data);
    }
    refresh();
    return setInterval(refresh, everyMs || 10000);
  }

  function ago(s) {
    if (s < 60) return s <= 5 ? 'just now' : s + ' s ago';
    return Math.round(s / 60) + ' min ago';
  }

  // Buttons with data-use-location="latId,lngId" fill those inputs with this device's position
  function wireUseLocationButtons(map) {
    document.querySelectorAll('[data-use-location]').forEach((b) => {
      b.addEventListener('click', () => {
        const [latId, lngId] = b.dataset.useLocation.split(',');
        const old = b.textContent;
        b.disabled = true; b.textContent = 'Getting your location…';
        navigator.geolocation.getCurrentPosition(
          (p) => {
            const lat = document.getElementById(latId), lng = document.getElementById(lngId);
            lat.value = p.coords.latitude.toFixed(6);
            lng.value = p.coords.longitude.toFixed(6);
            if (map) {
              // Same as clicking the map there: moves the picker marker too
              map.fire('click', { latlng: L.latLng(p.coords.latitude, p.coords.longitude) });
              map.setView([p.coords.latitude, p.coords.longitude], 18);
            }
            b.textContent = 'Set to your location (±' + Math.round(p.coords.accuracy) + ' m)';
            setTimeout(() => { b.textContent = old; b.disabled = false; }, 2500);
          },
          () => { b.textContent = 'Location blocked or unavailable'; setTimeout(() => { b.textContent = old; b.disabled = false; }, 2500); },
          { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
        );
      });
    });
  }

  // Remember where the map was (centre + zoom) for this browser tab, so reloading the page
  // after adding something doesn't jump back out to show everything. Returns true if restored.
  function rememberView(map, key) {
    let restored = false;
    try {
      const v = JSON.parse(sessionStorage.getItem(key));
      if (Array.isArray(v) && v.length === 3) { map.setView([v[0], v[1]], v[2]); restored = true; }
    } catch (e) { /* ignore */ }
    map.on('moveend', () => {
      const c = map.getCenter();
      try { sessionStorage.setItem(key, JSON.stringify([c.lat, c.lng, map.getZoom()])); } catch (e) { /* ignore */ }
    });
    return restored;
  }

  return { readJson, create, pin, circle, fit, picker, esc, trackMe, liveLayer, ago, wireUseLocationButtons, rememberView, TEAM_COLOURS };
})();
