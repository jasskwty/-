// Every screen of the game except the board and the interview.
import { h, $, button, row, tabs, sheet, facts, portrait, evidencePicture, notice } from "./ui.js";
import { call, callSlow } from "./brain.js";
import * as audio from "./audio.js";

const memory = {};
const refill = (game, screen) => game.show(screen, true);

const LEVELS = [
  ["محقق جديد", "جانٍ واحد، وآثار أكثر، وستة أيام لإغلاق الملف."], ["محقق متمرس", "قد يكون للجاني شريك، والمهلة خمسة أيام."],
  ["قضية العمر", "آثار أقل، ومشتتات أكثر، ونيابة أشد، وأربعة أيام فقط."],
];
const KINDS = [[null, "أي نوع"], ["Homicide", "قتل"], ["Assault", "اعتداء"], ["Burglary", "سرقة وسطو"], ["Narcotics", "مخدرات"], ["Fraud", "احتيال"]];

export function menu(game) {
  return h("section.title", h("h1", "محرك التحقيقات الجنائية"), h("div.menu",
    game.hasSave() && button("متابعة القضية", () => game.resume(), "main"),
    button("قضية جديدة", () => game.show(newCase), game.hasSave() ? "" : "main"),
    button("طريقة اللعب", () => game.show(help)), button("الإعدادات", () => game.show(settings))));
}

export function newCase(game) {
  memory.level ??= 1;
  memory.kind ??= null;
  return h("section.title", h("h1", "قضية جديدة"),
    h("div.choice", h("h3", "الصعوبة"), LEVELS.map(([name, text], i) => button([h("b", name), h("div.small.dim", text)], () => { memory.level = i + 1; refill(game, newCase); }, memory.level === i + 1 ? "on" : ""))),
    h("div.choice", h("h3", "نوع القضية"), h("div.chips", KINDS.map(([id, name]) => button(name, () => { memory.kind = id; refill(game, newCase); }, memory.kind === id ? "on" : "")))),
    h("div.row", { style: { marginTop: "1rem" } }, button("ابدأ التحقيق", () => game.begin(memory.level, memory.kind), "main"), button("رجوع", () => game.show(menu), "plain")),
    game.hasSave() && h("p.small.dim", "بدء قضية جديدة يستبدل القضية المحفوظة."));
}

export function help(game) {
  const lines = game.isTouch
    ? [["تحرّك", "القرص الأيسر"], ["انظر", "اسحب على بقية الشاشة"], ["افتح أو افحص", "زر «استعمال»"], ["الأدوات", "الأيقونات على الجانب"]]
    : [["W A S D", "المشي، ومع Shift تسرع، وC للانحناء"], ["الفأرة", "النظر، والزر الأيمن للتقريب"], ["E", "افتح درجاً، افحص دليلاً، استعمل لوحة أو باباً"], ["1 إلى 6", "الأدوات. الزر الأيسر يستعمل الأداة"],
      ["Tab", "ملف القضية"], ["M", "الخريطة والانتقال"], ["B", "لوحة الأدلة"], ["Esc", "استراحة وإعدادات"]];
  return sheet("طريقة اللعب", () => game.back(), "scroll", h("div.paper",
    h("h2", "كيف تُحل القضية"),
    ["في مسرح الجريمة اقترب من الأشياء وثبّت النظر عليها حتى تكتمل الحلقة البرتقالية، فتُسجَّل دليلاً.",
      "افتح الأدراج والخزائن وارفع السجاد. جرّب الأشعة فوق البنفسجية على الأرض، والمسحوق على المقابض والخزنة، والعدسة على الألياف، والمصباح المائل على الزوايا المعتمة.",
      "صوّر الدليل في مكانه قبل تحريزه، فقيمته أمام المحكمة أعلى.",
      "خذ الأدلة إلى المختبر الجنائي (من الخريطة)، واطلب الفحوص، ثم انتظر النتيجة.",
      "استدعِ الأشخاص في غرفة التحقيق. اسأل، وراقب الوجه، ثم واجههم بما يناقض كلامهم.",
      "التفتيش والحسابات والاتصالات والقبض تحتاج إذناً من النيابة، والإذن يحتاج قرينة.",
      "حين يكتمل الملف، قدّم لائحة الاتهام من مكتبك في إدارة المباحث."].map((text, i) => h("p", `${i + 1}. ${text}`)),
    h("h2", "التحكم"), facts(lines)));
}

