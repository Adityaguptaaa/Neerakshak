// NEERAKSHAK State DEOC Monitoring & Audit Portal Engine
// Implements complete 10-Function Audit, Reconciliation, Lifecycle Tracing & Pinned Announcements

import {
  fetchFullMonitoringState,
  getCurrentMonitoringState,
  onMonitoringSync,
  sendMonitoringChatMessage,
  escalateDiscrepancyApi,
  updateDiscrepancyStatusApi,
  closeReturnCaseApi,
  publishBroadcastAnnouncementApi,
  unpinBroadcastAnnouncementApi,
  exportSitrepCsv,
  startMonitoringSyncPolling
} from './monitoringApi.js';

import {
  INDIA_RIVER_SYSTEMS
} from '../admin/indiaGisData.js';

let activeTab = 'dashboard';
let commsMode = 'direct';
let activeChatChannel = 'ground';
let selectedSectorName = null;
let activeAreaFilter = 'ALL';
let activeReturnSectorFilter = 'ALL';
let activeLogsAgencyFilter = 'ALL';
let latestMonitoringState = null;

export default function initMonitoringPage() {
  // Expose global controller functions for UI clicks
  window.switchMonitorTab = switchMonitorTab;
  window.toggleCommsMode = toggleCommsMode;
  window.switchChatChannel = switchChatChannel;
  window.sendChatMessage = sendChatMessage;
  window.insertQuickChat = insertQuickChat;
  window.publishPinnedAnnouncement = publishPinnedAnnouncement;
  window.unpinAnnouncement = unpinAnnouncement;
  window.openPinnedBroadcastComposer = openPinnedBroadcastComposer;
  window.escalateDiscrepancy = escalateDiscrepancy;
  window.changeDiscrepancyStatus = changeDiscrepancyStatus;
  window.requestDiscrepancyClarification = requestDiscrepancyClarification;
  window.requestDeliveryEvidence = requestDeliveryEvidence;
  window.closeReturnAuditCase = closeReturnAuditCase;
  window.requestReturnClarification = requestReturnClarification;
  window.filterReturnSector = filterReturnSector;
  window.filterLogsByAgency = filterLogsByAgency;
  window.inspectSectorByName = inspectSectorByName;
  window.filterMonitoringSector = filterMonitoringSector;
  window.filterTracingArea = filterTracingArea;
  window.refreshMonitoringData = refreshMonitoringData;
  window.exportAuditSitrepReport = exportAuditSitrepReport;
  window.downloadSpecificReport = downloadSpecificReport;
  window.exportAllHistoryCsv = exportAllHistoryCsv;
  window.exportSingleCaseCsv = exportSingleCaseCsv;
  window.printDossier = printDossier;
  window.showToast = showToast;

  // Safe global fallback handlers for legacy or cached anomaly click events
  window.flagOpsAnomaly = function(opId, location) {
    showToast(`Rescue anomaly for ${location || 'sector'} escalated to District Magistrate & DDMA!`, 'info');
  };
  window.resolveOpsAnomaly = function(opId, location) {
    showToast(`Anomaly for ${location || 'sector'} marked resolved & closed in DEOC records.`, 'success');
  };
  window.directMessageTacticalTeam = function(location, agency) {
    switchMonitorTab('dashboard', document.querySelector('[data-tab=dashboard]'));
    toggleCommsMode('direct');
    switchChatChannel('ground', document.querySelector('[onclick*="ground"]'));
    insertQuickChat(`[TACTICAL RESCUE DIRECTIVE] To: ${agency || 'Field Unit'} at ${location || 'Sector'}. Report immediate status.`);
  };

  // Initial load
  refreshMonitoringData();

  // Subscribe to live sync events
  onMonitoringSync(state => {
    renderAllViews(state);
  });

  // Start periodic sync polling
  startMonitoringSyncPolling(4000);
}

export function showToast(message, type = 'info') {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.innerText = message;
  toast.style.borderLeftColor = type === 'error' ? '#ef4444' : (type === 'success' ? '#22c55e' : '#38bdf8');
  toast.style.right = '20px';
  setTimeout(() => {
    toast.style.right = '-380px';
  }, 3200);
}

export async function refreshMonitoringData() {
  const state = await fetchFullMonitoringState();
  renderAllViews(state);
  showToast('DEOC audit stream & database synced.', 'success');
}

export function switchMonitorTab(tabId, el) {
  activeTab = tabId;
  document.querySelectorAll('.mo-tab-pane').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.mon-nav-btn').forEach(b => b.classList.remove('active'));

  const targetPane = document.getElementById(`tab-${tabId}`);
  if (targetPane) targetPane.classList.add('active');
  if (el) el.classList.add('active');
}

export function toggleCommsMode(mode) {
  commsMode = mode;
  const directView = document.getElementById('commsDirectView');
  const broadcastView = document.getElementById('commsBroadcastView');
  const btnDirect = document.getElementById('btnCommsModeDirect');
  const btnBroadcast = document.getElementById('btnCommsModeBroadcast');

  if (mode === 'broadcast') {
    if (directView) directView.style.display = 'none';
    if (broadcastView) broadcastView.style.display = 'block';
    if (btnBroadcast) {
      btnBroadcast.style.background = '#dc2626';
      btnBroadcast.style.color = '#fff';
      btnBroadcast.style.borderColor = '#b91c1c';
    }
    if (btnDirect) {
      btnDirect.style.background = '#ffffff';
      btnDirect.style.color = '#0f172a';
      btnDirect.style.borderColor = '#cbd5e1';
    }
  } else {
    if (directView) directView.style.display = 'block';
    if (broadcastView) broadcastView.style.display = 'none';
    if (btnDirect) {
      btnDirect.style.background = '#0284c7';
      btnDirect.style.color = '#fff';
      btnDirect.style.borderColor = '#0284c7';
    }
    if (btnBroadcast) {
      btnBroadcast.style.background = '#ffffff';
      btnBroadcast.style.color = '#0f172a';
      btnBroadcast.style.borderColor = '#cbd5e1';
    }
  }
}

export function openPinnedBroadcastComposer() {
  switchMonitorTab('dashboard', document.querySelector('[data-tab=dashboard]'));
  toggleCommsMode('broadcast');
  const titleInput = document.getElementById('announcementTitleInput');
  if (titleInput) {
    titleInput.focus();
  }
}

export function filterMonitoringSector(sectorName) {
  activeAreaFilter = sectorName;
  const state = getCurrentMonitoringState();
  renderAllViews(state);
  if (sectorName !== 'ALL') {
    inspectSectorByName(sectorName);
  }
}

export function filterTracingArea(sectorName) {
  activeAreaFilter = sectorName;
  const state = getCurrentMonitoringState();
  renderAreaTracing(state.lifecycles || []);
  if (sectorName !== 'ALL') {
    inspectSectorByName(sectorName);
  }
}

export function inspectSectorByName(name) {
  selectedSectorName = name;
  const state = getCurrentMonitoringState();
  renderInspector(state);
}

// ---------------------------------------------------------------------------
// VIEW RENDERERS (Covering all 10 Functional Areas)
// ---------------------------------------------------------------------------
function renderAllViews(state) {
  if (!state) return;
  latestMonitoringState = state;

  renderKpis(state); // Function 1
  renderSectorDropdowns(state);
  renderDashboard(state);
  renderAreaTracing(state.lifecycles || []); // Function 2 (includes merged delivery verifications & driver/vehicle telemetry)
  renderReconciliationTable(state.lifecycles || [], state.returns || []); // Function 3 (Live Pipeline)
  renderDiscrepancies(state.discrepancies || []); // Function 4
  renderReturns(state.returns || []); // Function 5 (Itemized return condition breakdown & dual-verification sign-off)
  renderLogs(state.logs || []); // Function 6 (State multi-agency notification feed with Admin flood pins)
  renderHistory(state.history || []); // Function 7 (Archived Emergency Cases & Audit Dossiers)
  renderNotifications(state.notifications || []);
  renderInspector(state);
  renderRiverTelemetry();
  renderChatFeed(state.chats || []);
  renderActiveAnnouncements(state.announcements || []);

  // Populate return sector dropdown
  const retSelect = document.getElementById('returnSectorSelect');
  if (retSelect && state.returns) {
    const existingVal = retSelect.value || 'ALL';
    const sectorNames = Array.from(new Set(state.returns.map(r => r.area))).filter(Boolean);
    retSelect.innerHTML = `<option value="ALL">All Return Sectors (${sectorNames.length})</option>` +
      sectorNames.map(s => `<option value="${s}" ${s === existingVal ? 'selected' : ''}>${s}</option>`).join('');
  }

  // Update badge counts in left rail
  const countTracing = (state.lifecycles || []).length;
  const countDisc = (state.discrepancies || []).filter(d => d.status !== 'Closed' && d.status !== 'Resolved').length;
  const countHistory = (state.history || []).length;
  const elTracing = document.getElementById('navTracingCount');
  const elDisc = document.getElementById('navDiscCount');
  const elHistory = document.getElementById('navHistoryCount');
  if (elTracing) elTracing.innerText = countTracing;
  if (elDisc) elDisc.innerText = countDisc;
  if (elHistory) elHistory.innerText = countHistory;
}

