// NEERAKSHAK District Admin Portal – Real-Time & GIS Map Controller
import { initInterPortalChat } from '../../components/interportalChat.js';
import {
  fetchFullAdminState,
  getCurrentState,
  buildRiverSparkPath,
  saveArea as saveAreaApi,
  deleteArea as deleteAreaApi,
  addAlert as addAlertApi,
  deleteAlert as deleteAlertApi,
  updateRiver as updateRiverApi,
  addFacility as addFacilityApi,
  deleteFacility as deleteFacilityApi,
  updateWeather as updateWeatherApi,
  startRealtimeSync,
  stopRealtimeSync,
  onSync,
  fetchLiveRiverTelemetry,
  startLiveRiverPolling,
  stopLiveRiverPolling
} from './adminApi.js';

import {
  initAdminFloodMap,
  updateMapLayers,
  mapZoomIn,
  mapZoomOut,
  mapRecenter,
  zoomToCoords,
  setSeverityFilter,
  triggerPinZoneMode,
  triggerPinFacilityMode,
  searchMapLocation,
  startMapPickMode,
  cancelMapPick,
  openAreaModalWithCoords,
  flyToDistrictSector
} from './adminMap.js';

import {
  USER_BASIN_REGISTRY,
  resolveUserBasin,
  INDIA_DISTRICT_SECTORS,
  getRiversForDistrict,
  detectNearestRiver
} from './indiaGisData.js';