export function settings(game) {
  const s = game.settings;
  const slide = (name, key, low, high, step) => h("label.setting", name, h("input", { type: "range", min: low, max: high, step, value: s[key], oninput: (e) => { game.set(key, +e.target.value); e.target.nextSibling.textContent = Math.round((+e.target.value - low) / (high - low) * 100) + "%"; } }), h("span.small.dim", Math.round((s[key] - low) / (high - low) * 100) + "%"));
  const turn = (name, key, note) => h("label.check", h("input", { type: "checkbox", checked: s[key], onchange: (e) => game.set(key, e.target.checked) }), h("div", name, note && h("div.small.dim", note)));
  return sheet("الإعدادات", () => game.back(), "scroll", h("div.list", { style: { maxWidth: "44rem" } },
    h("h3", "الصوت"), slide("الصوت العام", "all", 0, 1, 0.05), slide("الموسيقى", "music", 0, 1, 0.05), slide("المؤثرات", "effects", 0, 1, 0.05), turn("أصوات الشخصيات", "voices", "تُقرأ الإجابات بصوت إن وُجد صوت عربي."),
    h("h3", "التحكم"), slide("حساسية النظر", "sensitivity", 0.3, 2.5, 0.05), slide("مجال الرؤية", "field", 50, 85, 1), turn("عكس المحور العمودي", "inverted"),
    h("h3", "الصورة"), slide("دقة الصورة", "quality", 0.5, 1, 0.125), turn("ضبط الدقة تلقائياً", "auto", "تنخفض الدقة وحدها إذا ثقلت اللعبة على جهازك."),
    h("h3", "المساعدة"), turn("اقتراحات الزميل", "advice", "سطر أعلى الشاشة يقترح الخطوة التالية."), turn("وصف الإيماءات كتابةً", "captions"),
    game.hasClaude() && turn("الذكاء الاصطناعي", "claude", "يفهم أسئلتك المكتوبة بكلماتك ويقيّم أسباب طلباتك إلى النيابة. يُحسب من استخدامك في Claude.")));
}

export function pause(game) {
  return h("section.title", h("h1", "استراحة"), h("div.menu", button("متابعة", () => game.close(), "main"), button("طريقة اللعب", () => game.show(help)), button("الإعدادات", () => game.show(settings)), button("حفظ والعودة إلى القائمة", () => game.quit())));
}

function dossierPage(d) {
  return h("div.paper", h("h1", d.title),
    facts([["رقم القضية", d.caseNumber], ["التصنيف الأولي", d.categoryLabel], ["المكان", d.subjectName], ["المدينة", d.city], ["الطقس", d.weather]]),
    h("h2", "التكليف"), h("p.pre", d.briefing), h("h2", "نص البلاغ"), h("p.pre", d.emergencyCallTranscript), h("h2", "محضر أول دورية"), h("p.pre", d.firstResponderReport),
    h("h2", { Deceased: "الضحية", Institution: "الجهة المتضررة" }[d.subjectKind] ?? "الطرف المتضرر"), h("p", d.subjectName), h("p", d.subjectSummary),
    h("h2", "الأشخاص"), d.people.map((p) => h("p", h("b", p.name), "، ", p.relation, p.isReporter ? "، مصدر البلاغ" : "")));
}

export function briefing(game) {
  return sheet("ملف جديد على مكتبك", null, "scroll", h("div.column", dossierPage(call("dossier")), h("div.row", button("إلى مسرح الجريمة", () => game.travel(call("dossier").crimeSceneId), "main"), button("ابقَ في المكتب", () => game.close()))));
}

export const evidenceRow = (item, more = {}) => {
  const v = item.view;
  return row({ picture: evidencePicture(v.modelId), title: v.name, detail: [v.natureLabel, v.locationName].filter(Boolean).join("، "), badge: v.isCollected ? v.sealNumber : v.isRecord ? "" : "في مكانه", badgeLook: "dim", ...more });
};

