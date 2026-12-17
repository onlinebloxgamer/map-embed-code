import { mapId } from '../../../src/lib/multiple-maps/schema';
import { LIMITS, projectSchema } from '../../../src/lib/drawing/model';
import { authorizeMap, database, HttpError, json, readJson, respond, type Env } from '../../_shared/runtime';
import { publicDrawing, invalidateDrawing } from '../../_shared/public-drawing';
function idOf(value: unknown) { const id = mapId.safeParse(value); if (!id.success) throw new HttpError(404, 'This drawing is unavailable.'); return id.data; }
export const onRequestGet: PagesFunction<Env> = ({ request, env, params, waitUntil }) => respond(() => publicDrawing(request, env, idOf(params.id), waitUntil));
export const onRequestPatch: PagesFunction<Env> = ({ request, env, params, waitUntil }) => respond(async () => {
  const id = idOf(params.id); const hash = await authorizeMap(request, env);
  const input = projectSchema.safeParse(await readJson(request, LIMITS.bytes));
  if (!input.success) throw new HttpError(422, 'The drawing exceeds limits or contains invalid geometry/settings.');
  const result = await database(env).prepare('UPDATE drawing_maps SET configuration = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND edit_token_hash = ?').bind(JSON.stringify(input.data), id, hash).run();
  if (!result.meta.changes) throw new HttpError(403, 'This credential cannot edit the requested drawing.');
  waitUntil(invalidateDrawing(request, id)); return json({ id });
});
export const onRequestDelete: PagesFunction<Env> = ({ request, env, params, waitUntil }) => respond(async () => {
  const id = idOf(params.id); const hash = await authorizeMap(request, env);
  const result = await database(env).prepare('DELETE FROM drawing_maps WHERE id = ? AND edit_token_hash = ?').bind(id, hash).run();
  if (!result.meta.changes) throw new HttpError(403, 'This credential cannot delete the requested drawing.');
  waitUntil(invalidateDrawing(request, id)); return json({ id, deleted: true });
});
/** POST is private recovery; credentials travel only in Authorization, never a URL. */
export const onRequestPost: PagesFunction<Env> = ({ request, env, params }) => respond(async () => {
  const id = idOf(params.id); const hash = await authorizeMap(request, env);
  const row = await database(env).prepare('SELECT configuration FROM drawing_maps WHERE id = ? AND edit_token_hash = ?').bind(id, hash).first<{ configuration: string }>();
  if (!row) throw new HttpError(403, 'This recovery credential is invalid or the drawing was deleted.');
  return json({ id, configuration: projectSchema.parse(JSON.parse(row.configuration)) });
});
export const onRequest: PagesFunction<Env> = () => json({ error: 'Method not allowed.' }, 405);
