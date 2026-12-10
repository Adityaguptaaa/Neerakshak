import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function adminBackendPlugin() {
  return {
    name: 'admin-backend-fallback',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.url && req.url.startsWith('/api/admin') && !req.url.startsWith('/api/admin/news')) {
          try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 500);
            const check = await fetch('http://localhost:5000/api/admin', { method: 'OPTIONS', signal: controller.signal });
            clearTimeout(timeoutId);
            if (check.ok || check.status === 200) {
              return next();
            }
          } catch (e) {}

          const parsedUrl = new URL(req.url, 'http://localhost:5173');
          const pathname = parsedUrl.pathname;
          const method = req.method;

          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');

          if (method === 'OPTIONS') {
            res.statusCode = 200;
            res.end();
            return;
          }

          const { adminDb } = await import('./server/lib/db.js');
          const data = await adminDb.getState();

          // Full admin state
          if (pathname === '/api/admin' && method === 'GET') {
            res.statusCode = 200;
            res.end(JSON.stringify({ success: true, data }));
            return;
          }

          let body = {};
          if (method === 'POST' || method === 'PATCH') {
            const chunks = [];
            for await (const chunk of req) chunks.push(chunk);
            try { body = JSON.parse(Buffer.concat(chunks).toString() || '{}'); } catch (e) {}
          }

          // Areas CRUD
          if (pathname === '/api/admin/areas') {
            if (method === 'GET') {
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: data.areas || [] }));
              return;
            }
            if (method === 'POST') {
              const record = await adminDb.saveArea(body);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: record }));
              return;
            }
            if (method === 'DELETE') {
              const id = parsedUrl.searchParams.get('id');
              if (id) await adminDb.deleteArea(id);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true }));
              return;
            }
          }

          // Alerts CRUD
          if (pathname === '/api/admin/alerts') {
            if (method === 'GET') {
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: data.alerts || [] }));
              return;
            }
            if (method === 'POST') {
              const alert = await adminDb.saveAlert(body);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: alert }));
              return;
            }
            if (method === 'DELETE') {
              const id = parsedUrl.searchParams.get('id');
              if (id) await adminDb.deleteAlert(id);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true }));
              return;
            }
          }

          // Live River Telemetry
          if (pathname === '/api/admin/rivers/live') {
            const basin = parsedUrl.searchParams.get('basin') || 'bk';
            try {
              const { riverTelemetryService } = await import('./server/admin/riverTelemetryService.js');
              const liveData = await riverTelemetryService.getLiveBasinRivers(basin);
              res.statusCode = 200;
              res.end(JSON.stringify(liveData));
              return;
            } catch (err) {
              res.statusCode = 500;
              res.end(JSON.stringify({ success: false, error: err.message }));
              return;
            }
          }

          // Rivers update
          if (pathname === '/api/admin/rivers') {
            if (method === 'GET') {
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: data.rivers || [] }));
              return;
            }
            if (method === 'POST') {
              const river = await adminDb.updateRiver(body);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: river }));
              return;
            }
          }

          // Facilities CRUD
          if (pathname === '/api/admin/facilities') {
            if (method === 'GET') {
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: data.facilities || [] }));
              return;
            }
            if (method === 'POST') {
              const facility = await adminDb.saveFacility(body);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: facility }));
              return;
            }
            if (method === 'DELETE') {
              const id = parsedUrl.searchParams.get('id');
              if (id) await adminDb.deleteFacility(id);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true }));
              return;
            }
          }

          // Weather telemetry
          if (pathname === '/api/admin/weather') {
            if (method === 'POST') {
              const weather = await adminDb.saveWeather(body);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: weather }));
              return;
            }
            res.statusCode = 200;
            res.end(JSON.stringify({ success: true, data: data.weather || {} }));
            return;
          }
        }
        next();
      });
    }
  };
}

