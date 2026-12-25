import compassHandler from '../../api/generate-compass.js';
import { runVercelHandler } from './_vercelAdapter.mjs';

export default async (request) => {
  return runVercelHandler(compassHandler, request);
};