// FUNCTION 1: DASHBOARD EXECUTIVE OVERVIEW KPIS
function renderKpis(state) {
  const container = document.getElementById('monitorKpiGrid');
  if (!container) return;

  const kpis = state.kpis || {};
  const approved = Number(kpis.totalApproved) || 0;
  const dispatched = Number(kpis.totalDispatched) || 0;
  const received = Number(kpis.totalReceived) || 0;
  const pendingDel = Number(kpis.pendingVerifications) || 0;
  const shortages = Number(kpis.activeShortages) || 0;
  const evacuated = Number(kpis.totalEvacuated) || 0;
  const pendingAud = Number(kpis.pendingAudits) || 0;

  container.innerHTML = `
    <div class="kpi-card tone-indigo">
      <div style="font-size: 20px; font-weight: 800; color: #4338ca;">${approved.toLocaleString()}</div>
      <div style="font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase;">Approved Units</div>
      <div style="font-size: 9.5px; color: #4338ca; margin-top: 2px;">Authority Orders</div>
    </div>
    <div class="kpi-card tone-blue">
      <div style="font-size: 20px; font-weight: 800; color: #0284c7;">${dispatched.toLocaleString()}</div>
      <div style="font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase;">Dispatched Units</div>
      <div style="font-size: 9.5px; color: #0284c7; margin-top: 2px;">Central Godown</div>
    </div>
    <div class="kpi-card tone-ok">
      <div style="font-size: 20px; font-weight: 800; color: #16a34a;">${received.toLocaleString()}</div>
      <div style="font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase;">Ground Verified</div>
      <div style="font-size: 9.5px; color: #16a34a; margin-top: 2px;">Receipt Signed</div>
    </div>
    <div class="kpi-card tone-amber">
      <div style="font-size: 20px; font-weight: 800; color: #d97706;">${pendingDel}</div>
      <div style="font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase;">Pending Delivery</div>
      <div style="font-size: 9.5px; color: #d97706; margin-top: 2px;">Convoy In Transit</div>
    </div>
    <div class="kpi-card tone-alert">
      <div style="font-size: 20px; font-weight: 800; color: ${shortages > 0 ? '#dc2626' : '#64748b'};">${shortages}</div>
      <div style="font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase;">Shortages / Flags</div>
      <div style="font-size: 9.5px; color: #dc2626; margin-top: 2px;">Mismatches</div>
    </div>
    <div class="kpi-card tone-blue">
      <div style="font-size: 20px; font-weight: 800; color: #0ea5e9;">${evacuated}</div>
      <div style="font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase;">Citizens Evacuated</div>
      <div style="font-size: 9.5px; color: #0ea5e9; margin-top: 2px;">Field Rescue Ops</div>
    </div>
    <div class="kpi-card tone-indigo">
      <div style="font-size: 20px; font-weight: 800; color: #6366f1;">${pendingAud}</div>
      <div style="font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase;">Pending Audits</div>
      <div style="font-size: 9.5px; color: #6366f1; margin-top: 2px;">Audit Lifecycle</div>
    </div>
  `;
}

function renderSectorDropdowns(state) {
  const lifecycles = state.lifecycles || [];
  const sectorNames = Array.from(new Set(
    lifecycles.map(l => l.area || l.village || l.name).filter(Boolean)
  ));

  const heroSelect = document.getElementById('districtScopeFilter');
  if (heroSelect && heroSelect.options.length <= 1) {
    sectorNames.forEach(name => {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = `${name} Sector`;
      heroSelect.appendChild(opt);
    });
  }

  const tracingSelect = document.getElementById('tracingAreaSelect');
  if (tracingSelect && tracingSelect.options.length <= 1) {
    sectorNames.forEach(name => {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name;
      tracingSelect.appendChild(opt);
    });
  }
}

function renderDashboard(state) {
  const container = document.getElementById('dashTracingPreview');
  if (!container) return;

  const lifecycles = state.lifecycles || [];
  if (lifecycles.length === 0) {
    container.innerHTML = `<div style="grid-column: 1 / -1; text-align: center; color: #64748b; padding: 20px;">No active flood sectors logged in database.</div>`;
    return;
  }

  container.innerHTML = lifecycles.slice(0, 4).map(item => {
    const areaName = item.area || item.village || item.name || 'Flood Sector';
    const stage = item.currentStage || item.stageLabel || 'Allocated';
    const pop = item.pop || item.population || 0;
    const district = item.district || item.block || 'Kamrup';

    return `
      <div class="lifecycle-card anim-card" style="margin-bottom: 0;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom: 8px;">
          <strong style="font-size: 13.5px; color: #0f172a;">${areaName}</strong>
          <span class="lifecycle-pill ${getStagePillClass(stage)}">${stage}</span>
        </div>
        <div style="font-size: 11px; color: #64748b; margin-bottom: 8px;">
          District: <b>${district}</b> • Pop: <b>${pop.toLocaleString()}</b>
        </div>
        <div style="font-size: 11.5px; line-height: 1.5; background: #f8fafc; padding: 8px 10px; border-radius: 8px; border: 1px solid #e2e8f0; margin-bottom: 10px;">
          <div><b>Approved:</b> ${item.resourcesAllocated || 'None'}</div>
          <div><b>Dispatched:</b> ${item.resourcesDispatched || 'Pending warehouse processing'}</div>
          <div><b>Ground Status:</b> <span style="color:#16a34a; font-weight:600;">${item.groundVerificationStatus || 'En route'}</span></div>
        </div>
        <div style="display:flex; gap: 8px;">
          <button class="btn-mo" style="flex:1; padding: 5px 8px; font-size: 11px;" onclick="window.inspectSectorByName('${areaName}')">
            <i class="fas fa-crosshairs"></i> Inspect Telemetry
          </button>
          <button class="btn-mo" style="flex:1; padding: 5px 8px; font-size: 11px; background: #0284c7; color:#fff;" onclick="window.switchMonitorTab('tracing', document.querySelector('[data-tab=tracing]')); window.filterTracingArea('${areaName}');">
            Full Journey →
          </button>
        </div>
      </div>
    `;
  }).join('');
}

function getStagePillClass(stage) {
  if (!stage) return 'pill-allocated';
  const s = String(stage).toLowerCase();
  if (s.includes('restock') || s.includes('return') || s.includes('closed')) return 'pill-restocked';
  if (s.includes('delivered') || s.includes('verified') || s.includes('ground')) return 'pill-verified';
  if (s.includes('transit') || s.includes('dispatch') || s.includes('convoy')) return 'pill-in-transit';
  if (s.includes('shortage') || s.includes('flagged') || s.includes('discrepancy')) return 'pill-shortage';
  return 'pill-allocated';
}

