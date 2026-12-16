// السكرتيرات في كل دولة، الزيارات الرسمية، ومحادثات الرئيس مع الجميع (كل الشخصيات خيالية)
import { uid, chance, clamp, money, pick, randInt } from './util';
import { addNews, adj, pushModal, spend } from './helpers';
import { KWD, MAX_WIVES, marryDirect, nightRisks } from './palace';

const SEC_NAMES = {
  ar: ['ريم', 'لين', 'ياسمين', 'نادين', 'رنا', 'سلمى', 'هالة', 'ميرا', 'جيهان', 'دينا'],
  eu: ['صوفيا', 'إيلينا', 'كلارا', 'آنا', 'ماريا', 'لورا', 'إيما', 'كاميل'],
  sa: ['فالنتينا', 'كاميلا', 'إيزابيلا', 'لوسيا', 'غابرييلا'],
  af: ['أمينة', 'زارا', 'نيا', 'عائشة', 'إيمانا'],
  as: ['ساكورا', 'مين جي', 'آيكو', 'بريا', 'لي نا'],
};

export const charm = (s) => s.president.charm ?? 92;

export function makeSecretaries(countries) {
  return Object.fromEntries(countries.map((c) => [c.id, { cid: c.id, name: pick(SEC_NAMES[c.region] || SEC_NAMES.ar), affection: randInt(35, 60), nights: 0, visits: 0 }]));
}

export const secOf = (s, cid) => s.secretaries?.[cid];
export const visitCost = 2;

export function visit(s, cid) {
  const c = s.countries.find((x) => x.id === cid);
  const sec = secOf(s, cid);
  const key = `visit_${cid}`;
  if (!c || !sec || s.wars.some((w) => w.cid === cid) || (s.cooldowns[key] && s.day < s.cooldowns[key]) || s.nation.treasury < visitCost) return false;
  spend(s, visitCost);
  s.cooldowns[key] = s.day + 15;
  sec.visits++;
  sec.affection = clamp(sec.affection + 4 + (charm(s) - 70) / 10, 0, 100);
  if (!c.occupied) c.hostility = clamp(c.hostility - 6, 0, 100);
  adj(s, 'reputation', 1);
  addNews(s, `✈️ الرئيس ${s.president.name} في زيارة رسمية إلى ${c.name}`, 'politics');
  const liked = sec.affection >= 70;
  pushModal(s, {
    type: 'visit',
    title: `✈️ زيارة رسمية: ${c.name}`,
    icon: 'globe',
    text: `انتهت المباحثات الرسمية. السكرتيرة ${sec.name} رافقتك طوال اليوم، و${liked ? 'واضح إنك عاجبها: ما تشيل عيونها عنك وتضحك على كل كلمة 😍' : 'لاحظت وسامتك وكاريزمتك وتبتسم لك بخجل'}. الليلة لك.`,
    data: { cid },
    options: [
      { label: `🌙 سهرة خاصة مع ${sec.name}`, hint: `إعجابها +15 · مخاطر العلاقات (فضيحة، مرض، طفل)` },
      { label: '🍽️ عشاء عمل', hint: `إعجابها +8 · علاقة ${c.name} +4` },
      { label: '🏨 الرجوع للفندق', hint: '+1 سمعة' },
    ],
  });
  return true;
}

export function resolveVisit(s, d, i) {
  const c = s.countries.find((x) => x.id === d.cid);
  const sec = secOf(s, d.cid);
  if (!c || !sec) return;
  if (i === 0) {
    sec.nights++;
    sec.affection = clamp(sec.affection + 15, 0, 100);
    s.family.affairs++;
    s.club.morale = Math.min(100, s.club.morale + 3);
    nightRisks(s, `السكرتيرة ${sec.name} (${c.name})`, { scandal: 0.08, ill: 0.03, kid: 0.25 });
  } else if (i === 1) {
    sec.affection = clamp(sec.affection + 8, 0, 100);
    if (!c.occupied) c.hostility = clamp(c.hostility - 4, 0, 100);
  } else adj(s, 'reputation', 1);
}

// سكرتيرة مغرمة تساعدك من الداخل
export const secretaryBonus = (s, cid) => ((secOf(s, cid)?.affection || 0) >= 80 ? 0.1 : 0);

