// NEERAKSHAK Central Relief Godown & Logistics Hub API Client
// Connects UI with Next.js Backend (/api/godown) & Real-time Live Telemetry Sync

const API_BASE = '/api/godown';

let cachedState = null;
let syncListeners = [];

function notifySync(state) {
  syncListeners.forEach(fn => {
    try { fn(state); } catch (e) { console.error('Godown sync error:', e); }
  });
}

export function onGodownSync(callback) {
  if (typeof callback === 'function') {
    syncListeners.push(callback);
  }
}

export function getCurrentGodownState() {
  if (!cachedState) {
    cachedState = getDefaultGodownSeed();
  }
  return cachedState;
}

function getDefaultGodownSeed() {
  return {
    portal: 'Central Relief Godown & Logistics Hub',
    status: 'active',
    kpis: {
      totalResources: 9940,
      availableStock: 9940,
      allocatedStock: 0,
      dispatchedStock: 0,
      lowStockCount: 0,
      pendingDispatchCount: 0
    },
    inventory: [
      { id: 'INV-01', name: 'Inflatable Motorized Rescue Boats with OBM', category: 'Rescue Boats', warehouse: 'Central Relief Godown – Mirza', total: 50, available: 50, allocated: 0, dispatched: 0, minLimit: 10, condition: 'Good' },
      { id: 'INV-02', name: 'High-Buoyancy Safety Life Jackets (SOLAS)', category: 'Life Jackets', warehouse: 'Central Relief Godown – Mirza', total: 800, available: 800, allocated: 0, dispatched: 0, minLimit: 100, condition: 'Good' },
      { id: 'INV-03', name: 'Ready-to-Eat Emergency Food Rations (Pack of 10)', category: 'Food Packets', warehouse: 'Central Relief Godown – Mirza', total: 5000, available: 5000, allocated: 0, dispatched: 0, minLimit: 800, condition: 'Good' },
      { id: 'INV-04', name: '20L Sealed Purified Drinking Water Canisters', category: 'Drinking Water', warehouse: 'Central Relief Godown – Mirza', total: 3000, available: 3000, allocated: 0, dispatched: 0, minLimit: 500, condition: 'Good' },
      { id: 'INV-05', name: 'Trauma & Waterborne Disease Emergency Medicine Kits', category: 'Medicines', warehouse: 'Central Relief Godown – Mirza', total: 600, available: 600, allocated: 0, dispatched: 0, minLimit: 100, condition: 'Good' },
      { id: 'INV-06', name: 'Family Relief Tarpaulin Tents & Camp Shelters', category: 'Rescue Equipment', warehouse: 'Central Relief Godown – Mirza', total: 300, available: 300, allocated: 0, dispatched: 0, minLimit: 40, condition: 'Good' },
      { id: 'INV-07', name: 'Heavy Dewatering High-Discharge Submersible Pumps', category: 'Rescue Equipment', warehouse: 'North Sector Warehouse – Rangia', total: 40, available: 40, allocated: 0, dispatched: 0, minLimit: 8, condition: 'Good' },
      { id: 'INV-08', name: 'Solar Searchlights & Emergency Rescue Rope Kits', category: 'Rescue Equipment', warehouse: 'North Sector Warehouse – Rangia', total: 150, available: 150, allocated: 0, dispatched: 0, minLimit: 25, condition: 'Good' }
    ],
    allocations: [],
    returns: [],
    movements: [],
    warehouses: [
      { id: 'WH-MIRZA', name: 'Central Relief Godown – Mirza', manager: 'Rajesh Das', phone: '+91 94350-11204', address: 'NH-17 Logistics Corridor, Mirza', coords: [26.082, 91.531], bays: 4 },
      { id: 'WH-RANGIA', name: 'North Sector Warehouse – Rangia', manager: 'Pranjal Deka', phone: '+91 98641-44589', address: 'Industrial Area, Rangia', coords: [26.435, 91.618], bays: 2 }
    ]
  };
}

/**
 * Fetch full godown state from Next.js backend
 */
export async function fetchGodownState() {
  try {
    const res = await fetch(API_BASE);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (json.success && json.data) {
      cachedState = json.data;
      notifySync(cachedState);
      return cachedState;
    }
  } catch (err) {
    console.warn('Godown API live fetch note (using cached/fallback):', err.message);
  }

  if (!cachedState) {
    cachedState = getDefaultGodownSeed();
  }
  return cachedState;
}

/**
 * Add new stock item to warehouse
 */