// FUNCTION 2: RESOURCE LIFECYCLE TRACING (Approved → Dispatched → Received → Audited → Returned)
function renderAreaTracing(lifecycles) {
  const container = document.getElementById('areaTracingContainer');
  if (!container) return;

  const filtered = activeAreaFilter === 'ALL'
    ? lifecycles
    : lifecycles.filter(l => (l.area === activeAreaFilter || l.village === activeAreaFilter || l.name === activeAreaFilter));

  if (filtered.length === 0) {
    container.innerHTML = `<div style="text-align: center; color: #64748b; padding: 30px;">No lifecycle traces found for selected filter.</div>`;
    return;
  }

  container.innerHTML = filtered.map(item => {
    const areaName = item.area || item.village || item.name || 'Flood Sector';
    const district = item.district || item.block || 'Kamrup';
    const severity = item.severity || 'Critical';
    const pop = (item.pop || item.population || 0).toLocaleString();
    const river = item.river || 'Saura River (Purnia)';
    const stage = item.currentStage || item.stageLabel || 'Allocated';

    const s1 = item.stages && item.stages.pin;
    const s2 = item.stages && item.stages.allocation;
    const s3 = item.stages && item.stages.dispatch;
    const s4 = item.stages && item.stages.verification;
    const s5 = item.stages && item.stages.restock;

    return `
      <div class="lifecycle-card anim-card" style="margin-bottom: 18px; border-left: 4px solid #0284c7;">
        <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #e2e8f0; padding-bottom: 10px; margin-bottom: 14px;">
          <div>
            <h3 style="margin: 0; font-size: 16px; color: #0f172a; display: flex; align-items: center; gap: 8px;">
              <i class="fas fa-location-pin" style="color:#dc2626;"></i>
              ${areaName} Sector
              <span class="lifecycle-pill ${getStagePillClass(stage)}">${stage}</span>
            </h3>
            <div style="font-size: 11px; color: #64748b; margin-top: 3px;">
              District: <b>${district}</b> • Severity: <b style="color:#dc2626;">${severity}</b> • Population: <b>${pop}</b> • River: <b>${river}</b>
            </div>
          </div>
          <button class="btn-mo" style="padding: 6px 12px; font-size: 11.5px;" onclick="window.inspectSectorByName('${areaName}')">
            <i class="fas fa-crosshairs"></i> Inspect Details
          </button>
        </div>

        <!-- 5-STAGE COMPLETE LIFECYCLE STEPPER -->
        <div class="lifecycle-stepper-wrap">
          <div class="lifecycle-step ${s1 ? 'completed' : 'pending'}">
            <div class="step-circle"><i class="fas fa-map-pin"></i></div>
            <div class="step-title">1. Approved</div>
            <div class="step-subtitle">Authority Requisition</div>
          </div>
          <div class="lifecycle-step ${s2 ? 'completed' : 'pending'}">
            <div class="step-circle"><i class="fas fa-hand-holding-hand"></i></div>
            <div class="step-title">2. Dispatched</div>
            <div class="step-subtitle">Godown Convoy</div>
          </div>
          <div class="lifecycle-step ${s3 ? 'completed' : (s2 ? 'active' : 'pending')}">
            <div class="step-circle"><i class="fas fa-clipboard-check"></i></div>
            <div class="step-title">3. Received</div>
            <div class="step-subtitle">Ground Intake</div>
          </div>
          <div class="lifecycle-step ${s4 ? 'completed' : (s3 ? 'active' : 'pending')}">
            <div class="step-circle"><i class="fas fa-scale-balanced"></i></div>
            <div class="step-title">4. Audited</div>
            <div class="step-subtitle">Reconciliation Checked</div>
          </div>
          <div class="lifecycle-step ${s5 ? 'completed' : (s4 ? 'active' : 'pending')}">
            <div class="step-circle"><i class="fas fa-rotate-left"></i></div>
            <div class="step-title">5. Returned</div>
            <div class="step-subtitle">Physical Inventory Restocked</div>
          </div>
        </div>

        <!-- ORIGINAL RECORDS & TIMESTAMPS -->
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px; margin-top: 10px; font-size: 11px;">
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px;">
            <strong style="color: #0284c7; display: block; margin-bottom: 4px;">📍 Stage 1: Authority Approval</strong>
            <div>Allocated: <b>${item.resourcesAllocated || 'Pending'}</b></div>
            <div>Order ID: <b>${item.allocId || 'ALC-565'}</b></div>
            <div>Handover Lead: <b>${item.designatedLead || 'NDRF 1st Bn'}</b></div>
          </div>

          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px;">
            <strong style="color: #d97706; display: block; margin-bottom: 4px;">🚚 Stage 2: Warehouse Dispatch</strong>
            <div>Gate-Pass: <b>${item.dispatchRef || 'DSP-2026-932'}</b></div>
            <div>Loaded: <b>${item.resourcesDispatched || 'Awaiting Loading'}</b></div>
            <div>Vehicle: <b>${item.vehicle || 'Heavy Truck AS-01-EC-4210'}</b></div>
            <div>Driver: <b>${item.driver || 'Rajesh Das (+91 98640-21943)'}</b></div>
          </div>

          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px;">
            <strong style="color: #16a34a; display: block; margin-bottom: 4px;">✅ Stage 3: Ground Receipt</strong>
            <div>Verified: <b>${item.resourcesReceived || 'En Route'}</b></div>
            <div>Officer: <b>Bhaskar Jyoti Das (Ground Officer)</b></div>
            <div>Status: <b>${item.groundVerificationStatus || 'Pending Intake'}</b></div>
            <div>Variance: ${item.shortageCount > 0 ? `<b style="color:#dc2626;">-${item.shortageCount} Short</b>` : '<b style="color:#16a34a;">0 Short</b>'}, ${item.damagedCount > 0 ? `<b style="color:#d97706;">${item.damagedCount} Dmg</b>` : '0 Dmg'}</div>
          </div>

          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px;">
            <strong style="color: #4338ca; display: block; margin-bottom: 4px;">⚖️ Stage 4: DEOC Audit</strong>
            <div>Audit Status: <b style="color:#0284c7;">${item.auditStatus || 'Reconciled'}</b></div>
            <div>Escalation: ${item.hasEscalation ? '⚠️ Escalated to DDMA' : 'Zero Mismatch'}</div>
            <div>Ledger: Matched</div>
          </div>

          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px;">
            <strong style="color: #7c3aed; display: block; margin-bottom: 4px;">🔄 Stage 5: Return Restock</strong>
            <div>Condition: ${s5 ? 'Units Reconciled to Stock' : (s4 ? 'Cleared for Return' : 'Operation Active')}</div>
            <div>Intake Bay: WH-MIRZA</div>
          </div>
        </div>

        <!-- SECTOR AUDIT ACTION STRIP -->
        <div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 10px; padding-top: 8px; border-top: 1px dashed #e2e8f0; flex-wrap: wrap;">
          <button class="btn-mo" style="padding: 4px 12px; font-size: 11px; background: #0284c7; color: #fff;" onclick="window.requestDeliveryEvidence('${areaName}', '${item.dispatchRef}')">
            <i class="fas fa-file-shield"></i> Request Evidence (साक्ष्य मांगें)
          </button>
          <button class="btn-mo" style="padding: 4px 12px; font-size: 11px;" onclick="window.requestDiscrepancyClarification('${areaName}', '${item.dispatchRef}', 'Dispatch and delivery reconciliation')">
            <i class="fas fa-question-circle"></i> Direct Clarification
          </button>
          <button class="btn-mo" style="padding: 4px 12px; font-size: 11px;" onclick="window.inspectSectorByName('${areaName}')">
            <i class="fas fa-crosshairs"></i> Telemetry Details
          </button>
        </div>
      </div>
    `;
  }).join('');
}

// FUNCTION 3: LIVE SECTOR VERIFICATION & CASE-CLOSE PIPELINE
function renderReconciliationTable(lifecycles = [], returns = []) {
  const tbody = document.getElementById('reconcileTableBody');
  if (!tbody) return;

  const activeItems = (lifecycles || []).filter(lc => {
    const areaName = lc.village || lc.area || '';
    return activeAreaFilter === 'ALL' || areaName === activeAreaFilter;
  });

  if (activeItems.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: #64748b; padding: 24px;">No active flood sectors in verification pipeline.</td></tr>`;
    return;
  }

  tbody.innerHTML = activeItems.map(lc => {
    const areaName = lc.village || lc.area || 'Sector';
    const ret = (returns || []).find(r => (r.area || '').toLowerCase() === areaName.toLowerCase());
    const groundRetOk = Boolean(ret?.ground?.isVerified === true);
    const godownRetOk = Boolean(ret?.godown?.isVerified === true);
    const canClose = Boolean(groundRetOk && godownRetOk && !ret?.caseClosed);

    return `
      <tr>
        <td><strong style="color:#0284c7; cursor:pointer;" onclick="window.inspectSectorByName('${areaName.replace(/'/g, "\\'")}')">${areaName}</strong></td>
        <td>${lc.resourcesAllocated || 'Pending'}</td>
        <td>${lc.resourcesDispatched || 'Pending'}</td>
        <td><span class="badge ${lc.stages?.verification ? 'badge-good' : 'badge-transit'}">${lc.groundVerificationStatus || 'Pending'}</span></td>
        <td><span class="badge ${groundRetOk ? 'badge-good' : 'badge-transit'}">${groundRetOk ? 'Verified' : 'Pending'}</span></td>
        <td><span class="badge ${godownRetOk ? 'badge-good' : 'badge-transit'}">${godownRetOk ? 'Verified & Restocked' : (groundRetOk ? 'Awaiting Godown' : 'Locked')}</span></td>
        <td>
          ${canClose
            ? `<button type="button" class="btn-mo" style="background:#16a34a; color:#fff; border-color:#15803d; padding:4px 10px; font-size:11px;" onclick="window.switchMonitorTab('returns', document.querySelector('[data-tab=returns]'))"><i class="fas fa-stamp"></i> Ready to Close →</button>`
            : `<span class="badge badge-transit">${groundRetOk ? 'Awaiting Godown Verify' : 'Awaiting Ground Return'}</span>`
          }
        </td>
      </tr>
    `;
  }).join('');
}

