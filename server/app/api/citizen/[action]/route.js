import { NextResponse } from 'next/server';
import { aiNewsService } from '@/lib/aiNewsService.js';
import { weatherService } from '@/lib/weatherService.js';
import { citizenDb } from '@/lib/db.js';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Cache-Control': 'no-cache, no-store, must-revalidate',
};

function json(data, status = 200) {
  return NextResponse.json(data, { status, headers: corsHeaders });
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 200, headers: corsHeaders });
}

export async function GET(request, { params }) {
  try {
    const { action } = await params;
    const { searchParams } = new URL(request.url);
    const basin = searchParams.get('basin') || 'bk';

    if (action === 'weather') {
      const weather = await weatherService.getLiveWeather(basin);
      return json({ success: true, ...weather });
    }

    if (action === 'news') {
      const news = await aiNewsService.getPublishedNews(20);
      return json({ success: true, data: news });
    }

    if (action === 'stats') {
      const stats = await citizenDb.getCitizenPortalStats(basin);
      return json({ success: true, data: stats });
    }

    if (action === 'incident') {
      const incidents = await citizenDb.getIncidents();
      return json({ success: true, data: incidents });
    }

    return json({ success: false, error: 'Citizen action not found' }, 404);
  } catch (error) {
    console.error('Citizen GET failed:', error);
    return json({ success: false, error: error.message || 'Unable to process citizen request' }, 500);
  }
}

export async function POST(request, { params }) {
  try {
    const { action } = await params;
    if (action === 'incident') {
      const body = await request.json();
      const inc = await citizenDb.saveIncident(body);
      return json({ success: true, data: inc });
    }
    return json({ success: false, error: 'Citizen POST action not found' }, 404);
  } catch (error) {
    console.error('Citizen POST failed:', error);
    return json({ success: false, error: error.message || 'Unable to process citizen request' }, 500);
  }
}

export async function PATCH(request, { params }) {
  try {
    const { action } = await params;
    if (action === 'incident') {
      const body = await request.json();
      const updated = await citizenDb.acknowledgeIncident(body.id, body.status || 'ACKNOWLEDGED_BY_ADMIN');
      return json({ success: true, data: updated });
    }
    return json({ success: false, error: 'Citizen PATCH action not found' }, 404);
  } catch (error) {
    console.error('Citizen PATCH failed:', error);
    return json({ success: false, error: error.message || 'Unable to update citizen incident' }, 500);
  }
}
