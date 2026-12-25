import compilePineHandler from '../../api/compile-pine.js';
import { runVercelHandler } from './_vercelAdapter.mjs';

export default async (request) => {
  return runVercelHandler(compilePineHandler, request);
};