function authorityBackendPlugin() {
  return {
    name: 'authority-backend-fallback',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.url && req.url.startsWith('/api/authority')) {
          try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 500);
            const check = await fetch('http://localhost:5000/api/authority', { method: 'OPTIONS', signal: controller.signal });
            clearTimeout(timeoutId);
            if (check.ok || check.status === 200) {
              return next();
            }
          } catch (e) {}

          const parsedUrl = new URL(req.url, 'http://localhost:5173');
          const pathname = parsedUrl.pathname;
          const method = req.method;

          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');

          if (method === 'OPTIONS') {
            res.statusCode = 200;
            res.end();
            return;
          }

          const { authorityDb } = await import('./server/lib/db.js');
          const data = await authorityDb.getState();

          // Full state
          if (pathname === '/api/authority' && method === 'GET') {
            res.statusCode = 200;
            res.end(JSON.stringify({ success: true, data }));
            return;
          }

          let body = {};
          if (method === 'POST' || method === 'PATCH') {
            const chunks = [];
            for await (const chunk of req) chunks.push(chunk);
            try { body = JSON.parse(Buffer.concat(chunks).toString() || '{}'); } catch (e) {}
          }

          // Requests
          if (pathname === '/api/authority/requests') {
            if (method === 'GET') {
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: data.requests || [] }));
              return;
            }
            if (method === 'POST') {
              const newReq = await authorityDb.saveRequest(body);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: newReq }));
              return;
            }
            if (method === 'PATCH') {
              const { index, id, decision, reason, leadAgency, leadOfficerName, leadOfficerId, leadOfficerContact } = body;
              const reqItem = await authorityDb.updateRequest(id !== undefined ? id : index, decision, reason, {
                leadAgency,
                leadOfficerName,
                leadOfficerId,
                leadOfficerContact
              });
              res.statusCode = reqItem ? 200 : 404;
              res.end(JSON.stringify({ success: Boolean(reqItem), data: reqItem }));
              return;
            }
          }

          // Allocations
          if (pathname === '/api/authority/allocations') {
            if (method === 'GET') {
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: data.allocations || [] }));
              return;
            }
            if (method === 'POST') {
              const newAlloc = await authorityDb.saveAllocation(body);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: newAlloc }));
              return;
            }
          }

          // Coordinations
          if (pathname === '/api/authority/coordinations') {
            if (method === 'GET') {
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: data.coordinations || [] }));
              return;
            }
            if (method === 'POST') {
              const record = await authorityDb.saveCoordination(body);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: record }));
              return;
            }
          }

          // Operations
          if (pathname === '/api/authority/operations') {
            if (method === 'GET') {
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: data.operations || [] }));
              return;
            }
            if (method === 'POST') {
              const op = await authorityDb.saveOperation(body);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: op }));
              return;
            }
          }

          // Logs
          if (pathname === '/api/authority/logs' && method === 'GET') {
            res.statusCode = 200;
            res.end(JSON.stringify({ success: true, data: data.logs || [] }));
            return;
          }
        }
        next();
      });
    }
  };
}

