import { NextResponse } from 'next/server';
import { groundOfficerService } from '@/ground-officer/groundOfficerService';

export async function GET() {
  try {
    const state = await groundOfficerService.getFullState();
    return NextResponse.json({ success: true, data: state.returns || [] });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const body = await req.json();
    const ret = await groundOfficerService.submitReturnVerification(body);
    if (ret && ret.success === false) {
      return NextResponse.json({ success: false, error: ret.error }, { status: ret.status || 400 });
    }
    return NextResponse.json({ success: true, data: ret });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
