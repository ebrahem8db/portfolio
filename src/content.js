// What the site says.
//
// The words Ebrahem edits (texts, tools, certificates, contact, projects) live in content.json
// and are changed from the dashboard at /admin.html — not here.
// This file only holds the fixed interface labels and joins the two together.
import data from './content.json'

export const SKILLS = ['web', 'mobile', 'backend', 'games', 'hardware', 'teaching']
export const WORLD_ORDER = ['star', ...SKILLS, 'projects', 'comet', 'proto']

const UI = {
  en: {
    dir: 'ltr',
    switchTo: 'العربية',
    switchLabel: 'التبديل إلى العربية',
    loading: 'Switching the lamp on',
    skip: 'Skip to contact',
    route: 'Route',
    stops: { hero: 'Desk', star: 'About', web: 'Web', mobile: 'Mobile', backend: 'Backend', games: 'Games', hardware: 'Hardware', teaching: 'Teaching', projects: 'Projects', comet: 'Certificates', proto: 'Next', dawn: 'Contact' },
    hint: 'Scroll to run what’s on the screen',
    toolsLabel: 'I work with',
    play: 'Play Snake',
    moons: { kotlin: 'Kotlin', dart: 'Dart' },
    projectCount: (n) => (n === 1 ? 'See 1 project' : `See ${n} projects`),
    open: 'Open project',
    prev: 'Previous sheet',
    next: 'Next sheet',
    sheet: (a, b) => `Sheet ${a} of ${b}`,
    phoneLabel: 'Phone',
    instaLabel: 'Instagram',
    emailLabel: 'Email',
    again: 'Back to the desk at night',
    rights: '© 2026 Ebrahem Al-Diab',
    snake: {
      title: 'Snake', score: 'Score', best: 'Best',
      start: 'Press any arrow key, or swipe, to start',
      over: 'Game over. Press an arrow key or swipe to play again',
      close: 'Close game', up: 'Up', down: 'Down', left: 'Left', right: 'Right',
    },
    plain: 'This device can’t draw the 3D journey, so here is everything on one page.',
  },
  ar: {
    dir: 'rtl',
    switchTo: 'English',
    switchLabel: 'Switch to English',
    loading: 'جارٍ إشعال المصباح',
    skip: 'انتقل إلى التواصل',
    route: 'المسار',
    stops: { hero: 'المكتب', star: 'عنّي', web: 'الويب', mobile: 'الموبايل', backend: 'Backend', games: 'الألعاب', hardware: 'الهاردوير', teaching: 'التعليم', projects: 'المشاريع', comet: 'الشهادات', proto: 'القادم', dawn: 'تواصل' },
    hint: 'مرّر للأسفل لتشغيل ما على الشاشة',
    toolsLabel: 'أعمل بـ',
    play: 'العب Snake',
    moons: { kotlin: 'Kotlin', dart: 'Dart' },
    projectCount: (n) => (n === 1 ? 'شاهد مشروعاً واحداً' : n === 2 ? 'شاهد مشروعين' : n <= 10 ? `شاهد ${n} مشاريع` : `شاهد ${n} مشروعاً`),
    open: 'افتح المشروع',
    prev: 'الورقة السابقة',
    next: 'الورقة التالية',
    sheet: (a, b) => `الورقة ${a} من ${b}`,
    phoneLabel: 'الهاتف',
    instaLabel: 'إنستغرام',
    emailLabel: 'البريد',
    again: 'العودة إلى المكتب ليلاً',
    rights: '© 2026 إبراهيم الذياب',
    snake: {
      title: 'Snake', score: 'النتيجة', best: 'الأفضل',
      start: 'اضغط أي سهم، أو اسحب، لتبدأ',
      over: 'انتهت اللعبة. اضغط سهماً أو اسحب لتلعب من جديد',
      close: 'إغلاق اللعبة', up: 'أعلى', down: 'أسفل', left: 'يسار', right: 'يمين',
    },
    plain: 'هذا الجهاز لا يستطيع رسم الرحلة ثلاثية الأبعاد، لذلك هذا كل شيء في صفحة واحدة.',
  },
}

// "C++" flips to "++C" inside right-to-left text unless it is followed by a left-to-right mark.
const ltrFix = (v) =>
  typeof v === 'string' ? v.replace(/C\+\+(?!\u200E)/g, 'C++\u200E')
  : Array.isArray(v) ? v.map(ltrFix)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, ltrFix(x)]))
  : v

// Shown only in preview builds (VITE_DEMO=1) so the projects world can be seen before real ones exist.
const SAMPLES = [1, 2, 3, 4, 5, 6].map((n) => ({
  id: `sample-${n}`,
  skill: SKILLS[(n - 1) % SKILLS.length],
  href: '',
  en: { title: `Sample project ${n}`, text: 'Placeholder entry. Real projects are added from the dashboard.' },
  ar: { title: `مشروع تجريبي ${n}`, text: 'مدخل تجريبي. المشاريع الحقيقية تُضاف من لوحة التحكم.' },
}))

// only plain web links are allowed, so a "javascript:" link in the content file can never run code on the site
const safeHref = (h) => (typeof h === 'string' && /^https?:\/\/[^\s]+$/i.test(h.trim()) ? h.trim() : '')

export const PROJECTS = (import.meta.env?.VITE_DEMO ? SAMPLES : (data.projects || []).filter((p) => p?.en?.title || p?.ar?.title))
  .map((p) => ({ ...p, href: safeHref(p.href) }))
export const HAS_PROJECTS = PROJECTS.length > 0

const digits = (data.contact.phone || '').replace(/[^\d+]/g, '')
export const CONTACT = {
  phone: data.contact.phone || '',
  phoneHref: digits ? `tel:${digits}` : '',
  instagram: (data.contact.instagram || '').replace(/^@/, ''),
  instagramHref: data.contact.instagram ? `https://www.instagram.com/${encodeURIComponent(data.contact.instagram.replace(/^@/, ''))}` : '',
  email: data.contact.email || '',
}

export const CONTENT = {
  en: { ...UI.en, ...data.en },
  ar: { ...UI.ar, ...ltrFix(data.ar) },
}