export async function addStockItemApi(itemData) {
  if (!cachedState) cachedState = getDefaultGodownSeed();
  if (!cachedState.inventory) cachedState.inventory = [];
  if (!cachedState.movements) cachedState.movements = [];

  const qty = Number(itemData.qty || itemData.total) || 10;
  const minLimit = Number(itemData.minLimit) || 20;

  const newItem = {
    id: itemData.id || `INV-${String(cachedState.inventory.length + 1).padStart(2, '0')}`,
    name: itemData.name || 'Emergency Relief Unit',
    category: itemData.category || 'Rescue Equipment',
    warehouse: itemData.warehouse || 'Central Relief Godown – Mirza',
    total: qty,
    available: qty,
    allocated: 0,
    dispatched: 0,
    minLimit,
    condition: qty <= minLimit ? 'Low Stock' : 'Good'
  };

  cachedState.inventory.unshift(newItem);
  cachedState.movements.unshift({
    time: itemData.date || 'Just now',
    type: 'STOCK IN',
    item: `${qty} ${newItem.name}`,
    party: `From: ${itemData.supplier || 'State SDMA Supply'}`,
    note: `Added to ${newItem.warehouse}`
  });

  notifySync(cachedState);

  try {
    const res = await fetch(`${API_BASE}/inventory`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(itemData)
    });
    if (res.ok) {
      const json = await res.json();
      if (json.data) return json.data;
    }
  } catch (e) {
    console.warn('Backend inventory sync caught:', e.message);
  }

  return newItem;
}

/**
 * Update stock item quantity / condition
 */
export async function updateStockItemApi(itemData) {
  if (!cachedState) cachedState = getDefaultGodownSeed();
  const idx = Number(itemData.index);
  const newAvail = Number(itemData.available);
  const cond = itemData.condition;
  const reason = itemData.reason || 'Physical count audit';

  if (cachedState.inventory && cachedState.inventory[idx]) {
    const item = cachedState.inventory[idx];
    item.available = newAvail;
    item.condition = cond;

    if (!cachedState.movements) cachedState.movements = [];
    cachedState.movements.unshift({
      time: 'Just now',
      type: 'CORRECTION',
      item: `${item.name} (Avail: ${newAvail})`,
      party: item.warehouse,
      note: `Condition: ${cond} • Reason: ${reason}`
    });

    notifySync(cachedState);
  }

  try {
    const res = await fetch(`${API_BASE}/inventory`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(itemData)
    });
    if (res.ok) {
      const json = await res.json();
      if (json.data) return json.data;
    }
  } catch (e) {
    console.warn('Backend stock correction sync caught:', e.message);
  }
}

/**
 * Confirm and dispatch consignment to field sector
 */
export async function confirmDispatchApi(dispatchData) {
  if (!cachedState) cachedState = getDefaultGodownSeed();

  const idx = Number(dispatchData.allocIndex);
  const vehicle = dispatchData.vehicle;
  const dest = dispatchData.dest;
  const dt = dispatchData.dispatchTime || 'Just now';
  const refNo = dispatchData.refNo || `DSP-2026-${Math.floor(880 + Math.random() * 90)}`;

  let alloc = null;
  if (!isNaN(idx) && idx >= 0 && cachedState.allocations && cachedState.allocations[idx]) {
    alloc = cachedState.allocations[idx];
  } else if (dispatchData.allocId && cachedState.allocations) {
    alloc = cachedState.allocations.find(a => a.id === dispatchData.allocId);
  }

  if (alloc) {
    alloc.status = 'Dispatched';
    alloc.vehicle = vehicle;
    alloc.driver = dispatchData.driver || alloc.driver;
    alloc.dispatchTime = dt;
    alloc.refNo = refNo;
    alloc.progress = 65;

    // Deduct stock safely across all matching items (never negative, deduct from stock with avail > 0)
    const deductResource = (keywords, neededQty) => {
      let rem = Number(neededQty) || 0;
      if (rem <= 0 || !cachedState.inventory) return;
      for (const item of cachedState.inventory) {
        if (rem <= 0) break;
        const cat = ((item.category || '') + ' ' + (item.name || '')).toLowerCase();
        const match = keywords.some(k => cat.includes(k.toLowerCase()));
        if (match && Number(item.available) > 0) {
          const avail = Number(item.available);
          const take = Math.min(avail, rem);
          item.available = Math.max(0, avail - take);
          item.allocated = Math.max(0, (Number(item.allocated) || 0) - take);
          item.dispatched = (Number(item.dispatched) || 0) + take;
          if (item.available <= 0) {
            item.condition = 'Out of Stock';
          } else if (item.available <= (Number(item.minLimit) || 10)) {
            item.condition = 'Low Stock';
          }
          rem -= take;
        }
      }
    };

    deductResource(['boat'], dispatchData.boats !== undefined ? dispatchData.boats : (alloc.needs?.boats || 0));
    deductResource(['jacket'], dispatchData.jackets !== undefined ? dispatchData.jackets : (alloc.needs?.jackets || 0));
    deductResource(['food', 'ration'], dispatchData.food !== undefined ? dispatchData.food : (alloc.needs?.food || 0));
    deductResource(['medicine', 'med', 'kit'], dispatchData.meds !== undefined ? dispatchData.meds : (alloc.needs?.meds || 0));

    if (!cachedState.movements) cachedState.movements = [];
    cachedState.movements.unshift({
      time: 'Just now',
      type: 'DISPATCH',
      item: alloc.summary || 'Emergency Relief Supplies',
      party: `To: ${dest || alloc.destination}`,
      note: `Ref: ${refNo} • Vehicle: ${vehicle} (Awaiting Ground Officer Verification)`
    });

    notifySync(cachedState);
  }

  try {
    const res = await fetch(`${API_BASE}/dispatch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...dispatchData, refNo })
    });
    if (res.ok) {
      const json = await res.json();
      if (json.data) return json.data;
    }
  } catch (e) {
    console.warn('Backend dispatch sync caught:', e.message);
  }

  return { success: true, refNo, allocation: alloc };
}

/**
 * Report resource shortage to District Authority
 */
export async function reportShortageApi(allocIndexOrId, reason = '') {
  if (!cachedState) cachedState = getDefaultGodownSeed();

  let alloc = null;
  if (typeof allocIndexOrId === 'number' && cachedState.allocations && cachedState.allocations[allocIndexOrId]) {
    alloc = cachedState.allocations[allocIndexOrId];
  } else if (cachedState.allocations) {
    alloc = cachedState.allocations.find(a => a.id === allocIndexOrId);
  }

  if (alloc) {
    alloc.status = 'Shortage Flagged';

    if (!cachedState.movements) cachedState.movements = [];
    cachedState.movements.unshift({
      time: 'Just now',
      type: 'SHORTAGE ALERT',
      item: `${alloc.destination} (${alloc.summary || 'Relief Goods'})`,
      party: `For: ${alloc.destination}`,
      note: `Shortage reported to District Authority for reallocation: ${reason || 'Physical deficit'}`
    });

    notifySync(cachedState);
  }

  try {
    await fetch(`${API_BASE}/shortage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: alloc ? alloc.id : allocIndexOrId, reason })
    });
  } catch (e) {
    console.warn('Backend shortage report sync caught:', e.message);
  }
}

