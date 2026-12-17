import { mapId } from '../multiple-maps/schema';
import { z } from 'zod';
export const embedOptionsSchema = z.object({ width: z.number().int().min(240).max(2400), height: z.number().int().min(240).max(1600), responsive: z.boolean(), zoom: z.number().min(0).max(20), navigation: z.boolean(), legend: z.boolean() });
export type EmbedOptions = z.infer<typeof embedOptionsSchema>;
const attribute = (s: string) => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
export function drawingLinks(origin: string, id: string, title: string, input: EmbedOptions) {
  mapId.parse(id); const options = embedOptionsSchema.parse(input);
  const publicUrl = new URL(`/drawing/${id}`, origin).href;
  const embed = new URL(`/drawing-embed/${id}`, origin); embed.searchParams.set('zoom', String(options.zoom)); embed.searchParams.set('navigation', options.navigation ? '1' : '0'); embed.searchParams.set('legend', options.legend ? '1' : '0');
  return { publicUrl, embedUrl: embed.href, code: `<iframe src="${attribute(embed.href)}" title="${attribute(title)}" width="${options.responsive ? '100%' : options.width}" height="${options.height}" style="border:0;max-width:100%;" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>` };
}
