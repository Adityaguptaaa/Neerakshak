// NEERAKSHAK District Authority Portal API Client
// Connects UI with Next.js Backend & Local Data Persistence with Real-time Telemetry Sync

const API_BASE = '/api/authority';

let cachedState = null;
let syncListeners = [];

function notifySync(state) {
  syncListeners.forEach(fn => {
    try { fn(state); } catch (e) { console.error('Authority sync error:', e); }
  });
}

export function onAuthoritySync(callback) {
  if (typeof callback === 'function') {
    syncListeners.push(callback);
  }
}

export function getCurrentAuthorityState() {
  if (!cachedState) {
    cachedState = getDefaultAuthoritySeed();
  }
  return cachedState;
}

function getDefaultAuthoritySeed() {
  return {
    villages: [],
    requests: [],
    allocations: [],
    coordinations: [],
    operations: [],
    logs: []
  };
}

function deduplicateAllocations(list = []) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    if (!item || item.isClosed || item.caseClosed) continue;
    const key = String(item.id || `${item.village || ''}-${item.timestamp || ''}`).trim().toLowerCase();
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    out.push(item);
  }
  return out;
}

// Fetch complete state from backend
export async function fetchFullAuthorityState() {
  try {
    const res = await fetch(`${API_BASE}`, { cache: 'no-store' });
    if (res.ok) {
      const json = await res.json();
      if (json && json.success && json.data) {
        if (Array.isArray(json.data.allocations)) {
          json.data.allocations = deduplicateAllocations(json.data.allocations);
        }
        cachedState = json.data;
        notifySync(cachedState);
        return cachedState;
      }
    }
  } catch (err) {
    // Offline / fallback to local cache
  }
  if (!cachedState) cachedState = getDefaultAuthoritySeed();
  return cachedState;
}

// Request Decision (Approve / Reject)
export async function confirmRequestDecisionApi(reqIdOrIndex, decision, reason, assignDetails = {}) {
  if (!cachedState) cachedState = getDefaultAuthoritySeed();

  const targetReq = typeof reqIdOrIndex === 'number'
    ? (cachedState.requests || [])[reqIdOrIndex]
    : (cachedState.requests || []).find(r => r.id === reqIdOrIndex);

  if (targetReq) {
    targetReq.status = decision;
    targetReq.isProcessed = true;
    targetReq.reason = reason || `${decision} by DDMA`;
    cachedState.requests = (cachedState.requests || []).filter(r => r.id !== targetReq.id);

    if (!cachedState.logs) cachedState.logs = [];
    cachedState.logs.unshift({
      id: `LOG-${Date.now().toString(36).toUpperCase()}`,
      time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      actor: 'District Authority (DDMA)',
      note: `${decision} request ${targetReq.id} for ${targetReq.village} (${targetReq.items}).`
    });
    notifySync(cachedState);
  }

  try {
    const res = await fetch(`${API_BASE}/requests`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: targetReq ? targetReq.id : reqIdOrIndex,
        decision,
        reason,
        leadAgency: assignDetails.leadAgency || '',
        leadOfficerName: assignDetails.leadOfficerName || '',
        leadOfficerId: assignDetails.leadOfficerId || '',
        leadOfficerContact: assignDetails.leadOfficerContact || ''
      })
    });
    if (res.ok) {
      await fetchFullAuthorityState();
    }
  } catch (e) {
    console.warn('Backend request decision sync error:', e);
  }

  return cachedState;
}