function godownBackendPlugin() {
  return {
    name: 'godown-backend-fallback',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.url && req.url.startsWith('/api/godown')) {
          try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 500);
            const check = await fetch('http://localhost:5000/api/godown', { method: 'OPTIONS', signal: controller.signal });
            clearTimeout(timeoutId);
            if (check.ok || check.status === 200) {
              return next();
            }
          } catch (e) {}

          const parsedUrl = new URL(req.url, 'http://localhost:5173');
          const pathname = parsedUrl.pathname;
          const method = req.method;

          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');

          if (method === 'OPTIONS') {
            res.statusCode = 200;
            res.end();
            return;
          }

          const { godownDb } = await import('./server/lib/db.js');
          const data = await godownDb.getState();

          // Full state
          if (pathname === '/api/godown' && method === 'GET') {
            res.statusCode = 200;
            res.end(JSON.stringify({ success: true, data }));
            return;
          }

          let body = {};
          if (method === 'POST' || method === 'PATCH') {
            const chunks = [];
            for await (const chunk of req) chunks.push(chunk);
            try { body = JSON.parse(Buffer.concat(chunks).toString() || '{}'); } catch (e) {}
          }

          // Inventory
          if (pathname === '/api/godown/inventory') {
            if (method === 'GET') {
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: data.inventory || [] }));
              return;
            }
            if (method === 'POST') {
              const item = await godownDb.saveStock(body);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: item }));
              return;
            }
            if (method === 'PATCH' || method === 'PUT') {
              const id = body.id || (data.inventory && data.inventory[body.index] && data.inventory[body.index].id);
              const item = await godownDb.updateStock(id, body);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: item }));
              return;
            }
          }

          // Allocations
          if (pathname === '/api/godown/allocations' && method === 'GET') {
            res.statusCode = 200;
            res.end(JSON.stringify({ success: true, data: data.allocations || [] }));
            return;
          }

          // Dispatch
          if (pathname === '/api/godown/dispatch' && method === 'POST') {
            const result = await godownDb.dispatchConvoy(body);
            if (result && result.success === false) {
              res.statusCode = result.status || 400;
              res.end(JSON.stringify({ success: false, error: result.error }));
              return;
            }
            res.statusCode = 200;
            res.end(JSON.stringify({ success: true, refNo: result.refNo, data: result }));
            return;
          }

          // Shortage
          if (pathname === '/api/godown/shortage' && method === 'POST') {
            const result = await godownDb.reportShortage(body.allocId || body.id, body.reason);
            res.statusCode = 200;
            res.end(JSON.stringify({ success: true, data: result }));
            return;
          }

          // Returns
          if (pathname === '/api/godown/returns/verify-restock' || (pathname === '/api/godown/returns' && (method === 'PATCH' || (method === 'POST' && body.action === 'verify-restock')))) {
            const result = await godownDb.verifyWarehouseRestock(body);
            if (result && result.success === false) {
              res.statusCode = result.status || 400;
              res.end(JSON.stringify({ success: false, error: result.error }));
              return;
            }
            res.statusCode = 200;
            res.end(JSON.stringify({ success: true, data: result }));
            return;
          }

          if (pathname === '/api/godown/returns') {
            if (method === 'POST') {
              const result = await godownDb.recordAreaReturn(body);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: result }));
              return;
            }
            res.statusCode = 200;
            res.end(JSON.stringify({ success: true, data: data.returns || [] }));
            return;
          }

          // Movements
          if (pathname === '/api/godown/movements' && method === 'GET') {
            res.statusCode = 200;
            res.end(JSON.stringify({ success: true, data: data.movements || [] }));
            return;
          }

          // Rivers Telemetry
          if (pathname === '/api/godown/rivers') {
            const basin = parsedUrl.searchParams.get('basin') || 'ab';
            try {
              const { riverTelemetryService } = await import('./server/admin/riverTelemetryService.js');
              const liveData = await riverTelemetryService.getLiveBasinRivers(basin);
              res.statusCode = 200;
              res.end(JSON.stringify(liveData));
              return;
            } catch (err) {
              res.statusCode = 500;
              res.end(JSON.stringify({ success: false, error: err.message }));
              return;
            }
          }
        }
        next();
      });
    }
  };
}

