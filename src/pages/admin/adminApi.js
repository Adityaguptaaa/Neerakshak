// NEERAKSHAK Admin Real-Time API Client
// Connects to Next.js Backend (/api/admin/...) with local state fallback

const API_BASE = '/api/admin';

// Clean initial state
function getDefaultSeed() {
  return {
    areas: [],
    rivers: [
      { id: 'riv-1', name: 'Brahmaputra River', current: 18.2, danger: 18.0, trend: 'Rising', barColor: '#dc2626', spark: 'M2 16 L12 13 L22 14 L32 8 L42 6 L52 3' },
      { id: 'riv-2', name: 'Kolong River', current: 14.6, danger: 15.0, trend: 'Rising', barColor: '#eab308', spark: 'M2 15 L12 14 L22 11 L32 10 L42 7 L52 5' },
      { id: 'riv-3', name: 'Kakang River', current: 12.8, danger: 14.5, trend: 'Steady', barColor: '#16a34a', spark: 'M2 12 L12 13 L22 10 L32 11 L42 9 L52 9' }
    ],
    alerts: [],
    facilities: [],
    weather: {
      rainfall: '142 mm / 24h',
      advisory: 'Orange Alert (Heavy Rain)',
      humidity: '94% Humidity • 18 km/h NW',
      forecast: 'Intense spells expected over upper catchment'
    }
  };
}

let cachedState = null;
let isBackendLive = false;
let syncListeners = [];
let lastSyncHash = '';
let lastRiversHash = '';

export function buildRiverSparkPath(trend = 'Steady', current = 0, danger = 70) {
  const cur = Number(current);
  const dang = Number(danger) || 70;
  const ratio = dang > 0 && !isNaN(cur) ? cur / dang : 0.9;
  const endY = Math.round(Math.max(2, Math.min(16, 17 - (ratio - 0.85) * 75)));
  const t = String(trend || '').toLowerCase();
  let ys;
  if (t === 'rising') {
    ys = [
      Math.min(17, endY + 12),
      Math.min(17, endY + 9),
      Math.min(16, endY + 7),
      Math.min(15, endY + 4),
      Math.min(13, endY + 2),
      endY
    ];
  } else if (t === 'falling') {
    ys = [
      Math.max(2, endY - 12),
      Math.max(2, endY - 9),
      Math.max(3, endY - 7),
      Math.max(4, endY - 4),
      Math.max(5, endY - 2),
      endY
    ];
  } else {
    ys = [
      Math.min(17, endY + 1),
      endY,
      Math.max(2, endY - 1),
      endY,
      Math.min(17, endY + 1),
      endY
    ];
  }
  const xs = [2, 12, 22, 32, 42, 52];
  return ys.map((y, idx) => `${idx === 0 ? 'M' : 'L'}${xs[idx]} ${y}`).join(' ');
}

export function onSync(listener) {
  if (typeof listener === 'function') {
    syncListeners.push(listener);
  }
  return () => {
    syncListeners = syncListeners.filter(l => l !== listener);
  };
}

function notifySync(newState, force = false) {
  let nextHash = '';
  try { nextHash = JSON.stringify(newState); } catch (e) {}
  if (!force && nextHash && nextHash === lastSyncHash) return;
  if (nextHash) lastSyncHash = nextHash;
  syncListeners.forEach(fn => {
    try { fn(newState, isBackendLive); } catch (e) { console.error('Sync listener error:', e); }
  });
}

function updatePulseIndicator(online) {
  isBackendLive = online;
  const pulseWrap = document.querySelector('.rail-pulse-wrap');
  const dot = document.querySelector('.rail-online-dot');
  const txt = document.querySelector('.rail-online-text');
  if (dot && txt) {
    if (online) {
      dot.style.background = '#22c55e';
      dot.style.boxShadow = '0 0 8px rgba(34, 197, 94, 0.7)';
      txt.textContent = 'API LIVE';
      txt.style.color = '#15803d';
    } else {
      dot.style.background = '#0284c7';
      dot.style.boxShadow = '0 0 6px rgba(2, 132, 199, 0.5)';
      txt.textContent = 'LOCAL OK';
      txt.style.color = '#0369a1';
    }
  }
}

export async function fetchFullAdminState() {
  try {
    const res = await fetch(API_BASE, { cache: 'no-store' });
    if (res.ok) {
      const json = await res.json();
      if (json && json.success && json.data) {
        const prevRivers = (cachedState && Array.isArray(cachedState.rivers)) ? cachedState.rivers : [];
        const dbRivers = Array.isArray(json.data.rivers) ? json.data.rivers : [];
        let mergedRivers = dbRivers;
        if (prevRivers.length > 0) {
          mergedRivers = prevRivers.map(r => {
            const ov = dbRivers.find(m => m && (m.id === r.id || (m.name && r.name && m.name.toLowerCase() === r.name.toLowerCase())));
            return ov ? { ...r, ...ov } : r;
          });
        }
        const incomingWeather = json.data.weather;
        const hasWeather = incomingWeather && typeof incomingWeather === 'object' && Object.keys(incomingWeather).length > 0;
        const prevWeather = cachedState && cachedState.weather;
        const mergedWeather = hasWeather ? incomingWeather : (prevWeather && Object.keys(prevWeather).length > 0 ? prevWeather : getDefaultSeed().weather);
        cachedState = { ...json.data, rivers: mergedRivers, weather: mergedWeather };
        updatePulseIndicator(true);
        notifySync(cachedState);
        return cachedState;
      }
    }
  } catch (err) {
    // Backend offline or starting up
  }

  updatePulseIndicator(false);
  if (!cachedState) {
    cachedState = getDefaultSeed();
  }
  notifySync(cachedState);
  return cachedState;
}

