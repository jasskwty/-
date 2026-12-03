// Instagram webhook. GET = تأكيد الربط من ميتا. POST = الرسائل (الرد الآلي ينضاف بالخطوة الجاية).
const VERIFY_TOKEN = process.env.IG_VERIFY_TOKEN || 'helm-42b0bc981fbe812e';

export default function handler(req, res) {
  if (req.method === 'GET') {
    const q = req.query || {};
    if (q['hub.mode'] === 'subscribe' && q['hub.verify_token'] === VERIFY_TOKEN) {
      res.setHeader('Content-Type', 'text/plain');
      return res.status(200).send(String(q['hub.challenge'] || ''));
    }
    return res.status(403).send('forbidden');
  }
  if (req.method === 'POST') return res.status(200).send('ok');
  res.setHeader('Allow', 'GET, POST');
  return res.status(405).send('method not allowed');
}
