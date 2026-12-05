import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/lib/supabase/client';
import { z } from 'zod';

export const maxDuration = 60;

const createReadingSchema = z.object({
  waterLevelMeters: z.number().min(0),
  confidence: z.number().min(0).max(1),
  annotatedImageBase64: z.string().optional().default(''),
  calibrationPoints: z.array(z.object({
    x: z.number(),
    y: z.number(),
    label: z.string(),
    realValueCm: z.number(),
    viewportX: z.number().optional(),
    viewportY: z.number().optional(),
    createdAt: z.string().optional(),
  })).optional(),
  referenceLevelCm: z.number().min(0).optional(),
  timestamp: z.string().datetime().optional(),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const validated = createReadingSchema.parse(body);

    const supabase = getSupabaseClient();
    if (!supabase) {
      return NextResponse.json({ error: 'Database not configured' }, { status: 503 });
    }

    // Verify camera exists
    const { data: camera, error: cameraError } = await supabase
      .from('cameras')
      .select('id')
      .eq('id', id)
      .single();
    
    if (cameraError || !camera) {
      return NextResponse.json({ error: 'Camera not found' }, { status: 404 });
    }

    const { data: reading, error: insertError } = await supabase
      .from('camera_readings')
      .insert({
        camera_id: id,
        water_level_meters: validated.waterLevelMeters,
        confidence: validated.confidence,
        annotated_image_base64: validated.annotatedImageBase64,
        calibration_points: validated.calibrationPoints ?? null,
        reference_level_cm: validated.referenceLevelCm ?? null,
        timestamp: validated.timestamp ? new Date(validated.timestamp).toISOString() : new Date().toISOString(),
      })
      .select()
      .single();

    if (insertError) {
      console.error('Error saving reading:', insertError);
      return NextResponse.json({ error: 'Failed to save reading' }, { status: 500 });
    }

    return NextResponse.json({ reading }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Validation error', details: error.issues }, { status: 400 });
    }
    console.error('Error saving reading:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    
    const supabase = getSupabaseClient();
    if (!supabase) {
      return NextResponse.json({ error: 'Database not configured' }, { status: 503 });
    }

    // Verify camera exists
    const { data: camera, error: cameraError } = await supabase
      .from('cameras')
      .select('id')
      .eq('id', id)
      .single();
    
    if (cameraError || !camera) {
      return NextResponse.json({ error: 'Camera not found' }, { status: 404 });
    }

    const { searchParams } = new URL(request.url);
    const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 100);
    const offset = parseInt(searchParams.get('offset') || '0');
    const from = searchParams.get('from');
    const to = searchParams.get('to');

    let query = supabase
      .from('camera_readings')
      .select('*', { count: 'exact' })
      .eq('camera_id', id)
      .order('timestamp', { ascending: false })
      .range(offset, offset + limit - 1);

    if (from) {
      query = query.gte('timestamp', from);
    }
    if (to) {
      query = query.lte('timestamp', to);
    }

    const { data: readings, error, count } = await query;

    if (error) {
      console.error('Error fetching readings:', error);
      return NextResponse.json({ error: 'Failed to fetch readings' }, { status: 500 });
    }

    return NextResponse.json({ readings, total: count ?? 0, limit, offset });
  } catch (error) {
    console.error('Error fetching readings:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