export function getCurrentState() {
  if (!cachedState) cachedState = getDefaultSeed();
  return cachedState;
}

// --- AREA CRUD ---
export async function saveArea(areaData, index = -1) {
  if (!cachedState) cachedState = getDefaultSeed();

  // Optimistic local update
  if (index >= 0 && cachedState.areas[index]) {
    cachedState.areas[index] = { ...cachedState.areas[index], ...areaData };
  } else {
    cachedState.areas.unshift(areaData);
  }
  notifySync(cachedState);

  // Sync to Next.js backend
  try {
    const res = await fetch(`${API_BASE}/areas`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(areaData)
    });
    if (res.ok) {
      updatePulseIndicator(true);
      const json = await res.json();
      if (json.data && index < 0) {
        cachedState.areas[0] = json.data;
      }
    }
  } catch (e) {
    updatePulseIndicator(false);
  }
  return cachedState;
}

export async function deleteArea(indexOrId) {
  if (!cachedState) cachedState = getDefaultSeed();

  let targetId = null;
  let targetArea = null;
  if (typeof indexOrId === 'number' && cachedState.areas[indexOrId]) {
    targetArea = cachedState.areas[indexOrId];
    targetId = targetArea.id;
  } else {
    targetArea = (cachedState.areas || []).find(a => a.id === indexOrId || a.name === indexOrId);
    targetId = indexOrId;
  }

  // Pre-check lock before sending request
  if (targetArea && targetArea.underAuthorityAction) {
    throw new Error(`Area "${targetArea.name}" cannot be deleted because it is actively assigned to District Authority.`);
  }

  try {
    const param = targetId ? `id=${encodeURIComponent(targetId)}` : `index=${indexOrId}`;
    const res = await fetch(`${API_BASE}/areas?${param}`, { method: 'DELETE' });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.success === false) {
      throw new Error(json.error || 'Cannot delete area: Record locked by District Authority.');
    }

    if (typeof indexOrId === 'number') {
      cachedState.areas.splice(indexOrId, 1);
    } else {
      cachedState.areas = cachedState.areas.filter(a => a.id !== indexOrId);
    }
    notifySync(cachedState);
    updatePulseIndicator(true);
  } catch (e) {
    updatePulseIndicator(false);
    throw e;
  }
  return cachedState;
}

// --- ALERT CRUD ---
export async function addAlert(alertData) {
  if (!cachedState) cachedState = getDefaultSeed();
  cachedState.alerts.unshift(alertData);
  notifySync(cachedState);

  try {
    const res = await fetch(`${API_BASE}/alerts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(alertData)
    });
    if (res.ok) {
      updatePulseIndicator(true);
      const json = await res.json();
      if (json.data) cachedState.alerts[0] = json.data;
    }
  } catch (e) {
    updatePulseIndicator(false);
  }
  return cachedState;
}

export async function deleteAlert(indexOrId) {
  if (!cachedState) cachedState = getDefaultSeed();
  let targetId = null;
  if (typeof indexOrId === 'number' && cachedState.alerts[indexOrId]) {
    targetId = cachedState.alerts[indexOrId].id;
    cachedState.alerts.splice(indexOrId, 1);
  } else {
    targetId = indexOrId;
    cachedState.alerts = cachedState.alerts.filter(a => a.id !== indexOrId);
  }
  notifySync(cachedState);

  try {
    const param = targetId ? `id=${encodeURIComponent(targetId)}` : `index=${indexOrId}`;
    await fetch(`${API_BASE}/alerts?${param}`, { method: 'DELETE' });
    updatePulseIndicator(true);
  } catch (e) {
    updatePulseIndicator(false);
  }
  return cachedState;
}

// --- RIVER UPDATE ---
export async function updateRiver(riverIndex, riverData) {
  if (!cachedState) cachedState = getDefaultSeed();
  if (!Array.isArray(cachedState.rivers)) cachedState.rivers = [];

  const target = cachedState.rivers[riverIndex] || {};
  const merged = { ...target, ...riverData, isManualOverride: true, source: 'Admin Manual CWC Log' };
  const cur = Number(merged.current);
  const danger = Number(merged.danger) || 70;
  const warning = Number(merged.warning) || (danger - 0.8);
  merged.barColor = cur >= danger ? '#dc2626' : (cur >= warning ? '#f97316' : '#16a34a');
  merged.status = cur >= danger ? 'CRITICAL_BREACH' : (cur >= warning ? 'WARNING_WATCH' : 'SAFE_FLOW');
  merged.spark = buildRiverSparkPath(merged.trend, cur, danger);
  merged.lastUpdated = new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }) + ' IST';

  if (cachedState.rivers[riverIndex]) {
    cachedState.rivers[riverIndex] = merged;
  } else {
    cachedState.rivers.push(merged);
  }
  notifySync(cachedState, true);

  try {
    const res = await fetch(`${API_BASE}/rivers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(merged)
    });
    if (res.ok) {
      const json = await res.json();
      if (json && json.data && cachedState.rivers[riverIndex]) {
        cachedState.rivers[riverIndex] = { ...cachedState.rivers[riverIndex], ...json.data };
        notifySync(cachedState);
      }
      updatePulseIndicator(true);
    }
  } catch (e) {
    updatePulseIndicator(false);
  }
  return cachedState;
}