function groundBackendPlugin() {
  return {
    name: 'ground-backend-fallback',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.url && (req.url.startsWith('/api/ground') || req.url.startsWith('/api/ground-officer'))) {
          try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 500);
            const check = await fetch('http://localhost:5000/api/ground-officer', { method: 'OPTIONS', signal: controller.signal });
            clearTimeout(timeoutId);
            if (check.ok || check.status === 200) {
              return next();
            }
          } catch (e) {}

          const parsedUrl = new URL(req.url, 'http://localhost:5173');
          const pathname = parsedUrl.pathname;
          const method = req.method;

          res.setHeader('Content-Type', 'application/json');

          const { groundDb } = await import('./server/lib/db.js');

          let body = {};
          if (method === 'POST') {
            try {
              const buffers = [];
              for await (const chunk of req) buffers.push(chunk);
              const raw = Buffer.concat(buffers).toString();
              if (raw) body = JSON.parse(raw);
            } catch (e) {
              body = {};
            }
          }

          if (pathname.endsWith('/clear-return') && method === 'POST') {
            const result = await groundDb.clearAreaForReturn(body);
            res.statusCode = 200;
            res.end(JSON.stringify({ success: true, data: result }));
            return;
          }

          if (pathname.endsWith('/verify-delivery') && method === 'POST') {
            const result = await groundDb.verifyDelivery(body);
            res.statusCode = 200;
            res.end(JSON.stringify({ success: true, data: result }));
            return;
          }

          if (pathname.endsWith('/ready-distribution') && method === 'POST') {
            const result = await groundDb.markReadyForDistribution(body);
            res.statusCode = 200;
            res.end(JSON.stringify({ success: true, data: result }));
            return;
          }

          if (pathname.endsWith('/rescue-ops')) {
            if (method === 'POST') {
              const op = await groundDb.updateRescueProgress(body);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: op }));
              return;
            }
            const data = await groundDb.getState();
            res.statusCode = 200;
            res.end(JSON.stringify({ success: true, data: data.operations || [] }));
            return;
          }

          if (pathname.endsWith('/returns')) {
            if (method === 'POST') {
              const ret = await groundDb.submitReturnVerification(body);
              if (ret && ret.success === false) {
                res.statusCode = ret.status || 400;
                res.end(JSON.stringify({ success: false, error: ret.error }));
                return;
              }
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: ret }));
              return;
            }
            const data = await groundDb.getState();
            res.statusCode = 200;
            res.end(JSON.stringify({ success: true, data: data.returns || [] }));
            return;
          }

          if (pathname.endsWith('/reports')) {
            if (method === 'POST') {
              const rep = await groundDb.submitReport(body);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: rep }));
              return;
            }
            const data = await groundDb.getState();
            res.statusCode = 200;
            res.end(JSON.stringify({ success: true, data: data.fieldReports || [] }));
            return;
          }

          if (pathname === '/api/ground' || pathname === '/api/ground/state' || pathname === '/api/ground-officer' || pathname === '/api/ground-officer/state') {
            const data = await groundDb.getState();
            res.statusCode = 200;
            res.end(JSON.stringify({ success: true, data }));
            return;
          }
        }
        next();
      });
    }
  };
}