// Direct Allocation to Godown (Real Officer & Inventory Persistence)
export async function allocateDirectResourcesApi(village, summary, officerDetails = {}, counts = {}) {
  if (!cachedState) cachedState = getDefaultAuthoritySeed();
  if (!cachedState.allocations) cachedState.allocations = [];

  const villageClean = String(village || '').trim().toLowerCase();
  const existing = cachedState.allocations.find(a =>
    !a.isClosed && !a.caseClosed && a.status !== 'Dispatched' && !a.dispatchedDate &&
    a.village && a.village.trim().toLowerCase() === villageClean
  );

  const leadAgency = (officerDetails.leadAgency || officerDetails.agency || '').trim();
  const leadOfficerName = (officerDetails.leadOfficerName || officerDetails.officerName || '').trim();
  const leadOfficerId = (officerDetails.leadOfficerId || officerDetails.officerId || '').trim();
  const leadOfficerContact = (officerDetails.leadOfficerContact || officerDetails.officerContact || '').trim();

  if (existing) {
    existing.summary = summary;
    if (counts.boats !== undefined) existing.boats = Number(counts.boats) || 0;
    if (counts.jackets !== undefined) { existing.jackets = Number(counts.jackets) || 0; existing.lifeJackets = existing.jackets; }
    if (counts.food !== undefined) { existing.food = Number(counts.food) || 0; existing.foodPackets = existing.food; }
    if (counts.meds !== undefined) { existing.meds = Number(counts.meds) || 0; existing.medicalKits = existing.meds; }
    existing.godownStatus = 'Updated by Authority • Pending Godown Dispatch';
    existing.timestamp = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    if (leadAgency) existing.leadAgency = leadAgency;
    if (leadOfficerName) existing.leadOfficerName = leadOfficerName;
    if (leadOfficerId) existing.leadOfficerId = leadOfficerId;
    if (leadOfficerContact) existing.leadOfficerContact = leadOfficerContact;
    if (leadAgency || leadOfficerName) {
      existing.escortOfficer = [leadAgency, leadOfficerName].filter(Boolean).join(' • ');
    }

    try {
      await fetch(`${API_BASE}/allocations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(existing)
      });
      await fetchFullAuthorityState();
    } catch (e) {
      console.warn('Backend allocation sync notice:', e);
    }
    return existing;
  }

  const newAlloc = {
    id: `ALC-${Date.now().toString(36).slice(-5).toUpperCase()}`,
    village,
    summary,
    boats: Number(counts.boats) || 0,
    jackets: Number(counts.jackets) || 0,
    lifeJackets: Number(counts.jackets) || 0,
    food: Number(counts.food) || 0,
    foodPackets: Number(counts.food) || 0,
    meds: Number(counts.meds) || 0,
    medicalKits: Number(counts.meds) || 0,
    tents: Number(counts.tents) || 0,
    godownStatus: 'Sent to Godown Manager • Awaiting Dispatch',
    deliveryProgress: 25,
    timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    assignedGodown: 'Central Relief Godown',
    escortOfficer: [leadAgency, leadOfficerName].filter(Boolean).join(' • ') || 'Pending Escort Assignment',
    leadAgency,
    leadOfficerName,
    leadOfficerId,
    leadOfficerContact
  };

  cachedState.allocations.unshift(newAlloc);
  notifySync(cachedState);

  try {
    await fetch(`${API_BASE}/allocations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newAlloc)
    });
    await fetchFullAuthorityState();
  } catch (e) {
    console.warn('Backend allocation sync error:', e);
  }

  return newAlloc;
}

// NDRF / SDRF Multi-Agency Coordination Log
export async function logCoordinationApi(agency, sector, update, commander = '', contact = '', strength = '', status = 'Deployed On Water', inventorySummary = '') {
  if (!cachedState) cachedState = getDefaultAuthoritySeed();

  const record = {
    id: `CORD-${Date.now().toString(36).slice(-5).toUpperCase()}`,
    agency,
    sector,
    update,
    commander: commander || 'Assigned Officer',
    contact: contact || 'DEOC Channel',
    strength: strength || '',
    status: status || 'Deployed On Water',
    inventorySummary,
    callLog: update,
    timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
  };

  if (!cachedState.coordinations) cachedState.coordinations = [];
  cachedState.coordinations.unshift(record);

  if (!cachedState.logs) cachedState.logs = [];
  cachedState.logs.unshift({
    id: `LOG-${Date.now().toString(36).toUpperCase()}`,
    time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    actor: 'District Authority (DDMA)',
    note: `Logged ${agency} (${record.commander}) deployment for ${sector}.`
  });

  notifySync(cachedState);

  try {
    await fetch(`${API_BASE}/coordinations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(record)
    });
  } catch (e) {
    console.warn('Backend coordination sync error:', e);
  }

  return record;
}

// Operations Management
export async function saveOperationApi(title, status, summary) {
  if (!cachedState) cachedState = getDefaultAuthoritySeed();

  const op = {
    id: `OP-${Math.floor(310 + Math.random() * 90)}`,
    title,
    status,
    summary,
    timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
  };

  if (!cachedState.operations) cachedState.operations = [];
  cachedState.operations.unshift(op);

  if (!cachedState.logs) cachedState.logs = [];
  cachedState.logs.unshift({
    id: `LOG-${Date.now().toString(36).toUpperCase()}`,
    time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    actor: 'District Authority (DDMA)',
    note: `Updated rescue operation "${title}" (${status}).`
  });

  notifySync(cachedState);

  try {
    await fetch(`${API_BASE}/operations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(op)
    });
  } catch (e) {
    console.warn('Backend operation sync error:', e);
  }

  return op;
}

// Real-Time Background Synchronization
let pollTimer = null;
export function startAuthorityRealtimeSync(intervalMs = 15000, callback = null) {
  if (pollTimer) clearInterval(pollTimer);
  fetchFullAuthorityState();
  if (typeof callback === 'function') {
    onAuthoritySync(callback);
  }
  pollTimer = setInterval(() => {
    fetchFullAuthorityState();
  }, intervalMs);
}

export function stopAuthorityRealtimeSync() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}
