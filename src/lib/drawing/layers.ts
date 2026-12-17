import { projectSchema, type DrawingProject, type DrawingFeature } from './model';

export type LayerAction = 'duplicate' | 'delete' | 'up' | 'down' | 'visibility' | 'lock';
export function changeLayer(project: DrawingProject, id: string, action: LayerAction): DrawingProject {
  const next = structuredClone(project);
  const index = next.features.findIndex(f => f.id === id);
  if (index < 0) throw new Error('Select an existing feature.');
  const feature = next.features[index];
  if (feature.properties.locked && !['lock', 'visibility'].includes(action)) throw new Error('Unlock this feature before editing it.');
  switch (action) {
    case 'lock': feature.properties.locked = !feature.properties.locked; break;
    case 'visibility': feature.properties.hidden = !feature.properties.hidden; break;
    case 'delete': next.features.splice(index, 1); break;
    case 'duplicate': {
      const copy = structuredClone(feature); copy.id = crypto.randomUUID(); copy.properties.name = `${copy.properties.name.slice(0, 113)} (copy)`;
      next.features.splice(index + 1, 0, copy); break;
    }
    case 'up': case 'down': {
      const target = index + (action === 'up' ? 1 : -1);
      if (target >= 0 && target < next.features.length) [next.features[index], next.features[target]] = [next.features[target], feature];
    }
  }
  return projectSchema.parse(next);
}
export function updateFeature(project: DrawingProject, id: string, update: (feature: DrawingFeature) => void): DrawingProject {
  const next = structuredClone(project);
  const feature = next.features.find(f => f.id === id);
  if (!feature) throw new Error('Select an existing feature.');
  if (feature.properties.locked) throw new Error('Unlock this feature before editing it.');
  update(feature);
  return projectSchema.parse(next);
}
