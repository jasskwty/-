// Vercel: /owner/api/:action (login | logout | stats | export | kick-team) يوصل هنا عن طريق vercel.json
import { ownerHandler } from '../../lib/handlers.js';

export default function handler(req, res) {
  return ownerHandler(req, res, String(req.query.action || ''));
}
