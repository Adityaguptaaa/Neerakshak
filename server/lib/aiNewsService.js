// NEERAKSHAK AI-Powered Disaster News & Public Bulletin Synthesis Engine
// Powered by Groq Cloud LLM API (openai/gpt-oss-120b) + MongoDB Persistence

import fs from 'fs';
import path from 'path';
import { getDatabase } from './mongodb.js';

export const GROQ_MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'];

// Shared in-memory resilient store so Draft -> Publish -> Citizen Portal stays synced even if DB reconnects
if (!globalThis.__NEERAKSHAK_NEWS_STORE__) {
  globalThis.__NEERAKSHAK_NEWS_STORE__ = {
    drafts: [],
    published: []
  };
}
const newsStore = globalThis.__NEERAKSHAK_NEWS_STORE__;

function getGroqApiKey() {
  if (process.env.GROQ_API_KEY && process.env.GROQ_API_KEY.startsWith('gsk_')) {
    return process.env.GROQ_API_KEY.trim();
  }
  try {
    const candidates = [
      path.resolve(process.cwd(), '.env.local'),
      path.resolve(process.cwd(), '.env'),
      path.resolve(process.cwd(), '..', '.env.local'),
      path.resolve(process.cwd(), '..', '.env')
    ];
    for (const file of candidates) {
      if (fs.existsSync(file)) {
        const raw = fs.readFileSync(file, 'utf8');
        const match = raw.match(/^\s*GROQ_API_KEY\s*=\s*(.+)$/m);
        if (match && match[1]) {
          const val = match[1].trim().replace(/^["']|["']$/g, '');
          if (val && val.startsWith('gsk_')) {
            process.env.GROQ_API_KEY = val;
            return val;
          }
        }
      }
    }
  } catch (e) {}
  return '';
}

export const aiNewsService = {
  getAvailableModels() {
    return [...GROQ_MODELS];
  },

  /**
   * Synthesize real-time breaking news bulletins using Groq AI
   * Analyzes live operational state across Admin, Authority, Godown, Ground, and Monitoring.
   */
  async generateNewsFromLiveState(operationalContext = null) {
    const apiKey = getGroqApiKey();
    if (!apiKey) {
      throw new Error('GROQ_API_KEY is missing in environment (.env). Configure a valid Groq API key to generate AI news.');
    }

    const db = await getDatabase();
    let contextData = operationalContext;

    if (!contextData) {
      try {
        if (db) {
          const [areas, alerts, allocations, requests, dispatches, deliveries, ops, returns, incidents, rivers] = await Promise.all([
            db.collection('affectedareas').find({}).toArray(),
            db.collection('floodalerts').find({}).toArray(),
            db.collection('resourceallocations').find({}).toArray(),
            db.collection('resourcerequests').find({}).toArray(),
            db.collection('dispatchrecords').find({}).toArray(),
            db.collection('deliveryverifications').find({}).toArray(),
            db.collection('groundoperations').find({}).toArray(),
            db.collection('returnrecords').find({}).toArray(),
            db.collection('citizen_incidents').find({}).sort({ createdAt: -1 }).limit(5).toArray(),
            db.collection('rivers').find({}).toArray()
          ]);

          contextData = {
            rivers: rivers.slice(0, 5).map(r => `${r.name}: ${r.current}m (Danger ${r.danger}m, Trend: ${r.trend || 'Monitored'})`),
            activeAreas: areas.slice(0, 8).map(a => `${a.name} (${a.block || ''}, Severity: ${a.severity}, Population: ${a.pop || a.population || 0})`),
            alerts: alerts.slice(0, 6).map(al => `${al.title} at ${al.location} (${al.severity}): ${al.desc || al.description || ''}`),
            allocations: allocations.slice(0, 5).map(al => `Allocation ${al.id} to ${al.village}: ${al.summary} (${al.godownStatus})`),
            requests: requests.slice(0, 4).map(rq => `Field request ${rq.id} from ${rq.village}: ${rq.items} (${rq.status})`),
            dispatches: dispatches.slice(0, 5).map(d => `Convoy ${d.gatePass || d.id} to ${d.assignedSector || d.areaName || 'Sector'} via ${d.vehicle || 'Relief Truck'}`),
            deliveries: deliveries.slice(0, 5).map(dv => `Delivery verified at ${dv.areaName || dv.sector} by ${dv.officer || dv.groundOfficer || 'Ground Officer'}`),
            rescues: ops.slice(0, 5).map(op => `${op.team || 'NDRF Unit'} at ${op.sector || op.village}: ${op.rescued || 0} evacuated, ${op.stranded || 0} stranded`),
            returns: returns.slice(0, 3).map(r => `Restock audit for ${r.sector}: ${r.good || 0} equipment units cleared`),
            citizenIncidents: incidents.map(i => `${i.category} reported at ${i.location} (${i.waterDepth || 'Flooded'})`)
          };
        } else {
          // Read from in-memory db cache if MongoDB isn't connected right now
          const { adminDb, authorityDb, godownDb, groundDb } = await import('./db.js');
          const [ad, au, gd, go] = await Promise.all([
            adminDb.getState(),
            authorityDb.getState(),
            godownDb.getState(),
            groundDb.getState()
          ]);
          contextData = {
            rivers: (ad.rivers || []).slice(0, 5).map(r => `${r.name}: ${r.current}m (Danger ${r.danger}m)`),
            activeAreas: (ad.areas || []).slice(0, 6).map(a => `${a.name} (${a.severity}, Pop ${a.pop || 0})`),
            alerts: (ad.alerts || []).slice(0, 5).map(al => `${al.title} at ${al.location} (${al.severity})`),
            allocations: (au.allocations || []).slice(0, 4).map(al => `${al.id} to ${al.village}: ${al.summary}`),
            dispatches: (gd.dispatches || []).slice(0, 4).map(d => `${d.gatePass || d.id} to ${d.assignedSector || d.areaName}`),
            rescues: (go.ops || []).slice(0, 4).map(op => `${op.team || 'Rescue'} at ${op.sector || op.village}`)
          };
        }
      } catch (err) {
        console.warn('Operational state collection notice:', err.message);
      }
    }

    const stateSummary = JSON.stringify(contextData || {
      activeObservation: 'Live hydrology and DEOC monitoring active across Indian river basins.',
      timestamp: new Date().toISOString()
    }, null, 2);

    const prompt = `You are the Official Chief Disaster Communications Officer for NEERAKSHAK (India Flood Management Command).
Analyze the LIVE operational telemetry below and synthesize 2 to 3 crisp, factual, real-time breaking news bulletins for citizens.

LIVE TELEMETRY SNAPSHOT (${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST):
${stateSummary}

OUTPUT STRICTLY AS VALID JSON:
{
  "news": [
    {
      "headline": "Concise breaking headline based on telemetry (max 11 words)",
      "summary": "2 clear, factual sentences summarizing exact river levels, relief dispatches, alerts, or ground operations from the telemetry.",
      "category": "One of: RESCUE OPS | RELIEF DISPATCH | EMBANKMENT ALERT | RIVER WATCH | SHELTER & AID",
      "categoryClass": "One of: cat-rescue | cat-convoy | cat-alert | cat-river | cat-support",
      "urgency": "One of: CRITICAL | HIGH | MODERATE | INFO",
      "location": "Exact sector / river / district from telemetry",
      "sourceAction": "Exact operational action trigger from telemetry"
    }
  ]
}
RULES:
- Base EVERY bulletin strictly on the provided live telemetry (or live hydrological/flood readiness status if queues are empty).
- Never invent foreign places or irrelevant stock boilerplate.`;

    let generatedNews = [];
    let modelUsed = GROQ_MODELS[0];
    let lastError = 'Unknown Groq API error';

    for (const model of GROQ_MODELS) {
      try {
        const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: 'system', content: 'Output only a valid JSON object with a "news" array. Zero extra commentary.' },
              { role: 'user', content: prompt }
            ],
            temperature: 0.3,
            response_format: { type: 'json_object' }
          })
        });

        if (response.ok) {
          const resData = await response.json();
          const content = resData.choices?.[0]?.message?.content;
          if (content) {
            const parsed = JSON.parse(content);
            if (Array.isArray(parsed.news) && parsed.news.length > 0) {
              generatedNews = parsed.news;
              modelUsed = model;
              break;
            }
          }
        } else {
          lastError = `Groq HTTP ${response.status}: ${(await response.text()).slice(0, 180)}`;
          console.warn(`Groq model ${model} failed:`, lastError);
        }
      } catch (err) {
        lastError = err.message;
        console.warn(`Groq API attempt failed with model ${model}:`, err.message);
      }
    }

    if (!generatedNews || generatedNews.length === 0) {
      throw new Error(`Groq AI synthesis failed (${lastError}). Verify network & Groq API access.`);
    }

    const now = new Date();
    const formattedDrafts = generatedNews.map((item, index) => ({
      id: `DRAFT-${Date.now()}-${index}-${Math.random().toString(36).substring(2, 6)}`,
      headline: item.headline || 'Live Disaster Situation Update',
      summary: item.summary || 'District flood monitoring and relief operations are active.',
      category: item.category || 'RIVER WATCH',
      categoryClass: item.categoryClass || 'cat-river',
      urgency: item.urgency || 'HIGH',
      location: item.location || 'Command Basin',
      sourceAction: item.sourceAction || 'Groq Live Telemetry Analysis',
      status: 'pending_approval',
      aiModel: modelUsed,
      generatedAt: now.toISOString(),
      timestampFormatted: now.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }) + ' IST'
    }));

    // Always persist in shared memory store AND MongoDB
    newsStore.drafts = [...formattedDrafts, ...newsStore.drafts.filter(d => d.status === 'pending_approval')].slice(0, 30);

    if (db) {
      try {
        await db.collection('ai_news_drafts').insertMany(formattedDrafts.map(d => ({ ...d })));
      } catch (e) {
        console.warn('Failed to persist AI news drafts to MongoDB:', e.message);
      }
    }

    return formattedDrafts;
  },

  async getDrafts(status = 'pending_approval') {
    const db = await getDatabase();
    if (db) {
      try {
        const query = status ? { status } : {};
        const drafts = await db.collection('ai_news_drafts').find(query, { projection: { _id: 0 } }).sort({ generatedAt: -1 }).toArray();
        if (drafts && drafts.length > 0) {
          newsStore.drafts = drafts;
          return drafts;
        }
      } catch (e) {
        console.warn('getDrafts error:', e.message);
      }
    }
    return status ? newsStore.drafts.filter(d => d.status === status) : [...newsStore.drafts];
  },

  async approveDraft(draftId, approvedBy = 'District Admin (GIS Command)') {
    const db = await getDatabase();
    let draft = null;

    if (db) {
      try {
        draft = await db.collection('ai_news_drafts').findOne({ id: draftId }, { projection: { _id: 0 } });
      } catch (e) {}
    }

    if (!draft) {
      draft = newsStore.drafts.find(d => d.id === draftId);
    }
    if (!draft) return null;

    const now = new Date();
    const publishedItem = {
      id: `NEWS-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      draftId: draft.id,
      headline: draft.headline,
      summary: draft.summary,
      details: draft.summary,
      category: draft.category,
      categoryClass: draft.categoryClass,
      urgency: draft.urgency,
      location: draft.location,
      image: '/Gemini_Generated_Image_q9w16bq9w16bq9w1.png',
      approvedBy,
      aiModel: draft.aiModel || 'openai/gpt-oss-120b',
      publishedAt: now.toISOString(),
      timestamp: 'Just now',
      timestampFormatted: now.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }) + ' IST',
      status: 'published'
    };

    // Update memory store immediately
    newsStore.drafts = newsStore.drafts.filter(d => d.id !== draftId);
    newsStore.published.unshift(publishedItem);

    if (db) {
      try {
        await db.collection('citizen_news').insertOne({ ...publishedItem });
        await db.collection('ai_news_drafts').updateOne(
          { id: draftId },
          { $set: { status: 'published', approvedAt: now.toISOString(), approvedBy } }
        );
      } catch (e) {
        console.warn('approveDraft DB sync error:', e.message);
      }
    }

    return publishedItem;
  },

  async rejectDraft(draftId) {
    newsStore.drafts = newsStore.drafts.filter(d => d.id !== draftId);
    const db = await getDatabase();
    if (db) {
      try {
        await db.collection('ai_news_drafts').deleteOne({ id: draftId });
      } catch (e) {
        console.warn('rejectDraft error:', e.message);
      }
    }
    return true;
  },

  async getPublishedNews(limit = 20) {
    const db = await getDatabase();
    if (db) {
      try {
        const news = await db.collection('citizen_news')
          .find({ status: 'published' }, { projection: { _id: 0 } })
          .sort({ publishedAt: -1 })
          .limit(limit)
          .toArray();
        if (news && news.length > 0) {
          newsStore.published = news;
          return news;
        }
      } catch (e) {
        console.warn('getPublishedNews error:', e.message);
      }
    }
    return newsStore.published.slice(0, limit);
  },

  async deletePublishedNews(newsId) {
    newsStore.published = newsStore.published.filter(n => n.id !== newsId);
    const db = await getDatabase();
    if (db) {
      try {
        await db.collection('citizen_news').deleteOne({ id: newsId });
      } catch (e) {
        console.warn('deletePublishedNews error:', e.message);
      }
    }
    return true;
  },

  /**
   * Background trigger called when operational actions occur
   */
  triggerAutoNewsOnAction(actionName, details) {
    setTimeout(async () => {
      try {
        await this.generateNewsFromLiveState({
          recentAction: actionName,
          actionDetails: details
        });
      } catch (e) {
        console.warn('Background auto-news generation skipped:', e.message);
      }
    }, 100);
  }
};