// ===== المحادثات =====
const LINES = {
  wife: {
    sweet: { label: '💬 كلام حلو', eff: 'سعادتها +6', replies: ['يا بعد عمري إنت 🥹', 'لا تخليني أستحي 🙈', 'والله إنك أحلى رئيس بالعالم ❤️', 'وينك عني اليوم كله؟ اشتقت لك'] },
    advice: { label: '🧠 أبي رأيك', eff: 'نصيحة', replies: ['ركز على المنتخب، الشعب يحب الكورة', 'لا تكثر حروب، الناس تعبت', 'زوّد رواتب الجيش قبل لا يزعلون', 'ابن ملاعب، الاستضافة تجيب فلوس'] },
    blame: { label: '😤 عتاب', eff: 'سعادتها -8', replies: ['صار لك شهر ما سألت عني!', 'تعاتبني وأنت اللي غايب؟ 😒', 'خلاص... أنا غلطانة'] },
  },
  kid: {
    advice: { label: '📚 نصيحة أبوية', eff: 'كفاءته +1', replies: ['إن شاء الله يبه، ما راح أخيب ظنك', 'تامر أمر يا الوالد 🫡', 'أبي أصير مثلك بالضبط'] },
    scold: { label: '😠 توبيخ', eff: 'كفاءته +2 أو يزعل', replies: ['آسف يبه...', 'مو ذنبي! 😢', 'وعد ما أعيدها'] },
    joke: { label: '😂 سوالف ومزح', eff: 'معنويات العائلة', replies: ['هههههه يبه إنت أسطورة', 'حتى الرئيس ينكت؟ 😂', 'لا تقولها قدام الوزراء 🤣'] },
  },
  secretary: {
    flirt: { label: '😏 غزل', eff: 'إعجابها +8 · خطر تسريب 3%', replies: ['يا حلوك لما تتغزل 🙈', 'سيادة الرئيس... أخجلتني 😳', 'متى زيارتك الجاية؟ 😍', 'وسيم وكلامك حلو؟ ظلم والله'] },
    secrets: { label: '🕵️ أسرار بلدها', eff: 'تحتاج إعجاب 50%+ · تضعف دفاعهم 4%', replies: ['بس لأنك إنت... الجيش ناقصه ذخيرة 🤫', 'سمعت الوزراء يقولون إن الخزينة فاضية', 'ما أقدر أقول... حرام عليك 😟'] },
    propose: { label: '💍 تتزوجيني؟', eff: 'زواج فوري · مهر 4,000 د.ك · مصاهرة مع بلدها', replies: ['😳... أنا؟ زوجة الرئيس؟ موافقة!! 💍', 'كنت أنتظر هالكلمة من أول زيارة 🥹💍'] },
    invite: { label: '🇰🇼 دعوة للكويت', eff: 'إعجابها +5 · علاقة البلد +3', replies: ['أكيد جاية! ✈️', 'بشرط تستقبلني بنفسك 😉', 'الكويت؟ حلم عمري'] },
  },
  fan: {
    reply: { label: '❤️ رد على تعليقها', eff: '+متابعين · نادي المعجبين', replies: ['ما أصدق!! الرئيس رد علي 😭😭', 'بموت من الفرحة 🥹💙', 'صورة شاشة وبطبعها وبعلقها 😍', 'أحبك يا ريس 🇰🇼'] },
    autograph: { label: '✍️ توقيع وصورة', eff: '+2 نجمة للمعجبة', replies: ['أحلى يوم بحياتي!!! 📸', 'بخليها خلفية جوالي للأبد 🥹'] },
    compliment: { label: '😊 مجاملة', eff: '+1 نجمة · +متابعين', replies: ['لا تخليني أطير من الفرحة 🙈', 'إنت اللي حلو يا ريس 😳', 'خلاص صرت أسعد وحدة بالكويت 💙'] },
    vip: { label: '🎟️ دعوة للمقصورة', eff: '+2 نجمة · +5 ألف بنادي المعجبين', replies: ['جد؟؟؟ بالمقصورة الرئاسية؟! 😭🎉', 'بلبس أحلى شي عندي وبشجع لين يبح صوتي 📣', 'بقول لكل صديقاتي!!'] },
    call: { label: '📹 مكالمة فيديو', eff: '+3 نجوم · تنتشر على الحسابات', replies: ['يا ربي إنت حقيقي 😭😭', 'سجلت المكالمة وبنزلها الكل لازم يشوف 🔥', 'ما أصدق إني كلمت الرئيس!!'] },
    photo: { label: '📸 دزي صورتج', eff: 'ترسل لك صورتها', replies: ['هذي لك بس 🙈 ليتني أم عيالك 🥺', 'تصورتها لك اليوم 📸 عجبتك؟ 😳', 'شوف... هذي أنا 🙈 بس لا تراويها أحد', 'ليتني أم عيالك يا ريس 💍🥺'] },
    propose: { label: '💍 تبين تصيرين زوجتي؟', eff: 'زواج فوري · مهر 2,000 د.ك', replies: ['يمه!!! 😭😭 أكيييد موافقة!! ليتني أم عيالك وصار الحلم حقيقة 💍', 'جد تتكلم؟؟ 😳 موافقة موافقة موافقة!!'] },
  },
  ruler: {
    praise: { label: '🤝 مجاملة', eff: 'العلاقة +4', replies: ['وأنتم أهل الكرم يا فخامة الرئيس', 'نقدّر تواصلكم الطيب', 'بلدينا أخوة دائماً'] },
    threat: { label: '⚠️ تهديد', eff: 'العلاقة -12 · فرصة تنازلات', replies: ['هل هذا تهديد يا سيادة الرئيس؟!', 'لن نخضع للابتزاز', '... سنفكر بالأمر بجدية 😰'] },
    daughter: { label: '💍 أخطب بنتك', eff: 'زواج من أميرة · مهر 10,000 د.ك · العداء -40', replies: ['يشرفنا نسبكم يا فخامة الرئيس 🤝', 'على بركة الله، العرس بقصرنا!'] },
    merge: { label: '🌍 تلميح للاندماج', eff: 'جس نبض', replies: ['الفكرة ليست مستحيلة... 🤔', 'شعبنا لن يقبل أبداً!', 'لنتحدث بعد كأس الخليج 😅'] },
  },
};

