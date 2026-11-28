// NEERAKSHAK AI-Powered Disaster News & Public Bulletin Synthesis Engine
// Powered by Groq LLM API (openai/gpt-oss-120b) + MongoDB Persistence

import { getDatabase } from './mongodb.js';

const GROQ_API_KEY = process.env.GROQ_API_KEY || '';
export const GROQ_MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'];

export const aiNewsService = {
  getAvailableModels() {
    return [...GROQ_MODELS];
  },
  /**
   * Synthesize real-time breaking news bulletins using Groq AI
   * Analyzes live operational state across Admin, Authority, Godown, Ground, and Monitoring.
   */
  async generateNewsFromLiveState(operationalContext = null) {
    const db = await getDatabase();
    let contextData = operationalContext;

    if (!contextData && db) {
      try {
        const [areas, alerts, dispatches, deliveries, ops, returns] = await Promise.all([
          db.collection('affectedareas').find({}).toArray(),
          db.collection('floodalerts').find({}).toArray(),
          db.collection('dispatchrecords').find({}).toArray(),
          db.collection('deliveryverifications').find({}).toArray(),
          db.collection('groundoperations').find({}).toArray(),
          db.collection('returnrecords').find({}).toArray()
        ]);

        contextData = {
          activeAreas: areas.map(a => `${a.name} (${a.block || ''}, Severity: ${a.severity}, Population: ${a.pop || a.population})`),
          alerts: alerts.map(al => `${al.title} at ${al.location} (${al.severity}): ${al.desc || al.description}`),
          dispatches: dispatches.slice(0, 5).map(d => `Convoy Gate-Pass ${d.gatePass} to ${d.assignedSector || d.areaName || 'Sector'} via ${d.vehicle} carrying ${JSON.stringify(d.supplies || d.loadedResources || {})}`),
          deliveries: deliveries.slice(0, 5).map(dv => `Receipt verified at ${dv.areaName || dv.sector} with ${dv.shortage || 0} variance by Officer ${dv.officer || dv.groundOfficer}`),
          rescues: ops.slice(0, 5).map(op => `${op.team || 'Rescue Unit'} active in ${op.sector || op.village}: ${op.rescued || 0} citizens evacuated, ${op.stranded || 0} stranded`),
          returns: returns.slice(0, 3).map(r => `Equipment return logged for ${r.sector}: ${r.good || 0} good condition restocked`)
        };
      } catch (err) {
        console.warn('Could not collect live operational state for AI news:', err.message);
      }
    }

    const stateSummary = JSON.stringify(contextData || {
      note: 'General flood monitoring active across Kosi and Brahmaputra river basins. Continuous CWC hydrological telemetry watch engaged.'
    }, null, 2);

    const prompt = `You are the Official Chief Disaster Communications Officer for NEERAKSHAK (Integrated Flood Management System).
Based on the following REAL operational emergency response telemetry from the ground, warehouse, and administration, generate 2 to 4 high-impact, professional, journalist-grade flood news bulletins for citizens and authorities.

LIVE OPERATIONAL TELEMETRY:
${stateSummary}

STRICT INSTRUCTIONS:
- You must output ONLY a valid JSON object matching this schema:
{
  "news": [
    {
      "headline": "Crisp, authoritative breaking headline (max 12 words)",
      "summary": "2 informative, journalistic sentences explaining the event, humanitarian impact, or government relief effort.",
      "category": "One of: RESCUE OPS | RELIEF DISPATCH | EMBANKMENT ALERT | RIVER WATCH | SHELTER & AID",
      "categoryClass": "One of: cat-rescue | cat-convoy | cat-alert | cat-river | cat-support",
      "urgency": "One of: CRITICAL | HIGH | MODERATE | INFO",
      "location": "Sector / District name mentioned in the data",
      "sourceAction": "Short summary of the operational trigger, e.g. NDRF Convoy Dispatched to Nirmali"
    }
  ]
}
- Do NOT fabricate non-existent foreign locations. Stick to Indian flood contexts (Kosi, Supaul, Saharsa, Purnia, Brahmaputra, Kamrup, etc.) present in the telemetry.
- If operational telemetry is sparse, report on 24x7 CWC hydrological monitoring, emergency helpline readiness (1077 / 112), and active relief camp preparations.`;

    let generatedNews = [];
    let lastError = null;

    for (const model of GROQ_MODELS) {
      try {
        const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${GROQ_API_KEY}`
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: 'system', content: 'You are an emergency disaster information officer. Output valid JSON object with "news" array only.' },
              { role: 'user', content: prompt }
            ],
            temperature: 0.35,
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
              break;
            }
          }
        } else {
          const errBody = await response.text();
          console.warn(`Groq model ${model} failed (${response.status}):`, errBody);
        }
      } catch (err) {
        lastError = err;
        console.warn(`Groq API attempt failed with model ${model}:`, err.message);
      }
    }

    // High quality deterministic fallback if external AI API is unreachable
    if (!generatedNews || generatedNews.length === 0) {
      generatedNews = [
        {
          headline: 'District Disaster Management Authority Activates 24×7 Flood Command',
          summary: 'District Emergency Operations Center (DEOC) has initiated continuous hydrological telemetry tracking across low-lying flood sectors. Multi-agency NDRF and SDRF rescue craft remain on active deployment standby.',
          category: 'RIVER WATCH',
          categoryClass: 'cat-river',
          urgency: 'HIGH',
          location: 'District Command HQ',
          sourceAction: 'Automated DEOC System Protocol'
        },
        {
          headline: 'Central Relief Godown Depots Stocked with Emergency Quotas',
          summary: 'Emergency supplies including SOLAS buoyancy life jackets, purified drinking water canisters, and high-protein food rations have been verified at central distribution bays for priority dispatch.',
          category: 'SHELTER & AID',
          categoryClass: 'cat-support',
          urgency: 'MODERATE',
          location: 'Central Relief Godown',
          sourceAction: 'Warehouse Logistics Audit'
        }
      ];
    }

    // Format and persist drafts into MongoDB
    const now = new Date();
    const formattedDrafts = generatedNews.map((item, index) => ({
      id: `DRAFT-${Date.now()}-${index}-${Math.random().toString(36).substring(2, 6)}`,
      headline: item.headline || 'Emergency Flood Update',
      summary: item.summary || 'Disaster relief operations active under district administration coordination.',
      category: item.category || 'RIVER WATCH',
      categoryClass: item.categoryClass || 'cat-river',
      urgency: item.urgency || 'HIGH',
      location: item.location || 'Flood Sector',
      sourceAction: item.sourceAction || 'Live Field Telemetry',
      status: 'pending_approval',
      aiModel: 'Groq LLaMA (openai/gpt-oss-120b)',
      generatedAt: now.toISOString(),
      timestampFormatted: now.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }) + ' IST'
    }));

    if (db) {
      try {
        await db.collection('ai_news_drafts').insertMany(formattedDrafts);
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
        return drafts || [];
      } catch (e) {
        console.warn('getDrafts error:', e.message);
      }
    }
    return [];
  },

  async approveDraft(draftId, approvedBy = 'District Admin (GIS Command)') {
    const db = await getDatabase();
    if (!db) return null;

    try {
      const draft = await db.collection('ai_news_drafts').findOne({ id: draftId });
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
        publishedAt: now.toISOString(),
        timestamp: 'Just now',
        timestampFormatted: now.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }) + ' IST',
        status: 'published'
      };

      // Save to citizen_news collection
      await db.collection('citizen_news').insertOne({ ...publishedItem });

      // Mark draft as approved
      await db.collection('ai_news_drafts').updateOne(
        { id: draftId },
        { $set: { status: 'published', approvedAt: now.toISOString(), approvedBy } }
      );

      return publishedItem;
    } catch (e) {
      console.warn('approveDraft error:', e.message);
      return null;
    }
  },

  async rejectDraft(draftId) {
    const db = await getDatabase();
    if (!db) return false;
    try {
      await db.collection('ai_news_drafts').deleteOne({ id: draftId });
      return true;
    } catch (e) {
      console.warn('rejectDraft error:', e.message);
      return false;
    }
  },

  async getPublishedNews(limit = 10) {
    const db = await getDatabase();
    if (db) {
      try {
        const news = await db.collection('citizen_news')
          .find({ status: 'published' }, { projection: { _id: 0 } })
          .sort({ publishedAt: -1 })
          .limit(limit)
          .toArray();
        if (news && news.length > 0) return news;
      } catch (e) {
        console.warn('getPublishedNews error:', e.message);
      }
    }
    return [];
  },

  async deletePublishedNews(newsId) {
    const db = await getDatabase();
    if (!db) return false;
    try {
      await db.collection('citizen_news').deleteOne({ id: newsId });
      return true;
    } catch (e) {
      console.warn('deletePublishedNews error:', e.message);
      return false;
    }
  },

  /**
   * Background trigger called when operational actions occur
   */
  triggerAutoNewsOnAction(actionName, details) {
    // Run asynchronously without blocking caller
    setTimeout(async () => {
      try {
        await this.generateNewsFromLiveState({
          recentAction: actionName,
          actionDetails: details
        });
      } catch (e) {
        console.warn('Background auto-news generation failed:', e.message);
      }
    }, 100);
  }
};