function monitoringBackendPlugin() {
  return {
    name: 'monitoring-backend-fallback',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.url && (req.url.startsWith('/api/monitoring') || req.url.startsWith('/api/announcements'))) {
          try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 500);
            const check = await fetch('http://localhost:5000/api/monitoring', { method: 'OPTIONS', signal: controller.signal });
            clearTimeout(timeoutId);
            if (check.ok || check.status === 200) {
              return next();
            }
          } catch (e) {}

          const parsedUrl = new URL(req.url, 'http://localhost:5173');
          const pathname = parsedUrl.pathname;
          const method = req.method;

          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');

          if (method === 'OPTIONS') {
            res.statusCode = 200;
            res.end();
            return;
          }

          const { monitoringDb, announcementsDb } = await import('./server/lib/db.js');

          let body = {};
          if (method === 'POST' || method === 'PATCH') {
            const chunks = [];
            for await (const chunk of req) chunks.push(chunk);
            try { body = JSON.parse(Buffer.concat(chunks).toString() || '{}'); } catch (e) {}
          }

          if (pathname === '/api/announcements') {
            if (method === 'GET') {
              const list = await announcementsDb.getActive();
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: list }));
              return;
            }
            if (method === 'POST') {
              const result = await announcementsDb.publish(body);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: result }));
              return;
            }
            if (method === 'DELETE') {
              const id = parsedUrl.searchParams.get('id');
              const result = await announcementsDb.unpin(id);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: result }));
              return;
            }
          }

          if (pathname === '/api/monitoring/chat' || pathname === '/api/chat') {
            if (method === 'POST') {
              const result = await monitoringDb.sendChat(body);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: result }));
              return;
            }
            const portal = parsedUrl.searchParams.get('portal') || parsedUrl.searchParams.get('role');
            const channel = parsedUrl.searchParams.get('channel');
            const chats = await monitoringDb.getChats(portal || channel);
            res.statusCode = 200;
            res.end(JSON.stringify({ success: true, data: chats }));
            return;
          }

          if (pathname === '/api/monitoring/escalations') {
            if (method === 'POST') {
              const result = await monitoringDb.escalateDiscrepancy(body);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: result }));
              return;
            }
          }

          if (pathname === '/api/monitoring/discrepancies/status' && method === 'POST') {
            const result = await monitoringDb.updateDiscrepancyStatus(body);
            res.statusCode = 200;
            res.end(JSON.stringify({ success: true, data: result }));
            return;
          }

          if (pathname === '/api/monitoring/cases/close' && method === 'POST') {
            const result = await monitoringDb.closeReturnCase(body);
            if (result && result.success === false) {
              res.statusCode = result.status || 400;
              res.end(JSON.stringify({ success: false, error: result.error }));
              return;
            }
            res.statusCode = 200;
            res.end(JSON.stringify({ success: true, data: result }));
            return;
          }

          if (pathname === '/api/monitoring/ops/anomaly' && method === 'POST') {
            const result = await monitoringDb.updateOpsAnomaly(body);
            res.statusCode = 200;
            res.end(JSON.stringify({ success: true, data: result }));
            return;
          }

          if (pathname === '/api/monitoring' || pathname === '/api/monitoring/state') {
            const data = await monitoringDb.getState();
            res.statusCode = 200;
            res.end(JSON.stringify({ success: true, data }));
            return;
          }
        }
        next();
      });
    }
  };
}

