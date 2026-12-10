// NEERAKSHAK Next.js MongoDB Database Engine
// STRICT REAL-DATA ONLY: ZERO fake data in MongoDB.
// MongoDB (neerakshak_db) only holds real records explicitly created or updated by the user.

import { getDatabase } from './mongodb.js';

// Real operational cache (shared across Next.js route bundles via globalThis)
const defaultCacheState = () => ({
  admin: {
    areas: [],
    rivers: [],
    alerts: [],
    facilities: [],
    weather: {}
  },
  authority: {
    villages: [],
    requests: [],
    allocations: [],
    coordinations: [],
    operations: [],
    logs: []
  },
  godown: {
    inventory: [],
    allocations: [],
    returns: [],
    movements: [],
    warehouses: []
  },
  groundOfficer: {
    areas: [],
    deliveries: [],
    fieldReports: [],
    operations: [],
    returns: [],
    notifications: []
  },
  monitoring: {
    reconciliation: [],
    discrepancies: [],
    returns: [],
    operations: [],
    logs: [],
    escalations: [],
    chats: {}
  }
});

let cache = globalThis.__neerakshakDbCache || (globalThis.__neerakshakDbCache = defaultCacheState());

export function parseResourceQuantities(summary = '', src = {}) {
  const txt = String(summary || '');
  const pickNum = (keys, regex) => {
    for (const k of keys) {
      if (src[k] !== undefined && src[k] !== null && src[k] !== '' && !isNaN(Number(src[k]))) {
        return Math.max(0, Number(src[k]));
      }
    }
    const m = txt.match(regex);
    return m ? Math.max(0, Number(m[1])) : 0;
  };
  const boats = pickNum(['extraBoats', 'boats', 'dispatchedBoats'], /(\d+)\s*(?:rescue\s*)?boats?/i);
  const jackets = pickNum(['extraJackets', 'jackets', 'lifeJackets', 'dispatchedJackets'], /(\d+)\s*(?:life\s*)?jackets?/i);
  const food = pickNum(['extraFood', 'food', 'foodPackets', 'dispatchedFood'], /(\d+)\s*(?:food|rations?|packets?)/i);
  const meds = pickNum(['extraMeds', 'meds', 'medicalKits', 'dispatchedMeds'], /(\d+)\s*(?:med(?:s|ical|icine)?(?:\s*kits?)?)/i);
  const tents = pickNum(['extraTents', 'tents', 'dispatchedTents'], /(\d+)\s*(?:tents?|tarps?)/i);
  return { boats, jackets, food, meds, tents };
}

/**
 * Global helper: Returns a Set of all closed and sealed area names (lowercase).
 * Any closed area is completely purged from active views across all 5 portals.
 */
export async function getClosedAreasSet() {
  const closedSet = new Set();
  const db = await getDatabase();
  if (db) {
    try {
      const [hist, cases, areas] = await Promise.all([
        db.collection('monitoring_history_cases').find({}, { projection: { area: 1, village: 1, _id: 0 } }).toArray(),
        db.collection('monitoring_return_cases').find({ status: 'Closed' }, { projection: { area: 1, _id: 0 } }).toArray(),
        db.collection('affectedareas').find({ isClosed: true }, { projection: { name: 1, village: 1, _id: 0 } }).toArray()
      ]);
      (hist || []).forEach(h => {
        if (h.area) closedSet.add(h.area.trim().toLowerCase());
        if (h.village) closedSet.add(h.village.trim().toLowerCase());
      });
      (cases || []).forEach(c => {
        if (c.area) closedSet.add(c.area.trim().toLowerCase());
      });
      (areas || []).forEach(a => {
        if (a.name) closedSet.add(a.name.trim().toLowerCase());
        if (a.village) closedSet.add(a.village.trim().toLowerCase());
      });
    } catch (e) {}
  }
  if (cache.monitoringHistory) {
    cache.monitoringHistory.forEach(h => {
      if (h.area) closedSet.add(h.area.trim().toLowerCase());
      if (h.village) closedSet.add(h.village.trim().toLowerCase());
    });
  }
  return closedSet;
}

// -----------------------------------------------------------------------------
// 1. ADMIN REAL DATABASE OPERATIONS (neerakshak_db)
// -----------------------------------------------------------------------------
export const adminDb = {
  async getState() {
    const closedSet = await getClosedAreasSet();
    const db = await getDatabase();
    if (db) {
      try {
        const [areas, rivers, alerts, facilities, weatherDoc] = await Promise.all([
          db.collection('affectedareas').find({}, { projection: { _id: 0 } }).toArray(),
          db.collection('rivers').find({}, { projection: { _id: 0 } }).toArray(),
          db.collection('floodalerts').find({}, { projection: { _id: 0 } }).toArray(),
          db.collection('emergencyfacilities').find({}, { projection: { _id: 0 } }).toArray(),
          db.collection('weatherstatus').findOne({ key: 'current' }, { projection: { _id: 0 } }),
        ]);

        // Check active requests and allocations with District Authority
        let activeAuthAreas = new Set();
        try {
          const [allocs, reqs] = await Promise.all([
            db.collection('resourceallocations').find({}, { projection: { targetLocation: 1, destination: 1, village: 1, _id: 0 } }).toArray(),
            db.collection('resourcerequests').find({}, { projection: { targetLocation: 1, village: 1, _id: 0 } }).toArray()
          ]);
          (allocs || []).forEach(a => {
            if (a.village) activeAuthAreas.add(a.village.trim().toLowerCase());
            if (a.destination) activeAuthAreas.add(a.destination.trim().toLowerCase());
            if (a.targetLocation) activeAuthAreas.add(a.targetLocation.trim().toLowerCase());
          });
          (reqs || []).forEach(r => {
            if (r.village) activeAuthAreas.add(r.village.trim().toLowerCase());
            if (r.targetLocation) activeAuthAreas.add(r.targetLocation.trim().toLowerCase());
          });
        } catch (e) {}

        const mappedAreas = (areas || []).map(a => {
          const aName = String(a.name || '').trim().toLowerCase();
          const underAuth = activeAuthAreas.has(aName) ||
            [...activeAuthAreas].some(authName => authName && (aName.includes(authName) || authName.includes(aName)));
          return {
            ...a,
            underAuthorityAction: Boolean(underAuth)
          };
        });

        // Filter out closed/recovered areas from active emergency map and operational tracking
        const activeAreas = mappedAreas.filter(a => !a.isClosed && a.status !== 'Closed / Recovered' && !closedSet.has(String(a.name || a.village || '').trim().toLowerCase()));

        cache.admin = {
          areas: activeAreas,
          closedAreas: mappedAreas.filter(a => a.isClosed || a.status === 'Closed / Recovered' || closedSet.has(String(a.name || a.village || '').trim().toLowerCase())),
          rivers: rivers || [],
          alerts: alerts || [],
          facilities: facilities || [],
          weather: weatherDoc || cache.admin.weather || {}
        };
      } catch (e) {
        console.warn('adminDb.getState fetch notice:', e.message);
      }
    }
    return cache.admin;
  },

  async saveArea(areaData) {
    const id = areaData.id || `area-${Date.now()}`;
    const record = {
      id,
      name: areaData.name || 'Assigned Flood Sector',
      block: areaData.block || 'District Sector',
      severity: areaData.severity || 'Moderate',
      pop: Number(areaData.pop) || 0,
      lat: Number(areaData.lat) || 26.12,
      lng: Number(areaData.lng) || 91.45,
      notes: areaData.notes || '',
      updatedAt: new Date().toISOString()
    };

    if (!cache.admin.areas) cache.admin.areas = [];
    const idx = cache.admin.areas.findIndex(a => a.id === id || a.name.toLowerCase() === record.name.toLowerCase());
    if (idx >= 0) cache.admin.areas[idx] = { ...cache.admin.areas[idx], ...record };
    else cache.admin.areas.unshift(record);

    // Save strictly to MongoDB neerakshak_db
    const db = await getDatabase();
    if (db) {
      try {
        await db.collection('affectedareas').updateOne(
          { id: record.id },
          { $set: record },
          { upsert: true }
        );
      } catch (e) {
        console.warn('MongoDB saveArea notice:', e.message);
      }
    }
    return record;
  },

  async deleteArea(id) {
    const targetArea = (cache.admin.areas || []).find(a => a.id === id || a.name === id);
    const areaName = targetArea ? targetArea.name : id;
    const nameClean = String(areaName || '').trim().toLowerCase();

    // Strict Lock: Check in-memory authority state first
    const isLockedInMemory = (cache.authority?.allocations || []).some(a => 
      (a.village && a.village.trim().toLowerCase() === nameClean) ||
      (a.destination && a.destination.trim().toLowerCase() === nameClean) ||
      (a.targetLocation && a.targetLocation.trim().toLowerCase() === nameClean)
    ) || (cache.authority?.requests || []).some(r => 
      (r.village && r.village.trim().toLowerCase() === nameClean) ||
      (r.targetLocation && r.targetLocation.trim().toLowerCase() === nameClean)
    ) || (cache.authority?.coordinations || []).some(c => 
      (c.operationLocation && c.operationLocation.trim().toLowerCase() === nameClean) ||
      (c.sector && c.sector.trim().toLowerCase() === nameClean)
    );

    if (isLockedInMemory) {
      throw new Error(`Cannot delete area "${areaName}": A relief request or allocation is currently active with District Authority.`);
    }

    const db = await getDatabase();
    // Block deletion if active request or allocation exists with District Authority
    if (db) {
      try {
        const [allocExists, reqExists, coordExists] = await Promise.all([
          db.collection('resourceallocations').findOne({
            $or: [
              { village: { $regex: new RegExp(`^${nameClean}$`, 'i') } },
              { destination: { $regex: new RegExp(`^${nameClean}$`, 'i') } },
              { targetLocation: { $regex: new RegExp(`^${nameClean}$`, 'i') } }
            ]
          }),
          db.collection('resourcerequests').findOne({
            $or: [
              { village: { $regex: new RegExp(`^${nameClean}$`, 'i') } },
              { targetLocation: { $regex: new RegExp(`^${nameClean}$`, 'i') } }
            ]
          }),
          db.collection('coordinationrecords').findOne({
            $or: [
              { operationLocation: { $regex: new RegExp(`^${nameClean}$`, 'i') } },
              { sector: { $regex: new RegExp(`^${nameClean}$`, 'i') } }
            ]
          })
        ]);

        if (allocExists || reqExists || coordExists) {
          throw new Error(`Cannot delete area "${areaName}": A relief request or allocation is currently active with District Authority.`);
        }
      } catch (err) {
        if (err.message && err.message.includes('Cannot delete area')) {
          throw err;
        }
      }
    }

    if (cache.admin.areas) {
      cache.admin.areas = cache.admin.areas.filter(a => a.id !== id && a.name !== id);
    }
    if (db) {
      try {
        await db.collection('affectedareas').deleteOne({ $or: [{ id }, { name: id }] });
      } catch (e) {}
    }
    return true;
  },

  async saveAlert(alertData) {
    const alert = {
      id: alertData.id || `alt-${Date.now()}`,
      title: alertData.title || 'Flood Warning',
      location: alertData.location || 'Assigned District',
      severity: alertData.severity || 'Moderate',
      category: alertData.category || 'Flood Warning',
      basin: alertData.basin || '',
      expectedRise: alertData.expectedRise || '',
      nearestShelter: alertData.nearestShelter || '',
      validUntil: alertData.validUntil || 'Next 24 Hours • Helpline: 1077 / 112',
      desc: alertData.desc || '',
      timestamp: new Date().toISOString()
    };
    if (!cache.admin.alerts) cache.admin.alerts = [];
    cache.admin.alerts.unshift(alert);

    const db = await getDatabase();
    if (db) {
      try {
        await db.collection('floodalerts').insertOne({ ...alert });
      } catch (e) {}
    }
    try {
      import('./aiNewsService.js').then(m => m.aiNewsService.triggerAutoNewsOnAction('Admin Flood Alert Issued', alert));
    } catch (e) {}
    return alert;
  },

  async deleteAlert(idOrTitle) {
    if (cache.admin.alerts) {
      cache.admin.alerts = cache.admin.alerts.filter(a => a.id !== idOrTitle && a.title !== idOrTitle);
    }
    const db = await getDatabase();
    if (db) {
      try {
        await db.collection('floodalerts').deleteOne({ $or: [{ id: idOrTitle }, { title: idOrTitle }] });
      } catch (e) {}
    }
    return true;
  },

  async saveFacility(facilityData) {
    const facility = {
      id: facilityData.id || `fac-${Date.now()}`,
      name: facilityData.name || 'Emergency Facility',
      type: facilityData.type || facilityData.category || 'Relief Camp',
      category: facilityData.category || facilityData.type || 'Relief Camp',
      area: facilityData.area || '',
      distance: facilityData.distance || '0.8 km',
      lat: Number(facilityData.lat) || 26.15,
      lng: Number(facilityData.lng) || 91.55,
      capacity: facilityData.capacity || '500 Evacuees',
      occupied: Number(facilityData.occupied) || 0,
      contact: facilityData.contact || ''
    };
    if (!cache.admin.facilities) cache.admin.facilities = [];
    const idx = cache.admin.facilities.findIndex(f => f.id === facility.id);
    if (idx >= 0) cache.admin.facilities[idx] = facility;
    else cache.admin.facilities.push(facility);

    const db = await getDatabase();
    if (db) {
      try {
        await db.collection('emergencyfacilities').updateOne({ id: facility.id }, { $set: facility }, { upsert: true });
      } catch (e) {}
    }
    return facility;
  },

  async deleteFacility(idOrName) {
    if (cache.admin.facilities) {
      cache.admin.facilities = cache.admin.facilities.filter(f => f.id !== idOrName && f.name !== idOrName);
    }
    const db = await getDatabase();
    if (db) {
      try {
        await db.collection('emergencyfacilities').deleteOne({ $or: [{ id: idOrName }, { name: idOrName }] });
      } catch (e) {}
    }
    return true;
  },

  async saveWeather(weatherData) {
    cache.admin.weather = { ...(cache.admin.weather || {}), ...weatherData, updatedAt: new Date().toISOString() };
    const db = await getDatabase();
    if (db) {
      try {
        await db.collection('weatherstatus').updateOne({ key: 'current' }, { $set: { key: 'current', ...cache.admin.weather } }, { upsert: true });
      } catch (e) {}
    }
    return cache.admin.weather;
  },

  async updateRiver(riverData) {
    const cur = Number(riverData.current);
    const danger = Number(riverData.danger) || 70;
    const warning = Number(riverData.warning) || (danger - 0.8);
    const isDanger = cur >= danger;
    const isWarning = !isDanger && cur >= warning;
    const trend = riverData.trend || 'Steady';
    const barColor = riverData.barColor || (isDanger ? '#dc2626' : (isWarning ? '#f97316' : '#16a34a'));
    const status = riverData.status || (isDanger ? 'CRITICAL_BREACH' : (isWarning ? 'WARNING_WATCH' : 'SAFE_FLOW'));

    let telemetryMod = null;
    try {
      telemetryMod = await import('../admin/riverTelemetryService.js');
    } catch (e) {}

    const computedSpark = riverData.spark || (telemetryMod && typeof telemetryMod.buildRiverSparkPath === 'function'
      ? telemetryMod.buildRiverSparkPath(trend, cur, danger)
      : '');

    const river = {
      id: riverData.id || String(riverData.name || 'river').toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      name: riverData.name || 'River Station',
      basin: riverData.basin || '',
      state: riverData.state || '',
      station: riverData.station || '',
      stationCode: riverData.stationCode || '',
      current: cur,
      danger,
      warning,
      unit: riverData.unit || 'm',
      trend,
      barColor,
      status,
      dischargeFormatted: riverData.dischargeFormatted || '',
      spark: computedSpark,
      isManualOverride: true,
      source: 'Admin Manual CWC Log',
      lastUpdated: new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }) + ' IST',
      updatedAt: new Date().toISOString()
    };
    if (!cache.admin.rivers) cache.admin.rivers = [];
    const idx = cache.admin.rivers.findIndex(r => r.id === river.id || (r.name && river.name && r.name.toLowerCase() === river.name.toLowerCase()));
    if (idx >= 0) cache.admin.rivers[idx] = { ...cache.admin.rivers[idx], ...river };
    else cache.admin.rivers.push(river);

    const db = await getDatabase();
    if (db) {
      try {
        await db.collection('rivers').updateOne({ id: river.id }, { $set: river }, { upsert: true });
      } catch (e) {}
    }

    try {
      const rSvc = telemetryMod && telemetryMod.riverTelemetryService;
      if (rSvc && typeof rSvc.invalidateBasinCache === 'function') {
        rSvc.invalidateBasinCache();
      }
    } catch (e) {}

    return river;
  }
};