export default function initAdminPage() {
  const __ready = [];
  const __onReady = (fn) => __ready.push(fn);
  let unsubSync = null;
  let incidentsTimer = null;
  let chatCleanup = null;

  /* =====================================================================
     DYNAMIC TELEMETRY STATE & NEXT.JS BACKEND REAL-TIME SYNC
     ===================================================================== */
  let state = getCurrentState();
  window.adminState = state;
  let isDrillMode = true;

  function toggleDataMode() {
    isDrillMode = !isDrillMode;
    const btn = document.getElementById('dataModeBtn');
    const stText = document.getElementById('telemetryStatusText');
    if (isDrillMode) {
      state = getCurrentState();
      if (btn) btn.innerHTML = '<i class="fas fa-database"></i> Live Telemetry';
      if (stText) stText.textContent = 'Live Monitoring';
      showToast('Synchronized with live district telemetry.');
    } else {
      state = {
        areas: [],
        rivers: [],
        alerts: [],
        facilities: [],
        weather: { rainfall: '—', advisory: 'Awaiting IMD Feed', humidity: '—', forecast: 'No live feed' }
      };
      if (btn) btn.innerHTML = '<i class="fas fa-plug"></i> Standby';
      if (stText) stText.textContent = 'Standby Mode';
      showToast('Switched to clean Standby state.');
    }
    window.adminState = state;
    renderAllCards();
  }

  const TAB_MAP = {
    'overview': 'tab-map-hub',
    'map': 'tab-map-hub',
    'map-hub': 'tab-map-hub',
    'zones-hub': 'tab-areas-grid',
    'areas-grid': 'tab-areas-grid',
    'flood-zones': 'tab-areas-grid',
    'gauges-hub': 'tab-rivers-weather',
    'rivers-weather': 'tab-rivers-weather',
    'rivers-rain': 'tab-rivers-weather',
    'alerts-hub': 'tab-alerts-grid',
    'alerts-grid': 'tab-alerts-grid',
    'facilities-hub': 'tab-facilities-grid',
    'facilities-grid': 'tab-facilities-grid'
  };

  function switchTab(tabId, btnEl) {
    document.querySelectorAll('.rail-btn').forEach(b => b.classList.remove('active'));
    if (btnEl) {
      btnEl.classList.add('active');
    } else {
      const activeRail = document.querySelectorAll('.rail-btn')[0];
      if (tabId === 'map-hub' || tabId === 'overview') {
        if (activeRail) activeRail.classList.add('active');
      }
    }
    document.querySelectorAll('.tab-view-pane').forEach(v => v.classList.remove('active'));
    const resolvedId = TAB_MAP[tabId] || (tabId.startsWith('tab-') ? tabId : `tab-${tabId}`);
    const targetPane = document.getElementById(resolvedId) || document.getElementById('tab-map-hub');
    if (targetPane) targetPane.classList.add('active');

    if (resolvedId === 'tab-interportal-comms') {
      loadAdminCitizenIncidents();
    }
    if (resolvedId === 'tab-ai-news') {
      renderAiNewsCards();
    }

    // Trigger map resize if switching to map tab
    if (tabId === 'map-hub' || resolvedId === 'tab-map-hub' || tabId === 'overview') {
      setTimeout(() => {
        const mapContainer = document.getElementById('leafletMap');
        if (mapContainer) {
          if (window.adminLeafletMapInstance) window.adminLeafletMapInstance.invalidateSize();
          if (window.leafletMapInstance) window.leafletMapInstance.invalidateSize();
        }
      }, 150);
    }
  }

  function getSevClass(sev) {
    if (sev === 'Critical') return 'sev-critical';
    if (sev === 'High') return 'sev-high';
    if (sev === 'Moderate') return 'sev-moderate';
    return 'sev-normal';
  }

  let lastMapSignature = '';
  let lastNewsSignature = '';

  function renderAllCards() {
    const totalPop = (state.areas || []).reduce((s, a) => s + (Number(a.pop) || 0), 0);
    const highCritCount = (state.areas || []).filter(a => a.severity === 'Critical' || a.severity === 'High').length;

    // 1. 4-KPI Cards Grid
    const kpis = [
      { val: (state.areas || []).length, lbl: 'Marked Flood Zones', icon: 'fa-map-pin', bg: '#e0f2fe', color: '#0284c7' },
      { val: highCritCount, lbl: 'Critical & High Risk', icon: 'fa-triangle-exclamation', bg: '#fee2e2', color: '#dc2626' },
      { val: (state.alerts || []).length, lbl: 'Active Warnings', icon: 'fa-bullhorn', bg: '#fef3c7', color: '#d97706' },
      { val: totalPop.toLocaleString(), lbl: 'Est. Zone Population', icon: 'fa-users', bg: '#dcfce7', color: '#15803d' }
    ];

    const kpiGrid = document.getElementById('adminKpiGrid');
    if (kpiGrid) {
      kpiGrid.innerHTML = kpis.map(k => `
        <div class="kpi-card-box">
          <div class="kpi-icon-sq" style="background:${k.bg}; color:${k.color};"><i class="fas ${k.icon}"></i></div>
          <div>
            <div style="font-family:'Plus Jakarta Sans',sans-serif; font-size:17px; font-weight:800; color:var(--navy-deep); line-height:1.1;">${k.val}</div>
            <div style="font-size:10.5px; font-weight:600; color:var(--text-muted); margin-top:2px;">${k.lbl}</div>
          </div>
        </div>
      `).join('');
    }

    // 2. Map Zones Maintenance Cards Grid
    const renderZoneCards = (list) => {
      if (!list || list.length === 0) {
        return `<div style="grid-column:1/-1; text-align:center; padding:18px; border:1.5px dashed #9cc3e6; border-radius:12px; color:var(--text-muted);">No flood-affected village markers recorded. Click <strong>Add Map Marker</strong> to add GIS data.</div>`;
      }
      return list.map(a => {
        const isUnderAuth = Boolean(a.underAuthorityAction);
        return `
          <div class="eco-data-card" style="${isUnderAuth ? 'border-top:3.5px solid #0284c7;' : ''}">
            <div class="eco-card-top">
              <div>
                <h4 style="margin:0 0 2px;"><i class="fas fa-location-dot" style="color:#0284c7; margin-right:4px;"></i>${a.name}</h4>
                <span style="font-size:11px; color:var(--text-muted); font-weight:600;">${a.block}</span>
              </div>
              <div style="display:flex; gap:4px; align-items:center;">
                ${isUnderAuth ? `<span class="sev-pill" style="background:#eff6ff; color:#0284c7; border:1px solid #bfdbfe; font-size:9.5px; padding:2px 6px;" title="Active relief request/allocation with District Authority"><i class="fas fa-shield"></i> Authority Active</span>` : ''}
                <span class="sev-pill ${getSevClass(a.severity)}">${a.severity}</span>
              </div>
            </div>
            <div class="eco-meta-grid">
              <span>Pop: <strong>${Number(a.pop).toLocaleString()}</strong></span>
              <span>GIS: <strong>${(Number(a.lat) || 0).toFixed(2)}, ${(Number(a.lng) || 0).toFixed(2)}</strong></span>
            </div>
            <p style="margin:0; font-size:11.5px; color:var(--text-body); line-height:1.4;">${a.notes || ''}</p>
            <div class="eco-card-footer" style="flex-wrap:wrap; gap:6px; align-items:center;">
              <button class="card-action-btn" style="background:#eff6ff; color:#0284c7; border-color:#93c5fd; font-weight:700;" onclick="window.focusAdminMapOnCoords && window.focusAdminMapOnCoords(${Number(a.lat)}, ${Number(a.lng)}, '${(a.name || '').replace(/'/g, "\\'")}', '${a.id || ''}')"><i class="fas fa-crosshairs"></i> Focus on Map</button>
              <button class="card-action-btn" onclick="window.editAreaRecord(${a.idx})"><i class="fas fa-edit"></i> Edit</button>
              ${!isUnderAuth ? `
                <button class="card-action-btn del" onclick="window.deleteAreaRecord(${a.idx})" title="Delete Area Record"><i class="fas fa-trash"></i></button>
              ` : `
                <span style="font-size:10px; font-weight:700; color:#0369a1; background:#e0f2fe; padding:4px 8px; border-radius:6px; border:1px solid #bae6fd; display:inline-flex; align-items:center; gap:4px;" title="Locked: Active request/allocation forwarded to District Authority. Cannot be deleted.">
                  <i class="fas fa-lock"></i> Deletion Locked
                </span>
              `}
            </div>
          </div>
        `;
      }).join('');
    };

    const indexedAreas = (state.areas || []).map((item, idx) => ({ ...item, idx }));
    const mapZonesGrid = document.getElementById('mapZonesCardGrid');
    if (mapZonesGrid) mapZonesGrid.innerHTML = renderZoneCards(indexedAreas);

    const sevFilter = document.getElementById('sevFilter')?.value || 'ALL';
    const filteredAreas = indexedAreas.filter(a => sevFilter === 'ALL' || a.severity === sevFilter);
    const fullAreasGrid = document.getElementById('fullAreasCardGrid');
    if (fullAreasGrid) fullAreasGrid.innerHTML = renderZoneCards(filteredAreas);

    // 3. Right Panel River Activity Cards + Full Rivers Grid
    const rightRiverBox = document.getElementById('rightRiverCards');
    const fullRiverBox = document.getElementById('fullRiversCardGrid');
    if (!state.rivers || state.rivers.length === 0) {
      if (rightRiverBox) rightRiverBox.innerHTML = `<div style="text-align:center; padding:12px; color:var(--text-muted); font-size:11.5px;">Awaiting river gauge telemetry.</div>`;
      if (fullRiverBox) fullRiverBox.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:18px; color:var(--text-muted);">No river gauge readings connected.</div>`;
    } else {
      if (rightRiverBox) {
        rightRiverBox.innerHTML = state.rivers.map(r => {
          const isDanger = r.current >= r.danger;
          const sev = isDanger ? 'Critical Breach' : (r.current >= r.danger - 0.8 ? 'Warning Watch' : 'Normal Flow');
          const badgeCls = isDanger ? 'sev-critical' : (sev === 'Warning Watch' ? 'sev-moderate' : 'sev-normal');
          const arrow = r.trend === 'Rising' ? '↑' : (r.trend === 'Falling' ? '↓' : '→');
          const dischargeTag = r.dischargeFormatted ? `<span style="font-size:9px; background:#e0f2fe; color:#0369a1; padding:1px 5px; border-radius:4px; font-weight:700; margin-left:4px; border:1px solid #bae6fd;" title="Real-time River Discharge (GloFAS)"><i class="fas fa-water"></i> ${r.dischargeFormatted}</span>` : '';
          const stationTag = r.stationCode ? `<span style="font-size:9.5px; color:#64748b; display:block; margin-top:1px;">${r.stationCode} • ${r.lastUpdated || 'Live'}</span>` : '';

          return `
            <div class="river-stat-tile" title="${r.station || r.name} | CWC Danger Level: ${Number(r.danger).toFixed(2)}m">
              <div style="display:flex; align-items:center; gap:8px;">
                <span style="width:4px; height:28px; border-radius:3px; background:${r.barColor || '#0284c7'};"></span>
                <div>
                  <div style="display:flex; align-items:center;">
                    <strong style="font-size:11.5px; color:var(--navy-deep);">${(r.name || '').split(' (')[0]}</strong>
                    ${dischargeTag}
                  </div>
                  <div style="font-size:10px; color:var(--text-muted); margin-top:1px;">
                    <strong style="color:${isDanger ? '#dc2626' : 'var(--navy-deep)'}; font-size:11px;">${arrow} ${Number(r.current).toFixed(2)} m</strong> / Danger: ${Number(r.danger).toFixed(2)} m
                  </div>
                  ${stationTag}
                </div>
              </div>
              <div style="display:flex; flex-direction:column; align-items:flex-end; gap:3px;">
                <span class="sev-pill ${badgeCls}" style="font-size:9px; padding:2px 5px;">${sev}</span>
                <svg width="48" height="16" viewBox="0 0 54 20" fill="none">
                  <path d="${r.spark || 'M2 10 L52 10'}" stroke="${r.barColor || '#0284c7'}" stroke-width="2.2" stroke-linecap="round" />
                </svg>
              </div>
            </div>
          `;
        }).join('');
      }

      if (fullRiverBox) {
        fullRiverBox.innerHTML = state.rivers.map(r => {
          const isDanger = r.current >= r.danger;
          const sev = isDanger ? 'Critical' : (r.current >= r.danger - 0.8 ? 'Moderate' : 'Normal');
          return `
            <div class="eco-data-card">
              <div class="eco-card-top">
                <div>
                  <h4>${r.name}</h4>
                  <span style="font-size:10.5px; color:var(--text-muted); font-weight:600;">${r.station || r.basin} • ${r.stationCode || 'CWC Hydrology Site'}</span>
                </div>
                <span class="sev-pill ${getSevClass(sev)}">${r.trend}</span>
              </div>
              <div class="eco-meta-grid">
                <span>Current Level: <strong>${Number(r.current).toFixed(2)} m</strong></span>
                <span>Danger Mark: <strong>${Number(r.danger).toFixed(2)} m</strong></span>
                <span>River Discharge: <strong>${r.dischargeFormatted || 'Live Flow'}</strong></span>
                <span>Telemetry Feed: <strong>${r.source || 'Open-Meteo GloFAS & CWC'}</strong></span>
              </div>
            </div>
          `;
        }).join('');
      }
    }

    // 4. Weather Cards Grid
    const w = state.weather || { rainfall: '—', advisory: 'Standby', humidity: '—', forecast: '—' };
    const weatherGrid = document.getElementById('weatherCardGrid');
    if (weatherGrid) {
      weatherGrid.innerHTML = `
        <div class="kpi-card-box"><div class="kpi-icon-sq" style="background:#e0f2fe; color:#0284c7;"><i class="fas fa-cloud-rain"></i></div><div><strong style="font-size:13.5px;">${w.rainfall || '—'}</strong><div style="font-size:10.5px; color:var(--text-muted);">24-Hr Rainfall${w.targetArea ? ` • ${w.targetArea}` : ''}</div></div></div>
        <div class="kpi-card-box"><div class="kpi-icon-sq" style="background:#ffedd5; color:#c2410c;"><i class="fas fa-triangle-exclamation"></i></div><div><strong style="font-size:13px;">${w.advisory || '—'}</strong><div style="font-size:10.5px; color:var(--text-muted);">${w.condition || 'Weather Status'}</div></div></div>
        <div class="kpi-card-box"><div class="kpi-icon-sq" style="background:#dcfce7; color:#15803d;"><i class="fas fa-wind"></i></div><div><strong style="font-size:13px;">${w.humidity || '—'}</strong><div style="font-size:10.5px; color:var(--text-muted);">${w.temp || 'Wind & Humidity'}</div></div></div>
        <div class="kpi-card-box"><div class="kpi-icon-sq" style="background:#e0e7ff; color:#4338ca;"><i class="fas fa-clock"></i></div><div><strong style="font-size:12.5px;">${w.forecast || '—'}</strong><div style="font-size:10.5px; color:var(--text-muted);">${w.notes ? w.notes.slice(0, 48) : 'Catchment Outlook'}</div></div></div>
      `;
    }

    // 5. Right Panel Alerts + Full Alerts Grid
    const rightAlertCountEl = document.getElementById('rightAlertCount');
    if (rightAlertCountEl) rightAlertCountEl.textContent = (state.alerts || []).length;
    const rightAlertBox = document.getElementById('rightAlertsCards');
    const fullAlertBox = document.getElementById('fullAlertsCardGrid');
    if (!state.alerts || state.alerts.length === 0) {
      if (rightAlertBox) rightAlertBox.innerHTML = `<div style="text-align:center; padding:12px; color:var(--text-muted); font-size:11.5px;">No active warnings published.</div>`;
      if (fullAlertBox) fullAlertBox.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:18px; color:var(--text-muted);">No active flood alerts published.</div>`;
    } else {
      if (rightAlertBox) {
        rightAlertBox.innerHTML = state.alerts.map(a => {
          const isCrit = a.severity === 'Critical' || a.severity === 'High';
          return `
            <div class="alert-stat-tile ${isCrit ? 'crit' : 'warn'}">
              <i class="fas fa-triangle-exclamation" style="color:${isCrit ? '#dc2626' : '#d97706'}; font-size:15px;"></i>
              <div>
                <strong style="display:block; font-size:11.5px; color:var(--navy-deep);">${a.title}</strong>
                <span style="display:block; font-size:10px; color:var(--text-muted);">${a.location}</span>
              </div>
              <span class="sev-pill ${getSevClass(a.severity)}">${a.severity}</span>
            </div>
          `;
        }).join('');
      }

      if (fullAlertBox) {
        fullAlertBox.innerHTML = state.alerts.map((a, idx) => `
          <div class="eco-data-card">
            <div class="eco-card-top">
              <div>
                <h4>${a.title}</h4>
                <span style="font-size:11px; color:var(--text-muted); font-weight:600;">${a.location}${a.basin ? ` • ${a.basin}` : ''}</span>
              </div>
              <span class="sev-pill ${getSevClass(a.severity)}">${a.severity}</span>
            </div>
            <div class="eco-meta-grid" style="margin:6px 0;">
              <span>Trigger: <strong>${a.category || 'Flood Alert'}</strong></span>
              <span>Expected Rise: <strong>${a.expectedRise || 'Monitored'}</strong></span>
              <span>Nearest Shelter: <strong>${a.nearestShelter || 'DEOC Standby Camp'}</strong></span>
              <span>Validity: <strong>${a.validUntil || 'Next 24 Hours'}</strong></span>
            </div>
            <p style="margin:0; font-size:12px; color:var(--text-body);">${a.desc}</p>
            <div class="eco-card-footer">
              <button class="card-action-btn del" onclick="window.deleteAlertRecord(${idx})"><i class="fas fa-trash"></i> Revoke Warning</button>
            </div>
          </div>
        `).join('');
      }
    }

    // 6. Facilities Grid & Nearby Public Help
    const facBox = document.getElementById('fullFacilitiesCardGrid');
    if (facBox) {
      facBox.innerHTML = (!state.facilities || state.facilities.length === 0)
        ? `<div style="grid-column:1/-1; text-align:center; padding:18px; color:var(--text-muted);">No emergency facilities pinned yet.</div>`
        : state.facilities.map((f, idx) => `
          <div class="eco-data-card">
            <div class="eco-card-top">
              <h4>${f.name}</h4>
              <span class="sev-pill sev-normal">${f.category}</span>
            </div>
            <div class="eco-meta-grid">
              <span>Sector: <strong>${f.distance}</strong></span>
              <span>Helpline: <strong>${f.contact}</strong></span>
            </div>
            <div class="eco-card-footer">
              <button class="card-action-btn del" onclick="window.deleteFacilityRecord(${idx})"><i class="fas fa-trash"></i> Remove</button>
            </div>
          </div>
        `).join('');
    }

    // Dynamically resolve nearby public help distances from facilities
    const hosp = (state.facilities || []).find(f => (f.category || '').toLowerCase().includes('hospital'));
    const pol = (state.facilities || []).find(f => (f.category || '').toLowerCase().includes('police'));
    const camp = (state.facilities || []).find(f => (f.category || '').toLowerCase().includes('camp'));

    const rDistHospEl = document.getElementById('rDistHosp');
    const rDistPolEl = document.getElementById('rDistPol');
    const rDistCampEl = document.getElementById('rDistCamp');

    if (rDistHospEl) rDistHospEl.textContent = hosp ? (hosp.distance.split('•')[0].trim() || hosp.distance) : '—';
    if (rDistPolEl) rDistPolEl.textContent = pol ? (pol.distance.split('•')[0].trim() || pol.distance) : '—';
    if (rDistCampEl) rDistCampEl.textContent = camp ? (camp.distance.split('•')[0].trim() || camp.distance) : '—';

    // 7. SYNC LIVE LEAFLET GIS MAP MARKERS, LIVE RIVERS & RISK BUFFERS (only when changed)
    const nextMapSignature = JSON.stringify([state.areas || [], state.facilities || [], state.rivers || []]);
    if (nextMapSignature !== lastMapSignature) {
      lastMapSignature = nextMapSignature;
      updateMapLayers(state.areas || [], state.facilities || [], state.rivers || []);
    }
  }

  // --- COMPACT AI DISASTER NEWSROOM & PUBLISHING ENGINE ---
  async function renderAiNewsCards() {
    const pendingBox = document.getElementById('aiPendingNewsList');
    const publishedBox = document.getElementById('aiPublishedNewsList');
    const badge = document.getElementById('adminNewsBadge');
    const pendingCountBadge = document.getElementById('aiPendingCountBadge');
    const publishedCountBadge = document.getElementById('aiPublishedCountBadge');

    try {
      const [draftsRes, pubRes] = await Promise.all([
        fetch('/api/admin/news/drafts', { cache: 'no-store' }),
        fetch('/api/admin/news/published', { cache: 'no-store' })
      ]);

      const drafts = draftsRes.ok ? (await draftsRes.json()).data || [] : [];
      const published = pubRes.ok ? (await pubRes.json()).data || [] : [];

      const nextNewsSignature = JSON.stringify({ drafts, published });
      if (nextNewsSignature === lastNewsSignature) return;
      lastNewsSignature = nextNewsSignature;

      if (badge) {
        if (drafts.length > 0) {
          badge.textContent = drafts.length;
          badge.style.display = 'inline-block';
        } else {
          badge.style.display = 'none';
        }
      }

      if (pendingCountBadge) pendingCountBadge.textContent = `${drafts.length} Pending`;
      if (publishedCountBadge) publishedCountBadge.textContent = `${published.length} Live`;

      // Compact Pending Drafts
      if (pendingBox) {
        if (drafts.length === 0) {
          pendingBox.innerHTML = `
            <div style="padding:10px 12px; background:#f8fafc; border:1px dashed #cbd5e1; border-radius:8px; text-align:center; color:#64748b; font-size:11px;">
              No pending drafts. Click <strong>Generate AI News</strong> to synthesize from live operations.
            </div>
          `;
        } else {
          pendingBox.innerHTML = drafts.map(d => `
            <div style="background:#ffffff; border:1px solid #e2e8f0; border-left:3px solid #7c3aed; border-radius:8px; padding:8px 10px;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:3px; gap:6px;">
                <div style="display:flex; gap:5px; align-items:center; flex-wrap:wrap;">
                  <span style="font-size:9.5px; background:#f3e8ff; color:#7c3aed; font-weight:700; padding:1px 6px; border-radius:4px;">${d.category || 'AI NEWS'}</span>
                  <span style="font-size:9.5px; font-weight:700; padding:1px 6px; border-radius:4px; background:${d.urgency === 'CRITICAL' ? '#fee2e2' : '#fef3c7'}; color:${d.urgency === 'CRITICAL' ? '#dc2626' : '#b45309'};">${d.urgency || 'HIGH'}</span>
                </div>
                <span style="font-size:10px; color:#64748b; white-space:nowrap;">${d.timestampFormatted || 'Live'}</span>
              </div>
              <h4 style="margin:2px 0 3px; font-size:12px; color:#072247; line-height:1.3;">${d.headline}</h4>
              <p style="margin:0 0 6px; font-size:11px; color:#475569; line-height:1.35;">${d.summary}</p>
              <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
                <span style="font-size:10px; color:#64748b;"><i class="fas fa-location-dot" style="color:#7c3aed;"></i> ${d.location || 'Sector'}</span>
                <div style="display:flex; gap:5px;">
                  <button type="button" data-news-action="approve" data-news-id="${d.id}" style="background:#16a34a; color:#fff; border:none; padding:4px 9px; border-radius:5px; font-weight:700; font-size:10.5px; cursor:pointer; display:inline-flex; align-items:center; gap:4px;">
                    <i class="fas fa-check"></i> Publish
                  </button>
                  <button type="button" data-news-action="reject" data-news-id="${d.id}" title="Discard draft" style="background:#f1f5f9; color:#64748b; border:1px solid #cbd5e1; padding:4px 8px; border-radius:5px; font-weight:600; font-size:10.5px; cursor:pointer;">
                    <i class="fas fa-trash"></i>
                  </button>
                </div>
              </div>
            </div>
          `).join('');
        }
      }

      // Compact Published News
      if (publishedBox) {
        if (published.length === 0) {
          publishedBox.innerHTML = `
            <div style="padding:10px 12px; background:#f8fafc; border:1px dashed #cbd5e1; border-radius:8px; text-align:center; color:#64748b; font-size:11px;">
              No bulletins published to Public Citizen Portal yet.
            </div>
          `;
        } else {
          publishedBox.innerHTML = published.map(n => `
            <div style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:8px; padding:8px 10px; display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
              <div style="min-width:0;">
                <div style="display:flex; align-items:center; gap:5px; margin-bottom:2px;">
                  <span style="font-size:9px; font-weight:800; background:#dcfce7; color:#15803d; padding:1px 5px; border-radius:4px;">LIVE</span>
                  <span style="font-size:10px; color:#475569;">${n.timestampFormatted || n.timestamp || 'Published'}</span>
                </div>
                <strong style="display:block; font-size:11.5px; color:#0f5132; line-height:1.3;">${n.headline}</strong>
                <p style="margin:2px 0 0; font-size:10.5px; color:#334155; line-height:1.35;">${n.summary || n.details}</p>
              </div>
              <button type="button" data-news-action="delete" data-news-id="${n.id}" title="Unpublish & Delete from Citizen Portal" style="background:#fee2e2; color:#dc2626; border:1px solid #fecaca; padding:4px 7px; border-radius:5px; font-size:10px; font-weight:700; cursor:pointer; flex-shrink:0;">
                <i class="fas fa-trash-can"></i>
              </button>
            </div>
          `).join('');
        }
      }
    } catch (err) {
      console.warn('renderAiNewsCards error:', err);
    }
  }

  async function generateAiNews() {
    const btn = document.getElementById('btnGenerateAiNews');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `<i class="fas fa-spinner fa-spin"></i> <span>Synthesizing...</span>`;
    }

    try {
      const res = await fetch('/api/admin/news/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      const json = await res.json().catch(() => ({}));

      if (res.ok && json.success) {
        const count = json.data ? json.data.length : 0;
        showToast(`Groq AI generated ${count} live news draft(s)! Click Publish to push to Citizen Portal.`);
        await renderAiNewsCards();
      } else {
        showToast(`AI News failed: ${json.error || `HTTP ${res.status}`}`);
      }
    } catch (e) {
      showToast('Network error contacting Groq AI Newsroom.');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `<i class="fas fa-wand-magic-sparkles"></i> <span>Generate AI News</span>`;
      }
    }
  }

  async function approveNewsDraft(id, btnEl) {
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.innerHTML = `<i class="fas fa-spinner fa-spin"></i>`;
    }
    try {
      const res = await fetch('/api/admin/news/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, approvedBy: 'District Admin (GIS Command)' })
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        showToast('Published live to Public Citizen Portal!');
        await renderAiNewsCards();
      } else {
        showToast(`Publish failed: ${json.error || `HTTP ${res.status}`}`);
        if (btnEl) {
          btnEl.disabled = false;
          btnEl.innerHTML = `<i class="fas fa-check"></i> Publish`;
        }
      }
    } catch (e) {
      showToast('Could not publish news.');
      if (btnEl) {
        btnEl.disabled = false;
        btnEl.innerHTML = `<i class="fas fa-check"></i> Publish`;
      }
    }
  }

  async function rejectNewsDraft(id, btnEl) {
    if (!id) return;
    if (btnEl) btnEl.disabled = true;
    try {
      const res = await fetch('/api/admin/news/reject', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id })
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success !== false) {
        showToast('Draft discarded.');
        await renderAiNewsCards();
      } else {
        showToast(`Discard failed: ${json.error || `HTTP ${res.status}`}`);
        if (btnEl) btnEl.disabled = false;
      }
    } catch (e) {
      showToast('Could not discard draft.');
      if (btnEl) btnEl.disabled = false;
    }
  }

  async function deletePublishedNews(id, btnEl) {
    if (!id) return;
    if (btnEl) btnEl.disabled = true;
    try {
      const res = await fetch(`/api/admin/news/published?id=${encodeURIComponent(id)}`, {
        method: 'DELETE'
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success !== false) {
        showToast('Bulletin deleted from Citizen Portal.');
        await renderAiNewsCards();
      } else {
        showToast(`Delete failed: ${json.error || `HTTP ${res.status}`}`);
        if (btnEl) btnEl.disabled = false;
      }
    } catch (e) {
      showToast('Could not delete published news.');
      if (btnEl) btnEl.disabled = false;
    }
  }

  // Event delegation for AI Newsroom Publish / Discard / Delete buttons
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-news-action]');
    if (!btn) return;
    const action = btn.getAttribute('data-news-action');
    const id = btn.getAttribute('data-news-id');
    if (!id) return;
    if (action === 'approve') approveNewsDraft(id, btn);
    else if (action === 'reject') rejectNewsDraft(id, btn);
    else if (action === 'delete') deletePublishedNews(id, btn);
  });

  // --- RIVER DANGER LEVEL CALCULATOR & MONITORING SWITCHER ---
  function calcRiverDangerStatus() {
    const curInp = document.getElementById('inpRiverCur');
    const dangInp = document.getElementById('inpRiverDanger');
    const statusBadge = document.getElementById('lblRiverDangerStatus');
    const diffText = document.getElementById('lblDangerDiff');
    if (!curInp || !dangInp || !statusBadge || !diffText) return;

    const cur = parseFloat(curInp.value) || 0;
    const dang = parseFloat(dangInp.value) || 0;
    const diff = (cur - dang).toFixed(1);

    if (cur >= dang) {
      statusBadge.className = 'sev-pill sev-critical';
      statusBadge.textContent = 'DANGER BREACH';
      diffText.style.color = '#dc2626';
      diffText.innerHTML = `⚠️ River level is +${diff} m ABOVE Danger Mark! Critical inundation risk active.`;
    } else if (cur >= dang - 0.8) {
      statusBadge.className = 'sev-pill sev-moderate';
      statusBadge.textContent = 'WARNING LEVEL';
      diffText.style.color = '#d97706';
      diffText.innerHTML = `⚡ River level is approaching Danger Mark (${Math.abs(diff)}m below). Embankment watch active.`;
    } else {
      statusBadge.className = 'sev-pill sev-normal';
      statusBadge.textContent = 'SAFE LEVEL';
      diffText.style.color = '#15803d';
      diffText.innerHTML = `✓ Water level is ${Math.abs(diff)} m below Danger Mark. Normal river discharge.`;
    }
  }

  function switchMonitoringDistrict(districtId) {
    const userBasin = window.activeUserBasin || resolveUserBasin(sessionStorage.getItem('neerakshak_user') || 'ad1558bk');
    
    // STRICT ISOLATION: User can ONLY view sectors that belong to their assigned river basin!
    let sector = userBasin.sectors.find(s => s.id === districtId);
    if (!sector) {
      sector = userBasin.sectors[0];
      const sel = document.getElementById('heroDistrictSelect');
      if (sel) sel.value = sector.id;
    }

    flyToDistrictSector(sector.id);

    // Update real river telemetry strictly for this officer's basin while preserving manual overrides
    const prevOverrides = (state.rivers || []).filter(r => r && r.isManualOverride);
    state.rivers = (userBasin.rivers || []).map(r => {
      const ov = prevOverrides.find(m => (m.id && r.id && m.id === r.id) || (m.name && r.name && m.name.toLowerCase() === r.name.toLowerCase()));
      return ov ? { ...r, ...ov } : r;
    });
    renderAllCards();

    // Fetch latest live gauge readings asynchronously
    fetchLiveRiverTelemetry(userBasin.id).then(live => {
      if (live && live.length > 0) {
        state.rivers = live;
        renderAllCards();
      }
    });

    const statusText = document.getElementById('telemetryStatusText');
    if (statusText) statusText.textContent = `${sector.name.split(' ')[0]} Active`;

    showToast(`🛰️ Telemetry loaded for ${sector.name} (${userBasin.basinName})`);
  }

  // --- MANUAL TELEMETRY REFRESH ---
  async function refreshLiveRiverTelemetry() {
    const userBasin = window.activeUserBasin || resolveUserBasin(sessionStorage.getItem('neerakshak_user') || 'ad1558bk');
    const icon = document.getElementById('riverRefreshIcon');
    if (icon) icon.classList.add('fa-spin');

    try {
      const liveRivers = await fetchLiveRiverTelemetry(userBasin.id);
      if (liveRivers && liveRivers.length > 0) {
        state.rivers = liveRivers;
        window.adminState = state;
        renderAllCards();
        showToast(`🟢 Telemetry refreshed for ${userBasin.shortName} via Open-Meteo GloFAS & CWC`);
      }
    } catch (e) {}

    if (icon) {
      setTimeout(() => icon.classList.remove('fa-spin'), 650);
    }
  }

  // --- AREA MODAL & CRUD ---
  function openAreaModal() {
    document.getElementById('editAreaIdx').value = '-1';
    document.getElementById('areaModalHeading').textContent = 'Mark Flood-Affected Area on GIS Map';
    document.getElementById('inpAreaName').value = '';
    document.getElementById('inpAreaBlock').value = '';
    document.getElementById('inpAreaNotes').value = '';

    const detectBadge = document.getElementById('geoDetectBadge');
    if (detectBadge) detectBadge.style.display = 'none';

    const userBasin = window.activeUserBasin || resolveUserBasin(sessionStorage.getItem('neerakshak_user') || 'ad1558bk');
    const curSectorId = document.getElementById('heroDistrictSelect')?.value;
    const curSector = userBasin.sectors.find(s => s.id === curSectorId) || userBasin.sectors[0];

    const lat = parseFloat(document.getElementById('inpAreaLat')?.value) || curSector.coords[0];
    const lng = parseFloat(document.getElementById('inpAreaLng')?.value) || curSector.coords[1];

    if (document.getElementById('inpAreaLat')) document.getElementById('inpAreaLat').value = lat.toFixed(4);
    if (document.getElementById('inpAreaLng')) document.getElementById('inpAreaLng').value = lng.toFixed(4);

    const riv = detectNearestRiver(lat, lng, userBasin.id);
    if (document.getElementById('inpAreaRiver')) document.getElementById('inpAreaRiver').value = riv.name;
    if (document.getElementById('inpRiverCur')) document.getElementById('inpRiverCur').value = riv.current;
    if (document.getElementById('inpRiverDanger')) document.getElementById('inpRiverDanger').value = riv.danger;

    calcRiverDangerStatus();
    document.getElementById('areaModal').classList.add('open');
  }

  function editAreaRecord(idx) {
    const item = state.areas[idx];
    if (!item) return;
    document.getElementById('editAreaIdx').value = idx;
    document.getElementById('areaModalHeading').textContent = 'Update Flood Area & Severity';
    document.getElementById('inpAreaName').value = item.name;
    document.getElementById('inpAreaBlock').value = item.block;
    document.getElementById('inpAreaSev').value = item.severity;
    document.getElementById('inpAreaPop').value = item.pop;
    document.getElementById('inpAreaLat').value = item.lat;
    document.getElementById('inpAreaLng').value = item.lng;
    document.getElementById('inpAreaNotes').value = item.notes;

    const lat = Number(item.lat) || 26.15;
    const lng = Number(item.lng) || 91.60;
    const riv = item.river ? { name: item.river, current: item.riverCurrent || 18.2, danger: item.riverDanger || 18.0 } : detectNearestRiver(lat, lng);

    if (document.getElementById('inpAreaRiver')) document.getElementById('inpAreaRiver').value = item.river || riv.name;
    if (document.getElementById('inpRiverCur')) document.getElementById('inpRiverCur').value = item.riverCurrent !== undefined ? item.riverCurrent : riv.current;
    if (document.getElementById('inpRiverDanger')) document.getElementById('inpRiverDanger').value = item.riverDanger !== undefined ? item.riverDanger : riv.danger;

    calcRiverDangerStatus();
    document.getElementById('areaModal').classList.add('open');
  }

  async function saveAreaRecord(e) {
    e.preventDefault();
    const idx = Number(document.getElementById('editAreaIdx').value);
    const riverName = document.getElementById('inpAreaRiver')?.value?.trim() || 'Brahmaputra River';
    const riverCur = parseFloat(document.getElementById('inpRiverCur')?.value) || 18.2;
    const riverDang = parseFloat(document.getElementById('inpRiverDanger')?.value) || 18.0;

    const rec = {
      name: document.getElementById('inpAreaName').value.trim() || 'Sector',
      block: document.getElementById('inpAreaBlock').value.trim() || 'District Block',
      severity: document.getElementById('inpAreaSev').value,
      pop: Number(document.getElementById('inpAreaPop').value) || 0,
      lat: Number(document.getElementById('inpAreaLat').value),
      lng: Number(document.getElementById('inpAreaLng').value),
      notes: document.getElementById('inpAreaNotes').value.trim(),
      river: riverName,
      riverCurrent: riverCur,
      riverDanger: riverDang
    };

    // Update active river list with this river's reading
    if (!state.rivers) state.rivers = [];
    const existingRiver = state.rivers.find(r => r.name.toLowerCase() === riverName.toLowerCase());
    if (existingRiver) {
      existingRiver.current = riverCur;
      existingRiver.danger = riverDang;
      existingRiver.trend = riverCur >= riverDang ? 'Rising' : 'Steady';
      existingRiver.barColor = riverCur >= riverDang ? '#dc2626' : (riverCur >= riverDang - 0.8 ? '#eab308' : '#16a34a');
    } else {
      state.rivers.unshift({
        id: `riv-${Date.now()}`,
        name: riverName,
        current: riverCur,
        danger: riverDang,
        trend: riverCur >= riverDang ? 'Rising' : 'Steady',
        barColor: riverCur >= riverDang ? '#dc2626' : '#0284c7',
        spark: 'M2 15 L12 13 L22 11 L32 8 L42 6 L52 3'
      });
    }

    closeModal('areaModal');
    await saveAreaApi(rec, idx);
    renderAllCards();
    showToast(idx >= 0 ? `Updated GIS zone & river telemetry: ${rec.name}` : `Added ${rec.severity} flood zone (${riverName}: ${riverCur}m) to Next.js backend.`);
    
    // Smoothly fly map to updated zone
    zoomToCoords(rec.lat, rec.lng);
  }

  async function deleteAreaRecord(idx) {
    const targetArea = (state.areas || [])[idx];
    if (targetArea && targetArea.underAuthorityAction) {
      showToast(`🔒 Cannot delete: "${targetArea.name}" is under active District Authority operation.`);
      return;
    }
    try {
      await deleteAreaApi(idx);
      renderAllCards();
      showToast('Removed flood zone marker from GIS map & database.');
    } catch (err) {
      showToast(`⚠️ ${err.message}`);
    }
  }

  function getCombinedAreaOptions() {
    const names = [];
    const seen = new Set();
    (state.areas || []).forEach(a => {
      const n = String(a.name || a.village || '').trim();
      if (n && !seen.has(n.toLowerCase())) {
        seen.add(n.toLowerCase());
        names.push(`${n}${a.block ? ', ' + a.block : ''}`);
      }
    });
    const basin = window.activeUserBasin;
    if (basin && Array.isArray(basin.sectors)) {
      basin.sectors.forEach(s => {
        const n = String(s.name || '').trim();
        if (n && !seen.has(n.toLowerCase())) {
          seen.add(n.toLowerCase());
          names.push(n);
        }
      });
    }
    return names;
  }

  // --- ALERT MODAL & CRUD ---
  function openAlertModal() {
    const areaSel = document.getElementById('inpAlertAreaSel');
    if (areaSel) {
      const areaOpts = getCombinedAreaOptions();
      areaSel.innerHTML = '<option value="CUSTOM">-- Select Area or Enter Below --</option>' +
        areaOpts.map(n => `<option value="${n}">${n}</option>`).join('');
    }
    const shelterList = document.getElementById('alertShelterOptions');
    if (shelterList && state.facilities) {
      shelterList.innerHTML = state.facilities.map(f => `<option value="${f.name}${f.area ? ' (' + f.area + ')' : ''}"></option>`).join('');
    }
    const basinEl = document.getElementById('inpAlertBasin');
    if (basinEl && window.activeUserBasin) {
      basinEl.value = `${window.activeUserBasin.basinName} • ${window.activeUserBasin.stateName}`;
    }
    if (document.getElementById('inpAlertLoc')) document.getElementById('inpAlertLoc').value = '';
    if (document.getElementById('inpAlertRise')) document.getElementById('inpAlertRise').value = '';
    if (document.getElementById('inpAlertShelter')) document.getElementById('inpAlertShelter').value = '';
    if (document.getElementById('inpAlertTitle')) document.getElementById('inpAlertTitle').value = '';
    if (document.getElementById('inpAlertDesc')) document.getElementById('inpAlertDesc').value = '';
    document.getElementById('alertModal').classList.add('open');
  }

  async function saveAlertRecord(e) {
    e.preventDefault();
    const newAlert = {
      location: document.getElementById('inpAlertLoc').value.trim(),
      severity: document.getElementById('inpAlertSev').value,
      category: document.getElementById('inpAlertCat')?.value || 'Flood Warning',
      basin: document.getElementById('inpAlertBasin')?.value?.trim() || '',
      expectedRise: document.getElementById('inpAlertRise')?.value?.trim() || '',
      nearestShelter: document.getElementById('inpAlertShelter')?.value?.trim() || '',
      validUntil: document.getElementById('inpAlertValid')?.value?.trim() || 'Next 24 Hours • Helpline: 1077 / 112',
      title: document.getElementById('inpAlertTitle').value.trim(),
      desc: document.getElementById('inpAlertDesc').value.trim()
    };
    closeModal('alertModal');
    await addAlertApi(newAlert);
    renderAllCards();
    showToast(`Area-wise flood warning published for ${newAlert.location}!`);
  }

  async function deleteAlertRecord(idx) {
    await deleteAlertApi(idx);
    renderAllCards();
    showToast('Flood warning alert revoked.');
  }

  // --- RIVER GAUGE UPDATE ---
  function openRiverModal() {
    const sel = document.getElementById('inpRiverSelect');
    const levelInp = document.getElementById('inpRiverLevel');
    const trendSel = document.getElementById('inpRiverTrend');
    if (!state.rivers || state.rivers.length === 0) {
      sel.innerHTML = '<option value="" disabled selected>No rivers connected</option>';
      if (levelInp) levelInp.value = '';
    } else {
      sel.innerHTML = state.rivers.map((r, i) => `<option value="${i}">${r.name}</option>`).join('');
      if (levelInp) levelInp.value = state.rivers[0].current;
      if (trendSel && state.rivers[0].trend) trendSel.value = state.rivers[0].trend;
      sel.onchange = () => {
        const idx = Number(sel.value);
        const r = state.rivers[idx];
        if (r) {
          if (levelInp) levelInp.value = r.current;
          if (trendSel && r.trend) trendSel.value = r.trend;
        }
      };
    }
    document.getElementById('riverModal').classList.add('open');
  }

  async function saveRiverReading(e) {
    e.preventDefault();
    const sel = document.getElementById('inpRiverSelect');
    if (!sel || sel.value === '' || isNaN(Number(sel.value))) {
      showToast('No river selected.');
      closeModal('riverModal');
      return;
    }
    const i = Number(sel.value);
    const targetRiver = state.rivers[i];
    if (!targetRiver) return;

    const current = Number(document.getElementById('inpRiverLevel').value);
    const trend = document.getElementById('inpRiverTrend').value;
    const danger = Number(targetRiver.danger) || 70;
    const warning = Number(targetRiver.warning) || (danger - 0.8);
    const barColor = current >= danger ? '#dc2626' : (current >= warning ? '#f97316' : '#16a34a');
    const spark = buildRiverSparkPath(trend, current, danger);

    // Update local state immediately and persist to cachedState + MongoDB
    state.rivers[i] = {
      ...targetRiver,
      current,
      trend,
      barColor,
      spark,
      isManualOverride: true,
      source: 'Admin Manual CWC Log',
      lastUpdated: new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }) + ' IST'
    };

    const cached = getCurrentState();
    if (cached) {
      if (!Array.isArray(cached.rivers) || !cached.rivers[i]) {
        cached.rivers = [...state.rivers];
      } else {
        cached.rivers[i] = { ...state.rivers[i] };
      }
    }

    closeModal('riverModal');
    renderAllCards();

    await updateRiverApi(i, {
      ...state.rivers[i],
      current,
      trend,
      barColor,
      spark
    });
    renderAllCards();
    showToast(`Updated ${state.rivers[i].name} to ${current.toFixed(2)}m (${trend}).`);
  }

  // --- WEATHER UPDATE (AREA-WISE DETAILED) ---
  function openWeatherModal() {
    const areaSel = document.getElementById('inpWeatherArea');
    if (areaSel) {
      const areaOpts = getCombinedAreaOptions();
      areaSel.innerHTML = '<option value="All Basin Sectors">All Basin Sectors (Basin-Wide)</option>' +
        areaOpts.map(n => `<option value="${n}">${n}</option>`).join('');
      if (state.weather && state.weather.targetArea) {
        areaSel.value = state.weather.targetArea;
      }
    }
    const cur = state.weather || {};
    if (cur.rainfall && document.getElementById('inpWeatherRain')) document.getElementById('inpWeatherRain').value = cur.rainfall;
    if (cur.advisory && document.getElementById('inpWeatherAdv')) document.getElementById('inpWeatherAdv').value = cur.advisory;
    if (cur.condition && document.getElementById('inpWeatherCond')) document.getElementById('inpWeatherCond').value = cur.condition;
    if (cur.temp && document.getElementById('inpWeatherTemp')) document.getElementById('inpWeatherTemp').value = cur.temp;
    if (cur.humidity && document.getElementById('inpWeatherHumidity')) document.getElementById('inpWeatherHumidity').value = cur.humidity;
    if (cur.forecast && document.getElementById('inpWeatherForecast')) document.getElementById('inpWeatherForecast').value = cur.forecast;
    if (cur.notes && document.getElementById('inpWeatherNotes')) document.getElementById('inpWeatherNotes').value = cur.notes;
    document.getElementById('weatherModal').classList.add('open');
  }

  async function saveWeatherRecord(e) {
    e.preventDefault();
    const w = {
      targetArea: document.getElementById('inpWeatherArea')?.value || 'All Basin Sectors',
      advisory: document.getElementById('inpWeatherAdv').value.trim(),
      condition: document.getElementById('inpWeatherCond')?.value?.trim() || 'Monsoon Rain Watch',
      rainfall: document.getElementById('inpWeatherRain').value.trim(),
      temp: document.getElementById('inpWeatherTemp')?.value?.trim() || '',
      humidity: document.getElementById('inpWeatherHumidity')?.value?.trim() || '',
      forecast: document.getElementById('inpWeatherForecast')?.value?.trim() || '',
      notes: document.getElementById('inpWeatherNotes')?.value?.trim() || ''
    };
    closeModal('weatherModal');
    await updateWeatherApi(w);
    renderAllCards();
    showToast(`Weather telemetry updated for ${w.targetArea} & synced to Citizen Portal.`);
  }

  // --- DEDICATED SIDE PANEL: CITIZEN INCIDENT REQUESTS (SEPARATE FROM OFFICER CHAT) ---
  async function loadAdminCitizenIncidents() {
    const box = document.getElementById('citizenIncidentSideList');
    const badge = document.getElementById('citizenIncidentCountBadge');
    if (!box) return;

    try {
      const res = await fetch('/api/citizen/incident', { cache: 'no-store' });
      const json = res.ok ? await res.json() : { data: [] };
      const list = json.data || [];
      if (badge) badge.textContent = list.length;

      if (list.length === 0) {
        box.innerHTML = `
          <div style="padding:18px 10px; background:#f8fafc; border:1px dashed #cbd5e1; border-radius:8px; text-align:center; color:#64748b; font-size:11px;">
            <i class="fas fa-inbox" style="font-size:18px; color:#94a3b8; margin-bottom:5px; display:block;"></i>
            No citizen incident reports yet. Submissions from Citizen Portal appear here automatically.
          </div>
        `;
        return;
      }

      box.innerHTML = list.map(inc => {
        const isAck = inc.status === 'ACKNOWLEDGED_BY_ADMIN';
        return `
          <div style="background:${isAck ? '#f0fdf4' : '#fff7ed'}; border:1px solid ${isAck ? '#bbf7d0' : '#fed7aa'}; border-left:3px solid ${isAck ? '#16a34a' : '#dc2626'}; border-radius:8px; padding:8px 10px;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:4px; margin-bottom:3px;">
              <span style="font-size:9.5px; font-weight:800; padding:1px 6px; border-radius:4px; background:${isAck ? '#dcfce7' : '#fee2e2'}; color:${isAck ? '#15803d' : '#dc2626'};">${inc.category || 'SOS'}</span>
              <span style="font-size:9.5px; color:#64748b;">${inc.timestampFormatted || 'Live'}</span>
            </div>
            <strong style="display:block; font-size:11.5px; color:#072247; line-height:1.25;">${inc.location || 'Reported Sector'}</strong>
            <div style="font-size:10px; color:#475569; margin:3px 0; display:flex; gap:8px; flex-wrap:wrap;">
              <span><i class="fas fa-water" style="color:#0284c7;"></i> Depth: <strong>${inc.waterDepth || '—'}</strong></span>
              <span><i class="fas fa-users" style="color:#dc2626;"></i> People: <strong>${inc.affectedCount || 1}</strong></span>
            </div>
            ${inc.description ? `<p style="margin:2px 0 5px; font-size:10.5px; color:#334155; line-height:1.35;">${inc.description}</p>` : ''}
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-top:4px;">
              ${inc.reporterPhone ? `<a href="tel:${inc.reporterPhone}" style="font-size:10px; font-weight:700; color:#0284c7; text-decoration:none;"><i class="fas fa-phone"></i> ${inc.reporterPhone}</a>` : `<span style="font-size:10px; color:#94a3b8;">${inc.id}</span>`}
              ${isAck
                ? `<span style="font-size:9.5px; font-weight:700; color:#15803d;"><i class="fas fa-check-circle"></i> Acknowledged</span>`
                : `<button type="button" onclick="window.acknowledgeCitizenIncident('${inc.id}')" style="background:#0284c7; color:#fff; border:none; padding:3px 8px; border-radius:5px; font-size:9.5px; font-weight:700; cursor:pointer;">Acknowledge</button>`
              }
            </div>
          </div>
        `;
      }).join('');
    } catch (e) {
      console.warn('loadAdminCitizenIncidents notice:', e);
    }
  }

  async function acknowledgeCitizenIncident(id) {
    try {
      const res = await fetch('/api/citizen/incident', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status: 'ACKNOWLEDGED_BY_ADMIN' })
      });
      if (res.ok) {
        showToast('Citizen incident acknowledged by DEOC Admin.');
        await loadAdminCitizenIncidents();
      }
    } catch (e) {}
  }

  // --- FACILITY MODAL & CRUD ---
  let pickingFacilityLocation = false;

  function openFacilityModal() {
    const areaSel = document.getElementById('inpFacArea');
    if (areaSel && state && state.areas) {
      areaSel.innerHTML = '<option value="">-- Select Affected Area / Sector --</option>' +
        state.areas.map(a => `<option value="${a.name || a.village}">${a.name || a.village} (${a.severity || 'Critical'})</option>`).join('');
    }
    const nameInp = document.getElementById('inpFacName');
    if (nameInp) nameInp.value = '';
    const phoneInp = document.getElementById('inpFacPhone');
    if (phoneInp && !phoneInp.value) phoneInp.value = '1077 / 108';
    document.getElementById('facilityModal').classList.add('open');
  }

  function onFacilityAreaSelect(areaName) {
    if (!areaName || !state || !state.areas) return;
    const found = state.areas.find(a => (a.name || a.village || '').toLowerCase() === areaName.toLowerCase());
    if (found) {
      const latInp = document.getElementById('inpFacLat');
      const lngInp = document.getElementById('inpFacLng');
      const distInp = document.getElementById('inpFacDist');
      const nameInp = document.getElementById('inpFacName');
      const hint = document.getElementById('facPinStatusHint');

      if (latInp) latInp.value = Number(found.lat || 26.15).toFixed(4);
      if (lngInp) lngInp.value = Number(found.lng || 86.60).toFixed(4);
      if (distInp) distInp.value = `0.8 km • ${areaName}`;
      if (nameInp && !nameInp.value.trim()) nameInp.value = `${areaName} Relief Care Post`;
      if (hint) hint.textContent = `Auto-aligned to ${areaName} (${found.lat}, ${found.lng})`;
    }
  }

  function startFacilityMapPick() {
    window.pickingFacilityLocation = true;
    closeModal('facilityModal');
    if (typeof startMapPickMode === 'function') {
      startMapPickMode();
    }
    showToast('Click anywhere on the Leaflet GIS Map to pin facility location.', 'info');
  }

  async function saveFacilityRecord(e) {
    e.preventDefault();
    const area = document.getElementById('inpFacArea')?.value || '';
    const name = document.getElementById('inpFacName').value.trim();
    const category = document.getElementById('inpFacCat').value;
    const distance = document.getElementById('inpFacDist').value.trim() || `0.8 km • ${area}`;
    const contact = document.getElementById('inpFacPhone').value.trim();
    const capacity = document.getElementById('inpFacCap')?.value.trim() || '500 Evacuees';
    const lat = Number(document.getElementById('inpFacLat')?.value) || 26.15;
    const lng = Number(document.getElementById('inpFacLng')?.value) || 86.60;

    const fac = {
      name,
      category,
      area,
      distance,
      contact,
      capacity,
      lat,
      lng
    };

    closeModal('facilityModal');
    await addFacilityApi(fac);

    // Plot on map if leaflet map instance exists
    if (leafletMap && typeof L !== 'undefined') {
      try {
        const facMarker = L.marker([lat, lng], {
          icon: L.divIcon({
            className: 'facility-leaflet-icon',
            html: `<div style="background:#16a34a; color:#fff; width:30px; height:30px; border-radius:50%; display:flex; align-items:center; justify-content:center; box-shadow:0 3px 8px rgba(0,0,0,0.3); border:2px solid #fff; font-size:14px;"><i class="fas fa-hospital"></i></div>`,
            iconSize: [30, 30],
            iconAnchor: [15, 15]
          })
        }).addTo(leafletMap);
        facMarker.bindPopup(`<b>${name}</b><br><span style="color:#16a34a; font-weight:700;">${category}</span><br>Area: ${area}<br>Contact: ${contact}<br>Capacity: ${capacity}`).openPopup();
        leafletMap.setView([lat, lng], 13);
      } catch (err) {}
    }

    renderAllCards();
    showToast(`Emergency facility "${name}" pinned on GIS map & logged!`, 'success');
  }

  async function deleteFacilityRecord(idx) {
    await deleteFacilityApi(idx);
    renderAllCards();
    showToast('Emergency facility removed.');
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('open');
  }

  function copyHelpline(num) {
    navigator.clipboard?.writeText(num);
    showToast(`Copied emergency helpline ${num}.`);
  }

  function showToast(msg) {
    const t = document.getElementById('toast');
    if (t) {
      t.textContent = msg;
      t.style.right = '18px';
      setTimeout(() => { t.style.right = '-380px'; }, 3000);
    }
  }

  // INITIALIZE ON DOM READY
  __onReady(() => {
    try {
      // 1. Resolve logged-in officer's jurisdiction & river basin
      let loggedUser = '';
      try {
        loggedUser = sessionStorage.getItem('neerakshak_user') || 'ad1558bk';
      } catch (e) {
        loggedUser = 'ad1558bk';
      }
      const userBasin = resolveUserBasin(loggedUser);
      window.activeUserBasin = userBasin;

      // 2. Strict Sector Isolation: Populate Dropdown with EXACT 5-6 sectors belonging to this basin
      const sel = document.getElementById('heroDistrictSelect');
      if (sel && userBasin && Array.isArray(userBasin.sectors)) {
        sel.innerHTML = `
          <optgroup label="${userBasin.stateName} — ${userBasin.basinName} (${userBasin.sectors.length} Sectors Assigned)">
            ${userBasin.sectors.map(sec => `
              <option value="${sec.id}">${sec.name} (${sec.river})</option>
            `).join('')}
          </optgroup>
        `;
        if (userBasin.sectors[0]) sel.value = userBasin.sectors[0].id;
      }

      // 3. Update Hero Badge & Window title
      const basinBadge = document.getElementById('heroBasinBadge');
      if (basinBadge && userBasin) {
        basinBadge.textContent = `Admin • ${userBasin.shortName}`;
        basinBadge.title = `Officer ID: ${loggedUser} | Division: ${userBasin.tagline}`;
      }

      // 4. Initialize Leaflet Map centered on user's primary assigned sector
      const initialSector = (userBasin && userBasin.sectors && userBasin.sectors[0]) || { coords: [26.15, 91.60], zoom: 11, id: 'default' };
      const map = initAdminFloodMap('leafletMap', initialSector.coords, initialSector.zoom, userBasin ? userBasin.id : 'bk');
      window.leafletMapInstance = map;

      // 5. Initialize state with user's real river telemetry
      if (userBasin && userBasin.rivers) {
        state.rivers = userBasin.rivers;
      }
      window.adminState = state;
      renderAllCards();

      // 6. Fetch full state from Next.js backend & render (preserving manual river overrides)
      fetchFullAdminState().then(data => {
        if (data) {
          const baseRivers = (userBasin && userBasin.rivers) || state.rivers || [];
          const dbOverrides = Array.isArray(data.rivers) ? data.rivers.filter(r => r && r.isManualOverride) : [];
          const mergedRivers = baseRivers.map(r => {
            const ov = dbOverrides.find(m => m.id === r.id || (m.name && r.name && m.name.toLowerCase() === r.name.toLowerCase()));
            return ov ? { ...r, ...ov } : r;
          });
          state = {
            ...data,
            rivers: mergedRivers
          };
          const cached = getCurrentState();
          if (cached) cached.rivers = mergedRivers;
          window.adminState = state;
          renderAllCards();
        }
      }).catch(err => console.warn('Backend state fetch notice:', err));

      // 7. Start real-time sync with backend (always reflect updated rivers from newState!)
      startRealtimeSync();
      unsubSync = onSync((newState) => {
        const baseList = (state.rivers && state.rivers.length > 0)
          ? state.rivers
          : ((userBasin && userBasin.rivers) || []);
        const incoming = (newState && Array.isArray(newState.rivers)) ? newState.rivers : [];
        let mergedRivers = baseList;
        if (baseList.length > 0 && incoming.length > 0) {
          mergedRivers = baseList.map(r => {
            const match = incoming.find(m => m && (m.id === r.id || (m.name && r.name && m.name.toLowerCase() === r.name.toLowerCase())));
            return match ? { ...r, ...match } : r;
          });
        } else if (incoming.length > 0) {
          mergedRivers = incoming;
        }
        state = {
          ...newState,
          rivers: mergedRivers
        };
        window.adminState = state;
        renderAllCards();
      });

      // 8. Start Live River Telemetry Polling (every 35 seconds)
      if (userBasin && userBasin.id) {
        startLiveRiverPolling(userBasin.id, 35000);
      }

      // 9. Focus on the primary sector
      if (initialSector && initialSector.id) {
        switchMonitoringDistrict(initialSector.id);
      }

      // 10. Mount Inter-Portal Multi-Agency Real-Time Comms + Citizen SOS Side Panel
      try {
        chatCleanup = initInterPortalChat({
          portalRole: 'admin',
          portalName: 'State Admin GIS Command Desk',
          officerName: 'State Admin GIS Command Desk',
          mountSelector: '#portalChatMount_admin',
          badgeSelector: '#adminCommsBadge'
        });
        loadAdminCitizenIncidents();
        incidentsTimer = setInterval(loadAdminCitizenIncidents, 12000);
      } catch (commsErr) {
        console.warn('Inter-portal chat mount notice:', commsErr);
      }
    } catch (initErr) {
      console.error('Fatal admin initialization caught:', initErr);
    }
  });

  function focusAdminMapOnCoords(lat, lng, areaName, areaId) {
    if (typeof switchTab === 'function') {
      const railBtn = document.querySelectorAll('.rail-btn')[0];
      switchTab('map-hub', railBtn);
    }
    setTimeout(() => {
      if (window.adminLeafletMapInstance) {
        window.adminLeafletMapInstance.invalidateSize();
      }
      if (typeof window.zoomToCoords === 'function') {
        window.zoomToCoords(lat, lng, 14, true);
      }
      if (areaName && typeof showToast === 'function') {
        showToast(`Map focused on ${areaName}`);
      }
    }, 120);
  }

  // Attach all handlers to window for inline HTML & React calls
  Object.assign(window, {
    focusAdminMapOnCoords,
    closeModal,
    copyHelpline,
    deleteAlertRecord,
    deleteAreaRecord,
    deleteFacilityRecord,
    editAreaRecord,
    getSevClass,
    openAlertModal,
    openAreaModal,
    openFacilityModal,
    onFacilityAreaSelect,
    startFacilityMapPick,
    openRiverModal,
    openWeatherModal,
    renderAllCards,
    saveAlertRecord,
    saveAreaRecord,
    saveFacilityRecord,
    saveRiverReading,
    saveWeatherRecord,
    showToast,
    switchTab,
    toggleDataMode,
    refreshLiveRiverTelemetry,
    // GIS Map Controls
    mapZoomIn,
    mapZoomOut,
    mapRecenter,
    zoomToCoords,
    setSeverityFilter,
    triggerPinZoneMode,
    triggerPinFacilityMode,
    searchMapLocation,
    startMapPickMode,
    cancelMapPick,
    openAreaModalWithCoords,
    calcRiverDangerStatus,
    switchMonitoringDistrict,
    flyToDistrictSector,
    // AI Newsroom & Citizen Side Inbox Methods
    generateAiNews,
    approveNewsDraft,
    rejectNewsDraft,
    deletePublishedNews,
    renderAiNewsCards,
    loadAdminCitizenIncidents,
    acknowledgeCitizenIncident
  });

  __ready.forEach((fn) => fn());

  return () => {
    try { if (unsubSync) unsubSync(); } catch (e) {}
    try { stopRealtimeSync(); } catch (e) {}
    try { stopLiveRiverPolling(); } catch (e) {}
    try { if (incidentsTimer) clearInterval(incidentsTimer); } catch (e) {}
    try { if (chatCleanup) chatCleanup(); } catch (e) {}
  };
}
