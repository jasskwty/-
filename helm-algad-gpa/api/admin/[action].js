// Vercel: /admin-panel/api/:action (login | logout | stats | export) يوصل هنا عن طريق vercel.json
import { adminHandler } from '../../lib/handlers.js';

export default function handler(req, res) {
  return adminHandler(req, res, String(req.query.action || ''));
}