// --- FACILITY CRUD ---
export async function addFacility(facData) {
  if (!cachedState) cachedState = getDefaultSeed();
  cachedState.facilities.unshift(facData);
  notifySync(cachedState);

  try {
    const res = await fetch(`${API_BASE}/facilities`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(facData)
    });
    if (res.ok) {
      updatePulseIndicator(true);
      const json = await res.json();
      if (json.data) cachedState.facilities[0] = json.data;
    }
  } catch (e) {
    updatePulseIndicator(false);
  }
  return cachedState;
}

export async function deleteFacility(indexOrId) {
  if (!cachedState) cachedState = getDefaultSeed();
  let targetId = null;
  if (typeof indexOrId === 'number' && cachedState.facilities[indexOrId]) {
    targetId = cachedState.facilities[indexOrId].id;
    cachedState.facilities.splice(indexOrId, 1);
  } else {
    targetId = indexOrId;
    cachedState.facilities = cachedState.facilities.filter(f => f.id !== indexOrId);
  }
  notifySync(cachedState);

  try {
    const param = targetId ? `id=${encodeURIComponent(targetId)}` : `index=${indexOrId}`;
    await fetch(`${API_BASE}/facilities?${param}`, { method: 'DELETE' });
    updatePulseIndicator(true);
  } catch (e) {
    updatePulseIndicator(false);
  }
  return cachedState;
}

// --- WEATHER UPDATE ---
export async function updateWeather(weatherData) {
  if (!cachedState) cachedState = getDefaultSeed();
  cachedState.weather = { ...cachedState.weather, ...weatherData };
  notifySync(cachedState);

  try {
    await fetch(`${API_BASE}/weather`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(weatherData)
    });
    updatePulseIndicator(true);
  } catch (e) {
    updatePulseIndicator(false);
  }
  return cachedState;
}

// --- REAL-TIME RIVER TELEMETRY (Open-Meteo GloFAS & CWC) ---
export async function fetchLiveRiverTelemetry(basinId = 'bk') {
  try {
    const res = await fetch(`${API_BASE}/rivers/live?basin=${basinId}`, { cache: 'no-store' });
    if (res.ok) {
      const json = await res.json();
      if (json && json.success && Array.isArray(json.rivers) && json.rivers.length > 0) {
        if (!cachedState) cachedState = getDefaultSeed();
        const nextRiversHash = JSON.stringify(json.rivers);
        const changed = nextRiversHash !== lastRiversHash;
        lastRiversHash = nextRiversHash;
        cachedState.rivers = json.rivers;
        cachedState.riverTelemetryMeta = {
          source: json.source,
          basinId: json.basinId,
          timestamp: json.timestamp
        };
        updatePulseIndicator(true);
        if (changed) notifySync(cachedState);
        return json.rivers;
      }
    }
  } catch (err) {
    // Offline or fallback to cached
  }
  return (cachedState && cachedState.rivers) || [];
}

let riverPollTimer = null;
export function startLiveRiverPolling(basinId = 'bk', intervalMs = 35000) {
  if (riverPollTimer) clearInterval(riverPollTimer);
  fetchLiveRiverTelemetry(basinId);
  riverPollTimer = setInterval(() => {
    fetchLiveRiverTelemetry(basinId);
  }, intervalMs);
}

export function stopLiveRiverPolling() {
  if (riverPollTimer) {
    clearInterval(riverPollTimer);
    riverPollTimer = null;
  }
}

// Background auto-refresh / real-time synchronization every 8 seconds
let pollInterval = null;
export function startRealtimeSync() {
  if (pollInterval) clearInterval(pollInterval);
  fetchFullAdminState();
  pollInterval = setInterval(() => {
    fetchFullAdminState();
  }, 8000);
}

export function stopRealtimeSync() {
  if (pollInterval) {
    clearInterval(pollInterval);
    pollInterval = null;
  }
}