const SCREENS = { summary: "الملخص", evidence: "الأدلة", people: "الأشخاص", reports: "تقارير المختبر", warrants: "النيابة", journal: "السجل" };

export function caseFile(game) {
  memory.tab ??= "summary";
  const tab = memory.tab, pick = (key) => (id) => { memory[key] = id; refill(game, caseFile); };
  let content;
  if (tab === "summary") {
    const leads = call("advice");
    content = h("main.triple", { style: { gridTemplateColumns: "minmax(0,1fr) minmax(0,1.9fr)" } },
      h("div.column.scroll", h("h3", "خيوط مفتوحة"), leads.length ? leads.map((l) => h("div.item", h("div", l.text))) : h("p.dim", "لا خيوط مفتوحة الآن.")), h("div.scroll", dossierPage(call("dossier"))));
  } else if (tab === "evidence") {
    const items = call("inventory");
    const item = items.find((i) => i.view.id === memory.evidence) ?? items[0];
    content = items.length ? h("main.split", h("div.scroll.list", items.map((i) => evidenceRow(i, { isOn: i === item, action: () => pick("evidence")(i.view.id) }))), h("div.scroll", evidencePage(game, item))) : h("main", h("p.dim", "لم يُعثر على أي دليل بعد. ابدأ من مسرح الجريمة."));
  } else if (tab === "people") {
    const all = call("people");
    const one = all.find((p) => p.file.person.id === memory.person) ?? all[0];
    content = h("main.split", h("div.scroll.list", all.map((p) => personRow(p, { isOn: p === one, action: () => pick("person")(p.file.person.id) }))), h("div.scroll", personPage(one)));
  } else if (tab === "reports") {
    const { reports } = call("lab");
    const one = reports.find((r) => r.view.id === memory.report) ?? reports.at(-1);
    content = one ? h("main.split", h("div.scroll.list", [...reports].reverse().map((r) => row({ title: r.view.title, detail: r.view.evidenceName, badge: r.view.awaitsReference ? "بانتظار عينة" : "", isOn: r === one, action: () => pick("report")(r.view.id) }))), h("div.scroll", reportPage(one))) : h("main", h("p.dim", "لم تصل تقارير بعد."));
  } else if (tab === "warrants") {
    const { decisions } = call("prosecutor");
    const one = decisions.find((d) => d.view.id === memory.decision) ?? decisions.at(-1);
    content = h("main.split", h("div.scroll.list", button("طلب جديد إلى النيابة", () => game.show(prosecutor), "main"), [...decisions].reverse().map((d) => row({ title: d.kindName, detail: d.view.targetName, badge: d.view.approved ? "موافقة" : "مرفوض", badgeLook: d.view.approved ? "green" : "red", isOn: d === one, action: () => pick("decision")(d.view.id) }))),
      h("div.scroll", one ? decisionPage(one) : h("p.dim", "كل إجراء يمس الحياة الخاصة يحتاج إلى إذن مكتوب: التفتيش، والحسابات البنكية، والاتصالات، والقبض.")));
  } else content = h("main.scroll", h("div.paper", call("journal").reverse().map((j) => h("p", h("span.dim", j.at), h("br"), j.text))));
  return h("section.sheet", h("header", h("h1", "ملف القضية"), button("لوحة الأدلة", () => game.board()), button("إغلاق", () => game.close())), h("div.column", tabs(SCREENS, tab, pick("tab")), (content.classList.add("grow"), content.style.minHeight = 0, content)));
}

function evidencePage(game, item) {
  const v = item.view;
  return h("div.paper", h("figure", h("img", { src: evidencePicture(v.modelId), alt: "" })), h("h1", v.name),
    facts([["النوع", v.natureLabel], ["مكان العثور", v.locationName], ["الوقت", item.at], !v.isRecord && ["الإجراء", (v.isPhotographed ? "صُوّر في مكانه" : "لم يُصوّر") + (v.isCollected ? "، ومحرز برقم " + v.sealNumber : "، ولم يُحرّز بعد")], !v.isRecord && ["قيمته أمام المحكمة", v.admissibility + "%"]]),
    h("h2", "الفحص الأولي"), h("p.pre", v.description), v.inspectionNote ? h("p", v.inspectionNote) : !v.isRecord && h("p.dim", "لم يُفحص عن قرب بعد."),
    v.findings.length > 0 && [h("h2", "ما يثبته حتى الآن"), v.findings.map((f) => h("p", "• " + f.text))],
    !v.isRecord && !item.trace && (v.isCollected || item.stays) && h("div.row", { style: { marginTop: "1rem" } }, button(v.isCollected ? "إخراجه من الكيس وفحصه" : "فحصه عن قرب", () => game.inspect(v.id), v.isExamined ? "" : "main")));
}