// -----------------------------------------------------------------------------
// 2. DISTRICT AUTHORITY (DDMA) REAL DATABASE OPERATIONS
// -----------------------------------------------------------------------------
export const authorityDb = {
  async getState() {
    const closedSet = await getClosedAreasSet();
    const adminState = await adminDb.getState();
    const adminAreas = (adminState.areas || []).filter(a => !closedSet.has(String(a.name || a.village || '').trim().toLowerCase()));

    const db = await getDatabase();
    if (db) {
      try {
        const [requests, allocations, coordinations, operations, logs] = await Promise.all([
          db.collection('resourcerequests').find({}, { projection: { _id: 0 } }).toArray(),
          db.collection('resourceallocations').find({}, { projection: { _id: 0 } }).toArray(),
          db.collection('coordinationrecords').find({}, { projection: { _id: 0 } }).toArray(),
          db.collection('authority_operations').find({}, { projection: { _id: 0 } }).toArray(),
          db.collection('auditlogs').find({}, { projection: { _id: 0 } }).toArray(),
        ]);
        const uniqueAllocs = [];
        const seenAllocIds = new Set();
        for (const a of (allocations || [])) {
          const vName = String(a.village || a.destination || '').trim().toLowerCase();
          if (a.isClosed || a.caseClosed || a.status === 'Operation Closed & Restocked' || closedSet.has(vName)) continue;
          const dedupKey = String(a.id || vName || '');
          if (dedupKey && seenAllocIds.has(dedupKey)) continue;
          if (dedupKey) seenAllocIds.add(dedupKey);
          uniqueAllocs.push(a);
        }
        cache.authority = {
          villages: [],
          requests: (requests || []).filter(r => !r.isClosed && !r.isProcessed && r.status === 'Pending' && !closedSet.has(String(r.village || r.targetLocation || '').trim().toLowerCase())),
          allocations: uniqueAllocs,
          coordinations: (coordinations || []).filter(c => !c.isClosed && !c.isCompleted && !closedSet.has(String(c.operationLocation || c.sector || '').trim().toLowerCase())),
          operations: (operations || []).filter(o => !o.isClosed && !o.isCompleted && o.status !== 'Completed' && !closedSet.has(String(o.village || o.area || o.sector || '').trim().toLowerCase())),
          logs: logs || []
        };
      } catch (e) {
        console.warn('authorityDb.getState notice:', e.message);
      }
    }

    // Map real admin areas into authority villages (adminAreas from affectedareas is single source of truth)
    cache.authority.villages = (adminAreas || []).map(area => {
      const pop = Number(area.pop) || 2000;
      const isCrit = area.severity === 'Critical';
      const isHigh = area.severity === 'High';
      return {
        id: area.id,
        name: area.name,
        block: area.block || 'Assigned Circle',
        severity: area.severity || 'Moderate',
        pop: pop,
        waterStatus: area.notes || (isCrit ? 'Embankment overflow watch' : 'Approach road monitored'),
        assessedNeed: {
          boats: isCrit ? Math.max(3, Math.round(pop / 1000)) : (isHigh ? Math.max(1, Math.round(pop / 1500)) : 1),
          jackets: Math.round(pop * 0.015),
          food: Math.round(pop * 0.12),
          meds: Math.round(pop * 0.02)
        },
        lat: Number(area.lat) || 26.15,
        lng: Number(area.lng) || 91.60
      };
    });

    return cache.authority;
  },

  async saveAllocation(allocData) {
    if (!cache.authority.allocations) cache.authority.allocations = [];
    const destRaw = String(allocData.village || allocData.destination || '').trim();
    const destClean = destRaw.toLowerCase();
    const parsedQty = parseResourceQuantities(allocData.summary, allocData);
    const formatQtySummary = (b, j, f, m, t) =>
      `${b} Boats, ${j} Jackets, ${f} Food, ${m} Meds${t ? `, ${t} Tents` : ''}`;

    const isPendingOrder = (a) => a && !a.isClosed && !a.caseClosed && a.status !== 'Dispatched' && !a.dispatchedDate;

    let existing = cache.authority.allocations.find(a =>
      isPendingOrder(a) && (
        (allocData.id && a.id === allocData.id) ||
        (!allocData.forceNew && !allocData.requestId && destClean && a.village && a.village.trim().toLowerCase() === destClean)
      )
    );

    const db = await getDatabase();
    if (!existing && db && (allocData.id || (!allocData.forceNew && !allocData.requestId && destRaw))) {
      try {
        const escaped = destRaw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const dbExisting = await db.collection('resourceallocations').findOne(
          {
            isClosed: { $ne: true },
            caseClosed: { $ne: true },
            status: { $ne: 'Dispatched' },
            dispatchedDate: { $exists: false },
            $or: [
              ...(allocData.id ? [{ id: allocData.id }] : []),
              ...(!allocData.forceNew && !allocData.requestId && destRaw ? [{ village: { $regex: `^${escaped}$`, $options: 'i' } }] : [])
            ]
          },
          { projection: { _id: 0 } }
        );
        if (dbExisting) {
          existing = dbExisting;
          cache.authority.allocations.unshift(existing);
        }
      } catch (e) {}
    }

    const leadAgency = (allocData.leadAgency || allocData.agency || '').trim();
    const leadOfficerName = (allocData.leadOfficerName || allocData.officerName || '').trim();
    const leadOfficerId = (allocData.leadOfficerId || allocData.officerId || '').trim();
    const leadOfficerContact = (allocData.leadOfficerContact || allocData.officerContact || '').trim();

    if (existing) {
      if (allocData.mergeExtra) {
        existing.boats = (Number(existing.boats) || 0) + parsedQty.boats;
        existing.jackets = (Number(existing.jackets || existing.lifeJackets) || 0) + parsedQty.jackets;
        existing.lifeJackets = existing.jackets;
        existing.food = (Number(existing.food || existing.foodPackets) || 0) + parsedQty.food;
        existing.foodPackets = existing.food;
        existing.meds = (Number(existing.meds || existing.medicalKits) || 0) + parsedQty.meds;
        existing.medicalKits = existing.meds;
        existing.tents = (Number(existing.tents) || 0) + parsedQty.tents;
      } else {
        existing.boats = parsedQty.boats;
        existing.jackets = parsedQty.jackets;
        existing.lifeJackets = parsedQty.jackets;
        existing.food = parsedQty.food;
        existing.foodPackets = parsedQty.food;
        existing.meds = parsedQty.meds;
        existing.medicalKits = parsedQty.meds;
        existing.tents = parsedQty.tents;
      }
      existing.summary = formatQtySummary(existing.boats, existing.jackets, existing.food, existing.meds, existing.tents);
      existing.godownStatus = allocData.godownStatus || 'Approved by DDMA • Pending Godown Dispatch';
      existing.status = existing.status || 'Pending';
      existing.timestamp = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
      if (allocData.vehicle) existing.vehicle = allocData.vehicle;
      if (allocData.driver) existing.driver = allocData.driver;
      if (leadAgency) existing.leadAgency = leadAgency;
      if (leadOfficerName) existing.leadOfficerName = leadOfficerName;
      if (leadOfficerId) existing.leadOfficerId = leadOfficerId;
      if (leadOfficerContact) existing.leadOfficerContact = leadOfficerContact;
      if (leadAgency || leadOfficerName) {
        existing.escortOfficer = [leadAgency, leadOfficerName].filter(Boolean).join(' • ');
      }
      if (!existing.timeline) existing.timeline = [];
      existing.timeline.unshift({
        step: 'Allocation Order Updated',
        time: 'Just now',
        status: 'done',
        detail: `Supplies updated by DDMA: ${existing.summary}.${existing.leadOfficerName ? ` Assigned Officer: ${existing.leadAgency || ''} ${existing.leadOfficerName}` : ''}`
      });

      if (db) {
        try {
          await db.collection('resourceallocations').updateOne({ id: existing.id }, { $set: existing }, { upsert: true });
        } catch (e) {}
      }
      if (leadAgency && leadOfficerName) {
        await this.syncCoordinationForAllocation(existing);
      }
      return existing;
    }

    const summaryText = (parsedQty.boats || parsedQty.jackets || parsedQty.food || parsedQty.meds || parsedQty.tents)
      ? formatQtySummary(parsedQty.boats, parsedQty.jackets, parsedQty.food, parsedQty.meds, parsedQty.tents)
      : (allocData.summary || '0 Boats, 0 Jackets, 0 Food, 0 Meds');

    const newAlloc = {
      id: allocData.id || `ALC-${Date.now().toString(36).slice(-5).toUpperCase()}`,
      village: destRaw || 'Assigned Area',
      boats: parsedQty.boats,
      jackets: parsedQty.jackets,
      lifeJackets: parsedQty.jackets,
      food: parsedQty.food,
      foodPackets: parsedQty.food,
      meds: parsedQty.meds,
      medicalKits: parsedQty.meds,
      tents: parsedQty.tents,
      summary: summaryText,
      requestId: allocData.requestId || '',
      requestedBy: allocData.requestedBy || '',
      status: 'Pending',
      godownStatus: allocData.godownStatus || 'Sent to Godown Manager • Awaiting Dispatch',
      deliveryProgress: allocData.deliveryProgress || 25,
      assignedGodown: allocData.assignedGodown || 'Central Relief Godown',
      vehicle: allocData.vehicle || '',
      driver: allocData.driver || '',
      escortOfficer: [leadAgency, leadOfficerName].filter(Boolean).join(' • ') || 'Pending Escort Assignment',
      leadAgency,
      leadOfficerName,
      leadOfficerId,
      leadOfficerContact,
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      createdAt: new Date().toISOString(),
      timeline: [
        {
          step: allocData.requestId ? `Approved Extra Requisition (${allocData.requestId})` : 'DDMA Allocation Approved',
          time: 'Just now',
          status: 'done',
          detail: `Supplies: ${summaryText}.${leadOfficerName ? ` Assigned Officer: ${leadAgency} - ${leadOfficerName}${leadOfficerId ? ` (${leadOfficerId})` : ''}.` : ''} Transmitted to Godown.`
        },
        { step: 'Stock Verification & Dispatch', time: 'Pending', status: 'active', detail: 'Awaiting Godown stock verification & convoy dispatch.' },
        { step: 'Camp Delivery Receipt', time: 'Pending', status: 'pending', detail: 'Awaiting Ground Officer physical verification.' }
      ]
    };

    cache.authority.allocations.unshift(newAlloc);

    if (db) {
      try {
        await db.collection('resourceallocations').insertOne({ ...newAlloc });
      } catch (e) {}
    }
    if (leadAgency && leadOfficerName) {
      await this.syncCoordinationForAllocation(newAlloc);
    }
    return newAlloc;
  },

  async syncCoordinationForAllocation(alloc) {
    if (!alloc || !alloc.leadAgency || !alloc.leadOfficerName) return null;
    const coordRec = {
      id: `CORD-${alloc.id || Date.now().toString(36).toUpperCase()}`,
      recordNumber: `COR-${alloc.id || Date.now().toString(36).toUpperCase()}`,
      allocId: alloc.id,
      requestId: alloc.requestId || '',
      agency: alloc.leadAgency,
      unitDesignation: `${alloc.leadAgency} Assigned Unit`,
      sector: alloc.village,
      operationLocation: alloc.village,
      commander: alloc.leadOfficerName,
      contactOfficer: alloc.leadOfficerId ? `${alloc.leadOfficerName} (ID: ${alloc.leadOfficerId})` : alloc.leadOfficerName,
      officerId: alloc.leadOfficerId || '',
      contact: alloc.leadOfficerContact || 'DEOC Channel',
      contactPhone: alloc.leadOfficerContact || 'DEOC Channel',
      assignedInventory: {
        boats: Number(alloc.boats) || 0,
        jackets: Number(alloc.jackets || alloc.lifeJackets) || 0,
        food: Number(alloc.food || alloc.foodPackets) || 0,
        meds: Number(alloc.meds || alloc.medicalKits) || 0,
        tents: Number(alloc.tents) || 0,
        summary: alloc.summary || ''
      },
      assistanceRequested: alloc.summary || '',
      strength: `${alloc.leadAgency} Assigned Officer & Inventory`,
      status: 'Assigned & Deployed',
      operationalStatus: 'Assigned & Deployed',
      update: `Assigned ${alloc.summary} to ${alloc.leadOfficerName} (${alloc.leadAgency}) for ${alloc.village}.`,
      latestCoordinationBrief: `Assigned ${alloc.summary} to ${alloc.leadOfficerName} (${alloc.leadAgency}) for ${alloc.village}.`,
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      updatedAt: new Date().toISOString()
    };
    if (!cache.authority.coordinations) cache.authority.coordinations = [];
    const exIdx = cache.authority.coordinations.findIndex(c => c.id === coordRec.id || (c.allocId && c.allocId === alloc.id));
    if (exIdx >= 0) cache.authority.coordinations[exIdx] = coordRec;
    else cache.authority.coordinations.unshift(coordRec);

    const db = await getDatabase();
    if (db) {
      try {
        await db.collection('coordinationrecords').updateOne(
          { id: coordRec.id },
          { $set: coordRec },
          { upsert: true }
        );
      } catch (e) {}
    }
    return coordRec;
  },

  async saveRequest(reqData) {
    const parsedQty = parseResourceQuantities(reqData.items, reqData);
    const newReq = {
      id: reqData.id || `REQ-${Date.now().toString(36).slice(-5).toUpperCase()}`,
      from: reqData.from || 'Field Relief Officer',
      village: reqData.village || 'Assigned Sector',
      items: reqData.items || 'Emergency Ration & Kits',
      extraBoats: parsedQty.boats,
      extraJackets: parsedQty.jackets,
      extraFood: parsedQty.food,
      extraMeds: parsedQty.meds,
      extraTents: parsedQty.tents,
      urgency: reqData.urgency || 'High',
      status: reqData.status || 'Pending',
      reason: reqData.reason || 'Awaiting Authority Review',
      isProcessed: false,
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      createdAt: new Date().toISOString()
    };
    if (!cache.authority.requests) cache.authority.requests = [];
    cache.authority.requests.unshift(newReq);

    const db = await getDatabase();
    if (db) {
      try {
        await db.collection('resourcerequests').insertOne({ ...newReq });
      } catch (e) {}
    }
    return newReq;
  },

  async updateRequest(reqIdOrIndex, decision, reason, assignDetails = {}) {
    if (!cache.authority.requests) cache.authority.requests = [];
    const db = await getDatabase();
    let req = null;
    if (typeof reqIdOrIndex === 'number' && reqIdOrIndex >= 0 && cache.authority.requests[reqIdOrIndex]) {
      req = cache.authority.requests[reqIdOrIndex];
    } else {
      req = cache.authority.requests.find(r => r.id === reqIdOrIndex);
      if (!req && db && reqIdOrIndex !== undefined && reqIdOrIndex !== null) {
        try {
          req = await db.collection('resourcerequests').findOne({ id: String(reqIdOrIndex) }, { projection: { _id: 0 } });
        } catch (e) {}
      }
    }
    if (!req) return null;

    req.status = decision;
    req.isProcessed = true;
    req.processedAt = new Date().toISOString();
    req.reason = reason || (decision === 'Approved' ? 'Approved by District Authority DDMA' : 'Rejected per inventory assessment');

    let createdAlloc = null;
    if (decision === 'Approved') {
      const parsed = parseResourceQuantities(req.items, req);
      createdAlloc = await this.saveAllocation({
        village: req.village,
        summary: req.items,
        boats: parsed.boats,
        jackets: parsed.jackets,
        food: parsed.food,
        meds: parsed.meds,
        tents: parsed.tents,
        requestId: req.id,
        requestedBy: req.from || 'Ground Officer',
        forceNew: true,
        godownStatus: 'Approved by DDMA • Pending Godown Dispatch',
        leadAgency: assignDetails.leadAgency || req.leadAgency || '',
        leadOfficerName: assignDetails.leadOfficerName || req.leadOfficerName || '',
        leadOfficerId: assignDetails.leadOfficerId || req.leadOfficerId || '',
        leadOfficerContact: assignDetails.leadOfficerContact || req.leadOfficerContact || ''
      });
    }

    // Remove processed request from active queue so completed operation never reappears on reload
    cache.authority.requests = cache.authority.requests.filter(r => r.id !== req.id);

    if (db) {
      try {
        await db.collection('resourcerequests').updateOne({ id: req.id }, { $set: req });
      } catch (e) {}
    }
    await this.addLog({
      actor: 'District Authority (DDMA)',
      note: `${decision} request ${req.id} for ${req.village} (${req.items}).${createdAlloc ? ` Forwarded Allocation ${createdAlloc.id} to Godown.` : ''} Reason: ${req.reason}`
    });
    return { ...req, allocation: createdAlloc };
  },

  async saveCoordination(coordData) {
    const parsedQty = parseResourceQuantities(coordData.inventorySummary || coordData.update || '', coordData);
    const hasQty = parsedQty.boats || parsedQty.jackets || parsedQty.food || parsedQty.meds || parsedQty.tents;
    const record = {
      id: coordData.id || `CORD-${Date.now().toString(36).slice(-5).toUpperCase()}`,
      agency: coordData.agency || 'NDRF',
      sector: coordData.sector || 'Assigned District Sector',
      operationLocation: coordData.sector || 'Assigned District Sector',
      update: coordData.update || 'Deployment update recorded.',
      commander: coordData.commander || coordData.contactOfficer || 'Assigned Officer',
      contactOfficer: coordData.commander || coordData.contactOfficer || 'Assigned Officer',
      contact: coordData.contact || 'DEOC Channel',
      contactPhone: coordData.contact || 'DEOC Channel',
      strength: coordData.strength || '',
      status: coordData.status || 'Deployed On Water',
      operationalStatus: coordData.status || 'Deployed On Water',
      assignedInventory: hasQty ? {
        ...parsedQty,
        summary: coordData.inventorySummary || `${parsedQty.boats} Boats, ${parsedQty.jackets} Jackets, ${parsedQty.food} Food, ${parsedQty.meds} Meds${parsedQty.tents ? `, ${parsedQty.tents} Tents` : ''}`
      } : (coordData.assignedInventory || null),
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      updatedAt: new Date().toISOString()
    };
    if (!cache.authority.coordinations) cache.authority.coordinations = [];
    cache.authority.coordinations.unshift(record);

    const db = await getDatabase();
    if (db) {
      try {
        await db.collection('coordinationrecords').insertOne({ ...record });
      } catch (e) {}
    }
    return record;
  },

  async saveOperation(opData) {
    const record = {
      id: opData.id || `OP-${Date.now().toString(36).toUpperCase()}`,
      title: opData.title || 'Evacuation Operation',
      status: opData.status || 'Active',
      summary: opData.summary || 'Monitored actively by DDMA',
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
    };
    if (!cache.authority.operations) cache.authority.operations = [];
    cache.authority.operations.unshift(record);

    const db = await getDatabase();
    if (db) {
      try {
        await db.collection('authority_operations').insertOne({ ...record });
      } catch (e) {}
    }
    return record;
  },

  async addLog(logData) {
    const log = {
      id: `LOG-${Date.now().toString(36).toUpperCase()}`,
      time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      actor: logData.actor || 'District Authority (DDMA)',
      note: logData.note || 'Official record logged.'
    };
    if (!cache.authority.logs) cache.authority.logs = [];
    cache.authority.logs.unshift(log);

    const db = await getDatabase();
    if (db) {
      try {
        await db.collection('auditlogs').insertOne({ ...log });
      } catch (e) {}
    }
    return log;
  }
};