export const chatOptions = (type) => LINES[type] || {};
const REFUSE = { full: `عندك ${MAX_WIVES} زوجات! طلّق وحدة أول 😅`, already: 'إحنا أصلاً متزوجين يا ريس 😂❤️', money: 'الخزينة ما تكفي للمهر 💸' };

export function pushChat(s, id, from, text, photo) {
  s.chats = s.chats || {};
  const log = (s.chats[id] = s.chats[id] || []);
  log.push(photo ? { from, text, day: s.day, photo } : { from, text, day: s.day });
  if (log.length > 12) log.splice(0, log.length - 12);
}

export function chat(s, type, id, key) {
  const L = LINES[type]?.[key];
  if (!L) return false;
  const ck = `chat_${id}_${key}`;
  if (s.cooldowns[ck] && s.day < s.cooldowns[ck]) return false;
  s.cooldowns[ck] = s.day + 2;
  let reply = pick(L.replies);
  const f = s.family;
  if (type === 'wife') {
    const w = f.wives.find((x) => x.id === id);
    if (!w) return false;
    if (key === 'sweet') w.happiness = clamp(w.happiness + 6, 0, 100);
    if (key === 'blame') w.happiness = clamp(w.happiness - 8, 0, 100);
  } else if (type === 'kid') {
    const k = f.children.find((x) => x.id === id);
    if (!k) return false;
    if (key === 'advice') k.skill = Math.min(99, k.skill + 1);
    if (key === 'scold') {
      if (chance(0.6)) k.skill = Math.min(99, k.skill + 2);
      else reply = 'مو ذنبي! 😢 (زعلان ويقفل الباب)';
    }
    if (key === 'joke') f.wives.forEach((w) => (w.happiness = clamp(w.happiness + 2, 0, 100)));
  } else if (type === 'secretary') {
    const sec = secOf(s, id);
    const c = s.countries.find((x) => x.id === id);
    if (!sec || !c) return false;
    if (key === 'flirt') {
      sec.affection = clamp(sec.affection + 8 + (charm(s) - 80) / 10, 0, 100);
      if (chance(0.03)) {
        adj(s, 'popularity', -3);
        addNews(s, `📱 تسريب رسائل غزل بين الرئيس وسكرتيرة في ${c.name}!`, 'politics');
      }
    } else if (key === 'secrets') {
      if (sec.affection >= 50 && !c.occupied) {
        c.defense = Math.max(15, Math.round(c.defense * 0.96));
        reply = pick(LINES.secretary.secrets.replies.slice(0, 2));
      } else {
        sec.affection = clamp(sec.affection - 5, 0, 100);
        reply = 'ما أقدر أقول... حرام عليك 😟';
      }
    } else if (key === 'propose') {
      if (sec.affection < 50) reply = 'سيادة الرئيس... بعدني ما أعرفك زين 😅 (تحتاج إعجاب 50%+)';
      else {
        const r = marryDirect(s, { secCid: c.id, name: `${sec.name} (${c.name})`, bg: 'secretary', bgName: `سكرتيرة من ${c.name}`, desc: '', kwd: 4000 });
        reply = REFUSE[r] || reply;
        if (r === 'ok') {
          sec.affection = 100;
          if (!c.occupied) {
            c.marriage = true;
            c.hostility = clamp(c.hostility - 15, 0, 100);
          }
        }
      }
    } else if (key === 'invite') {
      sec.affection = clamp(sec.affection + 5, 0, 100);
      if (!c.occupied) c.hostility = clamp(c.hostility - 3, 0, 100);
    }
  } else if (type === 'fan') {
    const fan = s.social.fans.find((x) => x.id === id);
    if (!fan) return false;
    if (key === 'reply') {
      Object.keys(s.social.followers).forEach((k) => (s.social.followers[k] = Math.round(s.social.followers[k] * 1.005 * 100) / 100));
      s.social.fanClub += 1;
    } else if (key === 'autograph') fan.level = Math.min(5, fan.level + 2);
    else if (key === 'compliment') {
      fan.level = Math.min(5, fan.level + 1);
      Object.keys(s.social.followers).forEach((k) => (s.social.followers[k] = Math.round(s.social.followers[k] * 1.003 * 100) / 100));
    } else if (key === 'vip') {
      fan.level = Math.min(5, fan.level + 2);
      s.social.fanClub += 5;
    } else if (key === 'call') {
      fan.level = Math.min(5, fan.level + 3);
      Object.keys(s.social.followers).forEach((k) => (s.social.followers[k] = Math.round(s.social.followers[k] * 1.02 * 100) / 100));
      adj(s, 'popularity', 1);
    } else if (key === 'photo') {
      fan.level = Math.min(5, fan.level + 1);
      fan.unread = false;
      pushChat(s, id, 'me', L.label.replace(/^\S+\s/, ''));
      pushChat(s, id, 'them', reply, fan.name);
      return true;
    } else if (key === 'propose') {
      const r = marryDirect(s, { fanId: fan.id, name: `${fan.name.replace(/[_.].*$|\d+$/, '').trim()} (@${fan.name})`, bg: 'media', bgName: 'معجبة صارت زوجة', desc: '', kwd: 2000 });
      reply = REFUSE[r] || reply;
      if (r === 'ok') fan.level = 5;
    }
    fan.unread = false;
  } else if (type === 'ruler') {
    const c = s.countries.find((x) => x.id === id);
    if (!c || c.occupied) return false;
    if (key === 'praise') c.hostility = clamp(c.hostility - 4, 0, 100);
    else if (key === 'threat') {
      c.hostility = clamp(c.hostility + 12, 0, 100);
      if (s.nation.military > c.defense * 1.5 && chance(0.5)) {
        const pay = Math.round(10 + c.loot * 0.03);
        s.nation.treasury += pay;
        reply = `... حسناً، سنرسل ${money(pay)} كـ"هدية" 😰`;
      } else reply = pick(['هل هذا تهديد يا سيادة الرئيس؟!', 'لن نخضع للابتزاز']);
    } else if (key === 'daughter') {
      if (c.hostility >= 60) reply = 'بنتي لعدونا؟ مستحيل! (العداء لازم أقل من 60)';
      else {
        const r = marryDirect(s, { name: `الأميرة ${pick(['نوف', 'العنود', 'ريم', 'دانة', 'جود', 'لولوة', 'هيا'])} (${c.name})`, bg: 'princess', bgName: `أميرة من ${c.name}`, cid: c.id, desc: '', kwd: 10000 });
        reply = REFUSE[r] || reply;
      }
    } else if (key === 'merge') {
      reply = c.puppet || c.hostility < 25 ? 'الفكرة ليست مستحيلة... أرسل عرضك الرسمي 🤔' : c.hostility > 60 ? 'شعبنا لن يقبل أبداً!' : 'لنتحدث بعد كأس الخليج 😅';
    }
  } else return false;
  pushChat(s, id, 'me', L.label.replace(/^\S+\s/, ''));
  pushChat(s, id, 'them', reply);
  return true;
}
