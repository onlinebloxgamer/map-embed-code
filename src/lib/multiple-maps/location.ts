import { z } from 'zod';
import { latitude, longitude } from './schema';

export const mapCenterSchema = z.object({ lat: latitude, lng: longitude });
export type MapCenter = z.infer<typeof mapCenterSchema>;