// FUNCTION 4: DISCREPANCY MANAGEMENT (Only active unresolved shortages; resolved/closed disappear)
function renderDiscrepancies(discrepancies) {
  const container = document.getElementById('fullDiscrepancyGrid');
  if (!container) return;

  const activeDisc = (discrepancies || []).filter(d => d && d.status !== 'Closed' && d.status !== 'Resolved');
  if (activeDisc.length === 0) {
    container.innerHTML = `<div style="grid-column: 1 / -1; text-align: center; color: #16a34a; padding: 30px; font-weight:600;">✅ No active supply discrepancies or shortages recorded! All consignments reconciled.</div>`;
    return;
  }

  container.innerHTML = activeDisc.map(d => {
    const dest = d.destination || d.area || 'Field Sector';
    const itemDesc = d.item || d.resource || 'Discrepancy Flagged';
    const status = d.status || 'Open';

    return `
      <div class="audit-card tone-alert anim-card" style="padding: 14px; border-left: 4px solid #dc2626;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom: 8px;">
          <div>
            <strong style="font-size: 13.5px; color: #0f172a;">${dest} • ${itemDesc}</strong>
            <div style="font-size: 10.5px; color: #64748b;">Ref: <b>${d.dispatchId || d.allocId}</b> • Escort: <b>${d.leadOfficer || 'NDRF'}</b></div>
          </div>
          <span class="status-pill ${getStatusPillClass(status)}">${status}</span>
        </div>

        <div style="font-size: 11.5px; color: #475569; margin-bottom: 10px; line-height: 1.45; background: #fff5f5; padding: 8px 10px; border-radius: 8px; border: 1px solid #fed7d7;">
          <div><b>Issue:</b> ${d.issue || 'Mismatch between warehouse dispatch and field intake count'}</div>
          <div><b>Investigator:</b> ${d.reportedBy || 'Ground Officer Field Intake Audit'}</div>
          ${d.notes ? `<div><b>Audit Notes:</b> ${d.notes}</div>` : ''}
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap: 8px; border-top: 1px solid #e2e8f0; padding-top: 10px;">
          <div style="display:flex; align-items:center; gap: 6px;">
            <span style="font-size: 11px; font-weight: 700; color: #475569;">Update Status:</span>
            <select
              style="padding: 3px 8px; font-size: 11px; border-radius: 6px; border: 1px solid #cbd5e1; outline:none;"
              onchange="window.changeDiscrepancyStatus('${d.id}', this.value)"
            >
              <option value="Open" ${status === 'Open' ? 'selected' : ''}>Open</option>
              <option value="Under Review" ${status === 'Under Review' ? 'selected' : ''}>Under Review</option>
              <option value="Clarification Requested" ${status === 'Clarification Requested' ? 'selected' : ''}>Clarification Requested</option>
              <option value="Escalated" ${status === 'Escalated' ? 'selected' : ''}>Escalated</option>
              <option value="Resolved" ${status === 'Resolved' ? 'selected' : ''}>Resolved</option>
              <option value="Closed" ${status === 'Closed' ? 'selected' : ''}>Closed</option>
            </select>
          </div>

          <div style="display:flex; gap: 6px;">
            <button class="btn-mo" style="padding: 4px 10px; font-size: 11px;" onclick="window.requestDiscrepancyClarification('${dest}', '${d.dispatchId || d.allocId}', '${d.issue}')">
              <i class="fas fa-question-circle"></i> Ask Clarification
            </button>
            <button class="btn-mo" style="background:#dc2626; color:#fff; border-color:#b91c1c; padding: 4px 10px; font-size: 11px;" onclick="window.escalateDiscrepancy('${d.id}', '${dest}', '${d.issue}')">
              <i class="fas fa-bullhorn"></i> Escalate to DC
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function getStatusPillClass(status) {
  const s = String(status).toLowerCase();
  if (s.includes('open')) return 'status-open';
  if (s.includes('review')) return 'status-under-review';
  if (s.includes('clarification')) return 'status-clarification';
  if (s.includes('escalated')) return 'status-escalated';
  if (s.includes('resolved')) return 'status-resolved';
  return 'status-closed';
}

export async function changeDiscrepancyStatus(id, newStatus) {
  showToast(`Updating discrepancy status to ${newStatus}...`, 'info');
  await updateDiscrepancyStatusApi({ id, status: newStatus });
  showToast(`Status updated to ${newStatus}`, 'success');
}

export function requestDiscrepancyClarification(area, ref, issue) {
  switchMonitorTab('dashboard', document.querySelector('[data-tab=dashboard]'));
  toggleCommsMode('direct');
  switchChatChannel('godown', document.querySelector('[onclick*="godown"]'));
  insertQuickChat(`[AUDIT CLARIFICATION REQUIRED] Re: ${ref} for ${area} sector. Please provide justification and warehouse gate log for reported shortage: ${issue}`);
  showToast('Switched to Godown channel with pre-filled clarification prompt.', 'info');
}

export async function escalateDiscrepancy(id, area, issue) {
  showToast(`Escalating discrepancy for ${area} to District Authority...`, 'info');
  await escalateDiscrepancyApi({
    id,
    area,
    destination: area,
    issue: issue || 'Supply mismatch flagged on audit',
    priority: 'Critical',
    action: 'Executive Authority Audit Clarification'
  });
  showToast(`Discrepancy for ${area} successfully escalated to DC!`, 'success');
}

// FUNCTION 5: RETURN & RESOURCE AUDIT (Individual Ground Officer & Godown Verifications + Case Closure)
function renderReturns(returns) {
  const cardsGrid = document.getElementById('returnAuditCardsGrid');
  const tbody = document.getElementById('returnAuditBody');

  const activeReturns = (returns || []).filter(r => !r.caseClosed && r.status !== 'Closed' && r.status !== 'Closed & Audited');
  const filtered = activeReturnSectorFilter === 'ALL'
    ? activeReturns
    : activeReturns.filter(r => (r.area === activeReturnSectorFilter || r.village === activeReturnSectorFilter));

  if (cardsGrid) {
    if (!filtered || filtered.length === 0) {
      cardsGrid.innerHTML = `<div style="grid-column:1/-1; text-align: center; color: #64748b; padding: 24px; background:#fff; border-radius:12px; border:1px dashed #cbd5e1;">No active post-operation return cases pending audit.</div>`;
    } else {
      cardsGrid.innerHTML = filtered.map(ret => {
        const isClosed = Boolean(ret.caseClosed || ret.status === 'Closed');
        const ground = ret.ground || {};
        const godown = ret.godown || {};
        const isGroundOk = Boolean(ground.isVerified === true);
        const isGodownOk = Boolean(godown.isVerified === true);
        const bothOk = isGroundOk && isGodownOk;
        const canClose = Boolean(bothOk && !isClosed);

        return `
          <div class="return-case-card" style="border-left: 5px solid ${isClosed ? '#15803d' : (bothOk ? '#0284c7' : '#f59e0b')};">
            <!-- Case Header -->
            <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
              <div>
                <h3 style="margin:0; font-size:14px; color:#0f172a; display:flex; align-items:center; gap:8px;">
                  <i class="fas fa-location-dot" style="color:#0284c7;"></i>
                  ${ret.area} Post-Operation Return Case
                </h3>
                <span style="font-size:11px; color:#64748b;">
                  Case ID: <b>${ret.caseId}</b> • Dispatched Consignment: <b>${ret.dispatchedSummary || ret.resource}</b>
                </span>
              </div>
              <div>
                ${isClosed
                  ? `<span class="badge-case-closed"><i class="fas fa-circle-check"></i> Case Closed & Audited</span>`
                  : (bothOk
                      ? `<span class="badge-dual-verified"><i class="fas fa-check-double"></i> Dual Verified (Ready to Close)</span>`
                      : `<span class="status-pill status-under-review"><i class="fas fa-hourglass-half"></i> Awaiting Full Verification</span>`
                    )
                }
              </div>
            </div>

            <!-- Itemized Consignment Dispatch vs Return Condition Audit -->
            <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 10px; margin: 8px 0;">
              <strong style="font-size: 11px; color: #334155; display: block; margin-bottom: 5px;">
                <i class="fas fa-boxes-stacked" style="color: #0284c7;"></i> Itemized Consignment Dispatch vs Return Condition Breakdown:
              </strong>
              <div style="display: flex; flex-direction: column; gap: 4px;">
                ${(ret.items || []).map(it => `
                  <div style="display: flex; justify-content: space-between; align-items: center; font-size: 11px; padding: 4px 8px; background: #f8fafc; border-radius: 5px; border: 1px solid #f1f5f9; flex-wrap: wrap; gap: 4px;">
                    <div>
                      <b>${it.name}</b> <span style="color:#64748b;">(Dispatched: <b>${it.dispatched}</b>)</span>
                    </div>
                    <div style="display: flex; gap: 10px; align-items: center;">
                      <span style="color:#15803d; font-weight:700;"><i class="fas fa-person-military-rifle"></i> Field: ${it.groundStatus}</span>
                      <span style="color:#0284c7; font-weight:700;"><i class="fas fa-warehouse"></i> Warehouse: ${it.godownStatus}</span>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>

            <!-- Dual-Verification Grid: Ground Officer vs Central Godown -->
            <div class="dual-verif-grid">
              <!-- Box 1: Ground Officer Field Handover -->
              <div class="verif-box verif-ground">
                <div class="verif-header-title" style="color:#166534;">
                  <i class="fas fa-person-military-rifle"></i> 1. Ground Officer Field Verification
                </div>
                <div style="font-size:11px; color:#1e293b; margin-bottom:4px;">
                  Officer: <b>${ground.officer || 'Bhaskar Jyoti Das (Ground Officer)'}</b>
                </div>
                <div class="verif-counts-row">
                  <span class="verif-count-pill good"><i class="fas fa-check"></i> Good: ${ground.good || 0}</span>
                  <span class="verif-count-pill damaged"><i class="fas fa-triangle-exclamation"></i> Damaged: ${ground.damaged || 0}</span>
                  <span class="verif-count-pill missing"><i class="fas fa-xmark"></i> Missing: ${ground.missing || 0}</span>
                </div>
                <div style="font-size:10.5px; color:#475569; font-style:italic; margin-top:4px;">
                  "${ground.remarks || 'Field relief assets accounted for and released to convoy.'}"
                </div>
                <div style="font-size:10px; color:${isGroundOk ? '#15803d' : '#d97706'}; font-weight:700; margin-top:6px;">
                  Status: ${ground.status || 'Pending Ground Return Verify'} • ${ground.time || 'Pending'}
                </div>
              </div>

              <!-- Box 2: Central Godown Warehouse Intake -->
              <div class="verif-box verif-godown">
                <div class="verif-header-title" style="color:#0369a1;">
                  <i class="fas fa-warehouse"></i> 2. Central Godown Warehouse Intake
                </div>
                <div style="font-size:11px; color:#1e293b; margin-bottom:4px;">
                  Manager: <b>${godown.manager || 'Pending Warehouse Verify'}</b>
                </div>
                <div class="verif-counts-row">
                  <span class="verif-count-pill good"><i class="fas fa-check"></i> Restocked: ${godown.good || 0}</span>
                  <span class="verif-count-pill damaged"><i class="fas fa-triangle-exclamation"></i> Damaged: ${godown.damaged || 0}</span>
                  <span class="verif-count-pill missing"><i class="fas fa-xmark"></i> Missing: ${godown.missing || 0}</span>
                </div>
                <div style="font-size:10.5px; color:#475569; font-style:italic; margin-top:4px;">
                  "${godown.notes || 'Waiting for Ground & Warehouse verification.'}"
                </div>
                <div style="font-size:10px; color:${isGodownOk ? '#0284c7' : '#d97706'}; font-weight:700; margin-top:6px;">
                  Status: ${godown.status || 'Pending Godown Verify'} • ${godown.time || 'Pending'}
                </div>
              </div>
            </div>

            <!-- Footer: Variance & Two-Stage Case Close Gate -->
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; padding-top:8px; border-top:1px dashed #e2e8f0; margin-top:6px;">
              <div style="font-size:11.5px;">
                <b>Audit Variance:</b> ${ret.variance === 0
                  ? `<span style="color:#15803d; font-weight:700;"><i class="fas fa-circle-check"></i> 0 (Matched)</span>`
                  : `<span style="color:#dc2626; font-weight:700;"><i class="fas fa-triangle-exclamation"></i> Variance: ${ret.variance} Units Mismatch</span>`
                }
              </div>

              <div style="display:flex; gap:8px; align-items:center;">
                ${canClose
                  ? `<button type="button" class="btn-close-case" onclick="window.closeReturnAuditCase('${ret.caseId}', '${(ret.area || '').replace(/'/g, "\\'")}')">
                       <i class="fas fa-stamp"></i> Close Case & Sign-Off Audit
                     </button>
                     <button type="button" class="btn-mo" style="padding: 5px 10px; font-size:11px;" onclick="window.requestReturnClarification('${(ret.area || '').replace(/'/g, "\\'")}')">
                       <i class="fas fa-question-circle"></i> Ask Clarification
                     </button>`
                  : `<span style="display:inline-flex; align-items:center; gap:6px; padding:6px 11px; border-radius:6px; background:#fffbeb; color:#92400e; border:1px solid #fcd34d; font-size:11px; font-weight:700;">
                       <i class="fas fa-lock"></i> ${isGroundOk ? 'Awaiting Godown Restock Verify to Unlock Close Case' : 'Awaiting Ground Return Verify & Godown Verify to Unlock Close Case'}
                     </span>`
                }
              </div>
            </div>
          </div>
        `;
      }).join('');
    }
  }

  if (tbody) {
    if (!filtered || filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: #64748b; padding: 18px;">No return cases recorded.</td></tr>`;
      return;
    }
    tbody.innerHTML = filtered.map(ret => {
      const isClosed = Boolean(ret.caseClosed || ret.status === 'Closed');
      const ground = ret.ground || {};
      const godown = ret.godown || {};
      return `
        <tr>
          <td>
            <strong>${ret.area}</strong><br/>
            <small style="color:#64748b;">${ret.caseId}</small>
          </td>
          <td>${ret.dispatchedSummary || ret.resource}</td>
          <td>
            <span style="color:#15803d; font-weight:700;">${ground.good || 0} Units Good</span><br/>
            <small style="color:#64748b;">${ground.status || 'Verified'}</small>
          </td>
          <td>
            <span style="color:#0284c7; font-weight:700;">${godown.good || 0} Units Restocked</span><br/>
            <small style="color:#64748b;">${godown.status || 'Restocked'}</small>
          </td>
          <td>
            <span style="color:#d97706;">${(ground.damaged || 0) + (godown.damaged || 0)} Dmg</span> / 
            <span style="color:#dc2626;">${(ground.missing || 0) + (godown.missing || 0)} Miss</span>
          </td>
          <td>
            ${isClosed
              ? `<span class="badge-case-closed"><i class="fas fa-check"></i> Case Closed</span>`
              : `<span class="badge ${ret.variance === 0 ? 'badge-good' : 'badge-transit'}">${ret.status}</span>`
            }
          </td>
        </tr>
      `;
    }).join('');
  }
}

