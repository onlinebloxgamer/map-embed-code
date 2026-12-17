import { z } from 'zod';
import { LIMITS, projectSchema } from '../../../src/lib/drawing/model';
import { challenge, clientKey, database, digest, HttpError, json, random, rateLimit, readJson, respond, sameOrigin, type Env } from '../../_shared/runtime';
const createSchema = z.object({ configuration: projectSchema, verification: z.string().min(1).max(2048) });
export const onRequestPost: PagesFunction<Env> = ({ request, env }) => respond(async () => {
  sameOrigin(request);
  const input = createSchema.safeParse(await readJson(request, LIMITS.bytes + 4096));
  if (!input.success) throw new HttpError(422, 'Provide a valid drawing project within the feature and geometry limits.');
  const db = database(env);
  await rateLimit(db, `drawing-create:${await clientKey(request, env)}`, 60, 6);
  await challenge(request, env, input.data.verification, 'publish-map');
  const id = random(16); const token = random(32);
  await db.prepare('INSERT INTO drawing_maps (id, configuration, edit_token_hash) VALUES (?, ?, ?)').bind(id, JSON.stringify(input.data.configuration), await digest(token)).run();
  return json({ id, token }, 201);
});
export const onRequest: PagesFunction<Env> = () => json({ error: 'Use POST to save a drawing.' }, 405);