const personRow = (p, more) => row({ picture: portrait(p.file.person), isFace: true, title: p.file.person.name, detail: p.file.person.occupation, badge: p.file.hasConfessed ? "اعتراف" : p.file.inCustody ? "رهن التوقيف" : p.file.hasLawyer ? "بمحامٍ" : "", ...more });

function personPage(p) {
  const f = p.file, x = f.person;
  return h("div.paper", h("figure", h("img", { src: portrait(x), alt: "" })), h("h1", x.name), facts([["العمر", x.age + " سنة"], ["المهنة", x.occupation], ["الصلة بالقضية", x.relation + (x.isReporter ? "، مصدر البلاغ" : "")], ["السجل الأمني", x.policeRecord], p.custody && ["رهن التوقيف حتى", p.custody]]),
    h("p", x.background), h("h2", "الأقوال"), f.statements.length ? f.statements.map(statementLine) : h("p.dim", "لا أقوال مسجلة بعد."),
    f.findings.length > 0 && [h("h2", "ما تقوله الأدلة"), f.findings.map((t) => h("p", "• " + (t.text ?? t)))]);
}

const statementLine = (s) => h("p", h("span.dim", s.topicLabel + ": "), "«" + s.text + "»", s.isRefuted && h("b.red", " (ثبت عدم صحته)"));

const reportPage = (r) => h("div.paper", h("h1", r.view.title), facts([["رقم التقرير", r.view.reportNumber], ["المادة المفحوصة", r.view.evidenceName], ["تاريخ الإصدار", r.at]]), h("p.pre", r.view.body), h("h2", "النتيجة"), h("p", h("b", r.view.conclusion)), r.view.awaitsReference && h("p.dim", "تكتمل المضاهاة تلقائياً عند وصول عينة مرجعية من الأشخاص."));

const decisionPage = (d) => h("div.paper", h("div.stampbox", { class: d.view.approved ? "green" : "red" }, d.view.approved ? "صدرت الموافقة" : "مرفوض"), h("p.pre", { style: { marginTop: "1rem" } }, d.view.letter), d.view.letter ? null : d.view.reasons.map((t) => h("p", "• " + t)), h("p.dim", d.at));

const OFFICES = { Headquarters: [0.47, 0.52], InterrogationRoom: [0.52, 0.44], ForensicsLab: [0.62, 0.63], ProsecutorOffice: [0.36, 0.66] };
const QUARTERS = [[0.18, 0.8], [0.8, 0.78], [0.24, 0.44], [0.76, 0.42], [0.52, 0.84], [0.12, 0.6], [0.88, 0.58], [0.36, 0.28], [0.62, 0.26], [0.86, 0.24], [0.16, 0.22], [0.68, 0.88]];

export function map(game) {
  const places = call("locations");
  const one = places.find((p) => p.view.id === memory.place) ?? places.find((p) => p.isHere);
  const pick = (id) => { memory.place = id; refill(game, map); };
  let next = 0;
  const pins = places.map((p) => {
    const [x, y] = OFFICES[p.view.environment] ?? QUARTERS[next++ % QUARTERS.length];
    return button(p.view.name, () => pick(p.view.id), `pinpoint${p === one ? " on" : ""}${p.isHere ? " here" : ""}${p.view.isAccessible ? "" : " shut"}`, { style: { right: (1 - x) * 100 + "%", top: (1 - y) * 100 + "%" }, ondblclick: () => p.view.isAccessible && !p.isHere && game.travel(p.view.id) });
  });
  return sheet("خريطة المدينة", () => game.close(), "split", h("div.column", h("div.scroll.list.grow", places.map((p) => row({ title: p.view.name, detail: p.view.address, badge: p.isHere ? "أنت هنا" : p.view.isAccessible ? p.travel : "مغلق", badgeLook: p.isHere ? "green" : "dim", isOn: p === one, action: () => pick(p.view.id) }))),
    h("div.place-card.column", h("h2", one.view.name), h("p.small.dim", one.view.isAccessible ? (one.isHere ? "أنت هنا الآن." : "مدة الطريق: " + one.travel) : one.view.lockReason), button("انتقال", () => game.travel(one.view.id), "main", { disabled: one.isHere || !one.view.isAccessible }))), h("div.map", pins));
}

