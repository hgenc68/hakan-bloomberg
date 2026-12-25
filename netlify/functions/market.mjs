import marketHandler from '../../api/market.js';
import { runVercelHandler } from './_vercelAdapter.mjs';

export default async (request) => {
  return runVercelHandler(marketHandler, request);
};