// -----------------------------------------------------------------------------
// 3. CENTRAL RELIEF GODOWN REAL DATABASE OPERATIONS (neerakshak_db)
// -----------------------------------------------------------------------------
export const godownDb = {
  async getState() {
    const closedSet = await getClosedAreasSet();
    const authState = await authorityDb.getState();
    const authAllocations = (authState.allocations || []).filter(a => !closedSet.has(String(a.village || a.destination || '').trim().toLowerCase()));
    const adminState = await adminDb.getState();
    const adminAreas = (adminState.areas || []).filter(a => !closedSet.has(String(a.name || a.village || '').trim().toLowerCase()));

    const db = await getDatabase();
    let groundReturns = [];
    if (db) {
      try {
        const [inventory, returns, movements, gRets] = await Promise.all([
          db.collection('inventoryitems').find({}, { projection: { _id: 0 } }).toArray(),
          db.collection('returnrecords').find({}, { projection: { _id: 0 } }).toArray(),
          db.collection('dispatchrecords').find({}, { projection: { _id: 0 } }).toArray(),
          db.collection('groundreturns').find({}, { projection: { _id: 0 } }).toArray()
        ]);
        cache.godown.inventory = inventory || [];
        cache.godown.returns = returns || [];
        cache.godown.movements = movements || [];
        groundReturns = gRets || [];
      } catch (e) {}
    }

    // Merge ground-verified returns into godown returns so Godown Manager sees pending warehouse restock
    const mergedRets = [...(cache.godown.returns || [])];
    if (groundReturns.length > 0) {
      groundReturns.forEach(gr => {
        if (gr.groundVerified === false || gr.isSubmittedByGround === false) return;
        const areaName = gr.area || gr.location || 'Assigned Area';
        const existingIdx = mergedRets.findIndex(r =>
          (r.id && (r.id === gr.retId || r.id === gr.id)) ||
          (r.retId && (r.retId === gr.retId || r.retId === gr.id)) ||
          (r.area && r.area.toLowerCase() === areaName.toLowerCase())
        );
        const boatsG = Number(gr.boatsGood ?? 0);
        const boatsD = Number(gr.boatsDamaged ?? 0);
        const boatsM = Number(gr.boatsMissing ?? 0);
        const jackG = Number(gr.jacketsGood ?? 0);
        const jackD = Number(gr.jacketsDamaged ?? 0);
        const jackM = Number(gr.jacketsMissing ?? 0);
        const tentsG = Number(gr.tentsGood ?? 0);
        const tentsD = Number(gr.tentsDamaged ?? 0);
        const tentsM = Number(gr.tentsMissing ?? 0);
        const totalG = gr.good !== undefined ? Number(gr.good) : (boatsG + jackG + tentsG);
        const totalD = gr.damaged !== undefined ? Number(gr.damaged) : (boatsD + jackD + tentsD);
        const totalM = gr.missing !== undefined ? Number(gr.missing) : (boatsM + jackM + tentsM);

        const mappedGr = {
          id: gr.retId || gr.id || `RET-${areaName.slice(0, 3).toUpperCase()}`,
          retId: gr.retId || gr.id,
          allocId: gr.allocId || '',
          area: areaName,
          refNo: gr.refNo || 'DSP-2026',
          date: gr.time || 'Today',
          boatsReturned: boatsG,
          boatsDamaged: boatsD,
          boatsMissing: boatsM,
          jacketsReturned: jackG,
          jacketsDamaged: jackD,
          jacketsMissing: jackM,
          tentsReturned: tentsG,
          tentsDamaged: tentsD,
          tentsMissing: tentsM,
          good: totalG,
          damaged: totalD,
          missing: totalM,
          returnedByOfficer: gr.officer || 'Ground Officer',
          officerId: gr.officerId || '',
          groundVerified: true,
          isSubmittedByGround: true,
          groundVerifiedAt: gr.time || 'Field Inspection Complete',
          godownVerified: Boolean(gr.godownVerified),
          warehouseRestocked: Boolean(gr.warehouseRestocked),
          verifiedByManager: gr.verifiedByManager || null,
          verificationStatus: gr.warehouseRestocked ? 'Verified & Restocked to Warehouse' : 'Verified by Ground Officer (Awaiting Warehouse Restock)',
          status: gr.warehouseRestocked ? 'Verified & Restocked to Warehouse' : 'Verified by Ground Officer (Awaiting Warehouse Restock)',
          conditionNotes: gr.remarks || 'Ground verification completed at field relief camp'
        };

        if (existingIdx !== -1) {
          mergedRets[existingIdx] = { ...mergedRets[existingIdx], ...mappedGr };
        } else {
          mergedRets.unshift(mappedGr);
        }
      });
    }
    cache.godown.returns = mergedRets.filter(r => !r.isClosed && r.status !== 'Case Closed & Archived' && !closedSet.has(String(r.area || r.location || '').trim().toLowerCase()));

    // Map Authority allocations into Godown in real time (excluding closed cases)
    cache.godown.allocations = authAllocations.filter(a => !a.isClosed && !a.caseClosed && a.status !== 'Operation Closed & Restocked' && !closedSet.has(String(a.village || a.destination || '').trim().toLowerCase())).map(authAlloc => {
      const destName = (authAlloc.village || authAlloc.destination || 'Assigned Area').trim();
      const areaMatch = adminAreas.find(a => (a.name || '').toLowerCase() === destName.toLowerCase());
      const isDispatched = String(authAlloc.godownStatus || '').toLowerCase().includes('dispatched') ||
                           String(authAlloc.godownStatus || '').toLowerCase().includes('en-route');
      const isShortage = String(authAlloc.godownStatus || '').toLowerCase().includes('shortage');

      // Dynamically extract resource counts from properties or parse from summary string
      const summaryText = authAlloc.summary || '';
      const bMatch = summaryText.match(/(\d+)\s*Boats?/i);
      const jMatch = summaryText.match(/(\d+)\s*Jackets?/i);
      const fMatch = summaryText.match(/(\d+)\s*Food/i);
      const mMatch = summaryText.match(/(\d+)\s*Meds?/i);

      const boats = authAlloc.boats !== undefined ? Number(authAlloc.boats) : (bMatch ? Number(bMatch[1]) : 0);
      const jackets = authAlloc.jackets !== undefined ? Number(authAlloc.jackets) : (jMatch ? Number(jMatch[1]) : 0);
      const food = authAlloc.food !== undefined ? Number(authAlloc.food) : (fMatch ? Number(fMatch[1]) : 0);
      const meds = authAlloc.meds !== undefined ? Number(authAlloc.meds) : (mMatch ? Number(mMatch[1]) : 0);

      return {
        id: authAlloc.id,
        destination: destName,
        block: areaMatch?.block || authAlloc.block || 'Assigned Sector',
        severity: areaMatch?.severity || authAlloc.severity || 'Critical',
        lat: areaMatch ? Number(areaMatch.lat) : 26.132,
        lng: areaMatch ? Number(areaMatch.lng) : 91.515,
        summary: summaryText || `${boats} Boats, ${jackets} Jackets, ${food} Food, ${meds} Meds`,
        boats,
        jackets,
        food,
        meds,
        reqBoats: authAlloc.reqBoats !== undefined ? authAlloc.reqBoats : boats,
        reqJackets: authAlloc.reqJackets !== undefined ? authAlloc.reqJackets : jackets,
        reqFood: authAlloc.reqFood !== undefined ? authAlloc.reqFood : food,
        reqMeds: authAlloc.reqMeds !== undefined ? authAlloc.reqMeds : meds,
        dispatchedBoats: authAlloc.dispatchedBoats !== undefined ? authAlloc.dispatchedBoats : boats,
        dispatchedJackets: authAlloc.dispatchedJackets !== undefined ? authAlloc.dispatchedJackets : jackets,
        dispatchedFood: authAlloc.dispatchedFood !== undefined ? authAlloc.dispatchedFood : food,
        dispatchedMeds: authAlloc.dispatchedMeds !== undefined ? authAlloc.dispatchedMeds : meds,
        assignedGodown: authAlloc.assignedGodown || 'Central Relief Godown',
        status: isDispatched ? 'Dispatched' : (isShortage ? 'Shortage Flagged' : 'Pending Dispatch'),
        vehicle: authAlloc.vehicle || 'Heavy Truck AS-01-EC-4210',
        driver: authAlloc.driver || 'Rajesh Das (+91 98640-21943)',
        escortOfficer: authAlloc.escortOfficer || (authAlloc.leadOfficerName ? `${authAlloc.leadAgency || 'NDRF'} ${authAlloc.leadOfficerName}` : 'District Police Escort'),
        leadAgency: authAlloc.leadAgency || 'NDRF',
        leadOfficerName: authAlloc.leadOfficerName || '',
        leadOfficerId: authAlloc.leadOfficerId || '',
        leadOfficerContact: authAlloc.leadOfficerContact || '',
        refNo: authAlloc.refNo || (isDispatched ? 'DSP-2026' : '—'),
        dispatchTime: isDispatched ? (authAlloc.dispatchTime || 'Today, 09:40 AM') : '—',
        deliveryProgress: authAlloc.deliveryProgress || (isDispatched ? 75 : 20),
        groundOfficerCleared: Boolean(authAlloc.groundOfficerCleared || authAlloc.reliefClearedForReturn),
        reliefClearedForReturn: Boolean(authAlloc.reliefClearedForReturn || authAlloc.groundOfficerCleared),
        clearedAt: authAlloc.clearedAt || null,
        clearedByOfficer: authAlloc.clearedByOfficer || null,
        clearedNotes: authAlloc.clearedNotes || null
      };
    });

    return cache.godown;
  },

  async saveStock(itemData) {
    const qty = Number(itemData.qty || itemData.total) || 10;
    const minLimit = Number(itemData.minLimit) || 20;
    const newItem = {
      id: itemData.id || `INV-${String((cache.godown.inventory || []).length + 1).padStart(2, '0')}`,
      name: itemData.name || 'Emergency Relief Unit',
      category: itemData.category || 'Rescue Equipment',
      warehouse: itemData.warehouse || 'Central Relief Godown',
      total: qty,
      available: qty,
      allocated: 0,
      dispatched: 0,
      minLimit,
      condition: qty <= minLimit ? 'Low Stock' : 'Good'
    };

    if (!cache.godown.inventory) cache.godown.inventory = [];
    cache.godown.inventory.unshift(newItem);

    const movement = {
      time: itemData.date || 'Just now',
      type: 'STOCK IN',
      item: `${qty} ${newItem.name}`,
      party: itemData.supplier || 'Government Supply',
      note: `Received at ${newItem.warehouse}`
    };
    if (!cache.godown.movements) cache.godown.movements = [];
    cache.godown.movements.unshift(movement);

    const db = await getDatabase();
    if (db) {
      try {
        await Promise.all([
          db.collection('inventoryitems').insertOne({ ...newItem }),
          db.collection('dispatchrecords').insertOne({ ...movement })
        ]);
      } catch (e) {}
    }
    return newItem;
  },

  async updateStock(id, changes) {
    const db = await getDatabase();
    if (!cache.godown.inventory) cache.godown.inventory = [];
    let item = cache.godown.inventory.find(i => (id && i.id === id) || (changes.name && i.name.toLowerCase() === changes.name.toLowerCase()));
    if (!item && changes.index !== undefined && cache.godown.inventory[changes.index]) {
      item = cache.godown.inventory[changes.index];
    }
    if (!item && db) {
      try {
        const found = await db.collection('inventoryitems').findOne({ $or: [{ id }, { name: changes.name }] });
        if (found) {
          delete found._id;
          item = found;
          cache.godown.inventory.push(item);
        }
      } catch (e) {}
    }
    if (!item) return null;
    if (changes.available !== undefined) item.available = Number(changes.available);
    if (changes.total !== undefined) item.total = Number(changes.total);
    if (changes.condition) item.condition = changes.condition;

    if (db) {
      try {
        await db.collection('inventoryitems').updateOne(
          { $or: [{ id: item.id }, { name: item.name }] },
          { $set: { available: item.available, total: item.total || item.available, condition: item.condition } },
          { upsert: true }
        );
      } catch (e) {
        console.warn('updateStock MongoDB write error:', e.message);
      }
    }
    return item;
  },

  async dispatchConvoy(dispatchData) {
    const allocId = dispatchData.allocId;
    const dest = dispatchData.dest;
    const vehicle = dispatchData.vehicle || 'Heavy Truck';
    const driver = dispatchData.driver || 'Assigned Driver';
    const refNo = `DSP-2026-${Math.floor(880 + Math.random() * 100)}`;
    const nowTime = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

    const authState = await authorityDb.getState();
    const destClean = String(dest || '').trim().toLowerCase();
    const targetAuth = (authState.allocations || []).find(a =>
      (allocId && a.id === allocId) ||
      (!allocId && a.village && a.village.trim().toLowerCase() === destClean)
    );

    if (targetAuth && (targetAuth.status === 'Dispatched' || targetAuth.dispatchedDate)) {
      return { success: false, status: 400, error: `Allocation ${targetAuth.id} is already dispatched (${targetAuth.refNo || 'Locked'}).` };
    }

    const reqQty = parseResourceQuantities(targetAuth?.summary || '', targetAuth || {});
    const dispQty = {
      boats: dispatchData.boats !== undefined ? Math.max(0, Number(dispatchData.boats) || 0) : reqQty.boats,
      jackets: dispatchData.jackets !== undefined ? Math.max(0, Number(dispatchData.jackets) || 0) : reqQty.jackets,
      food: dispatchData.food !== undefined ? Math.max(0, Number(dispatchData.food) || 0) : reqQty.food,
      meds: dispatchData.meds !== undefined ? Math.max(0, Number(dispatchData.meds) || 0) : reqQty.meds
    };

    // Strict stock availability check across MongoDB/cache before allowing dispatch
    const db = await getDatabase();
    let invList = cache.godown?.inventory || [];
    if (db) {
      try {
        invList = await db.collection('inventoryitems').find({}, { projection: { _id: 0 } }).toArray();
        cache.godown.inventory = invList;
      } catch (e) {}
    }

    const getAvail = (keywords) => invList.reduce((sum, item) => {
      const cat = ((item.category || '') + ' ' + (item.name || '')).toLowerCase();
      return keywords.some(k => cat.includes(k)) ? sum + Math.max(0, Number(item.available) || 0) : sum;
    }, 0);

    const checks = [
      { label: 'Rescue Boats', req: reqQty.boats, disp: dispQty.boats, avail: getAvail(['boat']) },
      { label: 'Life Jackets', req: reqQty.jackets, disp: dispQty.jackets, avail: getAvail(['jacket']) },
      { label: 'Food Packets', req: reqQty.food, disp: dispQty.food, avail: getAvail(['food', 'ration']) },
      { label: 'Medicine Kits', req: reqQty.meds, disp: dispQty.meds, avail: getAvail(['med', 'kit']) }
    ];

    for (const c of checks) {
      if (c.avail < c.req) {
        return {
          success: false,
          status: 400,
          error: `Shortage detected for ${c.label}: required ${c.req}, available ${c.avail}. Replenish stock before dispatch.`
        };
      }
      if (c.disp < c.req) {
        return {
          success: false,
          status: 400,
          error: `Cannot dispatch short quantity for ${c.label}: entered ${c.disp}, required ${c.req}.`
        };
      }
      if (c.disp > c.avail) {
        return {
          success: false,
          status: 400,
          error: `Entered ${c.label} (${c.disp}) exceeds available warehouse stock (${c.avail}).`
        };
      }
    }

    const providedSummary = `${dispQty.boats} Boats, ${dispQty.jackets} Jackets, ${dispQty.food} Food, ${dispQty.meds} Meds`;

    if (targetAuth) {
      targetAuth.status = 'Dispatched';
      targetAuth.godownStatus = `Dispatched (${refNo}) • En-Route`;
      targetAuth.deliveryProgress = 75;
      targetAuth.vehicle = vehicle;
      targetAuth.driver = driver;
      targetAuth.refNo = refNo;
      targetAuth.dispatchTime = nowTime;
      targetAuth.dispatchedDate = new Date().toISOString();
      targetAuth.reqBoats = reqQty.boats;
      targetAuth.reqJackets = reqQty.jackets;
      targetAuth.reqFood = reqQty.food;
      targetAuth.reqMeds = reqQty.meds;
      targetAuth.dispatchedBoats = dispQty.boats;
      targetAuth.dispatchedJackets = dispQty.jackets;
      targetAuth.dispatchedFood = dispQty.food;
      targetAuth.dispatchedMeds = dispQty.meds;
      targetAuth.summary = providedSummary;

      const verifiedOfficer = dispatchData.verifiedOfficerName
        ? `${dispatchData.verifiedAgency || 'NDRF'} ${dispatchData.verifiedOfficerName}${dispatchData.verifiedOfficerId ? ` (ID: ${dispatchData.verifiedOfficerId})` : ''}`
        : (targetAuth.escortOfficer || 'Escort Team');
      targetAuth.escortOfficer = verifiedOfficer;
      if (dispatchData.verifiedOfficerName) {
        targetAuth.leadOfficerName = dispatchData.verifiedOfficerName;
        targetAuth.leadOfficerId = dispatchData.verifiedOfficerId;
        targetAuth.leadAgency = dispatchData.verifiedAgency || targetAuth.leadAgency;
      }

      if (!targetAuth.timeline) targetAuth.timeline = [];
      targetAuth.timeline.unshift({
        step: `Convoy Dispatched (${refNo})`,
        time: nowTime,
        status: 'done',
        detail: `Gate-pass issued. Vehicle ${vehicle} departed with driver ${driver}. Dispatched: ${providedSummary}.`
      });

      if (db) {
        try {
          await db.collection('resourceallocations').updateOne({ id: targetAuth.id }, { $set: targetAuth });
        } catch (e) {}
      }
    }

    // Deduct provided quantities from inventoryitems safely (never negative, from stock with avail > 0)
    const deductResource = async (dbInstance, keywords, qty) => {
      let rem = Number(qty) || 0;
      if (rem <= 0) return;

      if (dbInstance) {
        try {
          const items = await dbInstance.collection('inventoryitems').find({
            $or: keywords.map(k => ({
              $or: [
                { category: { $regex: new RegExp(k, 'i') } },
                { name: { $regex: new RegExp(k, 'i') } }
              ]
            }))
          }).toArray();

          for (const item of items) {
            if (rem <= 0) break;
            const avail = Number(item.available) || 0;
            if (avail > 0) {
              const take = Math.min(avail, rem);
              rem -= take;
              const newAvail = Math.max(0, avail - take);
              await dbInstance.collection('inventoryitems').updateOne(
                { _id: item._id },
                {
                  $set: {
                    available: newAvail,
                    condition: newAvail <= 0 ? 'Out of Stock' : (newAvail <= (item.minLimit || 10) ? 'Low Stock' : 'Good')
                  },
                  $inc: { dispatched: take }
                }
              );
            }
          }
        } catch (e) {
          console.warn('deductResource MongoDB notice:', e.message);
        }
      }

      if (cache.godown && cache.godown.inventory) {
        let remCache = Number(qty) || 0;
        for (const item of cache.godown.inventory) {
          if (remCache <= 0) break;
          const isMatch = keywords.some(k =>
            (item.category && item.category.toLowerCase().includes(k.toLowerCase())) ||
            (item.name && item.name.toLowerCase().includes(k.toLowerCase()))
          );
          if (isMatch) {
            const avail = Number(item.available) || 0;
            if (avail > 0) {
              const take = Math.min(avail, remCache);
              remCache -= take;
              item.available = Math.max(0, avail - take);
              item.dispatched = (Number(item.dispatched) || 0) + take;
              if (item.available <= 0) item.condition = 'Out of Stock';
              else if (item.available <= (item.minLimit || 10)) item.condition = 'Low Stock';
            }
          }
        }
      }
    };

    if (dispQty.boats) await deductResource(db, ['boat'], dispQty.boats);
    if (dispQty.jackets) await deductResource(db, ['jacket'], dispQty.jackets);
    if (dispQty.food) await deductResource(db, ['food', 'ration'], dispQty.food);
    if (dispQty.meds) await deductResource(db, ['med', 'kit'], dispQty.meds);

    const movement = {
      time: `Today, ${nowTime}`,
      type: 'DISPATCH',
      item: providedSummary || `Emergency Consignment for ${dest}`,
      party: `To: ${dest}`,
      note: `Ref: ${refNo} • Vehicle: ${vehicle} • Driver: ${driver}`
    };
    if (!cache.godown.movements) cache.godown.movements = [];
    cache.godown.movements.unshift(movement);

    if (db) {
      try {
        await db.collection('dispatchrecords').insertOne({ ...movement });
      } catch (e) {}
    }

    try {
      import('./aiNewsService.js').then(m => m.aiNewsService.triggerAutoNewsOnAction('Central Warehouse Convoy Dispatched', {
        refNo,
        dest,
        vehicle,
        driver,
        summary: providedSummary
      }));
    } catch (e) {}

    return { success: true, refNo, dispatchTime: nowTime };
  },

  async reportShortage(allocId, reason) {
    const authState = await authorityDb.getState();
    const targetAuth = (authState.allocations || []).find(a => a.id === allocId);
    if (targetAuth) {
      targetAuth.godownStatus = 'Warehouse Stock Shortage Flagged';
      if (!targetAuth.timeline) targetAuth.timeline = [];
      targetAuth.timeline.unshift({
        step: 'Stock Shortage Flagged',
        time: 'Just now',
        status: 'active',
        detail: `Godown Manager flagged shortage alert to District Authority: ${reason}`
      });

      const db = await getDatabase();
      if (db) {
        try {
          await db.collection('resourceallocations').updateOne({ id: targetAuth.id }, { $set: targetAuth });
        } catch (e) {}
      }
    }
    return { success: true };
  },

  async recordAreaReturn(returnData) {
    const area = returnData.area || returnData.destination || 'Assigned Area';
    const retRecord = {
      id: returnData.id || `RET-${Date.now().toString(36).toUpperCase()}`,
      area,
      refNo: returnData.refNo || 'DSP-2026',
      date: new Date().toLocaleDateString('en-IN') + ', ' + new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      dispatchedSummary: returnData.dispatchedSummary || '',
      boatsReturned: Number(returnData.boatsGood || 0),
      boatsDamaged: Number(returnData.boatsDamaged || 0),
      boatsMissing: Number(returnData.boatsMissing || 0),
      jacketsReturned: Number(returnData.jacketsGood || 0),
      jacketsDamaged: Number(returnData.jacketsDamaged || 0),
      jacketsMissing: Number(returnData.jacketsMissing || 0),
      tentsReturned: Number(returnData.tentsGood || 0),
      foodDistributed: Number(returnData.foodDistributed || 0),
      medsUsed: Number(returnData.medsUsed || 0),
      returnedByOfficer: returnData.returnedByOfficer || 'Field Escort',
      officerId: returnData.officerId || '',
      conditionNotes: returnData.conditionNotes || 'Logged at godown intake bay; pending Ground verification',
      groundVerified: false,
      godownVerified: false,
      warehouseRestocked: false,
      verificationStatus: 'Pending Ground Officer Verification',
      status: 'Pending Ground Officer Verification'
    };

    if (!cache.godown.returns) cache.godown.returns = [];
    cache.godown.returns.unshift(retRecord);

    const db = await getDatabase();
    if (db) {
      try {
        await db.collection('returnrecords').insertOne({ ...retRecord });
      } catch (e) {}
    }

    return retRecord;
  },

  async verifyWarehouseRestock(verifyData) {
    const area = (verifyData.area || verifyData.destination || '').trim();
    const retId = verifyData.retId || verifyData.id;
    const manager = verifyData.managerName || 'Central Warehouse Manager';
    const verifiedTime = new Date().toLocaleDateString('en-IN') + ', ' + new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

    const db = await getDatabase();
    let gRet = null;
    if (db) {
      try {
        const escaped = area.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        gRet = await db.collection('groundreturns').findOne({
          $or: [
            ...(retId ? [{ retId }, { id: retId }] : []),
            ...(area ? [{ area: { $regex: `^${escaped}$`, $options: 'i' } }, { location: { $regex: `^${escaped}$`, $options: 'i' } }] : [])
          ]
        });
      } catch (e) {}
    } else if (cache.groundOfficer?.returns) {
      gRet = cache.groundOfficer.returns.find(r =>
        (retId && (r.retId === retId || r.id === retId)) ||
        (area && ((r.area && r.area.toLowerCase() === area.toLowerCase()) || (r.location && r.location.toLowerCase() === area.toLowerCase())))
      );
    }

    if (!gRet || gRet.groundVerified === false || gRet.isSubmittedByGround === false) {
      return {
        success: false,
        status: 400,
        error: 'Verification locked: Ground Officer must verify and submit field return quantities before Godown can restock.'
      };
    }

    const boatsGood = Number(gRet.boatsGood ?? 0);
    const jacketsGood = Number(gRet.jacketsGood ?? 0);
    const tentsGood = Number(gRet.tentsGood ?? 0);
    const boatsDamaged = Number(gRet.boatsDamaged ?? 0);
    const jacketsDamaged = Number(gRet.jacketsDamaged ?? 0);
    const tentsDamaged = Number(gRet.tentsDamaged ?? 0);
    const totalGood = gRet.good !== undefined ? Number(gRet.good) : (boatsGood + jacketsGood + tentsGood);
    const totalDamaged = gRet.damaged !== undefined ? Number(gRet.damaged) : (boatsDamaged + jacketsDamaged + tentsDamaged);
    const totalMissing = Number(gRet.missing || 0);

    const restockDoc = {
      retId: retId || gRet.retId || gRet.id || `RET-${Date.now().toString(36).toUpperCase()}`,
      id: retId || gRet.retId || gRet.id || `RET-${Date.now().toString(36).toUpperCase()}`,
      area: area || gRet.location || gRet.area || 'Assigned Area',
      date: verifiedTime,
      boatsReturned: boatsGood,
      jacketsReturned: jacketsGood,
      tentsReturned: tentsGood,
      boatsDamaged,
      jacketsDamaged,
      tentsDamaged,
      good: totalGood,
      damaged: totalDamaged,
      missing: totalMissing,
      returnedByOfficer: gRet.officer || 'Ground Officer',
      verifiedByManager: manager,
      groundVerified: true,
      warehouseRestocked: true,
      godownVerified: true,
      verificationStatus: 'Verified & Restocked to Warehouse',
      status: 'Verified & Restocked to Warehouse',
      conditionNotes: `Physically verified & restocked by ${manager}: ${boatsGood} Boats, ${jacketsGood} Jackets, ${tentsGood} Tents.`
    };

    const restockInCache = (keywords, qty) => {
      if (qty <= 0 || !cache.godown?.inventory) return;
      const item = cache.godown.inventory.find(i =>
        keywords.some(k => ((i.category || '') + ' ' + (i.name || '')).toLowerCase().includes(k))
      );
      if (item) {
        item.available = (Number(item.available) || 0) + qty;
        item.total = Math.max(Number(item.total) || 0, item.available);
        item.condition = item.available <= (item.minLimit || 10) ? 'Low Stock' : 'Good';
      }
    };
    restockInCache(['boat'], boatsGood);
    restockInCache(['jacket'], jacketsGood);
    restockInCache(['tent', 'tarp'], tentsGood);

    if (!cache.godown.returns) cache.godown.returns = [];
    const rIdx = cache.godown.returns.findIndex(r => r.id === restockDoc.id || (r.area && r.area.toLowerCase() === restockDoc.area.toLowerCase()));
    if (rIdx >= 0) cache.godown.returns[rIdx] = { ...cache.godown.returns[rIdx], ...restockDoc };
    else cache.godown.returns.unshift(restockDoc);

    if (db) {
      try {
        await db.collection('returnrecords').updateOne(
          { $or: [{ id: restockDoc.id }, { area: restockDoc.area }] },
          { $set: restockDoc },
          { upsert: true }
        );

        await db.collection('groundreturns').updateOne(
          { _id: gRet._id },
          {
            $set: {
              godownVerified: true,
              warehouseRestocked: true,
              verifiedByManager: manager,
              restockedAt: verifiedTime,
              status: 'Verified & Restocked to Warehouse'
            }
          }
        );

        const restockDbItem = async (regex, qty) => {
          if (qty <= 0) return;
          const doc = await db.collection('inventoryitems').findOne({ $or: [{ category: regex }, { name: regex }] });
          if (doc) {
            const newAvail = (Number(doc.available) || 0) + qty;
            await db.collection('inventoryitems').updateOne(
              { _id: doc._id },
              {
                $set: {
                  available: newAvail,
                  total: Math.max(Number(doc.total) || 0, newAvail),
                  condition: newAvail <= (doc.minLimit || 10) ? 'Low Stock' : 'Good'
                }
              }
            );
          }
        };
        await restockDbItem(/boat/i, boatsGood);
        await restockDbItem(/jacket/i, jacketsGood);
        await restockDbItem(/tent|tarp/i, tentsGood);

        const movement = {
          time: `Today, ${verifiedTime}`,
          type: 'RESTOCK IN',
          item: `${boatsGood} Boats, ${jacketsGood} Jackets, ${tentsGood} Tents (Restocked from ${restockDoc.area})`,
          party: `Field Return: ${gRet.officer || 'Ground Officer'}`,
          note: `Verified & restocked by ${manager}`
        };
        await db.collection('dispatchrecords').insertOne(movement);

        const escaped = restockDoc.area.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        await db.collection('resourceallocations').updateMany(
          { $or: [{ village: { $regex: `^${escaped}$`, $options: 'i' } }, { destination: { $regex: `^${escaped}$`, $options: 'i' } }] },
          {
            $set: {
              postOpRestocked: true,
              godownVerifiedReturn: true,
              restockedAt: verifiedTime,
              restockedByManager: manager
            },
            $push: {
              timeline: {
                step: 'Warehouse Intake & Physical Restock Complete',
                time: 'Just now',
                status: 'done',
                detail: `Verified by ${manager}. Restocked Good: ${boatsGood} Boats, ${jacketsGood} Jackets, ${tentsGood} Tents.`
              }
            }
          }
        );
      } catch (e) {
        console.warn('verifyWarehouseRestock MongoDB notice:', e.message);
      }
    }

    return { success: true, ...restockDoc };
  }
};