export function laboratory(game) {
  const items = call("inventory").filter((i) => i.testable || i.view.isCollected), { reports, jobs } = call("lab"), people = call("people");
  const one = items.find((i) => i.view.id === memory.sample) ?? items.find((i) => i.testable) ?? items[0];
  const again = () => refill(game, laboratory);
  const STATE = { AwaitingReference: "بانتظار عينة مضاهاة", Done: "صدر تقريره" };
  const order = (t) => row({ title: t.name, detail: t.state === "Running" ? "جاهز " + t.ready : t.state === "Available" ? "يستغرق " + t.hours : STATE[t.state],
    tail: t.state === "Available" && button("طلب", () => { game.tell(call("submit", { id: one.view.id, test: t.test }), "المختبر"); again(); }, "main") });
  const tests = one && call("tests", { id: one.view.id });
  return sheet("المختبر الجنائي", () => game.close(), "triple",
    h("div.column", h("h3", "المضبوطات"), h("div.scroll.list", items.length ? items.map((i) => evidenceRow(i, { isOn: i === one, badge: i.testable && call("tests", { id: i.view.id }).some((t) => t.state === "Available") ? "له فحوص" : "", badgeLook: "amber", action: () => { memory.sample = i.view.id; again(); } })) : h("p.dim", "حرّز دليلاً أولاً ثم أحضره إلى هنا."))),
    h("div.column", h("h3", "الفحوصات"), h("div.scroll.list", tests?.length ? tests.map(order) : h("p.dim", one ? "لا فحص يفيد في هذا الدليل." : "لا شيء على الطاولة."), h("h3", { style: { marginTop: "1rem" } }, "عينات المضاهاة"),
      people.map((p) => personRow(p, { badge: "", detail: p.file.hasSamples ? "عينة محفوظة" : p.file.refusedSamples ? "تحتاج إلى إذن النيابة" : "لم تُؤخذ عينة", tail: !p.file.hasSamples && !p.file.refusedSamples && button("طلب عينة طوعية", () => { game.tell(call("sample", { id: p.file.person.id }), "عينة المضاهاة"); again(); }) })))),
    h("div.column", h("h3", "قيد العمل"), h("div.scroll.list", jobs.length ? [jobs.map((j) => row({ title: j.view.testName, detail: j.view.evidenceName + "، جاهز " + j.ready })), button("الانتظار حتى النتيجة التالية", () => { const passed = call("wait"); notice("الوقت المنقضي", passed.text); again(); }, "main")] : h("p.dim", "لا فحوصات جارية."),
      h("h3", { style: { marginTop: "1rem" } }, "التقارير"), reports.length ? [...reports].reverse().map((r) => row({ title: r.view.title, detail: r.view.evidenceName, action: () => { memory.tab = "reports"; memory.report = r.view.id; game.show(caseFile); } })) : h("p.dim", "لا تقارير بعد."))));
}

