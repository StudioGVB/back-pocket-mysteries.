import { NextResponse } from 'next/server';
import { getLivePricingServer } from '@/lib/live-pricing';

export async function GET() {
  try {
    const pricing = await getLivePricingServer({ bypassCache: true });
    return NextResponse.json(pricing, {
      headers: {
        'Cache-Control': 'no-store, max-age=0',
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'Unable to load pricing' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