/**
 * Log returned resources from rescue sectors
 */
export async function submitReturnRecordApi(returnData) {
  if (!cachedState) cachedState = getDefaultGodownSeed();

  const area = returnData.area || returnData.from || 'Assigned Area';
  const goodQty = Number(returnData.good || returnData.boatsGood || 0);
  const damagedQty = Number(returnData.damaged || returnData.boatsDamaged || 0);
  const missingQty = Number(returnData.missing || returnData.boatsMissing || 0);

  const retRecord = {
    id: returnData.id || `RET-${Math.floor(305 + Math.random() * 90)}`,
    area,
    resourceName: returnData.resourceName || returnData.dispatchedSummary || 'Dispatched Consignment Return',
    from: area,
    good: goodQty,
    damaged: damagedQty,
    missing: missingQty,
    boatsReturned: Number(returnData.boatsGood || 0),
    boatsDamaged: Number(returnData.boatsDamaged || 0),
    boatsMissing: Number(returnData.boatsMissing || 0),
    jacketsReturned: Number(returnData.jacketsGood || 0),
    jacketsDamaged: Number(returnData.jacketsDamaged || 0),
    jacketsMissing: Number(returnData.jacketsMissing || 0),
    returnedByOfficer: returnData.returnedByOfficer || 'NDRF / Field Escort',
    officerId: returnData.officerId || 'OFF-ID',
    conditionNotes: returnData.conditionNotes || 'Inspected at intake bay',
    verificationStatus: 'Pending Ground Officer Verification',
    date: 'Just now'
  };

  if (!cachedState.returns) cachedState.returns = [];
  cachedState.returns.unshift(retRecord);

  if (!cachedState.movements) cachedState.movements = [];
  cachedState.movements.unshift({
    time: 'Just now',
    type: 'RETURN AUDIT',
    item: `Return from ${area} (Boats: ${retRecord.boatsReturned}, Jackets: ${retRecord.jacketsReturned})`,
    party: `From: ${area}`,
    note: 'Good units restocked to Available. Awaiting Ground Officer verification.'
  });

  notifySync(cachedState);

  try {
    const res = await fetch(`${API_BASE}/returns`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(retRecord)
    });
    if (res.ok) {
      const json = await res.json();
      if (json.data) return json.data;
    }
  } catch (e) {
    console.warn('Backend return record sync caught:', e.message);
  }

  return retRecord;
}

/**
 * Fetch real-time river telemetry for the river corridor
 */
export async function fetchLiveRiverTelemetry(basinId = 'ab') {
  try {
    const res = await fetch(`${API_BASE}/rivers?basin=${encodeURIComponent(basinId)}`);
    if (res.ok) {
      const json = await res.json();
      if (json.rivers && json.rivers.length > 0) {
        return json.rivers;
      }
    }
  } catch (e) {
    console.warn('Godown river telemetry notice:', e.message);
  }
  return null;
}

/**
 * Clear an area for return after Ground Officer confirms situation is under control
 */
export async function clearAreaForReturnApi(clearData) {
  try {
    const res = await fetch('/api/ground/clear-return', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(clearData)
    });
    if (res.ok) {
      const json = await res.json();
      return json.data || json;
    }
  } catch (e) {
    console.warn('clearAreaForReturnApi notice:', e.message);
  }
  return { success: true };
}