export function prosecutor(game) {
  const { kinds, exhibits, review, decisions } = call("prosecutor");
  const form = (memory.form ??= { kind: kinds[0].kind, target: null, picked: new Set(), reason: "" });
  const again = () => refill(game, prosecutor);
  if (form.answer) {
    return sheet("طلب إلى النيابة العامة", () => { form.answer = null; game.close(); }, "scroll", h("div.column", decisionPage(form.answer), h("div.row", button("طلب آخر", () => { memory.form = null; again(); }, "main"), button("إغلاق", () => { memory.form = null; game.close(); }))));
  }
  const kind = kinds.find((k) => k.kind === form.kind);
  const target = kind.targets.find((t) => t.id === form.target) ?? kind.targets[0];
  const hint = h("p.small.dim");
  const tell = () => {
    const doubt = form.reason && call("doubt", { text: form.reason });
    hint.textContent = target?.granted ? "صدر هذا الإذن من قبل." : doubt ? `عبارة «${doubt}» تصف شكاً لا قرينة. لن تساعد الطلب.` : form.picked.size ? `عدد المرفقات: ${form.picked.size}. يستغرق الرد ${review}.` : "لا مرفقات. الشكوك وحدها لا تكفي.";
  };
  const send = button("تقديم الطلب", async () => {
    send.disabled = true;
    hint.textContent = "الطلب على مكتب وكيل النيابة…";
    form.answer = await callSlow("warrant", { kind: form.kind, target: target.id, reason: form.reason, exhibits: [...form.picked] });
    audio.play(form.answer.view.approved ? "StampApprove" : "StampReject");
    memory.decision = form.answer.view.id;
    game.save();
    if (game.screen === prosecutor) again();
  }, "main", { disabled: !target || target.granted });
  tell();
  return sheet("طلب إلى النيابة العامة", () => game.close(), "triple",
    h("div.column", h("h3", "الإجراء المطلوب"), h("div.scroll.list", kinds.map((k) => row({ title: k.name, isOn: k === kind, action: () => { form.kind = k.kind; form.target = null; again(); } })))),
    h("div.column", h("h3", "بحق"), h("div.scroll.list", kind.targets.length ? kind.targets.map((t) => row({ title: t.name, badge: t.granted ? "صدر" : "", badgeLook: "green", isOn: t === target, action: () => { form.target = t.id; again(); } })) : h("p.dim", "لا مكان مغلقاً ينطبق عليه هذا الإجراء."))),
    h("div.column", h("h3", "المرفقات"), h("div.scroll.list.grow", exhibitChecks(exhibits, form.picked, tell)), h("h3", "أسباب الطلب"), h("textarea", { value: form.reason, maxLength: 1500, placeholder: "ماذا تتوقع أن تجد، وما الذي يربطه بالواقعة؟", oninput: (e) => { form.reason = e.target.value; tell(); } }), hint, send));
}

function exhibitChecks(exhibits, picked, changed) {
  return exhibits.length ? exhibits.map((e) => h("label.check", h("input", { type: "checkbox", checked: picked.has(e.id), onchange: (event) => { event.target.checked ? picked.add(e.id) : picked.delete(e.id); changed(); } }), h("div", h("b", e.title), e.detail && h("div.small.dim", e.detail)))) : h("p.dim", "لا شيء في الملف يصلح سنداً بعد. افحص الأدلة أولاً.");
}

export function summons(game) {
  const all = call("people");
  const one = all.find((p) => p.file.person.id === memory.person) ?? all[0];
  return sheet("استدعاء للمقابلة", () => game.close(), "split", h("div.scroll.list", all.map((p) => personRow(p, { isOn: p === one, action: () => { memory.person = p.file.person.id; refill(game, summons); } }))),
    h("div.column.scroll", h("div.row", button("استدعاء " + one.file.person.name, () => game.meet(one.file.person.id), "main", { disabled: !one.meet.ok }),
      !one.meet.ok && one.wait > 0 && button("انتظر حتى يتاح", () => { const passed = call("wait", { minutes: one.wait }); notice("الوقت المنقضي", passed.text); if (game.screen === summons) refill(game, summons); }),
      h("span.small.dim", one.meet.ok ? (one.file.inCustody ? "الإحضار من غرفة الحجز يأخذ خمس دقائق." : "يستغرق الحضور نحو أربعين دقيقة.") : one.meet.message)), personPage(one)));
}

