import { clamp, uid } from './util';

export function addNews(s, text, type = 'info') {
  s.news.unshift({ id: uid('n'), day: s.day, text, type });
  if (s.news.length > 60) s.news.length = 60;
}

const PCT = ['popularity', 'loyalty', 'reputation', 'kuwaitOil', 'electricity'];

export function adj(s, key, delta) {
  if (PCT.includes(key)) s.nation[key] = clamp(Math.round((s.nation[key] + delta) * 10) / 10, 0, 100);
  else if (key === 'military') s.nation.military = Math.max(5, Math.round(s.nation.military + delta));
  else s.nation[key] = Math.round((s.nation[key] + delta) * 10) / 10;
}

export function spend(s, amount) {
  s.nation.treasury = Math.round((s.nation.treasury - amount) * 10) / 10;
}

export const teamName = (s, id) => (id === 'CLUB' ? s.club.name : id === 'KUW' ? 'منتخب الكويت' : s.teams[id]?.name || id);

// مكافأة منصب يشغله أحد أبناء الرئيس (0 إذا شاغر)
export function posBonus(s, pos) {
  const k = s.family?.children.find((c) => c.position === pos);
  return k ? k.skill / 70 : 0;
}

export function pushModal(s, modal) {
  s.modals.push(modal);
}
