// Vercel: /admin-panel/api/:action (login | logout | stats | export) يوصل هنا عن طريق vercel.json
import { adminHandler, guarded } from '../../lib/handlers.js';

const h = guarded(adminHandler);
export default function handler(req, res) {
  return h(req, res, String(req.query.action || ''));
}
