import { NextResponse } from 'next/server';
import { aiNewsService } from '@/lib/aiNewsService.js';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function json(data, status = 200) {
  return NextResponse.json(data, { status, headers: corsHeaders });
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 200, headers: corsHeaders });
}

export async function GET(_request, { params }) {
  try {
    const { action } = await params;

    if (action === 'drafts') {
      return json({ success: true, data: await aiNewsService.getDrafts() });
    }

    if (action === 'published') {
      return json({ success: true, data: await aiNewsService.getPublishedNews() });
    }

    return json({ success: false, error: 'News action not found' }, 404);
  } catch (error) {
    console.error('Admin news GET failed:', error);
    return json({ success: false, error: 'Unable to load news' }, 500);
  }
}

export async function POST(request, { params }) {
  try {
    const { action } = await params;

    if (action === 'generate') {
      const drafts = await aiNewsService.generateNewsFromLiveState();
      return json({ success: true, data: drafts });
    }

    if (action === 'approve') {
      const { id, approvedBy } = await request.json();
      if (!id) return json({ success: false, error: 'Draft ID is required' }, 400);

      const published = await aiNewsService.approveDraft(id, approvedBy);
      if (!published) return json({ success: false, error: 'Draft not found or could not be published' }, 404);
      return json({ success: true, data: published });
    }

    if (action === 'reject') {
      const { id } = await request.json();
      if (!id) return json({ success: false, error: 'Draft ID is required' }, 400);

      const rejected = await aiNewsService.rejectDraft(id);
      if (!rejected) return json({ success: false, error: 'Draft not found or could not be removed' }, 404);
      return json({ success: true });
    }

    return json({ success: false, error: 'News action not found' }, 404);
  } catch (error) {
    console.error('Admin news POST failed:', error);
    return json({ success: false, error: 'Unable to process news action' }, 500);
  }
}

export async function DELETE(request, { params }) {
  try {
    const { action } = await params;
    if (action !== 'published') {
      return json({ success: false, error: 'News action not found' }, 404);
    }

    const id = new URL(request.url).searchParams.get('id');
    if (!id) return json({ success: false, error: 'Published news ID is required' }, 400);

    const deleted = await aiNewsService.deletePublishedNews(id);
    if (!deleted) return json({ success: false, error: 'Published news could not be removed' }, 404);
    return json({ success: true, data: { id } });
  } catch (error) {
    console.error('Admin news DELETE failed:', error);
    return json({ success: false, error: 'Unable to remove published news' }, 500);
  }
}