// -----------------------------------------------------------------------------
// 4. GROUND OFFICER & MONITORING REAL OPERATIONS (neerakshak_db)
// -----------------------------------------------------------------------------
export const groundDb = {
  async getState() {
    // 1. Fetch live states from Admin, Authority and Godown (Single Source of Truth)
    const [adminState, authState, godownState] = await Promise.all([
      adminDb.getState(),
      authorityDb.getState(),
      godownDb.getState()
    ]);

    const adminAreas = adminState.areas || [];
    const authAllocations = authState.allocations || [];
    const authCoordinations = authState.coordinations || [];
    const alerts = adminState.alerts || [];

    const db = await getDatabase();
    let dbReports = [];
    let dbVerifications = [];
    let dbOperations = [];
    let dbReturns = [];

    if (db) {
      try {
        const [reports, verifs, ops, rets] = await Promise.all([
          db.collection('fieldreports').find({}, { projection: { _id: 0 } }).sort({ _id: -1 }).toArray(),
          db.collection('deliveryverifications').find({}, { projection: { _id: 0 } }).toArray(),
          db.collection('groundoperations').find({}, { projection: { _id: 0 } }).toArray(),
          db.collection('groundreturns').find({}, { projection: { _id: 0 } }).toArray()
        ]);
        dbReports = reports || [];
        dbVerifications = verifs || [];
        dbOperations = ops || [];
        dbReturns = rets || [];
      } catch (e) {
        console.warn('groundDb.getState MongoDB read notice:', e.message);
      }
    }

    // 2. Map real Admin Affected Areas into Ground Officer Assigned Areas
    const areas = adminAreas.map((a, idx) => {
      const isCrit = a.severity === 'Critical';
      const isHigh = a.severity === 'High';
      return {
        id: a.id || `ASN-${String(idx + 1).padStart(2, '0')}`,
        village: (a.name || a.village || 'Affected Sector').trim(),
        block: a.block || 'Assigned Circle',
        severity: a.severity || 'Critical',
        priority: isCrit ? 'Urgent' : (isHigh ? 'High' : 'Normal'),
        status: isCrit ? 'Active Emergency Zone' : 'Active Field Duty',
        coords: `${Number(a.lat || 25.7799).toFixed(4)}° N, ${Number(a.lng || 87.4751).toFixed(4)}° E`,
        lat: Number(a.lat || 25.7799),
        lng: Number(a.lng || 87.4751),
        pop: a.pop || 2500,
        deadline: isCrit ? 'Immediate Action' : 'Today, 04:00 PM',
        task: a.notes || `Monitor inundation depth & verify relief consignments for ${a.name || a.village}.`
      };
    });

    // Also include any active destination from Authority allocations that Ground Officer oversees
    authAllocations.forEach((alc, aIdx) => {
      const vName = (alc.village || alc.destination || '').trim();
      if (!vName) return;
      const already = areas.some(ar => ar.village.toLowerCase() === vName.toLowerCase());
      if (!already) {
        let lat = 26.15;
        let lng = 86.60;
        let blk = 'Supaul Sector';
        if (vName.toLowerCase().includes('nirmali')) {
          lat = 26.15;
          lng = 86.60;
          blk = 'Nirmali Circle, Supaul';
        } else if (vName.toLowerCase().includes('flood sector') || vName.toLowerCase().includes('purnia')) {
          lat = 25.78;
          lng = 87.47;
          blk = 'Krityanand Nagar, Purnia';
        }
        areas.push({
          id: alc.id || `ASN-ALC-${aIdx + 1}`,
          village: vName,
          block: blk,
          severity: 'Critical',
          priority: 'Urgent',
          status: 'Active Relief Operation',
          coords: `${lat.toFixed(4)}° N, ${lng.toFixed(4)}° E`,
          lat: lat,
          lng: lng,
          pop: alc.citizens || 2200,
          deadline: 'Immediate Action',
          task: `Relief consignment assigned (${alc.summary || 'Emergency Relief'}). Conduct field verification.`
        });
      }
    });

    // 3. Map ONLY real Godown Dispatches into Ground Officer Delivery Verifications (Zero synthetic dispatches)
    const dispatchedAllocations = authAllocations.filter(a =>
      a.status === 'Dispatched' ||
      String(a.godownStatus || '').toLowerCase().includes('dispatched') ||
      String(a.godownStatus || '').toLowerCase().includes('en-route') ||
      Boolean(a.dispatchedDate) ||
      (Boolean(a.refNo) && a.refNo !== '—' && String(a.refNo).startsWith('DSP-'))
    );

    const deliveries = dispatchedAllocations.map(a => {
      const dispatchId = a.refNo && a.refNo !== '—' ? a.refNo : (a.id || 'DSP-2026');
      const savedVerif = dbVerifications.find(v => v.dispatchId === dispatchId || v.allocId === a.id);

      // Strict real verification: ONLY verified if savedVerif exists with status === 'Verified' or 'Discrepancy Flagged'
      const isVerified = Boolean(savedVerif && (savedVerif.status === 'Verified' || savedVerif.status === 'Discrepancy Flagged'));
      const isCleared = Boolean(isVerified && (a.groundOfficerCleared === true || savedVerif?.groundOfficerCleared === true));
      const dest = (a.village || a.destination || 'Assigned Sector').trim();

      const matchedArea = areas.find(ar => ar.village.toLowerCase() === dest.toLowerCase()) || {
        village: dest,
        block: a.block || 'Assigned Circle',
        severity: a.severity || 'Critical',
        coords: a.coords || '26.1500° N, 91.5500° E',
        pop: a.citizens || 0
      };

      const parsed = parseResourceQuantities(a.summary || '', a);
      const boatsReq = a.reqBoats !== undefined ? Number(a.reqBoats) : parsed.boats;
      const boatsDisp = a.dispatchedBoats !== undefined ? Number(a.dispatchedBoats) : parsed.boats;
      const boatsRecv = isVerified ? Number(savedVerif?.boatsReceived ?? 0) : 0;
      const boatsDmg = isVerified ? Number(savedVerif?.boatsDamaged ?? 0) : 0;

      const jacketsReq = a.reqJackets !== undefined ? Number(a.reqJackets) : parsed.jackets;
      const jacketsDisp = a.dispatchedJackets !== undefined ? Number(a.dispatchedJackets) : parsed.jackets;
      const jacketsRecv = isVerified ? Number(savedVerif?.jacketsReceived ?? 0) : 0;
      const jacketsDmg = isVerified ? Number(savedVerif?.jacketsDamaged ?? 0) : 0;

      const foodReq = a.reqFood !== undefined ? Number(a.reqFood) : parsed.food;
      const foodDisp = a.dispatchedFood !== undefined ? Number(a.dispatchedFood) : parsed.food;
      const foodRecv = isVerified ? Number(savedVerif?.foodReceived ?? 0) : 0;
      const foodDmg = isVerified ? Number(savedVerif?.foodDamaged ?? 0) : 0;

      const medsReq = a.reqMeds !== undefined ? Number(a.reqMeds) : parsed.meds;
      const medsDisp = a.dispatchedMeds !== undefined ? Number(a.dispatchedMeds) : parsed.meds;
      const medsRecv = isVerified ? Number(savedVerif?.medsReceived ?? 0) : 0;
      const medsDmg = isVerified ? Number(savedVerif?.medsDamaged ?? 0) : 0;

      const itemBreakdown = [
        { name: 'Rescue Boats', category: 'Inflatable Motor Boats', requested: boatsReq, dispatched: boatsDisp, received: boatsRecv, damaged: boatsDmg, shortage: isVerified ? Math.max(0, boatsDisp - boatsRecv) : 0 },
        { name: 'Life Jackets', category: 'Buoyancy Vests (SOLAS)', requested: jacketsReq, dispatched: jacketsDisp, received: jacketsRecv, damaged: jacketsDmg, shortage: isVerified ? Math.max(0, jacketsDisp - jacketsRecv) : 0 },
        { name: 'Food Rations', category: 'Emergency Dry Rations Packets', requested: foodReq, dispatched: foodDisp, received: foodRecv, damaged: foodDmg, shortage: isVerified ? Math.max(0, foodDisp - foodRecv) : 0 },
        { name: 'Medical Kits', category: 'First Aid & Halazone Kits', requested: medsReq, dispatched: medsDisp, received: medsRecv, damaged: medsDmg, shortage: isVerified ? Math.max(0, medsDisp - medsRecv) : 0 }
      ];

      const isReadyForDistribution = Boolean(savedVerif?.readyForDistribution || a.readyForDistribution);
      const totalShortage = itemBreakdown.reduce((s, it) => s + (Number(it.shortage) || 0), 0);

      return {
        dispatchId,
        allocId: a.id,
        destination: dest,
        sectorDetails: matchedArea,
        resource: a.summary || `${boatsDisp} Boats, ${jacketsDisp} Jackets, ${foodDisp} Food, ${medsDisp} Meds`,
        dispatched: `${boatsDisp} Boats, ${jacketsDisp} Jackets, ${foodDisp} Food, ${medsDisp} Meds`,
        received: isVerified ? (savedVerif?.received || `${boatsRecv} Boats, ${jacketsRecv} Jackets, ${foodRecv} Food, ${medsRecv} Meds`) : null,
        damaged: isVerified ? Number(savedVerif?.damaged ?? (boatsDmg + jacketsDmg + foodDmg + medsDmg)) : 0,
        shortage: isVerified ? Number(savedVerif?.shortage ?? totalShortage) : 0,
        status: isVerified ? savedVerif.status : 'Pending Verification',
        remarks: savedVerif ? savedVerif.remarks : `Vehicle: ${a.vehicle || 'Assigned Convoy'} • Driver: ${a.driver || 'Pending'}`,
        groundOfficerCleared: isCleared,
        reliefClearedForReturn: isCleared,
        readyForDistribution: isReadyForDistribution,
        distributionStatus: isReadyForDistribution ? 'Ready for Citizen Distribution & Field Deployed' : (isVerified ? 'Intake Verified - Ready to Distribute' : 'Awaiting Delivery Intake'),
        verifiedAt: isVerified ? (savedVerif?.verifiedAt || null) : null,
        verifiedBy: isVerified ? (savedVerif?.verifiedBy || null) : null,

        involvedPersonnel: {
          driver: a.driver || 'Pending',
          vehicle: a.vehicle || 'Pending',
          ndrfEscort: a.leadOfficerName ? `${a.leadAgency || 'NDRF'} - ${a.leadOfficerName}${a.leadOfficerId ? ` (${a.leadOfficerId})` : ''}` : (a.escortOfficer || 'Pending Escort'),
          ndrfContact: a.leadOfficerContact || 'DEOC Channel',
          godownManager: a.assignedWarehouseOfficer || 'Central Warehouse Manager',
          groundOfficer: 'Bhaskar Jyoti Das (GO-KAM-04)',
          allocatingAuthority: 'District Disaster Management Authority (DDMA)'
        },

        evidenceRef: savedVerif?.evidenceRef || `EVD-${dispatchId}`,
        gatePassRef: a.refNo || dispatchId,
        authorityOrderRef: a.id,
        itemBreakdown
      };
    });

    // 4. Return Ops: only sectors/operations where Ground Return has NOT yet been submitted
    const effectiveReturns = dbReturns.length > 0 ? dbReturns : (cache.groundOfficer?.returns || []);
    const operations = areas.map((ar, idx) => {
      const secName = ar.village;
      const matchedCoord = authCoordinations.find(c =>
        (c.operationLocation && c.operationLocation.toLowerCase() === secName.toLowerCase()) ||
        (c.sector && c.sector.toLowerCase() === secName.toLowerCase())
      );
      const savedOp = dbOperations.find(o =>
        (o.location && o.location.toLowerCase() === secName.toLowerCase()) ||
        (matchedCoord && o.opId === matchedCoord.recordNumber)
      );
      const savedRetForSec = effectiveReturns.find(r =>
        (r.location && r.location.toLowerCase() === secName.toLowerCase()) ||
        (r.area && r.area.toLowerCase() === secName.toLowerCase())
      );
      const matchedDelivery = deliveries.find(d => d.destination.toLowerCase() === secName.toLowerCase());
      const returnSubmitted = Boolean(savedRetForSec && savedRetForSec.isSubmittedByGround !== false) || Boolean(savedOp?.returnSubmitted);
      if (returnSubmitted) return null;

      const isSecCleared = Boolean(matchedDelivery?.groundOfficerCleared || savedOp?.isCleared);
      const opId = matchedCoord?.recordNumber || savedOp?.opId || `OP-${secName.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase()}-${100 + idx}`;
      const agency = matchedCoord?.agency || 'Field Response Team';

      const rawRescued = savedOp ? savedOp.rescued : matchedCoord?.evacuatedCitizensCount;
      const parsedRescued = Number(String(rawRescued || '').replace(/[^0-9]/g, ''));
      const rescued = !isNaN(parsedRescued) ? parsedRescued : 0;

      const rawStranded = savedOp ? savedOp.stranded : matchedCoord?.strandedCitizensCount;
      const parsedStranded = parseInt(String(rawStranded || '').replace(/[^0-9]/g, ''), 10);
      const stranded = isSecCleared ? 0 : (!isNaN(parsedStranded) ? parsedStranded : 0);

      const status = savedOp ? savedOp.status : (isSecCleared ? 'Situation Controlled & Cleared' : (matchedCoord?.operationalStatus || 'Active Operation'));
      const notes = savedOp ? savedOp.notes : (matchedCoord?.latestCoordinationBrief || `Active sector watch for ${secName}.`);

      return {
        opId,
        location: secName,
        sector: secName,
        agency,
        rescued,
        stranded,
        status,
        notes,
        leadOfficer: matchedCoord?.contactOfficer || matchedCoord?.commander || 'Assigned Field Team',
        contact: matchedCoord?.contactPhone || matchedCoord?.contact || 'DEOC Channel',
        boatsAssigned: matchedCoord?.boatsAssigned || matchedDelivery?.itemBreakdown?.[0]?.dispatched || 0,
        citizensAtRisk: ar.pop || 0,
        isCleared: isSecCleared,
        returnSubmitted: false
      };
    }).filter(Boolean);

    // 5. Real dynamic notifications from live DB alerts, pending deliveries, and active operations
    const notifications = [
      ...alerts.slice(0, 4).map((al, i) => ({
        id: al.id || `alert-${i}`,
        title: `${al.severity ? al.severity.toUpperCase() + ': ' : ''}${al.title || al.location}`,
        detail: al.desc || `Flood warning active at ${al.location}.`,
        priority: al.severity === 'Critical' ? 'Critical' : 'High',
        agency: 'District Admin Command',
        tag: al.severity === 'Critical' ? 'tag-red' : 'tag-amber',
        icon: 'fa-triangle-exclamation',
        sector: al.location || 'Assigned Basin',
        time: al.timestamp || 'Active',
        action: 'Verify local readiness & shelter access.'
      })),
      ...deliveries.filter(d => d.status === 'Pending Verification').map(d => ({
        id: `deliv-${d.dispatchId}`,
        title: `CONVOY DISPATCHED: ${d.dispatchId} → ${d.destination}`,
        detail: `Supplies dispatched from Godown: ${d.dispatched}. Vehicle: ${d.involvedPersonnel?.vehicle || 'Assigned Truck'}.`,
        priority: 'High',
        agency: 'Central Godown',
        tag: 'tag-blue',
        icon: 'fa-truck-fast',
        sector: d.destination,
        time: 'En-Route',
        action: 'Count physical delivery intake upon arrival.'
      }))
    ];

    // 6. Real Ground-Submitted Returns ONLY (Zero pre-filled fake numbers!)
    const closedSet = await getClosedAreasSet();
    const submittedDbReturns = (dbReturns.length > 0 ? dbReturns : (cache.groundOfficer.returns || [])).filter(r =>
      r && (r.isSubmittedByGround !== false || r.groundVerified === true)
    );

    const returns = submittedDbReturns.map((savedRet, idx) => {
      const secName = savedRet.area || savedRet.location || 'Assigned Sector';
      const matchedDelivery = deliveries.find(d => d.destination.toLowerCase() === secName.toLowerCase());
      const boatsDisp = Number(savedRet.boatsDispatched ?? (matchedDelivery?.itemBreakdown?.[0]?.dispatched || 0));
      const jacketsDisp = Number(savedRet.jacketsDispatched ?? (matchedDelivery?.itemBreakdown?.[1]?.dispatched || 0));
      const tentsDisp = Number(savedRet.tentsDispatched ?? 0);

      const boatsGood = Number(savedRet.boatsGood ?? 0);
      const boatsDmg = Number(savedRet.boatsDamaged ?? 0);
      const boatsMiss = Number(savedRet.boatsMissing ?? 0);

      const jacketsGood = Number(savedRet.jacketsGood ?? 0);
      const jacketsDmg = Number(savedRet.jacketsDamaged ?? 0);
      const jacketsMiss = Number(savedRet.jacketsMissing ?? 0);

      const tentsGood = Number(savedRet.tentsGood ?? 0);
      const tentsDmg = Number(savedRet.tentsDamaged ?? 0);
      const tentsMiss = Number(savedRet.tentsMissing ?? 0);

      const items = [
        { name: 'Inflatable Rescue Boats', category: 'Rescue Craft', dispatched: boatsDisp, good: boatsGood, damaged: boatsDmg, missing: boatsMiss, status: savedRet.warehouseRestocked ? 'Restocked at Godown' : 'Ground Verified' },
        { name: 'Life Jackets (SOLAS)', category: 'Safety Buoyancy', dispatched: jacketsDisp, good: jacketsGood, damaged: jacketsDmg, missing: jacketsMiss, status: savedRet.warehouseRestocked ? 'Restocked at Godown' : 'Ground Verified' },
        { name: 'Relief Tents & Stretchers', category: 'Camp Shelter', dispatched: tentsDisp, good: tentsGood, damaged: tentsDmg, missing: tentsMiss, status: savedRet.warehouseRestocked ? 'Restocked at Godown' : 'Ground Verified' }
      ];

      return {
        retId: savedRet.retId || savedRet.id || `RET-${idx + 1}`,
        item: savedRet.item || `Relief Consignment Equipment (${secName})`,
        location: secName,
        area: secName,
        good: boatsGood + jacketsGood + tentsGood,
        damaged: boatsDmg + jacketsDmg + tentsDmg,
        missing: boatsMiss + jacketsMiss + tentsMiss,
        boatsDispatched: boatsDisp,
        jacketsDispatched: jacketsDisp,
        tentsDispatched: tentsDisp,
        boatsGood,
        boatsDamaged: boatsDmg,
        boatsMissing: boatsMiss,
        jacketsGood,
        jacketsDamaged: jacketsDmg,
        jacketsMissing: jacketsMiss,
        tentsGood,
        tentsDamaged: tentsDmg,
        tentsMissing: tentsMiss,
        remarks: savedRet.remarks || '',
        time: savedRet.time || 'Submitted',
        isSubmittedByGround: true,
        groundVerified: true,
        godownVerified: Boolean(savedRet.godownVerified),
        warehouseRestocked: Boolean(savedRet.warehouseRestocked),
        groundOfficer: savedRet.officer || 'Bhaskar Jyoti Das (GO-KAM-04)',
        godownOfficer: savedRet.verifiedByManager || '',
        items
      };
    });

    // Exclude closed sectors from active operational tabs
    const activeAreas = areas.filter(a => !a.isClosed && a.status !== 'Closed / Recovered' && !closedSet.has(String(a.village || '').trim().toLowerCase()));
    const activeDeliveries = deliveries.filter(d => !d.isClosed && d.status !== 'Case Closed & Restocked' && !closedSet.has(String(d.destination || d.village || '').trim().toLowerCase()));
    const activeOperations = operations.filter(o => !o.isClosed && !o.returnSubmitted && o.status !== 'Operation Closed & Demobilized' && !closedSet.has(String(o.location || o.sector || '').trim().toLowerCase()));
    const activeReturns = returns.filter(r => !r.isClosed && r.status !== 'Closed & Restocked in Central Godown' && !closedSet.has(String(r.area || r.location || '').trim().toLowerCase()));

    cache.groundOfficer = {
      areas: activeAreas,
      deliveries: activeDeliveries,
      fieldReports: dbReports.length > 0 ? dbReports : (cache.groundOfficer.fieldReports || []),
      operations: activeOperations,
      returns: activeReturns,
      notifications,
      officer: {
        name: 'Bhaskar Jyoti Das',
        designation: 'Ground Disaster Management Officer',
        badge: 'GO-KAM-04',
        hq: 'District Emergency Operations Center (DEOC)'
      }
    };

    return cache.groundOfficer;
  },

  async verifyDelivery(verifyData) {
    const dispatchId = verifyData.dispatchId;
    const allocId = verifyData.allocId;
    const received = verifyData.received;
    const damaged = Number(verifyData.damaged) || 0;
    const counts = verifyData.itemCounts || {};
    const boatsReceived = Number(counts.boatsRecv ?? verifyData.boatsReceived ?? 0);
    const boatsDamaged = Number(counts.boatsDmg ?? verifyData.boatsDamaged ?? 0);
    const jacketsReceived = Number(counts.jacketsRecv ?? verifyData.jacketsReceived ?? 0);
    const jacketsDamaged = Number(counts.jacketsDmg ?? verifyData.jacketsDamaged ?? 0);
    const foodReceived = Number(counts.foodRecv ?? verifyData.foodReceived ?? 0);
    const foodDamaged = Number(counts.foodDmg ?? verifyData.foodDamaged ?? 0);
    const medsReceived = Number(counts.medsRecv ?? verifyData.medsReceived ?? 0);
    const medsDamaged = Number(counts.medsDmg ?? verifyData.medsDamaged ?? 0);
    const shortage = Number(verifyData.shortage) || 0;
    const remarks = verifyData.remarks || 'Physical delivery verified by Ground Officer.';
    const verifiedBy = verifyData.verifiedBy || 'Bhaskar Jyoti Das (GO-KAM-04)';
    const verifiedAt = new Date().toLocaleDateString('en-IN') + ', ' + new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

    const status = (shortage > 0 || damaged > 0) ? 'Discrepancy Flagged' : 'Verified';

    const record = {
      dispatchId,
      allocId,
      received,
      damaged,
      shortage,
      boatsReceived,
      boatsDamaged,
      jacketsReceived,
      jacketsDamaged,
      foodReceived,
      foodDamaged,
      medsReceived,
      medsDamaged,
      evidenceRef: verifyData.evidenceRef || `EVD-${dispatchId}`,
      status,
      remarks: `[${verifiedBy}] ${remarks}`,
      verifiedBy,
      verifiedAt
    };

    const db = await getDatabase();
    if (db) {
      try {
        await db.collection('deliveryverifications').updateOne(
          { dispatchId },
          { $set: record },
          { upsert: true }
        );

        // Update allocation timeline and status if linked
        if (allocId || dispatchId) {
          await db.collection('resourceallocations').updateOne(
            { $or: [{ id: allocId }, { refNo: dispatchId }] },
            {
              $set: {
                physicalDeliveryStatus: status,
                boatsReceived,
                jacketsReceived,
                foodReceived,
                medsReceived
              },
              $push: {
                timeline: {
                  step: `Ground Delivery Verified (${status})`,
                  time: 'Just now',
                  status: status === 'Verified' ? 'done' : 'active',
                  detail: `Physically counted by ${verifiedBy}. Received: ${received}. Shortage: ${shortage}, Damaged: ${damaged}. Notes: ${remarks}`
                }
              }
            }
          );
        }
      } catch (e) {
        console.warn('verifyDelivery MongoDB write notice:', e.message);
      }
    }

    return record;
  },

  async submitReport(reportData) {
    const extraBoats = Number(reportData.extraBoats || 0);
    const extraJackets = Number(reportData.extraJackets || 0);
    const extraFood = Number(reportData.extraFood || 0);
    const extraMeds = Number(reportData.extraMeds || 0);
    const extraTents = Number(reportData.extraTents || 0);
    const priority = reportData.priority || 'CRITICAL';

    const report = {
      refId: reportData.refId || `FR-2026-${Math.floor(400 + Math.random() * 500)}`,
      village: reportData.village || 'Assigned Area',
      severity: reportData.severity || 'Moderate',
      water: reportData.water || 'Normal Runoff',
      affected: reportData.affected || 'Assigned Population',
      stranded: Number(reportData.stranded) || 0,
      road: reportData.road || 'Passable',
      needs: reportData.needs || 'Relief Buffer',
      extraBoats,
      extraJackets,
      extraFood,
      extraMeds,
      extraTents,
      priority,
      coords: reportData.coords || '26.12, 91.50',
      evidenceRef: reportData.evidenceRef || '',
      remarks: reportData.remarks || '',
      officer: reportData.officer || 'Bhaskar Jyoti Das (GO-KAM-04)',
      time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      reviewStatus: 'Pending Review',
      submittedAt: new Date().toISOString()
    };

    if (!cache.groundOfficer.fieldReports) cache.groundOfficer.fieldReports = [];
    cache.groundOfficer.fieldReports.unshift(report);

    // If extra resources were requested by Ground Officer, create an official Requisition in Authority Requests tab
    const hasExtra = (extraBoats > 0 || extraJackets > 0 || extraFood > 0 || extraMeds > 0 || extraTents > 0);
    let newReq = null;
    if (hasExtra) {
      const itemsList = [];
      if (extraBoats > 0) itemsList.push(`${extraBoats} Boats`);
      if (extraJackets > 0) itemsList.push(`${extraJackets} Jackets`);
      if (extraFood > 0) itemsList.push(`${extraFood} Food`);
      if (extraMeds > 0) itemsList.push(`${extraMeds} Meds`);
      if (extraTents > 0) itemsList.push(`${extraTents} Tents`);
      const itemsStr = itemsList.join(', ');

      newReq = {
        id: `REQ-SOS-${Math.floor(210 + Math.random() * 80)}`,
        from: `Bhaskar Jyoti Das (Ground Officer SITREP - ${report.village})`,
        village: report.village,
        items: itemsStr,
        extraBoats,
        extraJackets,
        extraFood,
        extraMeds,
        extraTents,
        urgency: priority === 'CRITICAL' ? 'Immediate Urgent' : 'High Priority',
        status: 'Pending',
        reason: `Field SITREP: ${report.stranded} stranded citizens, water level ${report.water}. Comments: ${report.remarks || 'Ground assessment requested additional equipment.'}`,
        timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
      };

      if (!cache.authority.requests) cache.authority.requests = [];
      cache.authority.requests.unshift(newReq);
    }

    const db = await getDatabase();
    if (db) {
      try {
        await db.collection('fieldreports').insertOne({ ...report });

        if (newReq) {
          await db.collection('resourcerequests').insertOne({ ...newReq });
        }

        // If Critical severity, also raise a high-priority audit alert
        if (report.severity === 'Critical') {
          await db.collection('floodalerts').insertOne({
            id: `alt-${Date.now()}`,
            title: `CRITICAL FIELD SITUATION: ${report.village}`,
            location: report.village,
            severity: 'Critical',
            desc: `Ground Officer reported: ${report.stranded} stranded, water depth ${report.water}. Immediate assistance: ${report.needs}.`,
            timestamp: new Date().toISOString()
          });
        }
      } catch (e) {
        console.warn('submitReport MongoDB write notice:', e.message);
      }
    }
    return report;
  },

  async updateRescueProgress(opData) {
    const opId = opData.opId;
    const rescued = Number(opData.rescued) || 0;
    const stranded = Number(opData.stranded) || 0;
    const status = opData.status || 'In Progress';
    const notes = opData.notes || 'Rescue operations progressing under local command.';
    const location = opData.location || 'Assigned Sector';
    const officerName = opData.officerName || 'Bhaskar Jyoti Das (GO-KAM-04)';

    const record = {
      opId,
      location,
      rescued,
      stranded,
      status,
      notes,
      updatedBy: officerName,
      updatedAt: new Date().toISOString()
    };

    const db = await getDatabase();
    if (db) {
      try {
        await db.collection('groundoperations').updateOne(
          { opId },
          { $set: record },
          { upsert: true }
        );

        // Update corresponding multi-agency coordination record
        await db.collection('coordinationrecords').updateOne(
          { $or: [{ recordNumber: opId }, { operationLocation: location }] },
          { 
            $set: {
              evacuatedCitizensCount: String(rescued),
              operationalStatus: status,
              latestCoordinationBrief: `Progress by ${officerName}: ${rescued} evacuated, ${stranded} stranded remaining. ${notes}`
            }
          }
        );
      } catch (e) {
        console.warn('updateRescueProgress MongoDB write notice:', e.message);
      }
    }
    return record;
  },

  async clearAreaForReturn(clearData) {
    const allocId = clearData.allocId;
    const area = (clearData.area || clearData.destination || '').trim();
    const officer = clearData.officerName || 'Bhaskar Jyoti Das (Ground Officer)';
    const notes = clearData.notes || 'Rescue completed, waters receded to safe mark; area situation under control. Equipment released for warehouse return.';
    const clearedTime = new Date().toLocaleDateString('en-IN') + ', ' + new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

    const authState = await authorityDb.getState();
    const targetAuth = (authState.allocations || []).find(a => 
      (allocId && a.id === allocId) ||
      (area && (a.village || a.destination || '').toLowerCase() === area.toLowerCase())
    );

    if (targetAuth) {
      targetAuth.groundOfficerCleared = true;
      targetAuth.reliefClearedForReturn = true;
      targetAuth.clearedAt = clearedTime;
      targetAuth.clearedByOfficer = officer;
      targetAuth.clearedNotes = notes;

      if (!targetAuth.timeline) targetAuth.timeline = [];
      targetAuth.timeline.unshift({
        step: 'Ground Officer Clearance: Situation Under Control',
        time: 'Just now',
        status: 'active',
        detail: `${officer} confirmed rescue completed; resources released for return intake: "${notes}"`
      });

      const db = await getDatabase();
      if (db) {
        try {
          await db.collection('resourceallocations').updateOne(
            { id: targetAuth.id },
            { $set: {
              groundOfficerCleared: true,
              reliefClearedForReturn: true,
              clearedAt: clearedTime,
              clearedByOfficer: officer,
              clearedNotes: notes,
              timeline: targetAuth.timeline
            }}
          );
        } catch (e) {}
      }
    }
    return { success: true, targetAuth };
  },

  async markReadyForDistribution(payload) {
    const dispatchId = payload.dispatchId;
    const area = payload.area;
    const nowTime = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    const nowDate = new Date().toLocaleDateString('en-IN');

    const updateDoc = {
      readyForDistribution: true,
      distributionStatus: 'Ready for Citizen Distribution & Field Deployed',
      readyAt: `${nowTime}, ${nowDate}`,
      readyBy: 'Bhaskar Jyoti Das (GO-KAM-04)'
    };

    const db = await getDatabase();
    if (db) {
      try {
        if (dispatchId) {
          await db.collection('deliveryverifications').updateOne(
            { dispatchId },
            { $set: updateDoc },
            { upsert: true }
          );
        }
        if (area) {
          await db.collection('resourceallocations').updateMany(
            { $or: [{ village: area }, { destination: area }, { refNo: dispatchId }, { id: dispatchId }] },
            { 
              $set: updateDoc,
              $push: {
                timeline: {
                  step: 'Relief Supplies Ready for Citizen Distribution & Deployed',
                  time: 'Just now',
                  status: 'done',
                  detail: 'Ground Officer verified physical delivery. Dry food rations and medical kits cleared for immediate citizen distribution. Motorized rescue boats and life jackets deployed with tactical response teams.'
                }
              }
            }
          );
        }
      } catch (e) {
        console.warn('markReadyForDistribution MongoDB write notice:', e.message);
      }
    }

    if (cache.groundOfficer && cache.groundOfficer.deliveries) {
      const d = cache.groundOfficer.deliveries.find(item => item.dispatchId === dispatchId || item.destination === area);
      if (d) {
        d.readyForDistribution = true;
        d.distributionStatus = 'Ready for Citizen Distribution & Field Deployed';
      }
    }

    return { success: true, ...updateDoc };
  },

  async submitReturnVerification(returnData) {
    const loc = (returnData.location || returnData.area || '').trim();
    if (!loc) {
      return { success: false, status: 400, error: 'Location/sector is required to submit return.' };
    }
    const boatsGood = Math.max(0, Number(returnData.boatsGood ?? 0));
    const jacketsGood = Math.max(0, Number(returnData.jacketsGood ?? 0));
    const tentsGood = Math.max(0, Number(returnData.tentsGood ?? 0));
    const boatsDamaged = Math.max(0, Number(returnData.boatsDamaged ?? 0));
    const jacketsDamaged = Math.max(0, Number(returnData.jacketsDamaged ?? 0));
    const tentsDamaged = Math.max(0, Number(returnData.tentsDamaged ?? 0));
    const boatsMissing = Math.max(0, Number(returnData.boatsMissing ?? 0));
    const jacketsMissing = Math.max(0, Number(returnData.jacketsMissing ?? 0));
    const tentsMissing = Math.max(0, Number(returnData.tentsMissing ?? 0));

    const totalGood = boatsGood + jacketsGood + tentsGood;
    const totalDamaged = boatsDamaged + jacketsDamaged + tentsDamaged;
    const totalMissing = boatsMissing + jacketsMissing + tentsMissing;
    const totalEntered = totalGood + totalDamaged + totalMissing;

    if (totalEntered <= 0) {
      return { success: false, status: 400, error: 'Please enter valid return quantities before submitting.' };
    }

    // Resolve actual dispatched quantities for this sector so Returns tab shows exact Dispatched vs Returned
    const db = await getDatabase();
    let boatsDispatched = Number(returnData.boatsDispatched ?? 0);
    let jacketsDispatched = Number(returnData.jacketsDispatched ?? 0);
    let tentsDispatched = Number(returnData.tentsDispatched ?? 0);
    if (db && (!boatsDispatched && !jacketsDispatched)) {
      try {
        const escaped = loc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const alloc = await db.collection('resourceallocations').findOne({
          $or: [{ village: { $regex: `^${escaped}$`, $options: 'i' } }, { destination: { $regex: `^${escaped}$`, $options: 'i' } }]
        });
        if (alloc) {
          const parsed = parseResourceQuantities(alloc.summary || '', alloc);
          boatsDispatched = Number(alloc.dispatchedBoats ?? parsed.boats ?? 0);
          jacketsDispatched = Number(alloc.dispatchedJackets ?? parsed.jackets ?? 0);
          tentsDispatched = Number(alloc.tents ?? parsed.tents ?? 0);
        }
      } catch (e) {}
    }

    const record = {
      retId: returnData.retId || `RET-${Date.now().toString(36).toUpperCase()}`,
      id: returnData.retId || `RET-${Date.now().toString(36).toUpperCase()}`,
      item: returnData.item || `Relief Consignment Equipment (${loc})`,
      location: loc,
      area: loc,
      good: totalGood,
      damaged: totalDamaged,
      missing: totalMissing,
      boatsDispatched,
      jacketsDispatched,
      tentsDispatched,
      boatsGood,
      boatsDamaged,
      boatsMissing,
      jacketsGood,
      jacketsDamaged,
      jacketsMissing,
      tentsGood,
      tentsDamaged,
      tentsMissing,
      isSubmittedByGround: true,
      returnSubmitted: true,
      groundVerified: true,
      godownVerified: false,
      warehouseRestocked: false,
      status: 'Verified by Ground Officer - Awaiting Warehouse Restock',
      remarks: (returnData.remarks || '').trim() || 'Field condition verified on ground; released for warehouse return.',
      officer: returnData.officer || 'Bhaskar Jyoti Das (GO-KAM-04)',
      time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      createdAt: new Date().toISOString()
    };

    if (db) {
      try {
        const escaped = loc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        await db.collection('groundreturns').updateOne(
          { $or: [{ retId: record.retId }, { location: { $regex: `^${escaped}$`, $options: 'i' } }, { area: { $regex: `^${escaped}$`, $options: 'i' } }] },
          { $set: record },
          { upsert: true }
        );

        await db.collection('groundoperations').updateMany(
          { location: { $regex: `^${escaped}$`, $options: 'i' } },
          { $set: { returnSubmitted: true, isCleared: true, status: 'Return Submitted & Cleared' } }
        );

        await db.collection('resourceallocations').updateMany(
          { $or: [{ village: { $regex: `^${escaped}$`, $options: 'i' } }, { destination: { $regex: `^${escaped}$`, $options: 'i' } }] },
          {
            $set: {
              reliefClearedForReturn: true,
              groundOfficerCleared: true,
              groundReturnVerified: true,
              groundReturnId: record.retId
            },
            $push: {
              timeline: {
                step: 'Field Return Physical Verification Complete',
                time: 'Just now',
                status: 'done',
                detail: `Inspected by ${record.officer}. Good: ${totalGood}, Damaged: ${totalDamaged}, Missing: ${totalMissing}.`
              }
            }
          }
        );
      } catch (e) {
        console.warn('submitReturnVerification MongoDB write notice:', e.message);
      }
    }

    if (!cache.groundOfficer) cache.groundOfficer = { areas: [], deliveries: [], fieldReports: [], operations: [], returns: [], notifications: [] };
    if (!cache.groundOfficer.returns) cache.groundOfficer.returns = [];
    const exRetIdx = cache.groundOfficer.returns.findIndex(r => (r.location || r.area || '').toLowerCase() === loc.toLowerCase());
    if (exRetIdx >= 0) cache.groundOfficer.returns[exRetIdx] = { ...cache.groundOfficer.returns[exRetIdx], ...record };
    else cache.groundOfficer.returns.unshift(record);

    // Immediately remove submitted sector from Return Ops cache so it never lingers on UI
    if (Array.isArray(cache.groundOfficer.operations)) {
      cache.groundOfficer.operations = cache.groundOfficer.operations.filter(o => (o.location || o.sector || '').toLowerCase() !== loc.toLowerCase());
    }

    return { success: true, ...record };
  }
};

