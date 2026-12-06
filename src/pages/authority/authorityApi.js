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
    const key = String(item.village || item.destination || item.id || '').trim().toLowerCase();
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
export async function confirmRequestDecisionApi(index, decision, reason) {
  if (!cachedState) cachedState = getDefaultAuthoritySeed();

  // Optimistic local update
  if (cachedState.requests && cachedState.requests[index]) {
    const req = cachedState.requests[index];
    req.status = decision;
    req.reason = reason || `${decision} by DDMA`;

    if (decision === 'Approved') {
      if (!cachedState.allocations) cachedState.allocations = [];
      const reqVillageClean = String(req.village || '').trim().toLowerCase();
      const existingAlloc = cachedState.allocations.find(a => a.village && a.village.trim().toLowerCase() === reqVillageClean);
      if (existingAlloc) {
        existingAlloc.summary = req.items || existingAlloc.summary;
        existingAlloc.godownStatus = 'Sent to Godown Manager • Preparing Dispatch';
        existingAlloc.timestamp = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
      } else {
        const newAlloc = {
          id: `ALC-${Math.floor(520 + Math.random() * 80)}`,
          village: req.village,
          summary: req.items,
          godownStatus: 'Sent to Godown Manager • Preparing Dispatch',
          deliveryProgress: 25,
          timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          assignedGodown: 'Central Relief Godown – Mirza (Bay 1)',
          vehicle: 'Heavy Relief Truck AS-01-EC-4210',
          driver: 'Rajesh Das (+91 98640-21943)',
          escortOfficer: 'District Police Escort Assigned',
          timeline: [
            { step: 'Field Request Approved', time: 'Just now', status: 'done', detail: `Request ${req.id} for ${req.village} approved per flood assessment.` },
            { step: 'Godown Stock Picking', time: 'Pending', status: 'active', detail: 'Picking verified relief inventory at Central Godown.' },
            { step: 'Vehicle Loading & Gatepass', time: 'Pending', status: 'pending', detail: 'Pallets loading & weighbridge inspection.' },
            { step: 'Route Transit', time: 'Pending', status: 'pending', detail: 'Moving towards destination sector.' },
            { step: 'Camp Delivery Receipt', time: 'Pending', status: 'pending', detail: 'Handover to Ground Officer.' }
          ]
        };
        cachedState.allocations.unshift(newAlloc);
  cachedState.allocations = deduplicateAllocations(cachedState.allocations);
      }
      cachedState.allocations = deduplicateAllocations(cachedState.allocations);
    }

    if (!cachedState.logs) cachedState.logs = [];
    cachedState.logs.unshift({
      id: `LOG-${Date.now().toString(36).toUpperCase()}`,
      time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      actor: 'District Authority (DDMA)',
      note: `${decision} request ${req.id} for ${req.village}. Reason: ${req.reason}`
    });

    notifySync(cachedState);
  }

  try {
    const targetReq = cachedState.requests && cachedState.requests[index];
    await fetch(`${API_BASE}/requests`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        index,
        id: targetReq ? targetReq.id : undefined,
        decision,
        reason
      })
    });
  } catch (e) {
    console.warn('Backend request decision sync error:', e);
  }

  return cachedState;
}

