import { mapCenterSchema } from '../../../src/lib/multiple-maps/location';
import { coordinate } from '../../../src/lib/multiple-maps/schema';

export const onRequestGet: PagesFunction = ({ request }) => {
  const cf = request.cf;
  const parse = (value: unknown) => typeof value === 'string' ? coordinate(value) : typeof value === 'number' ? value : NaN;
  const center = mapCenterSchema.safeParse({ lat: parse(cf?.latitude), lng: parse(cf?.longitude) });
  const location = center.success ? {
    ...center.data,
    city: typeof cf?.city === 'string' && cf.city.length <= 100 ? cf.city : null,
    country: typeof cf?.country === 'string' && /^[A-Z]{2}$/.test(cf.country) ? cf.country : null,
  } : null;
  // Do not include IPs, use Cache API, or persist this per-request information.
  return Response.json({ location }, { headers: {
    'Cache-Control': 'private, no-store, max-age=0',
    'CDN-Cache-Control': 'no-store',
    'Cloudflare-CDN-Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex, nofollow',
  } });
};
