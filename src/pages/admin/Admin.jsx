import { useEffect } from 'react';
import css from './admin.css?inline';
import '../../components/interportalChat.css';
import initAdminPage from './admin.legacy.js';
import { setupRouteGuard } from '../../auth';

// Static markup, created once so React never re-renders over what the page script builds.
const markup = (
  <>
      {/* COMPACT HIGH-DEFINITION COMMAND HERO BANNER (IMAGE 2 BRANDING + IMAGE 1 CONTROLS) */}
      <header className="admin-hero-banner">
        <div className="admin-banner-img-wrap">
          <img src="/img.png" alt="NEERAKSHAK Flood Relief Management System Admin Banner" className="admin-banner-img" />
        </div>
        <div className="admin-banner-vignette"></div>
        <div className="admin-hero-inner">
          <div className="banner-top-bar">
            {/* Image 2 Lockup with "Admin" badge */}
            <div className="hero-brand-lockup">
              <div className="hero-vertical-pillar"></div>
              <div className="hero-brand-content">
                <div className="hero-brand-title-wrap">
                  <h1 className="hero-brand-title">
                    NEERA
                    <span className="hero-brand-cyan">KSHAK</span>
                  </h1>
                  <span className="hero-admin-badge" id="heroBasinBadge">Admin • Bihar (Kosi Basin)</span>
                </div>
                <div className="hero-brand-subtitle">Flood Relief Management System</div>
                <div className="hero-brand-tagline">
                  <span className="tag-italic">Monitor</span>
                  {" "}
                  <span className="tag-dot">•</span>
                  {" "}
                  <span className="tag-italic">Coordinate</span>
                  {" "}
                  <span className="tag-dot">•</span>
                  {" "}
                  <span className="tag-italic tag-cyan">Rescue</span>
                </div>
              </div>
            </div>
            {/* Blended Options from Image 1: Frosted Glass HUD Controls */}
            <div className="hero-action-controls">
              <div className="hero-ctrl-pill">
                <i className="fas fa-location-dot" style={{ color: "#38bdf8" }}></i>
                {" "}
                <select
                  className="hero-district-select"
                  id="heroDistrictSelect"
                  defaultValue="katihar-sadar"
                  onChange={(event) => window.switchMonitoringDistrict && window.switchMonitoringDistrict(event.currentTarget.value)}
                >
                  <optgroup id="heroDistrictOptgroup" label="Bihar — Kosi River Basin (6 Sectors Assigned)">
                    <option value="katihar-sadar">Katihar Sadar Sector (Kosi River)</option>
                    <option value="kursela-sangam">Kursela Confluence (Kosi &amp; Ganga)</option>
                    <option value="purnia-east">Purnia East Lowland (Saura &amp; Kosi)</option>
                    <option value="birpur-barrage">Birpur Barrage Sector (Kosi Main Barrage)</option>
                    <option value="saharsa-basin">Saharsa Lowland Belt (Tilyuga &amp; Kosi)</option>
                    <option value="supaul-embankment">Supaul Embankment Sector (Kosi Western Embankment)</option>
                  </optgroup>
                </select>
              </div>
              <div className="hero-ctrl-pill">
                <span className="hero-live-dot"></span>
                {" "}
                <span id="telemetryStatusText">Live Monitoring</span>
              </div>
              {" "}
              <a href="/" className="hero-btn-action hero-btn-public" title="Return to citizen portal">
                <i className="fas fa-arrow-left"></i>
                {" Public Portal "}
              </a>
              {" "}
              <a href="/login?logout=1" onClick={(event) => { event.preventDefault(); if (window.neerakshakLogout) window.neerakshakLogout(); else { try{sessionStorage.clear(); sessionStorage.setItem('neerakshak_logged_out', '1');}catch(e){} window.location.href = '/login?logout=1'; } }} className="hero-btn-action hero-btn-logout" title="Sign out of district session">
                <i className="fas fa-right-from-bracket"></i>
                {" Logout "}
              </a>
            </div>
          </div>
        </div>
      </header>
      {/* 3. MAIN WORKSPACE (LEFT ICON RAIL | CENTER MAP + GRID CARDS | RIGHT PANEL) */}
      <div className="workspace-shell">
        {/* LEFT VERTICAL RAIL: EXTENDED HEIGHT & FLUSH ALIGNMENT */}
        <aside className="left-rail">
          <button className="rail-btn active" onClick={(event) => window.switchTab('map-hub', event.currentTarget)} title="GIS Command Map Viewport">
            <i className="fas fa-map-location-dot"></i>
            {" "}
            <span>{"Map & GIS"}</span>
          </button>
          {" "}
          <button className="rail-btn" onClick={(event) => window.switchTab('areas-grid', event.currentTarget)} title={"Marked Flood Zones & Villages"}>
            <i className="fas fa-draw-polygon"></i>
            {" "}
            <span>Flood Zones</span>
          </button>
          {" "}
          <button className="rail-btn" onClick={(event) => window.switchTab('rivers-weather', event.currentTarget)} title={"River Gauges & Rain Radar"}>
            <i className="fas fa-water"></i>
            {" "}
            <span>Rivers/Rain</span>
          </button>
          {" "}
          <button className="rail-btn" onClick={(event) => window.switchTab('alerts-grid', event.currentTarget)} title="Public Alert Broadcasts">
            <i className="fas fa-bell"></i>
            {" "}
            <span>Alerts</span>
          </button>
          {" "}
          <button className="rail-btn" onClick={(event) => window.switchTab('facilities-grid', event.currentTarget)} title={"Emergency Camps & Facilities"}>
            <i className="fas fa-hospital-user"></i>
            {" "}
            <span>Facilities</span>
          </button>
          {" "}
          <button className="rail-btn" data-tab="interportal-comms" onClick={(event) => window.switchTab('interportal-comms', event.currentTarget)} title="Live Inter-Portal Multi-Agency Comms & Direct Dispatch">
            <i className="fas fa-tower-broadcast"></i>
            {" "}
            <span>Live Comms</span>
            {" "}
            <span className="rail-badge-count" id="adminCommsBadge" style={{ display: 'none' }}>0</span>
          </button>
          {" "}
          <button className="rail-btn" data-tab="ai-news" onClick={(event) => window.switchTab('ai-news', event.currentTarget)} title="AI Disaster Newsroom & Citizen Press Bulletins">
            <i className="fas fa-newspaper"></i>
            {" "}
            <span>AI News</span>
            {" "}
            <span className="rail-badge-count" id="adminNewsBadge" style={{ display: 'none' }}>0</span>
          </button>
          {" "}
          {/* Bottom Tools & Telemetry Sync Anchor */}
          <div className="rail-bottom-cluster">
            <div className="rail-divider"></div>
            <button className="rail-btn" onClick={(event) => { window.renderAllCards(); window.showToast('Telemetry & map layers refreshed'); }} title="Sync All Records">
              <i className="fas fa-arrows-rotate"></i>
              {" "}
              <span>Sync</span>
            </button>
            <div className="rail-pulse-wrap" title="GIS Socket Online">
              <span className="rail-online-dot"></span>
              {" "}
              <span className="rail-online-text">API LIVE</span>
            </div>
          </div>
        </aside>
        {/* CENTER STAGE */}
        <main className="center-stage">
          {/* 4-KPI CARDS GRID */}
          <div className="kpi-grid-4 anim-card" id="adminKpiGrid"></div>
          {/* TAB 1: COMPACT MAP VIEWPORT + MAP DATA MAINTENANCE CARDS */}
          <div className="tab-view-pane active" id="tab-map-hub">
            <div className="aqua-card anim-card">
              <div className="card-head">
                <h2>
                  <i className="fas fa-map-location-dot" style={{ color: "var(--river-blue)" }}></i>
                  {" District GIS Flood Map Viewport"}
                </h2>
                <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                  <button className="card-action-btn" onClick={(event) => window.openAreaModal()}>
                    <i className="fas fa-plus"></i>
                    {" Add Map Marker"}
                  </button>
                  {" "}
                  <button className="card-action-btn" onClick={(event) => window.switchTab('areas-grid', document.querySelectorAll('.rail-btn')[1])}>
                    <i className="fas fa-sliders"></i>
                    {" Maintain Map Data"}
                  </button>
                </div>
              </div>
              {/* LIVE LEAFLET GIS FLOOD MAP VIEWPORT */}
              <div id="mapViewportSlot">
                <div id="leafletMap" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", zIndex: 1 }}></div>

                {/* Interactive Map Location Pick Banner */}
                <div id="mapPickBanner" className="map-pick-banner" style={{ display: "none" }}>
                  <i className="fas fa-crosshairs fa-spin" style={{ color: "#ef4444", fontSize: "16px" }}></i>
                  <span><strong>Pinning Mode Active:</strong> Click anywhere on the map to set zone GPS coordinates</span>
                  <button type="button" className="btn-cancel-pick" onClick={() => window.cancelMapPick && window.cancelMapPick()}>Cancel</button>
                </div>

                <div className="map-float-search" style={{ zIndex: 500 }}>
                  <i className="fas fa-search" style={{ color: "#64748b" }}></i>
                  {" "}
                  <input
                    type="text"
                    id="mapFloatSearch"
                    placeholder="Search village, river, basin..."
                    onKeyUp={(event) => {
                      if (window.searchMapLocation) {
                        window.searchMapLocation(event.currentTarget.value);
                      }
                    }}
                  />
                </div>
                <div className="map-float-tools" style={{ zIndex: 500 }}>
                  <button className="map-tool-pill" onClick={() => window.triggerPinZoneMode ? window.triggerPinZoneMode() : window.openAreaModal()} title="Pin flood zone coordinates on GIS map">
                    <i className="fas fa-map-pin" style={{ color: "#dc2626" }}></i>
                    {" Pin Flood Zone"}
                  </button>
                  {" "}
                  <button className="map-tool-pill" onClick={() => window.triggerPinFacilityMode ? window.triggerPinFacilityMode() : window.openFacilityModal()} title="Pin emergency hospital/camp on map">
                    <i className="fas fa-hospital" style={{ color: "#16a34a" }}></i>
                    {" Pin Facility"}
                  </button>
                </div>

                <div className="map-legend-pill" style={{ zIndex: 500 }}>
                  <span style={{ cursor: "pointer" }} onClick={() => window.setSeverityFilter && window.setSeverityFilter('ALL')} title="Show All Zones">
                    All
                  </span>
                  {" "}
                  <span style={{ cursor: "pointer" }} onClick={() => window.setSeverityFilter && window.setSeverityFilter('Critical')} title="Filter Critical Risk Zones">
                    <i className="l-dot" style={{ background: "#dc2626" }}></i>
                    Critical
                  </span>
                  {" "}
                  <span style={{ cursor: "pointer" }} onClick={() => window.setSeverityFilter && window.setSeverityFilter('High')} title="Filter High Risk Zones">
                    <i className="l-dot" style={{ background: "#f97316" }}></i>
                    High
                  </span>
                  {" "}
                  <span style={{ cursor: "pointer" }} onClick={() => window.setSeverityFilter && window.setSeverityFilter('Moderate')} title="Filter Moderate Risk Zones">
                    <i className="l-dot" style={{ background: "#eab308" }}></i>
                    Moderate
                  </span>
                  {" "}
                  <span style={{ cursor: "pointer" }} onClick={() => window.setSeverityFilter && window.setSeverityFilter('Normal')} title="Filter Normal Risk Zones">
                    <i className="l-dot" style={{ background: "#16a34a" }}></i>
                    Normal
                  </span>
                </div>
                <div className="map-zoom-group" style={{ zIndex: 500 }}>
                  <button className="z-mini-btn" onClick={() => window.mapZoomIn && window.mapZoomIn()} title="Zoom In">+</button>
                  {" "}
                  <button className="z-mini-btn" onClick={() => window.mapZoomOut && window.mapZoomOut()} title="Zoom Out">−</button>
                  {" "}
                  <button className="z-mini-btn" onClick={() => window.mapRecenter && window.mapRecenter()} title="Recenter District View">
                    <i className="fas fa-crosshairs"></i>
                  </button>
                </div>
              </div>
            </div>
          </div>
          {/* TAB 2: ALL FLOOD ZONES & SEVERITY GRID */}
          <div className="tab-view-pane" id="tab-areas-grid">
            <div className="aqua-card">
              <div className="card-head">
                <h2>
                  <i className="fas fa-draw-polygon" style={{ color: "var(--river-blue)" }}></i>
                  {" Flood-Affected Villages & Severity Classification"}
                </h2>
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <select id="sevFilter" className="form-control" style={{ padding: "4px 10px", fontSize: "11.5px", width: "auto" }} onChange={(event) => window.renderAllCards()}>
                    <option value="ALL">All Severities</option>
                    <option value="Critical">Critical</option>
                    <option value="High">High</option>
                    <option value="Moderate">Moderate</option>
                    <option value="Normal">Normal</option>
                  </select>
                  {" "}
                  <button className="card-action-btn" onClick={(event) => window.openAreaModal()}>
                    <i className="fas fa-plus"></i>
                    {" Add Flood Zone"}
                  </button>
                </div>
              </div>
              <div className="cards-grid-2" id="fullAreasCardGrid"></div>
            </div>
          </div>
          {/* TAB 3: RIVERS & WEATHER GRID */}
          <div className="tab-view-pane" id="tab-rivers-weather">
            <div className="aqua-card">
              <div className="card-head">
                <h2>
                  <i className="fas fa-water" style={{ color: "var(--river-blue)" }}></i>
                  {" River Water-Level vs Danger Level Cards"}
                </h2>
                <button className="card-action-btn" onClick={(event) => window.openRiverModal()}>
                  <i className="fas fa-pen"></i>
                  {" Log River Reading"}
                </button>
              </div>
              <div className="cards-grid-3" id="fullRiversCardGrid"></div>
            </div>
            <div className="aqua-card">
              <div className="card-head">
                <h2>
                  <i className="fas fa-cloud-showers-heavy" style={{ color: "var(--river-blue)" }}></i>
                  {" District Weather & Rainfall Telemetry"}
                </h2>
                <button className="card-action-btn" onClick={(event) => window.openWeatherModal()}>
                  <i className="fas fa-sliders"></i>
                  {" Update Weather"}
                </button>
              </div>
              <div className="kpi-grid-4" id="weatherCardGrid"></div>
            </div>
          </div>
          {/* TAB 4: FLOOD ALERTS GRID */}
          <div className="tab-view-pane" id="tab-alerts-grid">
            <div className="aqua-card">
              <div className="card-head">
                <h2>
                  <i className="fas fa-bullhorn" style={{ color: "#dc2626" }}></i>
                  {" Published Public Flood Alerts & Warnings"}
                </h2>
                <button className="card-action-btn" style={{ background: "#dc2626", color: "#fff", borderColor: "#dc2626" }} onClick={(event) => window.openAlertModal()}>
                  <i className="fas fa-plus"></i>
                  {" Publish Warning"}
                </button>
              </div>
              <div className="cards-grid-2" id="fullAlertsCardGrid"></div>
            </div>
          </div>
          {/* TAB 5: EMERGENCY FACILITIES GRID */}
          <div className="tab-view-pane" id="tab-facilities-grid">
            <div className="aqua-card">
              <div className="card-head">
                <h2>
                  <i className="fas fa-hospital" style={{ color: "var(--foliage-mid)" }}></i>
                  {" Hospitals, Police Stations & Relief Camps"}
                </h2>
                <button className="card-action-btn" onClick={(event) => window.openFacilityModal()}>
                  <i className="fas fa-plus"></i>
                  {" Add Facility Marker"}
                </button>
              </div>
              <div className="cards-grid-3" id="fullFacilitiesCardGrid"></div>
            </div>
          </div>
          {/* TAB 6: INTER-PORTAL REAL-TIME COMMS + SEPARATE SIDE PANEL FOR CITIZEN INCIDENTS */}
          <div className="tab-view-pane" id="tab-interportal-comms">
            <div className="comms-split-grid">
              <div id="portalChatMount_admin" style={{ minWidth: 0 }}></div>
              <aside className="aqua-card anim-card" id="citizenIncidentInboxPanel" style={{ padding: "12px 13px", display: "flex", flexDirection: "column", gap: "8px", maxHeight: "650px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingBottom: "8px", borderBottom: "1px solid #e2e8f0" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "7px" }}>
                    <i className="fas fa-triangle-exclamation" style={{ color: "#dc2626", fontSize: "14px" }}></i>
                    <h3 style={{ margin: 0, fontSize: "13px", fontWeight: 800, color: "var(--navy-deep)" }}>Citizen Incidents</h3>
                    <span id="citizenIncidentCountBadge" style={{ fontSize: "10px", background: "#fee2e2", color: "#dc2626", padding: "1px 7px", borderRadius: "10px", fontWeight: 800 }}>0</span>
                  </div>
                  <button type="button" onClick={() => window.loadAdminCitizenIncidents && window.loadAdminCitizenIncidents()} title="Refresh Citizen SOS Requests" style={{ border: "1px solid #cbd5e1", background: "#f8fafc", color: "#334155", width: "26px", height: "26px", borderRadius: "6px", cursor: "pointer", fontSize: "11px" }}>
                    <i className="fas fa-arrows-rotate"></i>
                  </button>
                </div>
                <div id="citizenIncidentSideList" style={{ display: "flex", flexDirection: "column", gap: "8px", overflowY: "auto", paddingRight: "2px", maxHeight: "575px" }}>
                  <div style={{ padding: "14px", textAlign: "center", color: "#64748b", fontSize: "11px" }}>Loading citizen reports...</div>
                </div>
              </aside>
            </div>
          </div>
          {/* TAB 7: COMPACT AI FLOOD NEWSROOM & CITIZEN PRESS BULLETINS */}
          <div className="tab-view-pane" id="tab-ai-news">
            <div className="aqua-card anim-card" style={{ padding: "14px 16px" }}>
              <div className="card-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: "10px", paddingBottom: "10px", borderBottom: "1px solid #e2e8f0" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                  <h2 style={{ margin: 0, fontSize: "15px" }}>
                    <i className="fas fa-newspaper" style={{ color: "#7c3aed" }}></i>
                    {" AI Newsroom"}
                  </h2>
                  <span id="aiPendingCountBadge" style={{ fontSize: "10.5px", background: "#fef3c7", color: "#b45309", padding: "2px 8px", borderRadius: "10px", fontWeight: "700" }}>0 Pending</span>
                  <span id="aiPublishedCountBadge" style={{ fontSize: "10.5px", background: "#dcfce7", color: "#15803d", padding: "2px 8px", borderRadius: "10px", fontWeight: "700" }}>0 Live</span>
                </div>
                <button
                  className="card-btn-link"
                  id="btnGenerateAiNews"
                  onClick={() => window.generateAiNews && window.generateAiNews()}
                  style={{ background: "linear-gradient(135deg, #6d28d9, #7c3aed)", color: "#fff", padding: "6px 13px", borderRadius: "7px", fontSize: "11.5px", fontWeight: "700", border: "none", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "6px" }}
                >
                  <i className="fas fa-wand-magic-sparkles"></i>
                  <span>Generate AI News</span>
                </button>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "12px", alignItems: "start" }}>
                <div>
                  <h3 style={{ fontSize: "12px", color: "#475569", margin: "0 0 6px", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.4px" }}>
                    <i className="fas fa-clock" style={{ color: "#f59e0b" }}></i> Pending Approval
                  </h3>
                  <div id="aiPendingNewsList" style={{ display: "flex", flexDirection: "column", gap: "8px" }}></div>
                </div>
                <div>
                  <h3 style={{ fontSize: "12px", color: "#475569", margin: "0 0 6px", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.4px" }}>
                    <i className="fas fa-globe" style={{ color: "#16a34a" }}></i> Live on Public Portal
                  </h3>
                  <div id="aiPublishedNewsList" style={{ display: "flex", flexDirection: "column", gap: "8px" }}></div>
                </div>
              </div>
            </div>
          </div>
        </main>
        {/* 4. RIGHT PANEL (NAVIGATION REMOVED + COLORFUL QUICK ACTIONS + LIVE TELEMETRY) */}
        <aside className="right-panel">
          {/* COLORFUL QUICK ACTIONS 2x2 GRID */}
          <div className="aqua-card anim-card">
            <div className="card-head">
              <h2>
                <i className="fas fa-bolt" style={{ color: "#f59e0b" }}></i>
                {" Admin Quick Actions"}
              </h2>
            </div>
            <div className="qa-grid-2x2">
              <button className="qa-color-card qa-river" onClick={(event) => window.openAreaModal()}>
                <i className="fas fa-map-pin"></i>
                {" "}
                <strong>Mark Flood Area</strong>
                {" "}
                <span>Add / update map zone</span>
              </button>
              {" "}
              <button className="qa-color-card qa-alert" onClick={(event) => window.openAlertModal()}>
                <i className="fas fa-bullhorn"></i>
                {" "}
                <strong>Publish Alert</strong>
                {" "}
                <span>Issue citizen warning</span>
              </button>
              {" "}
              <button className="qa-color-card qa-green" onClick={(event) => window.openRiverModal()}>
                <i className="fas fa-water"></i>
                {" "}
                <strong>Log River Level</strong>
                {" "}
                <span>Update gauge telemetry</span>
              </button>
              {" "}
              <button className="qa-color-card qa-amber" onClick={(event) => window.openFacilityModal()}>
                <i className="fas fa-hospital"></i>
                {" "}
                <strong>Add Facility</strong>
                {" "}
                <span>Hospital / Camp / Police</span>
              </button>
            </div>
          </div>
          {/* RIVER ACTIVITY CARDS WITH REAL-TIME GloFAS & CWC TELEMETRY */}
          <div className="aqua-card anim-card">
            <div className="card-head">
              <h2>
                <i className="fas fa-water" style={{ color: "var(--river-blue)" }}></i>
                {" River Activity"}
              </h2>
              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <span className="live-telemetry-badge" id="liveRiverSourceBadge" title="Live Copernicus GloFAS & Central Water Commission Gauge Station Telemetry">
                  <span className="live-telemetry-dot"></span>
                  {" LIVE CWC"}
                </span>
                {" "}
                <button
                  type="button"
                  className="card-icon-action-btn"
                  id="btnRefreshRivers"
                  onClick={() => window.refreshLiveRiverTelemetry && window.refreshLiveRiverTelemetry()}
                  title="Sync Real-Time Gauge Telemetry (Open-Meteo & CWC)"
                >
                  <i className="fas fa-arrows-rotate" id="riverRefreshIcon"></i>
                </button>
                {" "}
                <span style={{ fontSize: "11px", fontWeight: "700", color: "var(--river-blue)", cursor: "pointer" }} onClick={(event) => window.switchTab('rivers-weather', document.querySelectorAll('.rail-btn')[2])}>Gauges →</span>
              </div>
            </div>
            <div className="right-cards-grid" id="rightRiverCards"></div>
          </div>
          {/* ACTIVE ALERTS CARDS */}
          <div className="aqua-card anim-card">
            <div className="card-head">
              <h2>
                <i className="fas fa-triangle-exclamation" style={{ color: "#dc2626" }}></i>
                {" Active Alerts ("}
                <span id="rightAlertCount">0</span>
                )
              </h2>
              <span style={{ fontSize: "11px", fontWeight: "700", color: "var(--river-blue)", cursor: "pointer" }} onClick={(event) => window.switchTab('alerts-grid', document.querySelectorAll('.rail-btn')[3])}>Manage →</span>
            </div>
            <div className="right-cards-grid" id="rightAlertsCards"></div>
          </div>
          {/* NEARBY PUBLIC HELP 2x2 GRID */}
          <div className="aqua-card anim-card">
            <div className="card-head">
              <h2>
                <i className="fas fa-tree" style={{ color: "var(--foliage-mid)" }}></i>
                {" Nearby Public Help"}
              </h2>
            </div>
            <div className="help-grid-2x2">
              <div className="help-tile-box" onClick={(event) => window.switchTab('facilities-grid', document.querySelectorAll('.rail-btn')[4])}>
                <div className="help-badge-ic" style={{ background: "#dc2626" }}>
                  <i className="fas fa-hospital"></i>
                </div>
                <div>
                  <strong style={{ display: "block", fontSize: "11.5px", color: "var(--navy-deep)" }}>Hospital</strong>
                  {" "}
                  <span style={{ fontSize: "10px", color: "var(--text-muted)" }} id="rDistHosp">—</span>
                </div>
              </div>
              <div className="help-tile-box" onClick={(event) => window.switchTab('facilities-grid', document.querySelectorAll('.rail-btn')[4])}>
                <div className="help-badge-ic" style={{ background: "#0284c7" }}>
                  <i className="fas fa-shield"></i>
                </div>
                <div>
                  <strong style={{ display: "block", fontSize: "11.5px", color: "var(--navy-deep)" }}>Police Post</strong>
                  {" "}
                  <span style={{ fontSize: "10px", color: "var(--text-muted)" }} id="rDistPol">—</span>
                </div>
              </div>
              <div className="help-tile-box" onClick={(event) => window.switchTab('facilities-grid', document.querySelectorAll('.rail-btn')[4])}>
                <div className="help-badge-ic" style={{ background: "#16a34a" }}>
                  <i className="fas fa-campground"></i>
                </div>
                <div>
                  <strong style={{ display: "block", fontSize: "11.5px", color: "var(--navy-deep)" }}>Relief Camp</strong>
                  {" "}
                  <span style={{ fontSize: "10px", color: "var(--text-muted)" }} id="rDistCamp">—</span>
                </div>
              </div>
              <div className="help-tile-box" onClick={(event) => window.copyHelpline('112')}>
                <div className="help-badge-ic" style={{ background: "#f59e0b" }}>
                  <i className="fas fa-phone"></i>
                </div>
                <div>
                  <strong style={{ display: "block", fontSize: "11.5px", color: "var(--navy-deep)" }}>Helpline</strong>
                  {" "}
                  <span style={{ fontSize: "10px", color: "var(--text-muted)" }}>112 / 1077</span>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>
      {/* 5. RIPARIAN HILLS, TREES & FLOWING RIVER FOOTER */}
      <div className="riparian-footer-wrap">
        <div className="footer-scenic-banner">
          <img src="/footer.jpg" alt="Misty Brahmaputra River Basin Landscape" className="footer-scenic-img" />
          <div className="footer-scenic-blend"></div>
        </div>
        <div className="riparian-footer-bar">
          <div className="footer-flex">
            <span>
              <strong>NEERAKSHAK Admin Portal</strong>
              {" • Flood Situational Awareness & GIS Data Management"}
            </span>
            {" "}
            <span>
              {"Admin Scope: Flood Maps, River Gauges, Weather & Warnings (Resource Allocation handled by District Authority)"}
            </span>
          </div>
        </div>
      </div>
      {/* =====================================================================
         MODALS FOR MAP DATA & TELEMETRY MAINTENANCE
         ===================================================================== */}
      <div className="modal-overlay" id="areaModal" onClick={(event) => window.closeModal('areaModal')}>
        <div className="modal-box" style={{ maxWidth: "520px", maxHeight: "88vh", overflowY: "auto", padding: "14px 18px" }} onClick={(event) => event.stopPropagation()}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", borderBottom: "1px solid #e2e8f0", paddingBottom: "6px" }}>
            <h3 id="areaModalHeading" style={{ margin: "0", fontSize: "15px", color: "var(--navy-deep)" }}>
              <i className="fas fa-location-dot" style={{ color: "#0284c7", marginRight: "6px" }}></i>
              Mark / Update Flood Area on Map
            </h3>
            <button onClick={(event) => window.closeModal('areaModal')} style={{ border: "none", background: "#e2e8f0", width: "26px", height: "26px", borderRadius: "50%", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <i className="fas fa-times" style={{ fontSize: "12px" }}></i>
            </button>
          </div>
          <form onSubmit={(event) => window.saveAreaRecord(event)}>
            <input type="hidden" id="editAreaIdx" value="-1" />

            {/* Auto-Detection Indicator Pill & Quick Pick Bar */}
            <div id="geoDetectBadge" style={{ display: "none", alignItems: "center", gap: "6px", background: "#ecfdf5", border: "1px solid #a7f3d0", color: "#065f46", padding: "4px 8px", borderRadius: "6px", fontSize: "10.5px", fontWeight: "700", marginBottom: "6px" }}>
              <i className="fas fa-circle-check" style={{ color: "#10b981" }}></i>
              <span>Auto-detected from GIS coordinates.</span>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", background: "#f8fafc", padding: "4px 8px", borderRadius: "6px", border: "1px dashed #93c5fd" }}>
              <button
                type="button"
                className="btn-pick-map-coords"
                id="btnPickOnMap"
                onClick={() => window.startMapPickMode && window.startMapPickMode()}
                style={{ padding: "3px 8px", fontSize: "11px", margin: 0 }}
              >
                <i className="fas fa-location-crosshairs" style={{ color: "#0284c7" }}></i>
                {" 📍 Click Map to Pick"}
              </button>
              <span id="lblMapPickStatus" style={{ fontSize: "10px", color: "var(--text-muted)", fontWeight: "600" }}>
                Tap map: fills location & river
              </span>
            </div>

            <div className="form-grid-2" style={{ gap: "8px", marginBottom: "6px" }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label style={{ fontSize: "11px", marginBottom: "2px" }}>Village / Sector Name *</label>
                <input type="text" id="inpAreaName" className="form-control" style={{ padding: "5px 8px", fontSize: "11.5px" }} placeholder="Sector name" required />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label style={{ fontSize: "11px", marginBottom: "2px" }}>Block / Circle / District *</label>
                <input type="text" id="inpAreaBlock" className="form-control" style={{ padding: "5px 8px", fontSize: "11.5px" }} placeholder="Block / District" required />
              </div>
            </div>

            <div className="form-grid-2" style={{ gap: "8px", marginBottom: "6px" }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label style={{ fontSize: "11px", marginBottom: "2px" }}>Flood Severity *</label>
                <select id="inpAreaSev" className="form-control" style={{ padding: "5px 8px", fontSize: "11.5px" }}>
                  <option value="Critical">Critical</option>
                  <option value="High">High</option>
                  <option value="Moderate">Moderate</option>
                  <option value="Normal">Normal</option>
                </select>
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label style={{ fontSize: "11px", marginBottom: "2px", color: "#0369a1", fontWeight: "700" }}>
                  <i className="fas fa-users" style={{ marginRight: "4px" }}></i>
                  Est. Affected Pop *
                </label>
                <input type="number" id="inpAreaPop" className="form-control" style={{ padding: "5px 8px", fontSize: "11.5px" }} defaultValue="2500" placeholder="e.g. 2500" required />
              </div>
            </div>

            {/* River Basin & Danger Level Telemetry Box (Compact) */}
            <div className="river-telemetry-box" style={{ background: "#f0f9ff", border: "1px solid #bae6fd", borderRadius: "8px", padding: "8px 10px", margin: "6px 0 8px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "5px" }}>
                <label style={{ margin: 0, fontWeight: "700", color: "var(--navy-deep)", fontSize: "11px", display: "flex", alignItems: "center", gap: "4px" }}>
                  <i className="fas fa-water" style={{ color: "#0284c7" }}></i>
                  <span>River Basin & Water Level</span>
                </label>
                <span id="lblRiverDangerStatus" className="sev-pill sev-critical" style={{ fontSize: "9px", padding: "1px 6px" }}>
                  Danger Breach
                </span>
              </div>

              <div className="form-group" style={{ marginBottom: "5px" }}>
                <input type="text" id="inpAreaRiver" className="form-control" style={{ padding: "4px 8px", fontSize: "11px" }} placeholder="Associated River" defaultValue="Brahmaputra River" />
              </div>

              <div className="form-grid-2" style={{ gap: "8px", marginBottom: 0 }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label style={{ fontSize: "10px", marginBottom: "2px" }}>Current Level (m) *</label>
                  <input type="number" step="0.1" id="inpRiverCur" className="form-control" style={{ padding: "4px 8px", fontSize: "11px" }} defaultValue="18.2" onChange={() => window.calcRiverDangerStatus && window.calcRiverDangerStatus()} required />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label style={{ fontSize: "10px", marginBottom: "2px" }}>Danger Level (m) *</label>
                  <input type="number" step="0.1" id="inpRiverDanger" className="form-control" style={{ padding: "4px 8px", fontSize: "11px" }} defaultValue="18.0" onChange={() => window.calcRiverDangerStatus && window.calcRiverDangerStatus()} required />
                </div>
              </div>

              <div id="lblDangerDiff" style={{ fontSize: "10px", color: "#dc2626", fontWeight: "700", marginTop: "3px" }}>
                ⚠️ River is +0.2 m ABOVE Danger Mark!
              </div>
            </div>

            <div className="form-grid-2" style={{ gap: "8px", marginBottom: "6px" }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label style={{ fontSize: "10.5px", marginBottom: "2px" }}>Latitude</label>
                <input type="number" step="0.0001" id="inpAreaLat" className="form-control" style={{ padding: "4px 8px", fontSize: "11px" }} defaultValue="26.1250" required />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label style={{ fontSize: "10.5px", marginBottom: "2px" }}>Longitude</label>
                <input type="number" step="0.0001" id="inpAreaLng" className="form-control" style={{ padding: "4px 8px", fontSize: "11px" }} defaultValue="91.5180" required />
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: "10px" }}>
              <label style={{ fontSize: "11px", marginBottom: "2px" }}>Situation & Notes *</label>
              <input type="text" id="inpAreaNotes" className="form-control" style={{ padding: "5px 8px", fontSize: "11.5px" }} placeholder="e.g. Embankment waterlogging; boat access only" required />
            </div>

            <button type="submit" className="btn-save-primary" style={{ padding: "8px 14px", fontSize: "12.5px", width: "100%", justifyContent: "center" }}>
              <i className="fas fa-check-circle"></i>
              {" Save Map Zone Record"}
            </button>
          </form>
        </div>
      </div>
      <div className="modal-overlay" id="alertModal" onClick={(event) => window.closeModal('alertModal')}>
        <div className="modal-box" onClick={(event) => event.stopPropagation()} style={{ maxWidth: "600px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
            <h3 style={{ margin: "0", fontSize: "16px", color: "#b91c1c" }}>
              <i className="fas fa-bullhorn"></i>
              {" Publish Detailed Area-Wise Flood Warning"}
            </h3>
            <button type="button" onClick={(event) => window.closeModal('alertModal')} style={{ border: "none", background: "#e2e8f0", width: "28px", height: "28px", borderRadius: "50%", cursor: "pointer" }}>
              <i className="fas fa-times"></i>
            </button>
          </div>
          <form onSubmit={(event) => window.saveAlertRecord(event)}>
            <div className="form-grid-2">
              <div className="form-group">
                <label>Select Marked Area / Sector</label>
                <select id="inpAlertAreaSel" className="form-control" onChange={(e) => { const v = e.currentTarget.value; if (v && v !== 'CUSTOM') document.getElementById('inpAlertLoc').value = v; }}>
                  <option value="CUSTOM">-- Select Area or Enter Below --</option>
                </select>
              </div>
              <div className="form-group">
                <label>Specific Target Location / Wards *</label>
                <input type="text" id="inpAlertLoc" className="form-control" placeholder="e.g. Nirmali Ward 3–6, Supaul" required />
              </div>
            </div>
            <div className="form-grid-2">
              <div className="form-group">
                <label>Severity Level *</label>
                <select id="inpAlertSev" className="form-control">
                  <option value="Critical">Critical (Immediate Evacuation)</option>
                  <option value="High">High (Danger Mark Exceeded)</option>
                  <option value="Moderate">Moderate (Flood Watch)</option>
                  <option value="Advisory">Advisory (Precautionary Notice)</option>
                </select>
              </div>
              <div className="form-group">
                <label>Alert Type / Trigger *</label>
                <select id="inpAlertCat" className="form-control">
                  <option value="River Overflow">River Level / Embankment Overflow</option>
                  <option value="Embankment Breach Risk">Embankment Seepage / Breach Risk</option>
                  <option value="Barrage Release">Dam / Barrage Gate Water Release</option>
                  <option value="Flash Flood">Heavy Rain &amp; Urban Waterlogging</option>
                  <option value="Evacuation Order">Mandatory Evacuation Directive</option>
                </select>
              </div>
            </div>
            <div className="form-grid-2">
              <div className="form-group">
                <label>River Basin / Circle</label>
                <input type="text" id="inpAlertBasin" className="form-control" placeholder="e.g. Kosi River Basin • Supaul" />
              </div>
              <div className="form-group">
                <label>Expected Rise / Safe Depth</label>
                <input type="text" id="inpAlertRise" className="form-control" placeholder="e.g. +0.8m in 6 hrs (Move above 4ft)" />
              </div>
            </div>
            <div className="form-grid-2">
              <div className="form-group">
                <label>Nearest Relief Camp / Shelter</label>
                <input type="text" id="inpAlertShelter" list="alertShelterOptions" className="form-control" placeholder="e.g. Nirmali High School Camp" />
                <datalist id="alertShelterOptions"></datalist>
              </div>
              <div className="form-group">
                <label>Valid Window &amp; Helpline</label>
                <input type="text" id="inpAlertValid" className="form-control" defaultValue="Next 24 Hours • Helpline: 1077 / 112" />
              </div>
            </div>
            <div className="form-group">
              <label>Warning Headline *</label>
              <input type="text" id="inpAlertTitle" className="form-control" placeholder="e.g. Urgent: Water Rising Above Danger Level in Ward 4" required />
            </div>
            <div className="form-group">
              <label>Detailed Citizen Advisory &amp; Action Steps *</label>
              <textarea id="inpAlertDesc" className="form-control" rows="2" placeholder="Clear evacuation instructions, livestock safety, boat pickup points, and shelter directions..." required />
            </div>
            <button type="submit" className="btn-save-primary" style={{ background: "#dc2626" }}>Publish Area-Wise Flood Warning</button>
          </form>
        </div>
      </div>
      <div className="modal-overlay" id="riverModal" onClick={(event) => window.closeModal('riverModal')}>
        <div className="modal-box" onClick={(event) => event.stopPropagation()}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
            <h3 style={{ margin: "0", fontSize: "16px", color: "var(--navy-deep)" }}>Log River Gauge Reading</h3>
            <button onClick={(event) => window.closeModal('riverModal')} style={{ border: "none", background: "#e2e8f0", width: "28px", height: "28px", borderRadius: "50%", cursor: "pointer" }}>
              <i className="fas fa-times"></i>
            </button>
          </div>
          <form onSubmit={(event) => window.saveRiverReading(event)}>
            <div className="form-group">
              <label>River Station</label>
              {" "}
              <select id="inpRiverSelect" className="form-control"></select>
            </div>
            <div className="form-grid-2">
              <div className="form-group">
                <label>Current Water Level (m) *</label>
                {" "}
                <input type="number" step="0.01" id="inpRiverLevel" className="form-control" required />
              </div>
              <div className="form-group">
                <label>Flow Trend</label>
                {" "}
                <select id="inpRiverTrend" className="form-control">
                  <option value="Rising">Rising (↑)</option>
                  <option value="Steady">Steady (→)</option>
                  <option value="Falling">Falling (↓)</option>
                </select>
              </div>
            </div>
            <button type="submit" className="btn-save-primary">Update River Telemetry</button>
          </form>
        </div>
      </div>
      <div className="modal-overlay" id="weatherModal" onClick={(event) => window.closeModal('weatherModal')}>
        <div className="modal-box" onClick={(event) => event.stopPropagation()} style={{ maxWidth: "600px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
            <h3 style={{ margin: "0", fontSize: "16px", color: "var(--navy-deep)" }}>
              <i className="fas fa-cloud-showers-heavy" style={{ color: "#0284c7" }}></i>
              {" Update Area-Wise Rainfall & Weather Advisory"}
            </h3>
            <button type="button" onClick={(event) => window.closeModal('weatherModal')} style={{ border: "none", background: "#e2e8f0", width: "28px", height: "28px", borderRadius: "50%", cursor: "pointer" }}>
              <i className="fas fa-times"></i>
            </button>
          </div>
          <form onSubmit={(event) => window.saveWeatherRecord(event)}>
            <div className="form-grid-2">
              <div className="form-group">
                <label>Target Area / Basin Sector *</label>
                <select id="inpWeatherArea" className="form-control" required>
                  <option value="All Basin Sectors">All Basin Sectors (Basin-Wide)</option>
                </select>
              </div>
              <div className="form-group">
                <label>Weather Alert Level *</label>
                <select id="inpWeatherAdv" className="form-control" required>
                  <option value="Red Alert – Extreme Rain">Red Alert – Extreme Rain</option>
                  <option value="Orange Alert – Heavy Rain" defaultValue>Orange Alert – Heavy Rain</option>
                  <option value="Yellow Alert – Rain Watch">Yellow Alert – Rain Watch</option>
                  <option value="Green – Normal Monsoon">Green – Normal Conditions</option>
                </select>
              </div>
            </div>
            <div className="form-grid-2">
              <div className="form-group">
                <label>Sky / Weather Condition *</label>
                <input type="text" id="inpWeatherCond" className="form-control" defaultValue="Heavy Monsoon Thunderstorms" required />
              </div>
              <div className="form-group">
                <label>24-Hr Rainfall Accumulation *</label>
                <input type="text" id="inpWeatherRain" className="form-control" defaultValue="78 mm (Heavy)" required />
              </div>
            </div>
            <div className="form-grid-2">
              <div className="form-group">
                <label>Rain Intensity &amp; Temp *</label>
                <input type="text" id="inpWeatherTemp" className="form-control" defaultValue="18 mm/hr • 28°C (Feels 32°C)" required />
              </div>
              <div className="form-group">
                <label>Wind Speed &amp; Humidity *</label>
                <input type="text" id="inpWeatherHumidity" className="form-control" defaultValue="34 km/h NE • 89% RH" required />
              </div>
            </div>
            <div className="form-group">
              <label>Catchment Outlook (Next 24–72 Hrs) *</label>
              <input type="text" id="inpWeatherForecast" className="form-control" defaultValue="Heavy showers over upstream catchment; stay clear of riverbanks" required />
            </div>
            <div className="form-group">
              <label>Area-Wise Citizen &amp; Fisherman Advisory</label>
              <textarea id="inpWeatherNotes" className="form-control" rows="2" placeholder="Instructions for low-lying areas, boats, electricity safety, and shelter readiness..." />
            </div>
            <button type="submit" className="btn-save-primary">Publish Area-Wise Weather Telemetry</button>
          </form>
        </div>
      </div>
      <div className="modal-overlay" id="facilityModal" onClick={(event) => window.closeModal('facilityModal')}>
        <div className="modal-box" onClick={(event) => event.stopPropagation()} style={{ maxWidth: "520px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
            <h3 style={{ margin: "0", fontSize: "16px", color: "var(--navy-deep)", display: "flex", alignItems: "center", gap: "8px" }}>
              <i className="fas fa-hospital" style={{ color: "#16a34a" }}></i> Add Emergency Facility on GIS Map
            </h3>
            <button onClick={(event) => window.closeModal('facilityModal')} style={{ border: "none", background: "#e2e8f0", width: "28px", height: "28px", borderRadius: "50%", cursor: "pointer" }}>
              <i className="fas fa-times"></i>
            </button>
          </div>
          <form onSubmit={(event) => window.saveFacilityRecord(event)}>
            <div className="form-group" style={{ marginBottom: "10px" }}>
              <label>Select Sector / Affected Area *</label>
              <select id="inpFacArea" className="form-control" onChange={(e) => { if (window.onFacilityAreaSelect) window.onFacilityAreaSelect(e.currentTarget.value); }} required>
                <option value="">-- Select Affected Area / Sector --</option>
              </select>
            </div>
            <div className="form-grid-2">
              <div className="form-group">
                <label>Facility / Base Name *</label>
                <input type="text" id="inpFacName" className="form-control" placeholder="e.g. Nirmali Field PHC & Trauma Post" required />
              </div>
              <div className="form-group">
                <label>Emergency Service Category *</label>
                <select id="inpFacCat" className="form-control">
                  <option value="Relief Camp">Relief Shelter Camp</option>
                  <option value="Hospital">Medical Hospital & Trauma Post</option>
                  <option value="Police Station">Police & Security Post</option>
                  <option value="Boat Station">NDRF Boat Launch Hub</option>
                  <option value="Fire Station">Fire & Water Rescue Station</option>
                </select>
              </div>
            </div>
            <div className="form-grid-2">
              <div className="form-group">
                <label>Helpline / Contact Number *</label>
                <input type="text" id="inpFacPhone" className="form-control" placeholder="+91 94350-12345 or 1077 / 108" required />
              </div>
              <div className="form-group">
                <label>Capacity / Beds</label>
                <input type="text" id="inpFacCap" className="form-control" placeholder="e.g. 500 citizens / 60 beds" defaultValue="500 Evacuees" />
              </div>
            </div>
            <div className="form-grid-2">
              <div className="form-group">
                <label>Latitude (GPS) *</label>
                <input type="number" step="0.0001" id="inpFacLat" className="form-control" placeholder="26.1500" required />
              </div>
              <div className="form-group">
                <label>Longitude (GPS) *</label>
                <input type="number" step="0.0001" id="inpFacLng" className="form-control" placeholder="86.6000" required />
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "4px", marginBottom: "12px" }}>
              <button type="button" className="btn-mo" style={{ padding: "5px 12px", fontSize: "11.5px", background: "#f0fdf4", color: "#166534", border: "1px solid #86efac" }} onClick={() => window.startFacilityMapPick && window.startFacilityMapPick()}>
                <i className="fas fa-location-crosshairs"></i> Pick Location on Leaflet Map
              </button>
              <input type="hidden" id="inpFacDist" defaultValue="0.8 km • Sector Base" />
              <span id="facPinStatusHint" style={{ fontSize: "11px", color: "#64748b" }}>Coordinates auto-fill when area selected</span>
            </div>
            <button type="submit" className="btn-save-primary" style={{ background: "#16a34a" }}>
              <i className="fas fa-map-pin"></i> Save & Pin Facility on Map
            </button>
          </form>
        </div>
      </div>
      <div id="toast"></div>
  </>
);

export default function Admin() {
  useEffect(() => {
    let cleanup = () => {};
    try {
      cleanup = setupRouteGuard('admin') || (() => {});
    } catch (e) {
      console.warn('setupRouteGuard notice:', e);
    }
    document.title = "NEERAKSHAK – Admin Portal | River & Flood Ecological Command";
    let legacyCleanup = () => {};
    try {
      legacyCleanup = initAdminPage() || (() => {});
    } catch (err) {
      console.error('initAdminPage error:', err);
    }
    return () => {
      try { legacyCleanup(); } catch (e) {}
      try { cleanup(); } catch (e) {}
    };
  }, []);

  return (
    <>
      <style>{css}</style>
      {markup}
    </>
  );
}