export function filterReturnSector(val) {
  activeReturnSectorFilter = val;
  if (latestMonitoringState) {
    renderReturns(latestMonitoringState.returns || []);
  }
}

export async function closeReturnAuditCase(caseId, area) {
  showToast(`Sealing audit & closing case for ${area}...`, 'info');
  try {
    await closeReturnCaseApi({ caseId, area });
    showToast(`Case ${caseId} for ${area} officially closed, sealed and moved to History!`, 'success');
    await refreshMonitoringData();
    setTimeout(() => {
      const histBtn = document.querySelector('[data-tab=history]');
      if (histBtn && window.switchMonitorTab) {
        window.switchMonitorTab('history', histBtn);
      }
    }, 350);
  } catch (err) {
    console.error('closeReturnAuditCase error:', err);
    showToast(err.message || 'Cannot close case until both Ground Officer and Godown Officer verify.', 'error');
  }
}

export function requestReturnClarification(area) {
  switchMonitorTab('dashboard', document.querySelector('[data-tab=dashboard]'));
  toggleCommsMode('direct');
  switchChatChannel('godown', document.querySelector('[onclick*="godown"]'));
  insertQuickChat(`[RETURN RESTOCK AUDIT] Re: Consignment return for ${area} sector. Please confirm whether all boats and life jackets have been physically verified into warehouse inventory.`);
  showToast(`Switched to Godown channel for ${area} return clarification.`, 'info');
}

export function requestDeliveryEvidence(village, dispatchRef) {
  switchMonitorTab('dashboard', document.querySelector('[data-tab=dashboard]'));
  toggleCommsMode('direct');
  switchChatChannel('ground', document.querySelector('[onclick*="ground"]'));
  insertQuickChat(`[OFFICIAL AUDIT REQUISITION] Re: Consignment ${dispatchRef} for ${village}. Monitoring Officer requests physical delivery intake verification evidence, gate-pass counterfoil, and NDRF handover sign-off.`);
  showToast(`Switched to Ground Officer channel. Evidence request prompt ready.`, 'info');
}

export function filterLogsByAgency(agency) {
  activeLogsAgencyFilter = agency;
  if (latestMonitoringState) {
    renderLogs(latestMonitoringState.logs || []);
  }
}

