import { mapCenterSchema, type MapCenter } from './location';

// This data is only a camera hint. Never add it to map configuration or browser storage.
export async function visitorCenter(signal: AbortSignal): Promise<MapCenter | null> {
  try {
    const response = await fetch('/api/map-tool/location', { cache: 'no-store', credentials: 'omit', signal });
    if (!response.ok) return null;
    const payload = await response.json() as { location?: unknown };
    const result = mapCenterSchema.safeParse(payload.location);
    return result.success ? result.data : null;
  } catch { return null; }
}
