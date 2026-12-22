// Vercel: /owner/api/:action (login | logout | stats | export | kick-team) يوصل هنا عن طريق vercel.json
import { ownerHandler, guarded } from '../../lib/handlers.js';

const h = guarded(ownerHandler);
export default function handler(req, res) {
  return h(req, res, String(req.query.action || ''));
}