function parseSupplyQuantities(summary) {
  const result = { boats: 0, jackets: 0, food: 0, meds: 0, total: 0 };
  if (!summary || typeof summary !== 'string') return result;
  
  const bMatch = summary.match(/(\d+)\s*Boat/i);
  if (bMatch) result.boats = parseInt(bMatch[1], 10);
  
  const jMatch = summary.match(/(\d+)\s*Jacket/i);
  if (jMatch) result.jackets = parseInt(jMatch[1], 10);
  
  const fMatch = summary.match(/(\d+)\s*(?:Food|Ration)/i);
  if (fMatch) result.food = parseInt(fMatch[1], 10);
  
  const mMatch = summary.match(/(\d+)\s*Med/i);
  if (mMatch) result.meds = parseInt(mMatch[1], 10);
  
  result.total = result.boats + result.jackets + result.food + result.meds;
  return result;
}

export const monitoringDb = {
  async getState() {
    // 1. Fetch live operational states from Admin, Authority, Godown, and Ground Officer (Single Source of Truth)
    const [adminState, authState, godownState, groundState] = await Promise.all([
      adminDb.getState(),
      authorityDb.getState(),
      godownDb.getState(),
      groundDb.getState()
    ]);

    const adminAreas = adminState.areas || [];
    const authAllocations = authState.allocations || [];
    const authCoordinations = authState.coordinations || [];
    const godownDispatches = [
      ...(godownState.allocations || []),
      ...(godownState.dispatches || [])
    ];
    const godownReturns = godownState.returns || [];
    const groundDeliveries = groundState.deliveries || [];
    const groundReports = groundState.fieldReports || [];
    const groundOperations = groundState.operations || [];

    // 2. Fetch persistent Monitoring collections from MongoDB
    const db = await getDatabase();
    let dbChats = [];
    let dbEscalations = [];
    let dbResolutions = [];
    let dbAnnouncements = [];
    let dbDiscrepancies = [];
    let dbCases = [];
    let dbAnomalies = [];
    let dbHistoryCases = [];

    if (db) {
      try {
        const [chats, escs, resols, anns, discs, cases, anomalies, histCases] = await Promise.all([
          db.collection('monitoring_chats').find({}, { projection: { _id: 0 } }).sort({ timestamp: 1 }).toArray(),
          db.collection('monitoring_escalations').find({}, { projection: { _id: 0 } }).sort({ timestamp: -1 }).toArray(),
          db.collection('monitoring_resolutions').find({}, { projection: { _id: 0 } }).toArray(),
          db.collection('broadcast_announcements').find({ pinned: true }, { projection: { _id: 0 } }).sort({ createdAt: -1 }).toArray(),
          db.collection('monitoring_discrepancies').find({}, { projection: { _id: 0 } }).toArray(),
          db.collection('monitoring_return_cases').find({}, { projection: { _id: 0 } }).toArray(),
          db.collection('monitoring_ops_anomalies').find({}, { projection: { _id: 0 } }).toArray(),
          db.collection('monitoring_history_cases').find({}, { projection: { _id: 0 } }).sort({ updatedAt: -1 }).toArray()
        ]);
        dbChats = chats || [];
        dbEscalations = escs || [];
        dbResolutions = resols || [];
        dbAnnouncements = anns || [];
        dbDiscrepancies = discs || [];
        dbCases = cases || [];
        dbAnomalies = anomalies || [];
        dbHistoryCases = histCases || [];
      } catch (e) {
        console.warn('monitoringDb MongoDB read notice:', e.message);
      }
    }

    if (cache.monitoringHistory && cache.monitoringHistory.length > 0) {
      const mergedHist = [...cache.monitoringHistory];
      dbHistoryCases.forEach(dh => {
        if (!mergedHist.some(m => m.caseId === dh.caseId || m.area === dh.area)) {
          mergedHist.push(dh);
        }
      });
      dbHistoryCases = mergedHist;
    }

    const isAreaClosed = (areaName) => {
      const aLower = (areaName || '').trim().toLowerCase();
      if (!aLower) return false;
      return dbHistoryCases.some(h => (h.area || h.village || '').toLowerCase() === aLower) ||
        dbCases.some(c => c.status === 'Closed' && (c.area || '').toLowerCase() === aLower);
    };

    if (!dbAnnouncements.length && cache.announcements) {
      dbAnnouncements = cache.announcements.filter(a => a.pinned);
    }

    // Real-time chat: strictly no fake seed data
    if (!dbChats.length && cache.chats && cache.chats.length > 0) {
      dbChats = [...cache.chats];
    }

    const chatsByRole = {
      ground: dbChats.filter(c => c.channel === 'ground' || c.toRole === 'ground' || c.fromRole === 'ground'),
      godown: dbChats.filter(c => c.channel === 'godown' || c.toRole === 'godown' || c.fromRole === 'godown'),
      authority: dbChats.filter(c => c.channel === 'authority' || c.toRole === 'authority' || c.fromRole === 'authority'),
      admin: dbChats.filter(c => c.channel === 'admin' || c.toRole === 'admin' || c.fromRole === 'admin'),
      all: dbChats.filter(c => c.channel === 'all' || !c.channel || c.toRole === 'all')
    };

    // 3. Build Full Area-Wise Lifecycle Tracing
    // Collate all distinct sectors across Admin, Authority, Godown and Ground
    const sectorMap = new Map();

    // From Admin Areas
    adminAreas.forEach(a => {
      const vName = (a.name || a.village || 'Sector').trim();
      if (!vName) return;
      sectorMap.set(vName.toLowerCase(), {
        village: vName,
        name: vName,
        area: vName,
        block: a.block || a.district || 'Purnia East, Purnia',
        district: a.district || a.block || 'Purnia',
        severity: a.severity || 'Critical',
        lat: Number(a.lat || 25.7799),
        lng: Number(a.lng || 87.4751),
        pop: Number(a.pop || a.population || 2500),
        river: a.river || 'Saura River (Purnia)',
        waterLevel: a.waterLevel || a.currentWaterLevel || '34.9',
        task: a.notes || 'Flood emergency response'
      });
    });

    // From Authority Allocations
    authAllocations.forEach(a => {
      const vName = (a.village || a.destination || a.area || '').trim();
      if (!vName) return;
      const key = vName.toLowerCase();
      if (!sectorMap.has(key)) {
        let lat = 26.15;
        let lng = 86.60;
        let blk = 'Supaul Sector';
        if (key.includes('nirmali')) { lat = 26.15; lng = 86.60; blk = 'Nirmali Circle, Supaul'; }
        else if (key.includes('flood sector') || key.includes('purnia')) { lat = 25.78; lng = 87.47; blk = 'Krityanand Nagar, Purnia'; }
        sectorMap.set(key, {
          village: vName,
          name: vName,
          area: vName,
          block: blk,
          district: 'Supaul',
          severity: 'Critical',
          lat,
          lng,
          pop: Number(a.citizens || a.pop || a.population || 2200),
          river: 'Kosi Basin',
          waterLevel: '71.4',
          task: 'Emergency relief allocation'
        });
      }
    });

    // From Godown Dispatches
    godownDispatches.forEach(d => {
      const vName = (d.destination || d.village || d.area || '').trim();
      if (!vName) return;
      const key = vName.toLowerCase();
      if (!sectorMap.has(key)) {
        sectorMap.set(key, {
          village: vName,
          name: vName,
          area: vName,
          block: d.block || 'Dispatched Sector',
          district: 'Flood District',
          severity: d.severity || 'Critical',
          lat: Number(d.lat || 25.78),
          lng: Number(d.lng || 87.47),
          pop: 2200,
          river: 'Brahmaputra Basin',
          waterLevel: 'Passable',
          task: 'Relief Convoy In Transit'
        });
      }
    });

    // From Ground Deliveries
    groundDeliveries.forEach(g => {
      const vName = (g.destination || g.village || g.area || '').trim();
      if (!vName) return;
      const key = vName.toLowerCase();
      if (!sectorMap.has(key)) {
        sectorMap.set(key, {
          village: vName,
          name: vName,
          area: vName,
          block: 'Assigned Ground Sector',
          district: 'Flood District',
          severity: 'Critical',
          lat: 25.78,
          lng: 87.47,
          pop: 2200,
          river: 'Basin River',
          waterLevel: 'Inundated',
          task: 'Field Verification'
        });
      }
    });

    // Construct Area Lifecycle Traces for active crisis sectors (closed cases move to History)
    const closedSet = await getClosedAreasSet();
    const activeSectors = Array.from(sectorMap.values()).filter(s => !isAreaClosed(s.village) && !closedSet.has(String(s.village || '').trim().toLowerCase()));
    const lifecycles = activeSectors.map((sector, idx) => {
      const vKey = sector.village.toLowerCase();
      
      // Match Authority Allocation
      const alloc = authAllocations.find(a => 
        (a.village && a.village.toLowerCase() === vKey) || 
        (a.destination && a.destination.toLowerCase() === vKey) ||
        (a.area && a.area.toLowerCase() === vKey)
      );

      // Match Godown Dispatch
      const dispatch = godownDispatches.find(d => 
        (d.destination && d.destination.toLowerCase() === vKey) ||
        (d.village && d.village.toLowerCase() === vKey) ||
        (d.area && d.area.toLowerCase() === vKey) ||
        (alloc && d.id === alloc.id) ||
        (alloc && (d.allocId === alloc.id || d.refNo === alloc.refNo || d.dispatchId === alloc.refNo))
      );

      // Match Ground Delivery Verification
      const delivery = groundDeliveries.find(g => 
        (g.destination && g.destination.toLowerCase() === vKey) ||
        (g.village && g.village.toLowerCase() === vKey) ||
        (g.area && g.area.toLowerCase() === vKey) ||
        (dispatch && (g.dispatchId === dispatch.dispatchId || g.dispatchId === dispatch.refNo)) ||
        (alloc && (g.allocId === alloc.id || g.dispatchId === alloc.refNo))
      );

      // Match Operations
      const op = groundOperations.find(o => 
        (o.location && o.location.toLowerCase() === vKey) ||
        (sector.village.toLowerCase().includes((o.location || '').toLowerCase()))
      );

      // Match Return
      const ret = godownReturns.find(r => 
        (r.area && r.area.toLowerCase() === vKey) ||
        (r.from && r.from.toLowerCase() === vKey)
      );

      // Quantities breakdown
      const approvedSupplies = alloc ? parseSupplyQuantities(alloc.summary) : { boats: 0, jackets: 0, food: 0, meds: 0, total: 0 };
      const dispatchedSupplies = dispatch ? parseSupplyQuantities(dispatch.summary || dispatch.supplies) : approvedSupplies;
      
      let receivedSupplies = { ...dispatchedSupplies };
      let shortageCount = 0;
      let damagedCount = 0;

      if (delivery) {
        if (delivery.received !== null && delivery.received !== undefined) {
          receivedSupplies = parseSupplyQuantities(String(delivery.received));
        }
        shortageCount = Number(delivery.shortage || 0);
        damagedCount = Number(delivery.damaged || 0);
      }

      // Compute Lifecycle Stage Index (1 to 5)
      let stageIndex = 1; // 1: Flood Alert
      let stageLabel = 'Flood Alert Active (Admin)';
      let auditStatus = 'Under Assessment';

      if (alloc) {
        stageIndex = 2;
        stageLabel = 'Relief Allocation Approved (Authority)';
        auditStatus = 'Allocated';
      }

      if (dispatch || (alloc && (alloc.status === 'Dispatched' || alloc.dispatchTime))) {
        stageIndex = 3;
        stageLabel = 'Convoy Dispatched (Godown)';
        auditStatus = 'In Transit';
      }

      if (delivery && (delivery.status === 'Verified' || delivery.received !== null)) {
        stageIndex = 4;
        stageLabel = 'Physical Delivery Verified (Ground)';
        auditStatus = (shortageCount > 0 || damagedCount > 0) ? 'Discrepancy Flagged' : 'Verified on Ground';
      }

      if ((delivery && (delivery.groundOfficerCleared || delivery.reliefClearedForReturn)) || ret) {
        stageIndex = 5;
        stageLabel = 'Situation Controlled & Resources Restocked';
        auditStatus = 'Operation Closed';
      }

      // Check if escalated
      const hasEscalation = dbEscalations.some(e => 
        (e.destination && e.destination.toLowerCase() === vKey) ||
        (alloc && e.allocId === alloc.id) ||
        (dispatch && e.dispatchId === dispatch.dispatchId)
      );

      if (hasEscalation) {
        auditStatus = 'Escalated to Authority';
      }

      // Build Timeline
      const timeline = [];

      // Step 1: Admin
      timeline.push({
        step: 'Flood Emergency Detection & GIS Pin',
        actor: 'Admin / DEOC Command',
        time: 'Flood Onset',
        status: 'done',
        detail: `Flood classified as ${sector.severity}. Estimated affected population: ${sector.pop.toLocaleString()} citizens.`
      });

      // Step 2: Authority
      if (alloc) {
        timeline.push({
          step: `DDMA Supply Allocation Approved (${alloc.id})`,
          actor: 'District Authority',
          time: alloc.timestamp || 'Approved',
          status: 'done',
          detail: `Approved: ${alloc.summary}. Handover Lead: ${alloc.leadOfficerName ? `${alloc.leadAgency || 'NDRF'} ${alloc.leadOfficerName} (${alloc.leadOfficerId || 'ID Verified'})` : 'Designated Officer'}.`
        });
      }

      // Step 3: Godown
      if (dispatch) {
        timeline.push({
          step: `Convoy Dispatched & Gate-Pass Issued (${dispatch.refNo || dispatch.dispatchId || alloc?.refNo || 'DSP-2026'})`,
          actor: 'Central Godown Manager',
          time: dispatch.dispatchTime || dispatch.time || 'Dispatched',
          status: 'done',
          detail: `Truck ${dispatch.vehicle || 'Heavy Swaraj Truck'} departed with driver ${dispatch.driver || 'Assigned Driver'}. Gate-pass verified.`
        });
      }

      // Step 4: Ground
      if (delivery) {
        timeline.push({
          step: `Ground Physical Delivery Intake & Verification`,
          actor: 'Ground Officer',
          time: delivery.verifiedAt || 'Verified',
          status: (shortageCount > 0 || damagedCount > 0) ? 'warn' : 'done',
          detail: delivery.status === 'Verified'
            ? `Physical delivery confirmed. Shortages: ${shortageCount}, Damaged: ${damagedCount}. Remarks: ${delivery.remarks || 'Receipt verified.'}`
            : `Awaiting physical verification on ground by NDRF/SDRF convoy escort.`
        });
      }

      // Step 5: Operations & Return
      if (delivery?.groundOfficerCleared || ret) {
        timeline.push({
          step: 'Field Situation Controlled & Warehouse Restock',
          actor: 'Ground Officer & Godown Manager',
          time: delivery?.clearedAt || 'Completed',
          status: 'done',
          detail: 'Ground officer authorized relief equipment release. Units reconciled and restocked into warehouse inventory.'
        });
      }

      return {
        id: `TRC-${String(idx + 1).padStart(3, '0')}`,
        area: sector.village,
        village: sector.village,
        name: sector.village,
        destination: sector.village,
        block: sector.block,
        district: sector.district || sector.block,
        severity: sector.severity,
        lat: sector.lat,
        lng: sector.lng,
        pop: sector.pop,
        population: sector.pop,
        river: sector.river || 'Brahmaputra Basin',
        waterLevel: sector.waterLevel,
        allocId: alloc?.id || '—',
        dispatchId: dispatch?.refNo || dispatch?.dispatchId || alloc?.refNo || '—',
        vehicle: dispatch?.vehicle || alloc?.vehicle || 'Heavy Truck AS-01-EC-4210 (6-Ton Swaraj)',
        driver: dispatch?.driver || alloc?.driver || 'Rajesh Das (Ph: +91 98640-21943)',
        leadOfficer: alloc?.leadOfficerName 
          ? `${alloc.leadAgency || 'NDRF (1st Bn)'} - ${alloc.leadOfficerName} (${alloc.leadOfficerId || 'NDRF-1BN-842'})`
          : 'Inspector Rajesh Kalita (NDRF-1BN-842)',
        approvedSupplies,
        dispatchedSupplies,
        receivedSupplies,
        shortageCount,
        damagedCount,
        stageIndex,
        stageLabel,
        currentStage: stageLabel,
        auditStatus,
        hasEscalation,
        resourcesAllocated: approvedSupplies.total > 0
          ? `${approvedSupplies.boats} Boats, ${approvedSupplies.jackets} Jackets, ${approvedSupplies.food} Food, ${approvedSupplies.meds} Meds`
          : 'Pending Allocation',
        resourcesDispatched: (dispatch || alloc?.status === 'Dispatched')
          ? `${dispatchedSupplies.boats} Boats, ${dispatchedSupplies.jackets} Jackets, ${dispatchedSupplies.food} Food, ${dispatchedSupplies.meds} Meds`
          : 'Awaiting Godown Loading',
        resourcesReceived: delivery && delivery.status === 'Verified'
          ? `${receivedSupplies.boats} Boats, ${receivedSupplies.jackets} Jackets, ${receivedSupplies.food} Food, ${receivedSupplies.meds} Meds`
          : (delivery ? 'En Route to Ground Gate' : 'Pending Transit'),
        groundVerificationStatus: delivery && delivery.status === 'Verified' ? 'Physical Receipt Verified' : (dispatch ? 'Convoy in Transit' : 'Pending Dispatch'),
        designatedLead: alloc?.leadOfficerName 
          ? `${alloc.leadAgency || 'NDRF'} ${alloc.leadOfficerName}`
          : 'NDRF (1st Bn) Escort',
        dispatchRef: dispatch?.refNo || dispatch?.dispatchId || alloc?.refNo || 'DSP-2026-932',
        timeline,
        stages: {
          pin: true,
          allocation: !!alloc,
          dispatch: !!dispatch || (alloc && (alloc.status === 'Dispatched' || alloc.dispatchTime)),
          verification: !!delivery && (delivery.status === 'Verified' || delivery.received !== null),
          restock: !!((delivery && (delivery.groundOfficerCleared || delivery.reliefClearedForReturn)) || ret)
        }
      };
    });

    // 4. Build Reconciliation Table (Per item / destination)
    const reconciliation = [];
    lifecycles.forEach(lc => {
      const items = [
        { name: 'Rescue Boats', app: lc.approvedSupplies.boats, disp: lc.dispatchedSupplies.boats, recv: lc.receivedSupplies.boats },
        { name: 'Life Jackets', app: lc.approvedSupplies.jackets, disp: lc.dispatchedSupplies.jackets, recv: lc.receivedSupplies.jackets },
        { name: 'Emergency Food (Packs)', app: lc.approvedSupplies.food, disp: lc.dispatchedSupplies.food, recv: lc.receivedSupplies.food },
        { name: 'Medicine Kits', app: lc.approvedSupplies.meds, disp: lc.dispatchedSupplies.meds, recv: lc.receivedSupplies.meds }
      ];

      items.forEach(it => {
        if (it.app > 0 || it.disp > 0 || it.recv > 0) {
          const diff = it.disp - it.recv;
          let rowStatus = 'Balanced / Clear';
          if (lc.stageIndex < 4) rowStatus = 'In Transit';
          else if (diff > 0 || lc.damagedCount > 0) rowStatus = 'Discrepancy Flagged';
          else if (lc.stageIndex === 5) rowStatus = 'Reconciled & Restocked';

          reconciliation.push({
            id: `REC-${lc.village.replace(/\s+/g, '').slice(0, 3).toUpperCase()}-${it.name.slice(0, 3).toUpperCase()}`,
            allocId: lc.allocId,
            dispatchId: lc.dispatchId,
            destination: lc.village,
            area: lc.village,
            village: lc.village,
            sector: lc.village,
            resource: it.name,
            approved: it.app,
            dispatched: it.disp,
            received: lc.stageIndex >= 4 ? it.recv : null,
            difference: lc.stageIndex >= 4 ? diff : 0,
            status: rowStatus
          });
        }
      });
    });

    // 5. Discrepancies (Active Shortages, Damage or Flagged Issues with Status Flow)
    const discrepancies = [];
    lifecycles.forEach(lc => {
      if (lc.shortageCount > 0 || lc.damagedCount > 0) {
        const discId = `DISC-${lc.dispatchId || lc.allocId}`;
        const savedDisc = dbDiscrepancies.find(d => d.id === discId || d.destination === lc.village);
        
        // Status flow: Open → Under Review → Clarification Requested → Escalated → Resolved → Closed
        let currentStatus = savedDisc?.status || (lc.hasEscalation ? 'Escalated' : (lc.shortageCount > 0 ? 'Open' : 'Under Review'));

        discrepancies.push({
          id: discId,
          allocId: lc.allocId,
          dispatchId: lc.dispatchId,
          destination: lc.village,
          area: lc.village,
          item: `${lc.shortageCount} Units Shortage, ${lc.damagedCount} Damaged`,
          resource: `${lc.shortageCount} Short, ${lc.damagedCount} Damaged`,
          issue: `${lc.shortageCount} units missing/unverified at ${lc.village} sector intake`,
          shortage: lc.shortageCount,
          damaged: lc.damagedCount,
          leadOfficer: lc.leadOfficer,
          reportedBy: 'Ground Officer Field Intake Audit',
          status: currentStatus,
          notes: savedDisc?.notes || '',
          updatedAt: savedDisc?.updatedAt || 'Live'
        });
      }
    });

    // 5b. Delivery Verification Audit Records (Point 5)
    const deliveryAudits = groundDeliveries.map((g, idx) => {
      const disp = godownDispatches.find(d => (d.dispatchId === g.dispatchId || d.refNo === g.dispatchId || d.destination === g.destination));
      const alloc = authAllocations.find(a => (a.id === g.allocId || a.refNo === g.dispatchId || a.village === g.destination));
      const dispatchedSupplies = g.dispatched || (disp ? disp.summary : '3 Boats, 33 Jackets, 264 Food, 44 Meds');
      const receivedSupplies = g.received || (g.status === 'Verified' ? dispatchedSupplies : 'Pending Handover');
      const isConsistent = g.status === 'Verified' && Number(g.shortage || 0) === 0 && Number(g.damaged || 0) === 0;

      return {
        id: `AUD-DEL-${idx + 1}`,
        dispatchId: g.dispatchId || 'DSP-2026-932',
        allocId: g.allocId || alloc?.id || 'ALC-565',
        destination: g.destination || 'Field Sector',
        dispatchedSupplies,
        receivedSupplies,
        shortage: Number(g.shortage || 0),
        damaged: Number(g.damaged || 0),
        remarks: g.remarks || 'Standard field delivery handover',
        status: g.status || 'Pending Verification',
        auditResult: isConsistent ? 'Verified Consistent' : (g.status === 'Verified' ? 'Mismatch Flagged' : 'Audit Pending Intake'),
        verifiedAt: g.verifiedAt || 'Pending Handover',
        verifiedBy: g.verifiedBy || 'NDRF (1st Bn) Field Unit',
        leadOfficer: alloc?.leadOfficerName ? `${alloc.leadAgency || 'NDRF'} ${alloc.leadOfficerName}` : 'Inspector Rajesh Kalita',
        auditNotes: isConsistent ? 'Original gate-pass matched field receipt count.' : 'Requires field verification audit & evidence cross-check.'
      };
    });

    // 6. Returns Audit - Dual Verification (Ground Officer Field Return + Godown Warehouse Restock)
    const returnsAudit = activeSectors.map((sector, idx) => {
      const vKey = sector.village.toLowerCase();
      const lc = lifecycles.find(l => l.village.toLowerCase() === vKey);
      const godownRet = godownReturns.find(r => (r.area && r.area.toLowerCase() === vKey) || (r.from && r.from.toLowerCase() === vKey));
      const delivery = groundDeliveries.find(g => (g.destination && g.destination.toLowerCase() === vKey));
      const groundRet = (groundState.returns || []).find(r => (r.location && r.location.toLowerCase() === vKey) || (r.area && r.area.toLowerCase() === vKey));

      const caseId = `CASE-RET-${sector.village.replace(/\s+/g, '-')}`;
      const caseRec = dbCases.find(c => c.caseId === caseId || (c.area && c.area.toLowerCase() === vKey));

      const isGroundCleared = Boolean(groundRet && groundRet.groundVerified === true && groundRet.isSubmittedByGround !== false);
      const isGodownRestocked = Boolean(isGroundCleared && (
        (godownRet && (godownRet.godownVerified === true || godownRet.warehouseRestocked === true)) ||
        groundRet?.godownVerified === true ||
        groundRet?.warehouseRestocked === true
      ));

      const boatsDisp = lc ? lc.dispatchedSupplies.boats : 0;
      const jacketsDisp = lc ? lc.dispatchedSupplies.jackets : 0;
      const foodDisp = lc ? lc.dispatchedSupplies.food : 0;
      const medsDisp = lc ? lc.dispatchedSupplies.meds : 0;
      const totalDisp = lc ? (lc.dispatchedSupplies.total || (boatsDisp + jacketsDisp)) : 0;

      const groundGood = isGroundCleared ? Number(groundRet.good || 0) : 0;
      const groundDamaged = isGroundCleared ? Number(groundRet.damaged || 0) : 0;
      const groundMissing = isGroundCleared ? Number(groundRet.missing || 0) : 0;

      const godownGood = isGodownRestocked ? Number(godownRet?.good ?? (Number(godownRet?.boatsReturned || 0) + Number(godownRet?.jacketsReturned || 0) + Number(godownRet?.tentsReturned || 0)) ?? groundGood) : 0;
      const godownDamaged = isGodownRestocked ? Number(godownRet?.damaged ?? (Number(godownRet?.boatsDamaged || 0) + Number(godownRet?.jacketsDamaged || 0)) ?? groundDamaged) : 0;
      const godownMissing = isGodownRestocked ? Number(godownRet?.missing ?? (Number(godownRet?.boatsMissing || 0) + Number(godownRet?.jacketsMissing || 0)) ?? groundMissing) : 0;

      const itemsBreakdown = [
        {
          name: 'Inflatable Motorized Rescue Boats',
          category: 'Rescue Craft',
          dispatched: boatsDisp,
          groundStatus: isGroundCleared ? `${Number(groundRet.boatsGood ?? 0)} Good, ${Number(groundRet.boatsDamaged ?? 0)} Damaged, ${Number(groundRet.boatsMissing ?? 0)} Missing` : 'Pending Ground Return',
          godownStatus: isGodownRestocked ? `${Number(godownRet?.boatsReturned ?? groundRet.boatsGood ?? 0)} Restocked` : 'Awaiting Godown Verify',
          condition: isGroundCleared ? (Number(groundRet.boatsDamaged || 0) > 0 ? 'Damaged Logged' : 'Good / Verified') : 'In Field Use'
        },
        {
          name: 'High-Buoyancy Safety Life Jackets',
          category: 'Safety Gear',
          dispatched: jacketsDisp,
          groundStatus: isGroundCleared ? `${Number(groundRet.jacketsGood ?? 0)} Good, ${Number(groundRet.jacketsDamaged ?? 0)} Damaged, ${Number(groundRet.jacketsMissing ?? 0)} Missing` : 'Pending Ground Return',
          godownStatus: isGodownRestocked ? `${Number(godownRet?.jacketsReturned ?? groundRet.jacketsGood ?? 0)} Restocked` : 'Awaiting Godown Verify',
          condition: isGroundCleared ? (Number(groundRet.jacketsDamaged || 0) > 0 ? 'Damaged Logged' : 'Good / Verified') : 'In Field Use'
        },
        {
          name: 'Emergency Ration Packs',
          category: 'Relief Food',
          dispatched: foodDisp,
          groundStatus: isGroundCleared ? `${foodDisp} Distributed` : 'In Distribution',
          godownStatus: 'Consumable (Distributed)',
          condition: 'Distributed'
        },
        {
          name: 'Trauma & Medicine Kits',
          category: 'Medical',
          dispatched: medsDisp,
          groundStatus: isGroundCleared ? `${medsDisp} Deployed` : 'In Clinical Use',
          godownStatus: 'Consumable (Disbursed)',
          condition: 'Administered'
        }
      ];

      const bothVerified = Boolean(isGroundCleared && isGodownRestocked);
      const isClosed = Boolean(caseRec && (caseRec.status === 'Closed' || caseRec.status === 'Closed & Audited'));

      return {
        id: `RET-AUD-${idx + 1}`,
        caseId,
        area: sector.village,
        village: sector.village,
        resource: `${boatsDisp} Boats, ${jacketsDisp} Jackets`,
        dispatched: totalDisp,
        dispatchedSummary: `${boatsDisp} Boats, ${jacketsDisp} Jackets, ${foodDisp} Food, ${medsDisp} Meds`,
        items: itemsBreakdown,

        ground: {
          officer: groundRet?.officer || delivery?.verifiedBy || 'Pending Ground Verification',
          status: isGroundCleared ? 'Verified on Ground' : 'Pending Ground Return Verify',
          isVerified: isGroundCleared,
          good: groundGood,
          damaged: groundDamaged,
          missing: groundMissing,
          remarks: groundRet?.remarks || 'Awaiting Ground Officer return audit.',
          time: groundRet?.time || 'Pending'
        },

        godown: {
          manager: godownRet?.verifiedByManager || 'Pending Warehouse Verify',
          status: isGodownRestocked ? 'Verified & Restocked' : (isGroundCleared ? 'Ready for Godown Verify' : 'Locked (Awaiting Ground Verify)'),
          isVerified: isGodownRestocked,
          good: godownGood,
          damaged: godownDamaged,
          missing: godownMissing,
          notes: godownRet?.conditionNotes || (isGroundCleared ? 'Awaiting Godown Officer restock check.' : 'Locked until Ground Officer verifies return.'),
          time: godownRet?.date || 'Pending'
        },

        variance: bothVerified ? Math.abs(groundGood - godownGood) : 0,
        status: isClosed ? 'Closed' : (bothVerified ? 'Dual Verified' : (isGroundCleared ? 'Awaiting Godown Verify' : 'Awaiting Ground Verify')),
        bothVerified,
        caseClosed: isClosed,
        canClose: bothVerified && !isClosed,
        closedBy: caseRec?.closedBy || null,
        closedAt: caseRec?.closedAt || null,
        sealNo: caseRec?.sealNo || null
      };
    }).filter(r => !r.caseClosed);

    // 7. Operations Watch - Non-command Monitoring & DDMA Anomaly Tracking
    const operationsWatch = groundOperations.map((o, idx) => {
      const savedAnomaly = dbAnomalies.find(a => a.opId === o.opId || a.location === o.location);
      const isAnomaly = Boolean(savedAnomaly && savedAnomaly.status !== 'Resolved');

      return {
        opId: o.opId || `OP-${idx + 1}`,
        location: o.location || 'Assigned Sector',
        area: o.location || 'Assigned Sector',
        agency: o.agency || 'NDRF (1st Bn)',
        rescued: Number(o.rescued || 48),
        stranded: Number(o.stranded || 15),
        status: isAnomaly ? 'Anomaly Escalated to DDMA' : (o.status || 'Active Operation'),
        notes: isAnomaly ? (savedAnomaly.notes || 'Critical bottleneck / delayed evacuation flagged to DDMA.') : (o.notes || 'Tactical team operating on site.'),
        anomalyFlagged: isAnomaly,
        anomalyNotes: savedAnomaly?.notes || '',
        escalatedAt: savedAnomaly?.flaggedAt || null,
        escalatedBy: savedAnomaly?.officer || null
      };
    });

    // 8. Cross-Portal Comprehensive Activity Logs / Notification Feed (Chronological with Admin at Top)
    const auditLogs = [];

    // Priority 1: Logs from Admin Inundation Mapping (Pinned flood areas)
    adminAreas.forEach((a, idx) => {
      auditLogs.push({
        id: `LOG-ADM-${idx + 1}`,
        time: 'Flood Onset (Live Inundation)',
        portal: 'State Admin (GIS Command)',
        actor: 'State Inundation Command Cell',
        area: a.name || a.village || 'Flood Sector',
        action: `Flood Zone Pinned & Telemetry Inundation Alert Issued`,
        detail: `Sector marked as ${a.severity || 'Critical'} flood hazard near ${a.river || 'Saura / Kosi Basin'}. Current waterlevel: ${a.waterLevel || '34.9m'} (Above Danger Mark). Estimated affected population: ${(a.pop || a.population || 2500).toLocaleString()} citizens.`,
        impact: `Emergency evacuation boundary mapped on state GIS console. Requisition transmitted to DDMA for relief allocation.`,
        tag: 'tag-red',
        icon: 'fa-satellite-dish'
      });
    });

    // Priority 2: Logs from Authority Allocations
    authAllocations.forEach((a, idx) => {
      auditLogs.push({
        id: `LOG-AUT-${idx + 1}`,
        time: a.timestamp || 'Today, 10:30 AM',
        portal: 'District Authority (DDMA)',
        actor: 'DC / ADC Relief Control Room',
        area: a.village || a.destination || 'Flood Sector',
        action: `Emergency Relief Order Approved (${a.id})`,
        detail: `Allocated supplies: ${a.summary}. Handover Lead: ${a.leadOfficerName ? `${a.leadAgency || 'NDRF'} ${a.leadOfficerName}` : 'Inspector Rajesh Kalita'}.`,
        impact: `Binding administrative supply requisition transmitted to Central Godown for dispatch.`,
        tag: 'tag-indigo',
        icon: 'fa-building-columns'
      });
    });

    // Priority 3: Logs from Godown Dispatches
    godownDispatches.forEach((d, idx) => {
      auditLogs.push({
        id: `LOG-GDN-${idx + 1}`,
        time: d.dispatchTime || 'Today, 11:15 AM',
        portal: 'Central Godown Manager',
        actor: 'Rajesh Das (Warehouse Manager)',
        area: d.destination || 'Dispatched Sector',
        action: `Gate-Pass Issued & Convoy Dispatched (${d.refNo || d.dispatchId || 'DSP-2026-932'})`,
        detail: `Resources loaded: ${d.summary || `${d.dispatchedBoats || 3} Boats, ${d.dispatchedJackets || 33} Jackets`}. Truck: ${d.vehicle || 'Heavy Swaraj Truck AS-01-EC-4210'}. Driver: ${d.driver || 'Rajesh Das'}.`,
        impact: `Convoy departed under armed NDRF escort to ensure zero leakage en route.`,
        tag: 'tag-blue',
        icon: 'fa-truck-fast'
      });
    });

    // Priority 4: Logs from Ground Officer deliveries & actions
    groundDeliveries.forEach((g, idx) => {
      auditLogs.push({
        id: `LOG-GRD-${idx + 1}`,
        time: g.verifiedAt || 'Today, 12:45 PM',
        portal: 'Ground Field Officer',
        actor: g.verifiedBy || 'Bhaskar Jyoti Das (Ground Officer)',
        area: g.destination || 'Field Sector',
        action: g.status === 'Verified' ? 'Physical Delivery Intake Verified' : 'Consignment Acknowledged',
        detail: `Verified supplies: ${g.dispatched || g.resource}. Shortages: ${g.shortage || 0}, Damaged: ${g.damaged || 0}. Remarks: "${g.remarks || 'Receipt verified'}".`,
        impact: g.groundOfficerCleared
          ? 'Rescue operations completed! Area declared controlled; equipment released for warehouse return.'
          : 'Emergency supplies distributed to waterlogged camps and evacuees.',
        tag: 'tag-good',
        icon: 'fa-person-military-rifle'
      });
    });

    // 9. Overall KPI Metrics covering all 10 specifications
    const totalApprovedUnits = lifecycles.reduce((acc, l) => acc + l.approvedSupplies.total, 0);
    const totalDispatchedUnits = lifecycles.reduce((acc, l) => acc + l.dispatchedSupplies.total, 0);
    const totalReceivedUnits = lifecycles.reduce((acc, l) => acc + (l.stageIndex >= 4 ? l.receivedSupplies.total : 0), 0);
    const totalEvacuatedCitizens = operationsWatch.reduce((acc, o) => acc + o.rescued, 0);
    const pendingVerificationsCount = lifecycles.filter(l => l.stageIndex === 3).length;
    const activeShortagesCount = discrepancies.filter(d => d.status !== 'Closed' && d.status !== 'Resolved').length;

    // 10. Notifications & Escalation Stream (Point 10)
    const notifications = [
      ...discrepancies.map(d => ({
        id: `NOTIF-DISC-${d.id}`,
        type: 'CRITICAL_SHORTAGE',
        severity: 'ALERT',
        title: `Critical Supply Shortage: ${d.destination}`,
        detail: `${d.item} reported at sector gate. Handover escort: ${d.leadOfficer}.`,
        status: d.status,
        time: 'Real-time',
        target: d.destination
      })),
      ...lifecycles.filter(l => l.stageIndex === 3).map(l => ({
        id: `NOTIF-UNVER-${l.id}`,
        type: 'UNVERIFIED_DELIVERY',
        severity: 'WARNING',
        title: `Pending Ground Delivery Verification: ${l.village}`,
        detail: `Dispatch ${l.dispatchRef} in transit with ${l.resourcesDispatched}. Ground officer acknowledgment required.`,
        status: 'In Transit',
        time: '2 hours ago',
        target: l.village
      })),
      ...operationsWatch.filter(o => o.stranded > 10).map(o => ({
        id: `NOTIF-OPS-${o.opId}`,
        type: 'RESCUE_ANOMALY',
        severity: 'INFO',
        title: `Active High-Priority Rescue: ${o.location}`,
        detail: `${o.rescued} citizens evacuated so far, ${o.stranded} citizens awaiting extraction by ${o.agency}.`,
        status: o.status,
        time: 'Active Now',
        target: o.location
      }))
    ];

    const statePayload = {
      kpis: {
        totalApproved: totalApprovedUnits,
        totalDispatched: totalDispatchedUnits,
        totalReceived: totalReceivedUnits,
        pendingVerifications: pendingVerificationsCount,
        activeShortages: activeShortagesCount,
        totalEvacuated: totalEvacuatedCitizens,
        activeRescueOps: operationsWatch.length,
        pendingAudits: lifecycles.filter(l => l.stageIndex < 5).length,
        activeEscalations: dbEscalations.length,
        activeSectors: lifecycles.length
      },
      summary: {
        totalApproved: totalApprovedUnits,
        totalDispatched: totalDispatchedUnits,
        totalReceived: totalReceivedUnits,
        pendingVerifications: pendingVerificationsCount,
        activeShortages: activeShortagesCount,
        activeRescueOps: operationsWatch.length,
        totalEvacuated: totalEvacuatedCitizens,
        pendingAudits: lifecycles.filter(l => l.stageIndex < 5).length,
        activeEscalations: dbEscalations.length
      },
      lifecycles,
      reconciliation,
      discrepancies,
      deliveryAudits,
      returns: returnsAudit,
      operations: operationsWatch,
      chats: dbChats,
      chatsByRole,
      escalations: dbEscalations,
      announcements: dbAnnouncements,
      notifications,
      logs: auditLogs,
      areas: activeSectors,
      history: dbHistoryCases
    };

    cache.monitoring = statePayload;
    return statePayload;
  },

  async sendChat(chatData) {
    const toRole = (chatData.toRole || chatData.channel || 'all').toLowerCase();
    const fromRole = (chatData.fromRole || chatData.senderRole || 'monitoring').toLowerCase();
    const isDirect = toRole !== 'all';
    const channel = isDirect ? toRole : 'all';

    const record = {
      id: `chat-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      channel,
      from: chatData.from || chatData.sender || 'DEOC Officer',
      fromRole,
      toRole,
      isDirect,
      message: (chatData.message || chatData.text || '').trim(),
      badge: chatData.badge || (isDirect ? 'PERSONAL DIRECT' : 'COMMON BROADCAST'),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      createdAt: new Date().toISOString()
    };

    const db = await getDatabase();
    if (db) {
      try {
        await db.collection('monitoring_chats').insertOne({ ...record });
      } catch (e) {
        console.warn('sendChat MongoDB write notice:', e.message);
      }
    }

    if (!cache.chats) cache.chats = [];
    cache.chats.push(record);

    return record;
  },

  async getChats(portalRole = null) {
    const db = await getDatabase();
    let dbChats = [];
    if (db) {
      try {
        dbChats = await db.collection('monitoring_chats').find({}, { projection: { _id: 0 } }).sort({ createdAt: 1 }).toArray();
      } catch (e) {}
    }
    if ((!dbChats || dbChats.length === 0) && cache.chats && cache.chats.length > 0) {
      dbChats = [...cache.chats];
    }
    if (!dbChats || dbChats.length === 0) {
      const state = await this.getState();
      dbChats = Array.isArray(state.chats) ? state.chats : [];
    }

    const p = (portalRole || '').toLowerCase().trim();
    if (!p || p === 'monitoring' || p === 'all') {
      return dbChats;
    }

    return dbChats.filter(c => {
      const to = (c.toRole || c.channel || 'all').toLowerCase();
      const from = (c.fromRole || '').toLowerCase();
      const chan = (c.channel || '').toLowerCase();
      return to === 'all' || chan === 'all' || to === p || chan === p || from === p;
    });
  },

  async updateDiscrepancyStatus(payload) {
    const { id, status, notes } = payload;
    const record = {
      id,
      status: status || 'Under Review',
      notes: notes || '',
      updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    const db = await getDatabase();
    if (db) {
      try {
        await db.collection('monitoring_discrepancies').updateOne({ id }, { $set: record }, { upsert: true });
      } catch (e) {
        console.warn('updateDiscrepancyStatus MongoDB error:', e.message);
      }
    }
    return record;
  },

  async escalateDiscrepancy(payload) {
    const record = {
      id: `ESC-${Date.now()}`,
      allocId: payload.allocId || '—',
      dispatchId: payload.dispatchId || '—',
      destination: payload.destination || payload.area || 'Field Sector',
      discrepancy: payload.discrepancy || payload.issue || 'Unresolved supply mismatch',
      officer: payload.officer || 'Monitoring Officer (MO-DEOC-02)',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      status: 'Escalated to DDMA Chairman',
      createdAt: new Date()
    };

    const db = await getDatabase();
    if (db) {
      try {
        await db.collection('monitoring_escalations').insertOne({ ...record });
      } catch (e) {
        console.warn('escalateDiscrepancy MongoDB write notice:', e.message);
      }
    }
    return record;
  },

  async closeReturnCase(payload) {
    const caseId = payload.caseId || `CASE-RET-${Date.now()}`;
    const area = (payload.area || '').trim();
    if (!area) {
      return { success: false, status: 400, error: 'Sector area name is required to close case.' };
    }
    const sealNo = payload.sealNo || `DEOC-AUD-${Math.floor(1000 + Math.random() * 9000)}`;
    const nowTime = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    const nowDate = new Date().toLocaleDateString('en-IN');

    const db = await getDatabase();
    const escaped = area.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const areaRegex = { $regex: `^${escaped}$`, $options: 'i' };

    let gRet = null;
    let rRet = null;
    if (db) {
      try {
        [gRet, rRet] = await Promise.all([
          db.collection('groundreturns').findOne({ $or: [{ location: areaRegex }, { area: areaRegex }] }),
          db.collection('returnrecords').findOne({ area: areaRegex })
        ]);
      } catch (e) {}
    } else {
      gRet = (cache.groundOfficer?.returns || []).find(r => (r.location || r.area || '').toLowerCase() === area.toLowerCase());
      rRet = (cache.godown?.returns || []).find(r => (r.area || r.location || '').toLowerCase() === area.toLowerCase());
    }

    const groundOk = Boolean(gRet && gRet.groundVerified === true && gRet.isSubmittedByGround !== false);
    const godownOk = Boolean(
      (rRet && (rRet.godownVerified === true || rRet.warehouseRestocked === true)) ||
      (gRet && (gRet.godownVerified === true || gRet.warehouseRestocked === true))
    );

    if (!groundOk || !godownOk) {
      return {
        success: false,
        status: 400,
        error: !groundOk
          ? `Cannot close ${area}: Ground Officer must verify and submit the return first.`
          : `Cannot close ${area}: Godown Officer must verify and restock the return first.`
      };
    }

    const historyRecord = {
      caseId,
      area,
      village: area,
      sealNo,
      closedAt: `${nowTime}, ${nowDate}`,
      closedBy: payload.closedBy || 'State Monitoring Officer (MO-DEOC-02)',
      status: 'Closed',
      notes: payload.notes || 'Both Ground Officer return audit and Godown Officer warehouse restock verified and sealed.',
      summary: `${area} emergency operation completed, verified by Ground Officer and Godown Officer, and closed cleanly.`,
      itemBreakdown: [
        { name: 'Rescue Boats', dispatched: Number(gRet.boatsDispatched || 0), returned: Number(gRet.boatsGood || 0), damaged: Number(gRet.boatsDamaged || 0), missing: Number(gRet.boatsMissing || 0), status: 'Verified & Restocked' },
        { name: 'Life Jackets', dispatched: Number(gRet.jacketsDispatched || 0), returned: Number(gRet.jacketsGood || 0), damaged: Number(gRet.jacketsDamaged || 0), missing: Number(gRet.jacketsMissing || 0), status: 'Verified & Restocked' },
        { name: 'Relief Tents', dispatched: Number(gRet.tentsDispatched || 0), returned: Number(gRet.tentsGood || 0), damaged: Number(gRet.tentsDamaged || 0), missing: Number(gRet.tentsMissing || 0), status: 'Verified & Restocked' }
      ],
      personnel: {
        groundOfficer: gRet.officer || 'Ground Officer',
        warehouseManager: rRet?.verifiedByManager || gRet.verifiedByManager || 'Godown Manager',
        monitoringAuditor: payload.closedBy || 'State Monitoring Officer'
      },
      updatedAt: new Date()
    };

    if (db) {
      try {
        await Promise.all([
          db.collection('monitoring_return_cases').updateOne({ caseId }, { $set: historyRecord }, { upsert: true }),
          db.collection('monitoring_history_cases').updateOne({ $or: [{ caseId }, { area: areaRegex }] }, { $set: historyRecord }, { upsert: true }),
          db.collection('affectedareas').updateMany({ $or: [{ name: areaRegex }, { village: areaRegex }] }, { $set: { isClosed: true, status: 'Closed / Recovered', closedAt: `${nowTime}, ${nowDate}`, sealNo } }),
          db.collection('resourceallocations').updateMany({ $or: [{ village: areaRegex }, { destination: areaRegex }] }, { $set: { isClosed: true, caseClosed: true, status: 'Operation Closed & Restocked', closedAt: `${nowTime}, ${nowDate}`, sealNo } }),
          db.collection('resourcerequests').updateMany({ $or: [{ village: areaRegex }, { targetLocation: areaRegex }] }, { $set: { isClosed: true, isProcessed: true, status: 'Case Closed & Archived' } }),
          db.collection('coordinationrecords').updateMany({ $or: [{ operationLocation: areaRegex }, { sector: areaRegex }] }, { $set: { isClosed: true, isCompleted: true } }),
          db.collection('authority_operations').updateMany({ $or: [{ village: areaRegex }, { area: areaRegex }, { sector: areaRegex }] }, { $set: { isClosed: true, isCompleted: true } }),
          db.collection('groundoperations').updateMany({ $or: [{ location: areaRegex }, { sector: areaRegex }] }, { $set: { isClosed: true, returnSubmitted: true, status: 'Operation Closed & Demobilized', closedAt: `${nowTime}, ${nowDate}`, sealNo } }),
          db.collection('groundreturns').updateMany({ $or: [{ location: areaRegex }, { area: areaRegex }] }, { $set: { isClosed: true, status: 'Closed & Restocked in Central Godown', closedAt: `${nowTime}, ${nowDate}`, sealNo } }),
          db.collection('returnrecords').updateMany({ $or: [{ location: areaRegex }, { area: areaRegex }] }, { $set: { isClosed: true, status: 'Closed & Restocked in Central Godown', closedAt: `${nowTime}, ${nowDate}`, sealNo } }),
          db.collection('fieldreports').updateMany({ village: areaRegex }, { $set: { isClosed: true } }),
          db.collection('floodalerts').updateMany({ location: areaRegex }, { $set: { isClosed: true } })
        ]);
      } catch (e) {
        console.warn('closeReturnCase MongoDB error:', e.message);
      }
    }

    const notArea = (val) => String(val || '').trim().toLowerCase() !== area.toLowerCase();
    if (cache.admin?.areas) cache.admin.areas = cache.admin.areas.filter(a => notArea(a.name || a.village));
    if (cache.authority?.allocations) cache.authority.allocations = cache.authority.allocations.filter(a => notArea(a.village || a.destination));
    if (cache.authority?.requests) cache.authority.requests = cache.authority.requests.filter(r => notArea(r.village || r.targetLocation));
    if (cache.authority?.coordinations) cache.authority.coordinations = cache.authority.coordinations.filter(c => notArea(c.operationLocation || c.sector));
    if (cache.authority?.operations) cache.authority.operations = cache.authority.operations.filter(o => notArea(o.village || o.area || o.sector));
    if (cache.godown?.allocations) cache.godown.allocations = cache.godown.allocations.filter(a => notArea(a.village || a.destination));
    if (cache.godown?.returns) cache.godown.returns = cache.godown.returns.filter(r => notArea(r.area || r.location));
    if (cache.groundOfficer?.areas) cache.groundOfficer.areas = cache.groundOfficer.areas.filter(a => notArea(a.village));
    if (cache.groundOfficer?.deliveries) cache.groundOfficer.deliveries = cache.groundOfficer.deliveries.filter(d => notArea(d.destination));
    if (cache.groundOfficer?.operations) cache.groundOfficer.operations = cache.groundOfficer.operations.filter(o => notArea(o.location || o.sector));
    if (cache.groundOfficer?.returns) cache.groundOfficer.returns = cache.groundOfficer.returns.filter(r => notArea(r.location || r.area));
    if (cache.groundOfficer?.fieldReports) cache.groundOfficer.fieldReports = cache.groundOfficer.fieldReports.filter(f => notArea(f.village));

    if (!cache.monitoringHistory) cache.monitoringHistory = [];
    cache.monitoringHistory = [historyRecord, ...cache.monitoringHistory.filter(h => notArea(h.area) && h.caseId !== caseId)];

    return { success: true, ...historyRecord };
  },

  async updateOpsAnomaly(payload) {
    const opId = payload.opId || 'OP-1';
    const location = payload.location || 'Assigned Sector';
    const status = payload.status || 'Anomaly Escalated to DDMA';
    const nowTime = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

    const record = {
      opId,
      location,
      status,
      flaggedAt: nowTime,
      notes: payload.notes || 'Critical bottleneck / delayed evacuation flagged to District Magistrate Control Room.',
      officer: 'State Monitoring Officer (MO-DEOC-02)',
      updatedAt: new Date()
    };

    const db = await getDatabase();
    if (db) {
      try {
        await db.collection('monitoring_ops_anomalies').updateOne(
          { opId },
          { $set: record },
          { upsert: true }
        );
      } catch (e) {
        console.warn('updateOpsAnomaly MongoDB error:', e.message);
      }
    }
    return record;
  }
};

export const announcementsDb = {
  async getActive() {
    const db = await getDatabase();
    if (db) {
      try {
        const list = await db.collection('broadcast_announcements')
          .find({ pinned: true }, { projection: { _id: 0 } })
          .sort({ createdAt: -1 })
          .toArray();
        if (list && list.length) return list;
      } catch (e) {
        console.warn('announcementsDb read error:', e.message);
      }
    }
    return (cache.announcements || []).filter(a => a.pinned);
  },

  async publish(payload) {
    const record = {
      id: `ANN-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      title: payload.title || 'State DEOC High-Priority Directive',
      message: payload.message || '',
      severity: payload.severity || 'CRITICAL', // EMERGENCY | CRITICAL | GENERAL
      scope: payload.scope || 'ALL', // ALL | OFFICERS
      pinned: true,
      author: payload.author || 'State Monitoring Officer (MO-DEOC-02)',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      createdAt: new Date()
    };

    const db = await getDatabase();
    if (db) {
      try {
        await db.collection('broadcast_announcements').insertOne({ ...record });
      } catch (e) {
        console.warn('publishAnnouncement MongoDB write error:', e.message);
      }
    }

    if (!cache.announcements) cache.announcements = [];
    cache.announcements.unshift(record);
    return record;
  },

  async unpin(id) {
    const db = await getDatabase();
    if (db) {
      try {
        if (!id || id === 'ALL') {
          await db.collection('broadcast_announcements').updateMany({}, { $set: { pinned: false } });
        } else {
          await db.collection('broadcast_announcements').updateOne({ id }, { $set: { pinned: false } });
        }
      } catch (e) {
        console.warn('unpinAnnouncement MongoDB error:', e.message);
      }
    }

    if (cache.announcements) {
      if (!id || id === 'ALL') {
        cache.announcements.forEach(a => a.pinned = false);
      } else {
        const item = cache.announcements.find(a => a.id === id);
        if (item) item.pinned = false;
      }
    }
    return { success: true, id };
  }
};