// Direct Allocation to Godown (with Deduplication & Update)
export async function allocateDirectResourcesApi(village, summary, officerDetails = {}) {
  if (!cachedState) cachedState = getDefaultAuthoritySeed();
  if (!cachedState.allocations) cachedState.allocations = [];

  const villageClean = String(village || '').trim().toLowerCase();
  const existing = cachedState.allocations.find(a => a.village && a.village.trim().toLowerCase() === villageClean);

  const leadAgency = officerDetails.leadAgency || officerDetails.agency || 'NDRF (1st Bn)';
  const leadOfficerName = officerDetails.leadOfficerName || officerDetails.officerName || 'Inspector Rajesh Kalita';
  const leadOfficerId = officerDetails.leadOfficerId || officerDetails.officerId || 'NDRF-1BN-842';
  const leadOfficerContact = officerDetails.leadOfficerContact || officerDetails.officerContact || '+91 94350-12345';

  if (existing) {
    existing.summary = summary;
    existing.godownStatus = 'Updated by Authority • Preparing Dispatch';
    existing.timestamp = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    existing.leadAgency = leadAgency;
    existing.leadOfficerName = leadOfficerName;
    existing.leadOfficerId = leadOfficerId;
    existing.leadOfficerContact = leadOfficerContact;
    existing.escortOfficer = `${leadAgency} ${leadOfficerName}`;
    if (!existing.timeline) existing.timeline = [];
    existing.timeline.unshift({
      step: 'Allocation Order Adjusted',
      time: 'Just now',
      status: 'done',
      detail: `Emergency supplies updated by District Authority to: ${summary}. Assigned Escort: ${leadAgency} - ${leadOfficerName} (ID: ${leadOfficerId}).`
    });

    if (!cachedState.logs) cachedState.logs = [];
    cachedState.logs.unshift({
      id: `LOG-${Date.now().toString(36).toUpperCase()}`,
      time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      actor: 'District Authority (DDMA)',
      note: `Updated allocation (${summary}) for ${existing.village} (${existing.id}) with lead officer ${leadOfficerName}; notified Godown Manager.`
    });

    // Auto-update NDRF / SDRF Multi-Agency Coordination tab
    if (!cachedState.coordinations) cachedState.coordinations = [];
    const coordRec = {
      id: `CORD-${Date.now().toString(36).toUpperCase()}`,
      agency: leadAgency,
      sector: existing.village,
      commander: `${leadOfficerName} (ID: ${leadOfficerId})`,
      contact: leadOfficerContact || 'VHF Ch-07 / DEOC Hotline',
      strength: 'Lead Handover & Escort Column',
      status: 'Assigned & Deployed',
      update: `Allocated Relief Handover for ${existing.village}: ${summary}`,
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
    };
    const cIdx = cachedState.coordinations.findIndex(c => 
      (c.sector && c.sector.toLowerCase() === villageClean) ||
      (c.commander && c.commander.toLowerCase().includes(leadOfficerName.toLowerCase()))
    );
    if (cIdx >= 0) {
      cachedState.coordinations[cIdx] = { ...cachedState.coordinations[cIdx], ...coordRec };
    } else {
      cachedState.coordinations.unshift(coordRec);
    }

    notifySync(cachedState);

    try {
      await Promise.all([
        fetch(`${API_BASE}/allocations`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(existing)
        }),
        fetch(`${API_BASE}/coordinations`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(coordRec)
        })
      ]);
    } catch (e) {
      console.warn('Backend allocation sync notice:', e);
    }

    return existing;
  }

  const newAlloc = {
    id: `ALC-${Math.floor(530 + Math.random() * 70)}`,
    village,
    summary,
    godownStatus: 'Sent to Godown Manager • Awaiting Dispatch',
    deliveryProgress: 25,
    timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    assignedGodown: 'Central Relief Godown – Mirza (Bay 2)',
    vehicle: 'Heavy Truck AS-01-EC-4210 (6-Ton Swaraj)',
    driver: 'Rajesh Das (Ph: +91 98640-21943)',
    escortOfficer: `${leadAgency} ${leadOfficerName}`,
    leadAgency,
    leadOfficerName,
    leadOfficerId,
    leadOfficerContact,
    timeline: [
      { step: 'DDMA Allocation Approved', time: 'Just now', status: 'done', detail: `Direct allocation (${summary}) approved by Authority. Designated lead officer: ${leadAgency} - ${leadOfficerName} (Badge/ID: ${leadOfficerId}). Transmitted to Godown.` },
      { step: 'Stock Verification & Staging', time: 'In Progress', status: 'active', detail: 'Godown warehouse crew picking verified stock from storage racks.' },
      { step: 'Vehicle Dispatch & Gate Pass', time: 'Pending', status: 'pending', detail: 'Pallets loading & security checkpoint clearance.' },
      { step: 'Route Checkpoint Crossing', time: 'Pending', status: 'pending', detail: 'Transit via high-water bypass bridge towards destination.' },
      { step: 'Camp Intake & Final Distribution', time: 'Pending', status: 'pending', detail: 'Handover to Ground Officer and receipt acknowledgement.' }
    ]
  };

  cachedState.allocations.unshift(newAlloc);
  cachedState.allocations = deduplicateAllocations(cachedState.allocations);

  // Auto-log in NDRF & SDRF Coordination tab
  if (!cachedState.coordinations) cachedState.coordinations = [];
  const coordRec = {
    id: `CORD-${Math.floor(105 + Math.random() * 90)}`,
    agency: leadAgency,
    sector: village,
    commander: `${leadOfficerName} (ID: ${leadOfficerId})`,
    contact: leadOfficerContact || 'VHF Ch-07 / DEOC Hotline',
    strength: 'Designated Field Handover Escort',
    status: 'Assigned & Deployed',
    update: `Direct DDMA Allocation for ${village}: ${summary}. Lead Handover Officer assigned.`,
    timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
  };
  cachedState.coordinations.unshift(coordRec);

  if (!cachedState.logs) cachedState.logs = [];
  cachedState.logs.unshift({
    id: `LOG-${Date.now().toString(36).toUpperCase()}`,
    time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    actor: 'District Authority (DDMA)',
    note: `Direct allocation (${summary}) assigned to ${village} and forwarded to Godown.`
  });

  notifySync(cachedState);

  try {
    await Promise.all([
      fetch(`${API_BASE}/allocations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newAlloc)
      }),
      fetch(`${API_BASE}/coordinations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(coordRec)
      })
    ]);
  } catch (e) {
    console.warn('Backend allocation sync error:', e);
  }

  return newAlloc;
}

// NDRF / SDRF Multi-Agency Coordination Log
export async function logCoordinationApi(agency, sector, update, commander = '', contact = '', strength = '', status = 'Deployed On Water') {
  if (!cachedState) cachedState = getDefaultAuthoritySeed();

  const record = {
    id: `CORD-${Math.floor(105 + Math.random() * 90)}`,
    agency,
    sector,
    update,
    commander: commander || 'Field Incident Commander',
    contact: contact || 'VHF Ch-07 / DEOC Hotline',
    strength: strength || 'Tactical Personnel Unit',
    status: status || 'Deployed On Water',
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
    note: `Logged ${agency} (${record.commander}) coordination update for ${sector}.`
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
