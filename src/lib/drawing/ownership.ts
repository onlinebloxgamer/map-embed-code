import { z } from 'zod';
import { editToken, mapId } from '../multiple-maps/schema';
export const ownershipSchema = z.object({ kind: z.literal('drawing-map-recovery'), version: z.literal(1), id: mapId, token: editToken });
export type DrawingOwnership = z.infer<typeof ownershipSchema>;