function citizenBackendPlugin() {
  return {
    name: 'citizen-backend-fallback',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.url && (req.url.startsWith('/api/citizen') || req.url.startsWith('/api/admin/news') || req.url.startsWith('/api/weather'))) {
          try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 500);
            const check = await fetch('http://localhost:5000/api/citizen/news', { method: 'OPTIONS', signal: controller.signal });
            clearTimeout(timeoutId);
            if (check.ok || check.status === 200) {
              return next();
            }
          } catch (e) {}

          const parsedUrl = new URL(req.url, 'http://localhost:5173');
          const pathname = parsedUrl.pathname;
          const method = req.method;

          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');

          if (method === 'OPTIONS') {
            res.statusCode = 200;
            res.end();
            return;
          }

          let body = {};
          if (method === 'POST' || method === 'PATCH') {
            const chunks = [];
            for await (const chunk of req) chunks.push(chunk);
            try { body = JSON.parse(Buffer.concat(chunks).toString() || '{}'); } catch (e) {}
          }

          // Live Weather Route
          if (pathname === '/api/citizen/weather' || pathname === '/api/weather') {
            const basin = parsedUrl.searchParams.get('basin') || 'bk';
            try {
              const { weatherService } = await import('./server/lib/weatherService.js');
              const w = await weatherService.getLiveWeather(basin);
              res.statusCode = 200;
              res.end(JSON.stringify(w));
              return;
            } catch (err) {
              res.statusCode = 500;
              res.end(JSON.stringify({ success: false, error: err.message }));
              return;
            }
          }

          // Citizen Published News
          if (pathname === '/api/citizen/news') {
            try {
              const { aiNewsService } = await import('./server/lib/aiNewsService.js');
              const news = await aiNewsService.getPublishedNews(15);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: news }));
              return;
            } catch (err) {
              res.statusCode = 500;
              res.end(JSON.stringify({ success: false, error: err.message }));
              return;
            }
          }

          // Citizen Incident Reporting
          if (pathname === '/api/citizen/incident') {
            try {
              const { citizenDb } = await import('./server/lib/db.js');
              if (method === 'POST') {
                const rec = await citizenDb.saveIncident(body);
                res.statusCode = 200;
                res.end(JSON.stringify({ success: true, data: rec }));
                return;
              }
              if (method === 'PATCH') {
                const updated = await citizenDb.acknowledgeIncident(body.id, body.status || 'ACKNOWLEDGED_BY_ADMIN');
                res.statusCode = 200;
                res.end(JSON.stringify({ success: true, data: updated }));
                return;
              }
              const list = await citizenDb.getIncidents();
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: list }));
              return;
            } catch (err) {
              res.statusCode = 500;
              res.end(JSON.stringify({ success: false, error: err.message }));
              return;
            }
          }

          // Citizen Portal Live Stats
          if (pathname === '/api/citizen/stats') {
            try {
              const basin = parsedUrl.searchParams.get('basin') || 'bk';
              const { citizenDb } = await import('./server/lib/db.js');
              const stats = await citizenDb.getCitizenPortalStats(basin);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: stats }));
              return;
            } catch (err) {
              res.statusCode = 500;
              res.end(JSON.stringify({ success: false, error: err.message }));
              return;
            }
          }

          // Admin AI News Drafts
          if (pathname === '/api/admin/news/drafts') {
            try {
              const { aiNewsService } = await import('./server/lib/aiNewsService.js');
              const drafts = await aiNewsService.getDrafts('pending_approval');
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: drafts }));
              return;
            } catch (err) {
              res.statusCode = 500;
              res.end(JSON.stringify({ success: false, error: err.message }));
              return;
            }
          }

          // Admin AI News Approve & Publish
          if (pathname === '/api/admin/news/approve' && method === 'POST') {
            try {
              const { aiNewsService } = await import('./server/lib/aiNewsService.js');
              const pub = await aiNewsService.approveDraft(body.id, body.approvedBy || 'District Admin');
              if (!pub) {
                res.statusCode = 404;
                res.end(JSON.stringify({ success: false, error: 'Draft not found or already published' }));
                return;
              }
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: pub }));
              return;
            } catch (err) {
              res.statusCode = 500;
              res.end(JSON.stringify({ success: false, error: err.message }));
              return;
            }
          }

          // Admin AI News Reject
          if (pathname === '/api/admin/news/reject' && method === 'POST') {
            try {
              const { aiNewsService } = await import('./server/lib/aiNewsService.js');
              const ok = await aiNewsService.rejectDraft(body.id);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: ok }));
              return;
            } catch (err) {
              res.statusCode = 500;
              res.end(JSON.stringify({ success: false, error: err.message }));
              return;
            }
          }

          // Admin Generate AI News On-Demand via Groq
          if (pathname === '/api/admin/news/generate' && method === 'POST') {
            try {
              const { aiNewsService } = await import('./server/lib/aiNewsService.js');
              const drafts = await aiNewsService.generateNewsFromLiveState(body.context || null);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: drafts }));
              return;
            } catch (err) {
              res.statusCode = 500;
              res.end(JSON.stringify({ success: false, error: err.message }));
              return;
            }
          }

          // Admin Published News List & Deletion
          if (pathname === '/api/admin/news/published') {
            try {
              const { aiNewsService } = await import('./server/lib/aiNewsService.js');
              if (method === 'DELETE') {
                const id = parsedUrl.searchParams.get('id') || body.id;
                const ok = await aiNewsService.deletePublishedNews(id);
                res.statusCode = 200;
                res.end(JSON.stringify({ success: ok }));
                return;
              }
              const list = await aiNewsService.getPublishedNews(50);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data: list }));
              return;
            } catch (err) {
              res.statusCode = 500;
              res.end(JSON.stringify({ success: false, error: err.message }));
              return;
            }
          }
        }
        next();
      });
    }
  };
}

export default defineConfig({
  plugins: [react(), adminBackendPlugin(), authorityBackendPlugin(), godownBackendPlugin(), groundBackendPlugin(), monitoringBackendPlugin(), citizenBackendPlugin()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true
      }
    }
  }
});