export function indictment(game) {
  const people = call("people"), court = call("court");
  const form = (memory.court ??= { accused: new Set(), exhibits: new Set(), motive: null, method: null, sure: false });
  const again = () => refill(game, indictment), hint = h("p.small");
  const isReady = () => form.accused.size && form.motive && form.method;
  const send = button("", () => {
    if (!form.sure) { form.sure = true; return tell(); }
    call("indict", { accused: [...form.accused], motive: form.motive, method: form.method, exhibits: [...form.exhibits] });
    memory.court = null;
  }, "danger");
  const tell = () => {
    send.textContent = form.sure ? "تأكيد: يُغلق الملف نهائياً" : "تقديم اللائحة إلى المحكمة";
    send.disabled = !isReady();
    hint.textContent = !isReady() ? "اختر متهماً ودافعاً ووسيلة. المحكمة لا ترى إلا ما ترفقه هنا." : form.exhibits.size ? "عدد الأدلة المرفقة: " + form.exhibits.size : "اللائحة بلا أدلة. ستنتهي بالبراءة.";
  };
  const choose = (key, list) => h("div.chips", list.map((m) => button(m.name, () => { form[key] = m.id; form.sure = false; again(); }, form[key] === m.id ? "main" : "")));
  tell();
  return sheet("لائحة الاتهام", () => { form.sure = false; game.close(); }, "triple",
    h("div.column", h("h3", "المتهمون"), h("div.scroll.list", people.map((p) => personRow(p, { isOn: form.accused.has(p.file.person.id), action: () => { const id = p.file.person.id; form.accused.has(id) ? form.accused.delete(id) : form.accused.add(id); form.sure = false; again(); } })))),
    h("div.column.scroll", h("h3", "الدافع"), choose("motive", court.motives), h("h3", "وسيلة التنفيذ"), choose("method", court.methods)),
    h("div.column", h("h3", "الأدلة المرفقة"), h("div.scroll.list.grow", exhibitChecks(court.exhibits, form.exhibits, tell)), hint, send));
}

export function verdict(game) {
  const v = call("verdict"), isGood = /Conviction/.test(v.outcome);
  const part = (name, value) => `${name}: ${value}%`;
  return sheet("الحكم", null, "scroll", h("div.column", h("div.paper", h("h1", v.headline), h("p.pre", v.judgmentText),
    v.accused.map((a) => h("p", h("b", { class: a.convicted ? "green" : "red" }, a.name + ": "), a.reasoning, h("br"), h("span.dim", [part("الوجود في الموقع", a.presenceStrength), part("الصلة بالوسيلة", a.meansStrength), part("الدافع", a.motiveStrength)].join("، ")))),
    h("h2", "ما حدث فعلاً"), h("p.pre", v.reconstruction), h("h2", "التسلسل الزمني"), v.timeline.map((t) => h("p", h("span.dim", t.clock + ": "), t.text)),
    h("h2", v.rank), h("p.stampbox", { class: isGood ? "green" : "red" }, v.score + " من 100"), h("ul", v.scoreLines.map((line) => h("li", line)))),
    h("div.row", button("قضية جديدة", () => game.finish(newCase), "main"), button("إلى القائمة الرئيسية", () => game.finish(menu)))));
}

// The interview

const MOVES = { Believe: "تصديق", Doubt: "تشكيك", Silence: "صمت", Empathize: "تعاطف", Pressure: "ضغط", ReadRights: "تلاوة الحقوق" };

export class InterviewScreen {
  constructor(game) {
    this.game = game;
    this.tab = "questions";
  }

  open(interview) {
    this.interview = interview;
    this.who = h("div.who");
    this.spoken = h("div.spoken");
    this.signs = h("div.sign");
    this.desk = h("div.desk");
    this.root = h("section.talk", this.who, this.spoken, this.signs, this.desk);
    this.root.addEventListener("pointerdown", (event) => event.target === this.root && interview.skip());
    this.fill();
    return this.root;
  }