// FUNCTION 8: USER ACTIVITY & MULTI-AGENCY NOTIFICATION FEED
function renderLogs(logs) {
  const container = document.getElementById('fullActivityLogsGrid');
  if (!container) return;

  const filtered = activeLogsAgencyFilter === 'ALL'
    ? logs
    : logs.filter(l => {
        const portal = (l.portal || '').toLowerCase();
        const agency = activeLogsAgencyFilter.toLowerCase();
        if (agency === 'admin') return portal.includes('admin') || portal.includes('gis');
        if (agency === 'authority') return portal.includes('authority') || portal.includes('ddma');
        if (agency === 'godown') return portal.includes('godown') || portal.includes('warehouse');
        if (agency === 'ground') return portal.includes('ground') || portal.includes('field');
        return true;
      });

  if (filtered.length === 0) {
    container.innerHTML = `<div style="text-align: center; color: #64748b; padding: 30px; background:#fff; border-radius:10px;">No operational activities found for selected agency filter.</div>`;
    return;
  }

  container.innerHTML = filtered.map(l => {
    let portalClass = 'portal-admin';
    let iconClass = 'fa-satellite-dish';
    let badgeColor = '#dc2626';
    let badgeBg = '#fef2f2';

    const p = (l.portal || '').toLowerCase();
    if (p.includes('authority') || p.includes('ddma')) {
      portalClass = 'portal-authority';
      iconClass = 'fa-building-columns';
      badgeColor = '#4338ca';
      badgeBg = '#eef2ff';
    } else if (p.includes('godown') || p.includes('warehouse')) {
      portalClass = 'portal-godown';
      iconClass = 'fa-truck-fast';
      badgeColor = '#0284c7';
      badgeBg = '#f0f9ff';
    } else if (p.includes('ground') || p.includes('field')) {
      portalClass = 'portal-ground';
      iconClass = 'fa-person-military-rifle';
      badgeColor = '#16a34a';
      badgeBg = '#f0fdf4';
    }

    return `
      <div class="log-notif-card ${portalClass}">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom: 6px;">
          <div style="display:flex; align-items:center; gap:6px;">
            <span style="background:${badgeBg}; color:${badgeColor}; font-weight:800; font-size:10.5px; padding:2px 8px; border-radius:5px; display:inline-flex; align-items:center; gap:5px;">
              <i class="fas ${iconClass}"></i> ${l.portal}
            </span>
            <span style="background:#f1f5f9; color:#334155; font-weight:700; font-size:10.5px; padding:2px 7px; border-radius:4px;">
              📍 ${l.area}
            </span>
          </div>
          <span style="color:#64748b; font-size:10px; font-weight:600;">
            <i class="far fa-clock"></i> ${l.time || 'Live'}
          </span>
        </div>

        <div style="font-size: 13px; font-weight: 800; color: #0f172a; margin-bottom: 4px;">
          ${l.action}
        </div>
        <div style="font-size: 11px; color: #64748b; margin-bottom: 4px;">
          Action Lead: <b>${l.actor}</b>
        </div>
        <div style="font-size: 11.5px; color: #334155; line-height: 1.45; margin-bottom: 6px;">
          ${l.detail}
        </div>

        <div class="log-impact-box">
          <i class="fas fa-circle-check" style="color:#16a34a; font-size:12px;"></i>
          <span><b>Area Impact:</b> ${l.impact}</span>
        </div>
      </div>
    `;
  }).join('');
}

