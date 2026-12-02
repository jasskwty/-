// Vercel: POST /api/track/visit | click | calc
import { trackHandler } from '../../lib/handlers.js';

export default function handler(req, res) {
  return trackHandler(req, res, String(req.query.kind || ''));
}
