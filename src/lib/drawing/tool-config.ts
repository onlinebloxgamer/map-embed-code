import type { DrawingTool } from './engine';

/** Future tools must supply distinct content and defaults before adding a route. */
export interface DrawingToolConfig {
  path: string;
  title: string;
  heading: string;
  description: string;
  initialTool: DrawingTool;
  enabledTools?: readonly DrawingTool[];
}
export const drawingTool: DrawingToolConfig = {
  path: '/draw-on-a-map/',
  title: 'Draw on a Map – Free Online Map Drawing Tool',
  heading: 'Draw on a Map Online for Free',
  description: 'Draw lines, circles, polygons, arrows and markers on an interactive map. Customize, measure, download, share and embed your map for free.',
  initialTool: 'pan',
};