// FUNCTION 7: ARCHIVED EMERGENCY CASES & OFFICIAL AUDIT DOSSIERS
function renderHistory(historyCases) {
  const container = document.getElementById('archivedHistoryCardsGrid');
  if (!container) return;

  if (!historyCases || historyCases.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; color: #64748b; padding: 40px 20px; background: #f8fafc; border: 1.5px dashed #cbd5e1; border-radius: 12px;">
        <i class="fas fa-box-archive" style="font-size: 36px; color: #94a3b8; margin-bottom: 12px; display: block;"></i>
        <strong style="font-size: 14.5px; color: #334155;">No Archived Cases in DEOC Ledger Yet</strong>
        <p style="font-size: 11.5px; color: #64748b; max-width: 520px; margin: 8px auto 0 auto; line-height: 1.5;">
          When an affected sector completes all 5 lifecycle stages and is signed off in the Returns tab by the Monitoring Officer, its full tamper-proof case dossier, multi-agency audit chain, and official recovery certificate are archived here permanently.
        </p>
      </div>
    `;
    return;
  }

  container.innerHTML = historyCases.map(c => {
    const p = c.personnel || {};
    const items = c.itemBreakdown || [];

    return `
      <div class="lifecycle-card anim-card" style="border-left: 5px solid #16a34a; background: #ffffff; padding: 18px 20px; box-shadow: 0 4px 14px rgba(0,0,0,0.04); margin-bottom: 14px; border-radius: 12px;">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:10px; border-bottom: 1px solid #e2e8f0; padding-bottom: 12px; margin-bottom: 14px;">
          <div>
            <div style="display:flex; align-items:center; gap:8px; margin-bottom:6px;">
              <span style="background: #fef3c7; border: 1px solid #fde68a; color: #92400e; font-size: 11px; font-weight: 800; padding: 3px 9px; border-radius: 6px; letter-spacing: 0.5px; display: inline-flex; align-items: center; gap: 5px;">
                <i class="fas fa-stamp" style="color: #d97706;"></i> ${c.sealNo || 'DEOC-AUD-SEALED'}
              </span>
              <span style="background: #f0fdf4; border: 1px solid #86efac; color: #166534; font-size: 10.5px; font-weight: 700; padding: 3px 8px; border-radius: 6px; display: inline-flex; align-items: center; gap: 4px;">
                <i class="fas fa-circle-check"></i> Case Closed & Recovered
              </span>
            </div>
            <h3 style="margin: 0; font-size: 16px; color: #0f172a; display: flex; align-items: center; gap: 6px;">
              <i class="fas fa-box-archive" style="color:#16a34a;"></i>
              ${c.area || c.village} Sector Crisis Audit Dossier
            </h3>
            <div style="font-size: 11px; color: #64748b; margin-top: 4px;">
              Case ID: <strong style="color:#0284c7;">${c.caseId}</strong> • Closed On: <strong>${c.closedAt}</strong> • Sign-off Auditor: <strong>${c.closedBy || 'State Monitoring Officer'}</strong>
            </div>
          </div>

          <div style="display:flex; gap:8px;">
            <button type="button" class="btn-mo" style="padding: 6px 12px; font-size: 11.5px; background: #0284c7; color: #fff; border-color: #0284c7;" onclick="window.exportSingleCaseCsv('${c.caseId}')">
              <i class="fas fa-file-csv"></i> Export Certificate (CSV)
            </button>
            <button type="button" class="btn-mo" style="padding: 6px 12px; font-size: 11.5px;" onclick="window.printDossier('${c.caseId}')">
              <i class="fas fa-print"></i> Print SITREP
            </button>
          </div>
        </div>

        <!-- 5-STAGE COMPLETED LIFECYCLE STEPPER (ALL CHECKED) -->
        <div class="lifecycle-stepper-wrap" style="margin-bottom: 14px;">
          <div class="lifecycle-step completed">
            <div class="step-circle"><i class="fas fa-check"></i></div>
            <div class="step-title">1. Flood Pin</div>
            <div class="step-subtitle">Admin GIS Alert</div>
          </div>
          <div class="lifecycle-step completed">
            <div class="step-circle"><i class="fas fa-check"></i></div>
            <div class="step-title">2. Allocation</div>
            <div class="step-subtitle">DDMA Approved</div>
          </div>
          <div class="lifecycle-step completed">
            <div class="step-circle"><i class="fas fa-check"></i></div>
            <div class="step-title">3. Dispatch</div>
            <div class="step-subtitle">Convoy Gate-Pass</div>
          </div>
          <div class="lifecycle-step completed">
            <div class="step-circle"><i class="fas fa-check"></i></div>
            <div class="step-title">4. Ground Receipt</div>
            <div class="step-subtitle">Field Intake Signed</div>
          </div>
          <div class="lifecycle-step completed">
            <div class="step-circle"><i class="fas fa-check"></i></div>
            <div class="step-title">5. Restock Sealed</div>
            <div class="step-subtitle">Warehouse Reconciled</div>
          </div>
        </div>

        <!-- BALANCED RECONCILIATION SUMMARY -->
        <div style="font-size: 11px; font-weight: 700; color: #334155; text-transform: uppercase; margin-bottom: 6px;">
          <i class="fas fa-scale-balanced" style="color: #0284c7;"></i> Final Balanced Resource Reconciliation Ledger (0 Variance):
        </div>
        <div style="overflow-x:auto; margin-bottom: 12px;">
          <table class="item-audit-table" style="width:100%; font-size:11.5px;">
            <thead>
              <tr style="background:#f1f5f9; text-align:left;">
                <th style="padding:6px 10px;">Resource Consignment Item</th>
                <th style="padding:6px 10px;">Approved Quota</th>
                <th style="padding:6px 10px;">Godown Dispatched</th>
                <th style="padding:6px 10px;">Ground Received</th>
                <th style="padding:6px 10px;">Returned / Restocked</th>
                <th style="padding:6px 10px;">Audit Variance</th>
                <th style="padding:6px 10px;">Final Status</th>
              </tr>
            </thead>
            <tbody>
              ${items.map(it => `
                <tr style="border-bottom:1px solid #e2e8f0;">
                  <td style="padding:6px 10px;"><strong>${it.name}</strong></td>
                  <td style="padding:6px 10px;">${it.approved} Units</td>
                  <td style="padding:6px 10px; color:#0369a1; font-weight:700;">${it.dispatched} Units</td>
                  <td style="padding:6px 10px; color:#15803d; font-weight:700;">${it.received} Units</td>
                  <td style="padding:6px 10px; color:#7c3aed; font-weight:700;">${it.returned ?? it.distributed ?? it.received} Units</td>
                  <td style="padding:6px 10px; color:#16a34a; font-weight:800;">✓ 0 Variance</td>
                  <td style="padding:6px 10px;"><span class="badge badge-good" style="font-size:9.5px;">${it.status}</span></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        <!-- MULTI-AGENCY CHAIN OF CUSTODY PARTICIPANTS -->
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; font-size: 11px;">
          <div style="font-weight: 700; color: #475569; margin-bottom: 6px; text-transform: uppercase;">
            <i class="fas fa-users-gear" style="color:#0284c7;"></i> Verified Multi-Agency Participants & Custody Chain:
          </div>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 8px; line-height: 1.4;">
            <div>• <b>Authority:</b> ${p.allocatingAuthority || 'Dr. A. K. Sharma (DM / DDMA)'}</div>
            <div>• <b>Central Godown:</b> ${p.warehouseManager || 'Rajesh Das (WH-MIRZA)'}</div>
            <div>• <b>Convoy Vehicle:</b> ${p.vehicle || 'Heavy Truck AS-01-EC-4210'}</div>
            <div>• <b>Convoy Driver:</b> ${p.convoyDriver || 'Rajesh Das (+91 98640-21943)'}</div>
            <div>• <b>NDRF Escort:</b> ${p.escortOfficer || 'NDRF (1st Bn) - Inspector Rajesh Kalita'}</div>
            <div>• <b>Ground Officer:</b> ${p.groundOfficer || 'Bhaskar Jyoti Das (GO-KAM-04)'}</div>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

export function exportAllHistoryCsv() {
  const state = getCurrentMonitoringState();
  const history = state.history || [];
  if (history.length === 0) {
    showToast('No archived cases to export yet.', 'info');
    return;
  }
  let csv = 'Case ID,Seal Number,Area / Sector,Status,Closed At,Closed By,Allocating Authority,Warehouse Manager,NDRF Escort,Ground Officer,Audit Notes\n';
  history.forEach(c => {
    const p = c.personnel || {};
    csv += `"${c.caseId}","${c.sealNo || ''}","${c.area || c.village}","${c.status}","${c.closedAt}","${c.closedBy || ''}","${p.allocatingAuthority || ''}","${p.warehouseManager || ''}","${p.escortOfficer || ''}","${p.groundOfficer || ''}","${(c.notes || '').replace(/"/g, '""')}"\n`;
  });
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `DEOC-Archived-Audit-Ledger-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Full DEOC Archived Audit Ledger CSV downloaded.', 'success');
}

export function exportSingleCaseCsv(caseId) {
  const state = getCurrentMonitoringState();
  const c = (state.history || []).find(h => h.caseId === caseId);
  if (!c) {
    showToast(`Case ${caseId} record not found.`, 'error');
    return;
  }
  let csv = `OFFICIAL DEOC DISASTER RECOVERY & AUDIT CERTIFICATE\n`;
  csv += `Case ID,${c.caseId}\n`;
  csv += `Audit Seal No,${c.sealNo || 'DEOC-AUD-SEALED'}\n`;
  csv += `Area / Flood Sector,${c.area || c.village}\n`;
  csv += `Audit Status,${c.status}\n`;
  csv += `Closed Timestamp,${c.closedAt}\n`;
  csv += `Auditor Sign-off,${c.closedBy || 'State Monitoring Officer'}\n\n`;
  csv += `BALANCED RECONCILIATION SUMMARY (0 VARIANCE)\n`;
  csv += `Resource Item,Approved Quota,Godown Dispatched,Ground Received,Returned / Restocked,Variance,Final Status\n`;
  (c.itemBreakdown || []).forEach(it => {
    csv += `"${it.name}",${it.approved},${it.dispatched},${it.received},${it.returned ?? it.distributed ?? it.received},0,"${it.status}"\n`;
  });
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Audit-Certificate-${c.caseId}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast(`Official Audit Certificate for ${c.area || caseId} downloaded!`, 'success');
}

export function printDossier(caseId) {
  window.print();
}

export function downloadSpecificReport(type) {
  showToast(`Generating ${type.toUpperCase()} official audit report (CSV)...`, 'info');
  const state = getCurrentMonitoringState();
  exportSitrepCsv(state);
  showToast(`${type.toUpperCase()} report downloaded successfully.`, 'success');
}

// FUNCTION 10: NOTIFICATIONS & ESCALATION STREAM
function renderNotifications(notifications) {
  const container = document.getElementById('notificationsFeed');
  const badgeEl = document.getElementById('notifBadgeCount');
  if (!container) return;

  if (badgeEl) badgeEl.innerText = `${notifications.length} Active`;

  if (notifications.length === 0) {
    container.innerHTML = `<div style="text-align: center; color: #94a3b8; font-size: 11px; padding: 14px;">No critical notifications. All sectors clear.</div>`;
    return;
  }

  container.innerHTML = notifications.map(n => {
    const isRed = n.severity === 'ALERT';
    const isWarn = n.severity === 'WARNING';
    const cls = isRed ? 'alert-red' : (isWarn ? 'alert-warn' : '');

    return `
      <div class="notification-item ${cls}">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom: 2px;">
          <strong style="color: ${isRed ? '#b91c1c' : '#0f172a'}; font-size: 11.5px;">${n.title}</strong>
          <span style="font-size: 9px; color: #64748b;">${n.time}</span>
        </div>
        <div style="color: #475569; font-size: 10.5px; line-height: 1.35;">${n.detail}</div>
      </div>
    `;
  }).join('');
}

function renderInspector(state) {
  const container = document.getElementById('inspectorContent');
  if (!container) return;

  const lifecycles = state.lifecycles || [];
  if (!selectedSectorName && lifecycles.length > 0) {
    selectedSectorName = lifecycles[0].area || lifecycles[0].village || lifecycles[0].name;
  }

  if (!selectedSectorName) {
    container.innerHTML = `<div style="color: #64748b; text-align: center; padding: 16px;">Tap any sector to inspect its telemetry.</div>`;
    return;
  }

  const areaLife = lifecycles.find(l => (l.area === selectedSectorName || l.village === selectedSectorName || l.name === selectedSectorName));

  const pop = (areaLife && (areaLife.pop || areaLife.population)) || 2200;
  const stage = (areaLife && (areaLife.currentStage || areaLife.stageLabel)) || 'Inundation Surveillance';
  const river = (areaLife && areaLife.river) || 'Brahmaputra Basin';
  const escort = (areaLife && (areaLife.designatedLead || areaLife.leadOfficer)) || 'NDRF (1st Bn)';
  const dispatchRef = (areaLife && areaLife.dispatchRef) || 'DSP-2026-932';

  container.innerHTML = `
    <div style="background: #f8fafc; border: 1.5px solid #bae6fd; border-radius: 12px; padding: 12px;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom: 8px;">
        <strong style="font-size: 14px; color: #0f172a;">${selectedSectorName}</strong>
        <span class="lifecycle-pill ${getStagePillClass(stage)}">${stage}</span>
      </div>
      <div style="font-size: 11px; color: #475569; line-height: 1.6;">
        <div>👥 Population at Risk: <b>${pop.toLocaleString()} Citizens</b></div>
        <div>🌊 Associated River: <b>${river}</b></div>
        <div>🛡️ Designated Escort: <b>${escort}</b></div>
        <div>📦 Dispatch Ref: <b>${dispatchRef}</b></div>
      </div>
      <div style="margin-top: 10px; display:flex; gap: 6px;">
        <button class="btn-mo" style="flex:1; padding: 5px 8px; font-size: 11px; background:#0284c7; color:#fff;" onclick="window.switchMonitorTab('tracing', document.querySelector('[data-tab=tracing]')); window.filterTracingArea('${selectedSectorName}');">
          Trace Full Journey
        </button>
      </div>
    </div>
  `;
}

function renderRiverTelemetry() {
  const container = document.getElementById('riverTelemetryList');
  if (!container) return;

  const sampleRivers = INDIA_RIVER_SYSTEMS.slice(0, 3);
  container.innerHTML = sampleRivers.map(r => {
    const cur = Number(r.current || r.currentLevel || 71.4);
    const dng = Number(r.danger || r.dangerLevel || 70.8);
    const isBreached = cur >= dng;
    return `
      <div class="river-telemetry-row">
        <div>
          <strong style="color: #0f172a;">${r.name}</strong>
          <div style="color: #64748b; font-size: 9.5px;">Level: <b>${cur}m</b> (Danger: ${dng}m)</div>
        </div>
        <span style="font-size: 9.5px; font-weight: 700; padding: 2px 6px; border-radius: 999px; background: ${isBreached ? '#fee2e2' : '#dcfce7'}; color: ${isBreached ? '#b91c1c' : '#15803d'};">
          ${isBreached ? 'DANGER BREACH' : 'PASSABLE'}
        </span>
      </div>
    `;
  }).join('');
}

// ---------------------------------------------------------------------------
// CHAT & BROADCAST ENGINE
// ---------------------------------------------------------------------------
export function switchChatChannel(channel, el) {
  activeChatChannel = channel;
  document.querySelectorAll('.channel-tab').forEach(t => t.classList.remove('active'));
  if (el) el.classList.add('active');

  const titleEl = document.getElementById('centerChatChannelTitle');
  if (titleEl) {
    const channelNames = {
      ground: 'Ground Officer (Field Units)',
      godown: 'Central Godown Manager',
      authority: 'District Authority Control Room',
      admin: 'State Admin (GIS Command)',
      all: 'Common Broadcast to All Portals'
    };
    titleEl.innerText = `Active Channel: ${channelNames[channel] || channel}`;
  }

  const state = getCurrentMonitoringState();
  renderChatFeed(state.chats || []);
}

function renderChatFeed(chats = []) {
  const feed = document.getElementById('centerChatFeed');
  if (!feed) return;

  let filtered = [];
  if (Array.isArray(chats)) {
    filtered = activeChatChannel === 'all'
      ? chats
      : chats.filter(c => c.channel === activeChatChannel || c.toRole === activeChatChannel || c.fromRole === activeChatChannel);
  } else if (typeof chats === 'object' && chats !== null) {
    filtered = chats[activeChatChannel] || [];
  }

  if (filtered.length === 0) {
    feed.innerHTML = `<div style="text-align: center; color: #94a3b8; font-size: 11px; padding: 30px;">No messages in this channel yet. Type an official directive below.</div>`;
    return;
  }

  feed.innerHTML = filtered.map(msg => {
    const sender = msg.from || msg.sender || 'State DEOC Monitor';
    const role = msg.fromRole || msg.senderRole || 'monitoring';
    const isMonitor = role.toLowerCase().includes('monitor') || role.toLowerCase().includes('audit');
    const isDirect = msg.isDirect || (msg.toRole && msg.toRole !== 'all' && msg.channel !== 'all');
    const time = msg.timestamp || msg.time || 'Live';

    const typeBadge = isDirect
      ? `<span style="display:inline-block; margin-top:4px; font-size: 8.5px; font-weight: 800; background: #ede9fe; color: #6d28d9; padding: 2px 7px; border-radius: 4px; border: 1px solid #ddd6fe;"><i class="fas fa-lock"></i> 🔒 PERSONAL DIRECT (TO: ${(msg.toRole || 'DIRECT').toUpperCase()})</span>`
      : `<span style="display:inline-block; margin-top:4px; font-size: 8.5px; font-weight: 800; background: #fef3c7; color: #b45309; padding: 2px 7px; border-radius: 4px; border: 1px solid #fde68a;"><i class="fas fa-bullhorn"></i> 📢 COMMON BROADCAST</span>`;

    return `
      <div style="
        background: ${isMonitor ? '#f0f9ff' : '#ffffff'};
        border: 1px solid ${isMonitor ? '#bae6fd' : (isDirect ? '#ddd6fe' : '#fde68a')};
        border-left: 4px solid ${isMonitor ? '#0284c7' : (isDirect ? '#7c3aed' : '#f59e0b')};
        border-radius: 8px;
        padding: 9px 12px;
        font-size: 11.5px;
        line-height: 1.45;
      ">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom: 4px;">
          <strong style="color: ${isMonitor ? '#0369a1' : '#0f172a'}; font-size: 12px;">${sender}</strong>
          <span style="font-size: 9.5px; color: #94a3b8;">${time}</span>
        </div>
        <div style="color: #334155; margin-bottom: 4px;">${msg.message || msg.text || ''}</div>
        <div>${typeBadge}</div>
      </div>
    `;
  }).join('');

  feed.scrollTop = feed.scrollHeight;
}

export function insertQuickChat(text) {
  const input = document.getElementById('centerChatMessageInput');
  if (input) {
    input.value = text;
    input.focus();
  }
}

export async function sendChatMessage(e) {
  if (e && e.preventDefault) e.preventDefault();
  const input = document.getElementById('centerChatMessageInput');
  if (!input || !input.value.trim()) return;

  const msgText = input.value.trim();
  input.value = '';

  const isDirect = activeChatChannel !== 'all';
  await sendMonitoringChatMessage({
    channel: activeChatChannel,
    toRole: activeChatChannel,
    from: 'S. N. Bora (State Monitoring Officer - DEOC)',
    fromRole: 'monitoring',
    sender: 'S. N. Bora (State Monitoring Officer - DEOC)',
    senderRole: 'monitoring',
    message: msgText,
    badge: isDirect ? 'PERSONAL DIRECT' : 'COMMON BROADCAST'
  });

  showToast(`Official message sent (${isDirect ? 'Direct' : 'Broadcast'}).`, 'success');
}

export async function publishPinnedAnnouncement(e) {
  if (e && e.preventDefault) e.preventDefault();
  const titleInput = document.getElementById('announcementTitleInput');
  const msgInput = document.getElementById('announcementMessageInput');
  const sevInput = document.getElementById('announcementSeverityInput');

  if (!titleInput || !msgInput) return;
  const title = titleInput.value.trim();
  const message = msgInput.value.trim();
  const severity = (sevInput && sevInput.value) || 'CRITICAL';

  if (!title || !message) {
    showToast('Please enter both title and message for the announcement.', 'error');
    return;
  }

  showToast('Publishing and pinning announcement across all portals...', 'info');
  const res = await publishBroadcastAnnouncementApi({
    title,
    message,
    severity,
    scope: 'ALL',
    pinned: true,
    author: 'State Monitoring Officer (MO-DEOC-02)'
  });

  if (res) {
    titleInput.value = '';
    msgInput.value = '';
    showToast('🚨 Directive pinned across all 5 portals and public!', 'success');
  }
}

export async function unpinAnnouncement(id) {
  showToast('Unpinning announcement...', 'info');
  await unpinBroadcastAnnouncementApi(id);
  showToast('Announcement unpinned and removed from portals.', 'info');
}

function renderActiveAnnouncements(announcements = []) {
  const container = document.getElementById('activeAnnouncementsList');
  if (!container) return;

  const active = announcements.filter(a => a.pinned);
  if (active.length === 0) {
    container.innerHTML = `<div style="text-align: center; color: #94a3b8; font-size: 11px; padding: 14px;">No active pinned announcements. Use the form above to pin an emergency directive.</div>`;
    return;
  }

  container.innerHTML = active.map(ann => `
    <div style="background: #ffffff; border: 1.5px solid #fca5a5; border-radius: 8px; padding: 10px 12px; margin-bottom: 8px; display:flex; justify-content:space-between; align-items:center; gap: 10px;">
      <div>
        <div style="display:flex; align-items:center; gap: 6px; margin-bottom: 3px;">
          <span style="background: #dc2626; color: #fff; font-size: 9px; font-weight: 800; padding: 1px 6px; border-radius: 3px;">
            PINNED
          </span>
          <strong style="color: #0f172a; font-size: 12px;">${ann.title}</strong>
        </div>
        <div style="color: #475569; font-size: 11.5px; line-height: 1.4;">${ann.message}</div>
        <div style="color: #94a3b8; font-size: 9.5px; margin-top: 4px;">Published by: <b>${ann.author || 'Monitoring Officer'}</b> • Pinned Everywhere</div>
      </div>
      <button class="btn-mo" style="background:#ffffff; color:#dc2626; border:1px solid #dc2626; padding: 4px 10px; font-size: 11px; flex-shrink: 0;" onclick="window.unpinAnnouncement('${ann.id}')">
        <i class="fas fa-thumbtack-slash"></i> Unpin
      </button>
    </div>
  `).join('');
}

export function exportAuditSitrepReport() {
  showToast('Generating official DEOC Resource Lifecycle SITREP (CSV)...', 'info');
  const state = getCurrentMonitoringState();
  exportSitrepCsv(state);
  showToast('SITREP downloaded successfully!', 'success');
}
