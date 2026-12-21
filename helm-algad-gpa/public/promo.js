// إعلان قروب مراجعة الفاينل: يطلع أول ما يدخل الطالب، وزر التخطي يطلع بعد ثانية
import { LINKS, CONTACT } from '/shared/config.js';

if (!sessionStorage.getItem('helm-ad-seen')) {
  const ad = document.createElement('div');
  ad.className = 'ad';
  ad.setAttribute('role', 'dialog');
  ad.setAttribute('aria-label', 'قروب مراجعة الفاينل');
  ad.innerHTML = `
    <div class="ad-box">
      <button type="button" class="ad-skip" hidden>Skip ✕</button>
      <span class="ad-count" aria-hidden="true">1</span>
      <p class="promo-kicker">ومقدمين لكم 🔥</p>
      <h2>قروب مراجعة الفاينل</h2>
      <p>المهم، والمتكرر، ومن الاختبارات السابقة</p>
      <a class="btn btn-green" target="_blank" rel="noopener" data-track="finalReview">💬 للاشتراك تواصل واتساب: <bdi></bdi></a>
    </div>`;
  ad.querySelector('a').href = LINKS.finalReview;
  ad.querySelector('bdi').textContent = CONTACT.phone;
  document.body.append(ad);
  document.documentElement.classList.add('ad-open');
  const skip = ad.querySelector('.ad-skip');
  const close = () => {
    sessionStorage.setItem('helm-ad-seen', '1');
    ad.classList.add('ad-out');
    document.documentElement.classList.remove('ad-open');
    setTimeout(() => ad.remove(), 350);
  };
  setTimeout(() => { ad.querySelector('.ad-count').remove(); skip.hidden = false; skip.focus(); }, 1000);
  skip.addEventListener('click', close);
  ad.addEventListener('click', (e) => { if (e.target === ad && !skip.hidden) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !skip.hidden) close(); });
}
