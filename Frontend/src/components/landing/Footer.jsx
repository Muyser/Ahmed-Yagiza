import { Link } from 'react-router-dom';
import { Youtube, Instagram, Facebook, Mail, Phone, MapPin,Send } from 'lucide-react';

const NAV_LINKS = [
  { to: '/about', label: 'عن المدرب' },
  { to: '/programs', label: 'البرامج التدريبية' },
  { to: '/other-programs', label: 'برامج أخرى' },
  { to: '/workshops', label: 'الورش التعليمية' },
  { to: '/live', label: 'القاعة الإلكترونية' },
  { to: '/contact', label: 'تواصل معنا' },
];

// أيقونة تيك توك الاحترافية عبر SVG
const TikTokIcon = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
    <path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-5.2 1.74 2.89 2.89 0 012.31-4.64 2.93 2.93 0 01.88.13V9.4a6.84 6.84 0 00-1-.05A6.33 6.33 0 005 20.1a6.34 6.34 0 0010.86-4.43v-7a8.16 8.16 0 004.77 1.52v-3.4a4.85 4.85 0 01-1-.1z"/>
  </svg>
);


export const SOCIAL_LINKS = [
  {
    name: 'فيسبوك',
    href: 'https://www.facebook.com/share/1Gd8sRR7mn/',
    icon: Facebook,
    hoverColor: 'hover:bg-blue-600 hover:text-white hover:border-blue-600',
  },
  {
    name: 'تيك توك',
    href: 'https://www.tiktok.com/@ahmedyagiza?_r=1&_t=ZS-9AB3YNQE0eL',
    icon: TikTokIcon,
    hoverColor: 'hover:bg-foreground hover:text-background hover:border-foreground',
  },
  {
    name: 'إنستغرام',
    href: 'https://www.instagram.com/ahmedyagiza?stkn=MWNtNHlnb3dmZ29lcw==',
    icon: Instagram,
    hoverColor: 'hover:bg-pink-500 hover:text-white hover:border-pink-500',
  },
  {
    name: 'تلقرام',
    href: 'https://t.me/yageza44',
    icon: Send,
    hoverColor: 'hover:bg-sky-500 hover:text-white hover:border-sky-500',
  },
];

export default function Footer() {
  return (
    <footer className="border-t border-border/70 bg-card/40 backdrop-blur-md pt-16 pb-8 px-4 sm:px-6 mt-auto">
      <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 pb-12 border-b border-border/60">
        
        {/* العمود الأول: الشعار والنبذة */}
        <div className="space-y-4">
          <Link to="/" className="flex items-center gap-3 group inline-flex">
            <span className="h-11 w-11 rounded-2xl bg-primary text-primary-foreground grid place-items-center font-display font-bold text-xl shadow-sm transition-transform group-hover:scale-105">
              أ
            </span>
            <div>
              <div className="font-display font-bold text-lg">أحمد يقظه</div>
              <div className="text-xs text-muted-foreground">منصة التدريب والتطوير</div>
            </div>
          </Link>
          <p className="text-sm text-muted-foreground leading-relaxed">
            منصة تعليمية متكاملة تهدف إلى تمكين الشباب والمحترفين عبر مسارات تدريبية وعملية لصناعة التأثير الحقيقي.
          </p>
        </div>

        {/* العمود الثاني: روابط سريعة */}
        <div className="space-y-4">
          <h3 className="font-display font-bold text-base">روابط سريعة</h3>
          <ul className="space-y-2.5">
            {NAV_LINKS.slice(0, 3).map((l) => (
              <li key={l.to}>
                <Link to={l.to} className="text-sm text-muted-foreground hover:text-foreground transition-colors">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        {/* العمود الثالث: أقسام المنصة */}
        <div className="space-y-4 lg:pt-8">
          <ul className="space-y-2.5">
            {NAV_LINKS.slice(3).map((l) => (
              <li key={l.to}>
                <Link to={l.to} className="text-sm text-muted-foreground hover:text-foreground transition-colors">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        {/* العمود الرابع: وسائل التواصل الاجتماعي */}
        <div className="space-y-4">
          <h3 className="font-display font-bold text-base">تابعنا على منصات التواصل</h3>
          <p className="text-xs text-muted-foreground">كن على اتصال دائم وتعرف على أحدث البرامج والورش.</p>
          <div className="flex items-center gap-3 pt-1">
            {SOCIAL_LINKS.map((social) => {
              const IconComponent = social.icon;
              return (
                <a
                  key={social.name}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={social.name}
                  className={`h-10 w-10 rounded-xl border border-border/80 flex items-center justify-center text-muted-foreground transition-all duration-300 ${social.hoverColor} bg-background shadow-sm hover:scale-105`}
                >
                  <IconComponent className="h-4 w-4" />
                </a>
              );
            })}
          </div>
        </div>

      </div>

      {/* الشريط السفلي (حقوق النشر وسياسة الخصوصية) */}
      <div className="max-w-7xl mx-auto mt-8 flex flex-col sm:flex-row items-center justify-between text-xs text-muted-foreground gap-4">
        <p>© 2026 منصة أحمد يقظه. جميع الحقوق محفوظة.</p>
        <div className="flex items-center gap-6">
          <span className="hover:text-foreground cursor-pointer transition-colors">سياسة الخصوصية</span>
          <span className="hover:text-foreground cursor-pointer transition-colors">الشروط والأحكام</span>
        </div>
      </div>
    </footer>
  );
}