  fill() {
    const { room, statement, over } = this.interview, act = this.interview;
    this.who.replaceChildren(...[h("h2", room.person.name), h("div.small.dim", room.person.occupation), h("div.meter", h("i", { style: { width: this.interview.goal * 100 + "%" } })), h("div.small", room.demeanour), room.lawyer && h("div.small.amber", "بحضور محامٍ"), room.rightsRead && h("div.small.dim", "تُليت الحقوق")].filter(Boolean));
    const isLeaving = over || this.phaseName === "Over";
    let list;
    const ask = (q, text) => button([h("div", text, h("div.small.dim", q.topicLabel)), q.wasAsked && h("span.small.dim", "سُئل")], () => act.ask(q.id), "item");
    if (this.tab === "questions") {
      const open = room.questions.filter((q) => !q.evidenceId);
      list = open.length ? open.sort((a, b) => a.wasAsked - b.wasAsked).map((q) => ask(q, q.text)) : h("p.dim", "لا أسئلة مفتوحة.");
    } else if (this.tab === "evidence") {
      const items = call("inventory");
      list = items.length ? items.map((i) => {
        const question = room.questions.find((q) => q.evidenceId === i.view.id);
        return evidenceRow(i, { badge: "", detail: i.view.findings.map((f) => f.text).join(" ") || i.view.description, tail: [question && button("سؤال عنه", () => act.ask(question.id)), button("مواجهة", () => act.accuse(i.view.id), "danger", { disabled: !statement, title: statement ? "" : "اسأل سؤالاً أولاً" })] });
      }) : h("p.dim", "لا أدلة لديك بعد.");
    } else {
      const all = call("statements");
      list = all.length ? [...all].reverse().map((s) => row({ title: "«" + s.text + "»", detail: s.personName + "، " + s.topicLabel + (s.isRefuted ? "، غير صحيح" : ""), tail: s.personId === room.person.id ? button("العودة إليه", () => act.revisit(s.id)) : button("مواجهة", () => act.accuse(s.id), "danger", { disabled: !statement }) })) : h("p.dim", "لم يقل أحد شيئاً بعد.");
    }
    const typed = h("input", { type: "text", maxLength: 300, placeholder: "قل ما تشاء بكلماتك، ثم اضغط Enter", onkeydown: (e) => { e.stopPropagation(); if (e.key === "Enter" && typed.value.trim()) act.say(typed.value.trim()); } });
    const old = this.desk.querySelector(".scroll"), at = old && this.lastTab === this.tab ? old.scrollTop : 0;
    this.lastTab = this.tab;
    const scroll = h("div.scroll.list.grow", list);
    this.desk.replaceChildren(isLeaving ? h("div.column", h("p", "انتهت المقابلة.")) : h("div.column", tabs({ questions: "الأسئلة", evidence: "الأدلة", statements: "الأقوال" }, this.tab, (id) => { this.tab = id; this.fill(); }), scroll, typed),
      h("div.moves", !isLeaving && Object.entries(MOVES).map(([id, name]) => button(name, () => act.move(id), id === "Pressure" ? "danger" : "", { disabled: (id === "ReadRights" && room.rightsRead) || (!statement && id !== "ReadRights" && id !== "Empathize" && id !== "Silence") })), button("إنهاء المقابلة", () => this.game.endInterview(), "wide" + (isLeaving ? " main" : ""))));
    scroll.scrollTop = at;
  }

  line(speaker, text, isMine, seconds) {
    this.spoken.className = "spoken low" + (isMine ? " mine" : "");
    clearInterval(this.typing);
    const body = h("span", isMine ? text : "");
    this.spoken.replaceChildren(h("b", speaker), body);
    if (!isMine) {
      const start = performance.now();
      this.typing = setInterval(() => {
        const share = (performance.now() - start) / (seconds * 1000);
        body.textContent = share >= 1 ? text : text.slice(0, text.indexOf(" ", Math.floor(text.length * share)) + 1 || text.length);
        if (share >= 1) clearInterval(this.typing);
      }, 60);
    }
  }

  caption(text) {
    if (!this.game.settings.captions) return;
    const sign = h("div", text);
    this.signs.append(sign);
    setTimeout(() => sign.remove(), 4200);
  }

  phase(name) {
    this.phaseName = name;
    const isMyTurn = name === "Listening" || name === "Over";
    this.desk.classList.toggle("away", !isMyTurn);
    if (isMyTurn) {
      this.spoken.classList.remove("low");
      this.fill();
    }
  }

  finished(turn) {
    clearInterval(this.typing);
    this.spoken.lastChild.textContent = turn.reply;
    if (turn.note) this.caption(turn.note);
  }
}