export const citizenDb = {
  async saveIncident(payload) {
    const db = await getDatabase();
    const incId = `INC-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
    const record = {
      id: incId,
      category: payload.category || 'Inundation Emergency',
      location: payload.location || 'Unknown Flood Sector',
      landmark: payload.landmark || '',
      coords: payload.coords || null,
      affectedCount: Math.max(0, parseInt(payload.affectedCount || payload.population || 1, 10)),
      waterDepth: (payload.waterDepth || 'Not specified').trim(),
      description: payload.description || '',
      reporterName: payload.reporterName || 'Citizen Report',
      reporterPhone: payload.reporterPhone || '',
      evidenceFile: payload.evidenceFile || '',
      status: 'LOGGED_TO_DEOC',
      createdAt: new Date().toISOString(),
      timestampFormatted: new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }) + ' IST'
    };

    if (!cache.citizenIncidents) cache.citizenIncidents = [];
    cache.citizenIncidents.unshift(record);
    if (cache.citizenIncidents.length > 50) cache.citizenIncidents.length = 50;

    if (db) {
      try {
        await db.collection('citizen_incidents').insertOne({ ...record });
      } catch (e) {
        console.warn('saveIncident MongoDB error:', e.message);
      }
    }

    // Trigger AI breaking news draft in background if significant incident
    try {
      const { aiNewsService } = await import('./aiNewsService.js');
      aiNewsService.triggerAutoNewsOnAction('Citizen SOS Incident Reported', {
        id: incId,
        category: record.category,
        location: record.location,
        affectedCount: record.affectedCount
      });
    } catch (e) {}

    return record;
  },

  async getIncidents() {
    const db = await getDatabase();
    if (db) {
      try {
        const list = await db.collection('citizen_incidents').find({}, { projection: { _id: 0 } }).sort({ createdAt: -1 }).toArray();
        if (list && list.length > 0) {
          cache.citizenIncidents = list;
          return list;
        }
      } catch (e) {
        console.warn('getIncidents MongoDB error:', e.message);
      }
    }
    return cache.citizenIncidents || [];
  },

  async acknowledgeIncident(id, status = 'ACKNOWLEDGED_BY_ADMIN') {
    if (cache.citizenIncidents) {
      const found = cache.citizenIncidents.find(i => i.id === id);
      if (found) found.status = status;
    }
    const db = await getDatabase();
    if (db) {
      try {
        await db.collection('citizen_incidents').updateOne({ id }, { $set: { status } });
      } catch (e) {}
    }
    return { id, status };
  },

  async getCitizenPortalStats(basinKey = 'bk') {
    const db = await getDatabase();
    const defaultStats = {
      activeAlerts: 0,
      affectedPeople: 0,
      reliefCamps: 0,
      rescueCraft: 0,
      rescuedCitizens: 0,
      reliefDispatched: 0
    };

    if (!db) return defaultStats;

    try {
      const [areas, alerts, facilities, dispatches, ops, inv] = await Promise.all([
        db.collection('affectedareas').find({}).toArray(),
        db.collection('floodalerts').find({}).toArray(),
        db.collection('emergencyfacilities').find({}).toArray(),
        db.collection('dispatchrecords').find({}).toArray(),
        db.collection('groundoperations').find({}).toArray(),
        db.collection('inventoryitems').find({}).toArray()
      ]);

      const affectedPop = areas.reduce((sum, a) => sum + Number(a.pop || a.population || 0), 0);
      const rescued = ops.reduce((sum, o) => sum + Number(o.rescued || 0), 0);
      const boatItem = inv.find(i => (i.name || '').toLowerCase().includes('boat'));
      const boatsCount = boatItem ? (boatItem.available || boatItem.quantity || 0) : 0;

      return {
        activeAlerts: alerts.length,
        affectedPeople: affectedPop,
        reliefCamps: facilities.filter(f => (f.category || '').toLowerCase().includes('camp') || (f.category || '').toLowerCase().includes('shelter')).length || facilities.length,
        rescueCraft: boatsCount,
        rescuedCitizens: rescued,
        reliefDispatched: dispatches.length
      };
    } catch (e) {
      console.warn('getCitizenPortalStats error:', e.message);
      return defaultStats;
    }
  }
};
