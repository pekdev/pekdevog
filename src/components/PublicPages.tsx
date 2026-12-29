import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Code2,
  GraduationCap,
  Palette,
  Printer,
  Send,
  Server,
  Video,
  Users,
} from 'lucide-react';
import type {
  AppView,
  Department,
  ProjectRecord,
  PublicStats,
  SiteSettings,
} from '../types.ts';
import { DEFAULT_SITE_SETTINGS, IMAGE_MAP } from '../types.ts';

interface HomeHeroProps {
  stats: PublicStats;
  projects: ProjectRecord[];
  siteSettings?: SiteSettings;
  onNavigate: (view: AppView) => void;
}

export function HomeShowcase({ stats, projects, siteSettings, onNavigate }: HomeHeroProps) {
  const s = siteSettings ?? DEFAULT_SITE_SETTINGS;
  const pillars = [
    {
      num: '01',
      title: 'Développement Web & Mobile',
      desc: 'Plateformes d’entreprise, portails institutionnels, applications mobiles sur mesure et APIs sécurisées.',
      icon: Code2,
      img: IMAGE_MAP.services,
    },
    {
      num: '02',
      title: 'Design Graphique & Imprimerie',
      desc: 'Identités visuelles, chartes de marque, interfaces UI/UX et supports imprimés professionnels.',
      icon: Palette,
      img: IMAGE_MAP.media,
    },
    {
      num: '03',
      title: 'Réseaux, Systèmes & Support',
      desc: 'Infrastructure locale, serveurs, sécurité, câblage structuré et maintenance préventive.',
      icon: Server,
      img: IMAGE_MAP.network,
    },
    {
      num: '04',
      title: 'Formation & PEKDEV Academy',
      desc: 'Ateliers pratiques, initiation au code, bureautique avancée et accompagnement d’équipes.',
      icon: GraduationCap,
      img: IMAGE_MAP.academy,
    },
  ];

  return (
    <div className="space-y-7">
      {/* Hero Banner */}
      <section className="rounded-[28px] bg-white dark:bg-[#0d1b2b] border border-slate-200/80 dark:border-white/10 overflow-hidden grid grid-cols-1 xl:grid-cols-[1.15fr_0.85fr] items-stretch">
        <div className="p-7 md:p-11 flex flex-col justify-between relative">
          <div>
            <div className="text-xs font-bold text-[#ff7a00] tracking-wide">
              {s.heroKicker}
            </div>
            <h1 className="mt-3 font-display text-4xl md:text-[54px] font-extrabold text-[#062b55] dark:text-white leading-[1.03] tracking-tight text-balance">
              {s.heroTitle} <span className="text-[#ff7a00]">{s.heroTitleAccent}</span>
            </h1>
            <p className="mt-5 text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              {s.heroDescription}
            </p>
            <div className="mt-5 text-sm font-semibold text-[#062b55] dark:text-orange-300">
              « {s.slogan} »
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('quote')}
                className="inline-flex items-center gap-2 rounded-xl bg-[#ff7a00] hover:bg-[#ff9d2e] px-5 py-3 text-sm font-bold text-white transition-colors whitespace-nowrap"
              >
                <span>Demander un devis</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('services')}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 px-5 py-3 text-sm font-bold text-[#062b55] dark:text-white transition-colors whitespace-nowrap"
              >
                Découvrir nos services
              </button>
              <button
                type="button"
                onClick={() => onNavigate('team')}
                className="inline-flex items-center gap-2 px-3 py-3 text-sm font-bold text-[#062b55] dark:text-slate-200 hover:text-[#ff7a00] transition-colors whitespace-nowrap"
              >
                <Users className="h-4 w-4" />
                <span>Rencontrer notre équipe</span>
              </button>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-200/80 dark:border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { val: stats.departmentsCount, label: 'Départements' },
              { val: stats.yearsCount, label: 'Exercices' },
              { val: stats.projectsCount, label: 'Initiatives' },
              { val: stats.totalMembers, label: 'Membres validés' },
            ].map((k) => (
              <div key={k.label}>
                <div className="font-display text-2xl font-extrabold text-[#062b55] dark:text-white tabular-nums">
                  {k.val}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {k.label}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative min-h-[280px] xl:min-h-full bg-[#062b55]">
          <img
            src={IMAGE_MAP.hero}
            alt="Équipe technologique PEKDEV en collaboration"
            className="h-full w-full object-cover"
            referrerPolicy="no-referrer"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#062b55]/85 via-[#062b55]/20 to-transparent" />
          <div className="absolute bottom-5 left-5 right-5 flex items-center gap-3">
            <img
              src={IMAGE_MAP.logo}
              alt="Logo PEKDEV"
              className="h-12 w-12 rounded-xl bg-white p-1.5 object-contain shrink-0"
              referrerPolicy="no-referrer"
            />
            <div className="text-white">
              <div className="text-sm font-bold leading-tight">
                {s.signature}
              </div>
              <div className="text-xs text-slate-200">
                {s.heroBannerSubtitle}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Capabilities */}
      <section className="rounded-[28px] bg-white dark:bg-[#0d1b2b] border border-slate-200/80 dark:border-white/10 p-6 md:p-9">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-[#ff7a00]">
              Nos expertises
            </div>
            <h2 className="mt-1 font-display text-2xl md:text-3xl font-extrabold text-[#062b55] dark:text-white tracking-tight">
              Des pôles complémentaires au service de vos projets
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('orgchart')}
            className="text-xs font-bold text-[#ff7a00] hover:underline whitespace-nowrap"
          >
            Voir l&apos;organigramme des {stats.departmentsCount} départements →
          </button>
        </div>

        <div className="mt-7 grid grid-cols-1 md:grid-cols-2 gap-5">
          {pillars.map((p) => {
            const Icon = p.icon;
            return (
              <article
                key={p.num}
                className="rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden bg-[#fffaf2]/50 dark:bg-white/[0.02] group transition-transform duration-150 hover:-translate-y-0.5"
              >
                <div className="aspect-[16/9] overflow-hidden bg-[#062b55] relative">
                  <img
                    src={p.img}
                    alt={p.title}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <div className="p-5">
                  <div className="flex items-center gap-2 text-xs font-mono-tabular font-semibold text-[#ff7a00]">
                    <Icon className="h-4 w-4" />
                    <span>{p.num}.</span>
                  </div>
                  <h3 className="mt-1.5 font-display text-lg font-bold text-[#062b55] dark:text-white">
                    {p.title}
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {p.desc}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Featured Initiatives & Official Visual */}
      <section className="rounded-[28px] bg-white dark:bg-[#0d1b2b] border border-slate-200/80 dark:border-white/10 p-6 md:p-9">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-[#ff7a00]">
              Réalisations &amp; initiatives
            </div>
            <h2 className="mt-1 font-display text-2xl md:text-3xl font-extrabold text-[#062b55] dark:text-white tracking-tight">
              Projets suivis par PEKDEV
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('portfolio')}
            className="text-xs font-bold text-[#ff7a00] hover:underline whitespace-nowrap"
          >
            Explorer le portfolio →
          </button>
        </div>

        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {projects.slice(0, 4).map((proj) => (
            <div
              key={proj.id}
              className="rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden bg-[#fffaf2]/60 dark:bg-[#07111e]"
            >
              <div className="aspect-[4/3] overflow-hidden bg-[#062b55]">
                <img
                  src={IMAGE_MAP[proj.imageKey] || IMAGE_MAP.services}
                  alt={proj.title}
                  className="h-full w-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="p-4">
                <div className="text-[11px] font-semibold text-[#ff7a00]">
                  {proj.category} · {proj.status === 'completed' ? 'Réalisé' : 'En cours'}
                </div>
                <h3 className="mt-1 font-display text-sm font-bold text-[#062b55] dark:text-white leading-snug">
                  {proj.title}
                </h3>
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 line-clamp-3">
                  {proj.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Navy CTA Banner */}
      <section className="rounded-[28px] bg-gradient-to-br from-[#062b55] to-[#0b3c73] text-white p-8 md:p-10 grid grid-cols-1 md:grid-cols-[1.2fr_0.8fr] gap-6 items-center">
        <div>
          <h2 className="font-display text-2xl md:text-3xl font-extrabold tracking-tight text-balance">
            {s.ctaTitle}
          </h2>
          <p className="mt-3 text-sm text-slate-200 max-w-xl leading-relaxed">
            {s.ctaDescription}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate('quote')}
              className="rounded-xl bg-[#ff7a00] hover:bg-[#ff9d2e] px-5 py-3 text-sm font-bold text-white transition-colors"
            >
              Demander un devis gratuit
            </button>
            <button
              type="button"
              onClick={() => onNavigate('careers')}
              className="rounded-xl bg-white/10 hover:bg-white/20 px-5 py-3 text-sm font-bold text-white transition-colors"
            >
              Postuler ou collaborer
            </button>
          </div>
        </div>
        <div className="aspect-[16/10] rounded-2xl overflow-hidden border border-white/15">
          <img
            src={IMAGE_MAP.brandArt}
            alt="Identité visuelle officielle PEKDEV"
            className="h-full w-full object-cover"
            referrerPolicy="no-referrer"
          />
        </div>
      </section>
    </div>
  );
}

export function AboutView({
  siteSettings,
  onNavigate,
}: {
  siteSettings?: SiteSettings;
  onNavigate: (v: AppView) => void;
}) {
  const s = siteSettings ?? DEFAULT_SITE_SETTINGS;
  return (
    <div className="space-y-7">
      <section className="rounded-[28px] bg-white dark:bg-[#0d1b2b] border border-slate-200/80 dark:border-white/10 p-6 md:p-9">
        <div className="aspect-[16/6] rounded-2xl overflow-hidden mb-7 bg-[#062b55]">
          <img
            src={IMAGE_MAP.brandArt}
            alt="Identité graphique PEKDEV"
            className="h-full w-full object-cover"
            referrerPolicy="no-referrer"
          />
        </div>
        <div className="text-xs font-semibold text-[#ff7a00]">À propos &amp; Notre histoire</div>
        <h1 className="mt-1 font-display text-3xl md:text-4xl font-extrabold text-[#062b55] dark:text-white">
          {s.companyName} — {s.signature}
        </h1>
        <p className="mt-4 text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
          {s.aboutIntro}
        </p>

        <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            { title: 'Mission', text: s.aboutMission },
            { title: 'Vision', text: s.aboutVision },
            { title: 'Valeurs', text: s.aboutValues },
          ].map((v) => (
            <div
              key={v.title}
              className="rounded-2xl bg-[#fffaf2] dark:bg-[#07111e] border border-slate-200/70 dark:border-white/10 p-6"
            >
              <h3 className="font-display text-lg font-bold text-[#062b55] dark:text-white">
                {v.title}
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {v.text}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onNavigate('team')}
            className="rounded-xl bg-[#062b55] hover:bg-[#0b3c73] dark:bg-[#ff7a00] px-5 py-2.5 text-sm font-bold text-white transition-colors"
          >
            Découvrir notre équipe
          </button>
          <button
            type="button"
            onClick={() => onNavigate('orgchart')}
            className="rounded-xl border border-slate-200 dark:border-white/15 px-5 py-2.5 text-sm font-bold text-[#062b55] dark:text-white"
          >
            Voir l&apos;organigramme
          </button>
        </div>
      </section>
    </div>
  );
}

export function ServicesView({
  departments,
  onNavigate,
}: {
  departments: Department[];
  onNavigate: (v: AppView) => void;
}) {
  return (
    <section className="rounded-[28px] bg-white dark:bg-[#0d1b2b] border border-slate-200/80 dark:border-white/10 p-6 md:p-9">
      <div className="text-xs font-semibold text-[#ff7a00]">Services &amp; Solutions</div>
      <h1 className="mt-1 font-display text-3xl font-extrabold text-[#062b55] dark:text-white">
        Catalogue complet des départements PEKDEV
      </h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
        Chaque pôle intervient de manière coordonnée pour offrir une prise en charge de bout en bout.
      </p>

      <div className="mt-7 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {departments.map((d, idx) => (
          <div
            key={d.id}
            className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-[#fffaf2]/60 dark:bg-[#07111e] p-5 flex flex-col justify-between"
          >
            <div>
              <div className="text-xs font-mono-tabular font-semibold text-[#ff7a00]">
                {String(idx + 1).padStart(2, '0')}.
              </div>
              <h3 className="mt-1 font-display text-base font-bold text-[#062b55] dark:text-white">
                {d.name}
              </h3>
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {d.description}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('quote')}
              className="mt-4 text-left text-xs font-bold text-[#ff7a00] hover:underline"
            >
              Demander un devis →
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

export function PortfolioView({ projects }: { projects: ProjectRecord[] }) {
  return (
    <div className="space-y-7">
      <section className="rounded-[28px] bg-white dark:bg-[#0d1b2b] border border-slate-200/80 dark:border-white/10 p-6 md:p-9">
        <div className="text-xs font-semibold text-[#ff7a00]">Portfolio &amp; Studio Média</div>
        <h1 className="mt-1 font-display text-3xl font-extrabold text-[#062b55] dark:text-white">
          Réalisations, galerie visuelle et présentation média
        </h1>

        {/* Media showcase banner with crisp video production visual */}
        <div className="mt-6 rounded-2xl overflow-hidden bg-[#062b55] grid grid-cols-1 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="relative aspect-[16/9]">
            <img
              src={IMAGE_MAP.media}
              alt="Studio média et production vidéo PEKDEV"
              className="h-full w-full object-cover"
              referrerPolicy="no-referrer"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent flex items-end p-6">
              <div className="text-white">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-orange-300">
                  <Video className="h-4 w-4" />
                  <span>PEKDEV Média &amp; Studio</span>
                </div>
                <div className="mt-1 font-display text-xl font-bold">
                  Couverture corporate, identité visuelle &amp; capsules vidéo
                </div>
              </div>
            </div>
          </div>
          <div className="p-6 md:p-8 text-white flex flex-col justify-center">
            <h3 className="font-display text-lg font-bold">
              Galerie institutionnelle
            </h3>
            <p className="mt-2 text-sm text-slate-200 leading-relaxed">
              Découvrez nos environnements de travail : ingénierie logicielle, studio graphique, infrastructures réseaux et sessions de formation pratique.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              {[IMAGE_MAP.hero, IMAGE_MAP.services, IMAGE_MAP.academy, IMAGE_MAP.network].map(
                (src, i) => (
                  <div key={i} className="aspect-[16/10] rounded-lg overflow-hidden">
                    <img
                      src={src}
                      alt="Activité PEKDEV"
                      className="h-full w-full object-cover hover:scale-105 transition-transform duration-300"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                ),
              )}
            </div>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-5">
          {projects.map((p) => (
            <article
              key={p.id}
              className="rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden bg-[#fffaf2]/60 dark:bg-[#07111e]"
            >
              <div className="aspect-[16/9] overflow-hidden bg-[#062b55]">
                <img
                  src={IMAGE_MAP[p.imageKey] || IMAGE_MAP.services}
                  alt={p.title}
                  className="h-full w-full object-cover hover:scale-105 transition-transform duration-500"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="p-5">
                <div className="text-xs font-semibold text-[#ff7a00]">
                  {p.category} · {p.status === 'completed' ? 'Terminé' : 'En cours'}
                </div>
                <h3 className="mt-1 font-display text-lg font-bold text-[#062b55] dark:text-white">
                  {p.title}
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {p.description}
                </p>
                {p.impactMetric && (
                  <div className="mt-3 text-xs font-semibold text-[#062b55] dark:text-orange-200">
                    Portée : {p.impactMetric}
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

export function AcademyView({ onNavigate }: { onNavigate: (v: AppView) => void }) {
  const tracks = [
    { title: 'Développement Web Moderne', detail: 'HTML, CSS, JavaScript, TypeScript, React et bases de données.' },
    { title: 'Design Graphique & UI/UX', detail: 'Composition visuelle, identité de marque, prototypage et print.' },
    { title: 'Réseaux & Maintenance IT', detail: 'Installation LAN, configuration Wi-Fi, sécurité de base et support.' },
    { title: 'Bureautique & Productivité', detail: 'Outils collaboratifs, présentations exécutives et gestion documentaire.' },
  ];

  return (
    <section className="rounded-[28px] bg-white dark:bg-[#0d1b2b] border border-slate-200/80 dark:border-white/10 p-6 md:p-9">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
        <div>
          <div className="text-xs font-semibold text-[#ff7a00]">PEKDEV Academy</div>
          <h1 className="mt-1 font-display text-3xl font-extrabold text-[#062b55] dark:text-white">
            Former la nouvelle génération de créateurs numériques
          </h1>
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            PEKDEV Academy propose des ateliers pratiques et programmes modulaires orientés projets réels pour étudiants, professionnels et organisations.
          </p>
          <div className="mt-6 space-y-3">
            {tracks.map((t) => (
              <div
                key={t.title}
                className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-[#fffaf2]/60 dark:bg-[#07111e] p-4"
              >
                <div className="font-display text-sm font-bold text-[#062b55] dark:text-white">
                  {t.title}
                </div>
                <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  {t.detail}
                </div>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('careers')}
            className="mt-6 rounded-xl bg-[#ff7a00] hover:bg-[#ff9d2e] px-5 py-2.5 text-sm font-bold text-white transition-colors"
          >
            S&apos;inscrire à une formation pratique
          </button>
        </div>
        <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-[#062b55]">
          <img
            src={IMAGE_MAP.academy}
            alt="Atelier de formation PEKDEV Academy"
            className="h-full w-full object-cover"
            referrerPolicy="no-referrer"
          />
        </div>
      </div>
    </section>
  );
}

export function ShopView({ onNavigate }: { onNavigate: (v: AppView) => void }) {
  const packs = [
    { name: 'Pack Identité Visuelle', desc: 'Logo professionnel, déclinaisons, charte couleurs et cartes de visite prêtes à imprimer.', icon: Palette },
    { name: 'Pack Site Vitrine Entreprise', desc: 'Site web responsive moderne, formulaire de contact, SEO de base et accompagnement.', icon: Code2 },
    { name: 'Pack Imprimerie Corporate', desc: 'Dépliants, badges, roll-ups, affiches et papeterie aux couleurs de votre organisation.', icon: Printer },
  ];
  return (
    <section className="rounded-[28px] bg-white dark:bg-[#0d1b2b] border border-slate-200/80 dark:border-white/10 p-6 md:p-9">
      <div className="text-xs font-semibold text-[#ff7a00]">Boutique &amp; Packs</div>
      <h1 className="mt-1 font-display text-3xl font-extrabold text-[#062b55] dark:text-white">
        Offres packagées sur devis
      </h1>
      <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-5">
        {packs.map((p) => {
          const Icon = p.icon;
          return (
            <div
              key={p.name}
              className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-[#fffaf2]/60 dark:bg-[#07111e] p-6 flex flex-col justify-between"
            >
              <div>
                <Icon className="h-7 w-7 text-[#ff7a00]" />
                <h3 className="mt-4 font-display text-lg font-bold text-[#062b55] dark:text-white">
                  {p.name}
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                  {p.desc}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('quote')}
                className="mt-5 w-full rounded-xl bg-[#062b55] hover:bg-[#0b3c73] dark:bg-[#ff7a00] px-4 py-2.5 text-xs font-bold text-white transition-colors"
              >
                Demander le tarif
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function BlogView() {
  const articles = [
    {
      date: 'Exercice 2026-2027',
      title: 'Lancement de la plateforme officielle PEKDEV',
      excerpt: 'Un espace unifié pour présenter nos services, valoriser les membres validés par exercice annuel et piloter nos activités.',
      img: IMAGE_MAP.hero,
    },
    {
      date: 'PEKDEV Academy',
      title: 'Structuration des ateliers pratiques en développement web et design',
      excerpt: 'Des sessions encadrées axées sur la pratique concrète pour accompagner les étudiants et jeunes entrepreneurs.',
      img: IMAGE_MAP.academy,
    },
  ];
  return (
    <section className="rounded-[28px] bg-white dark:bg-[#0d1b2b] border border-slate-200/80 dark:border-white/10 p-6 md:p-9">
      <div className="text-xs font-semibold text-[#ff7a00]">Actualités</div>
      <h1 className="mt-1 font-display text-3xl font-extrabold text-[#062b55] dark:text-white">
        Journal &amp; annonces officielles
      </h1>
      <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-5">
        {articles.map((a) => (
          <article
            key={a.title}
            className="rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden bg-[#fffaf2]/60 dark:bg-[#07111e]"
          >
            <div className="aspect-[16/9] overflow-hidden">
              <img
                src={a.img}
                alt={a.title}
                className="h-full w-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="p-5">
              <div className="text-xs font-semibold text-[#ff7a00]">{a.date}</div>
              <h3 className="mt-1 font-display text-lg font-bold text-[#062b55] dark:text-white">
                {a.title}
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {a.excerpt}
              </p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export function CareersFormView({
  departments,
  onSuccess,
}: {
  departments: Department[];
  onSuccess: (msg: string) => void;
}) {
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    opportunityType: 'recruitment',
    departmentId: departments[0]?.id ? String(departments[0].id) : '',
    skills: '',
    experienceLevel: 'Intermédiaire',
    portfolioUrl: '',
    cvSummary: '',
    motivation: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/public/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          departmentId: form.departmentId ? Number(form.departmentId) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erreur lors de l'envoi.");
      } else {
        setDone(true);
        onSuccess('Votre candidature a bien été enregistrée.');
      }
    } catch {
      setError('Connexion au serveur impossible.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="rounded-[28px] bg-white dark:bg-[#0d1b2b] border border-slate-200/80 dark:border-white/10 p-6 md:p-9">
      <div className="text-xs font-semibold text-[#ff7a00]">Recrutement &amp; Candidature</div>
      <h1 className="mt-1 font-display text-3xl font-extrabold text-[#062b55] dark:text-white">
        Rejoindre PEKDEV
      </h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
        Recrutement, stage professionnel, collaboration technique, partenariat, bénévolat ou formation pratique : transmettez votre dossier officiel.
      </p>

      {done ? (
        <div className="mt-8 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-6 flex items-start gap-3">
          <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <h3 className="font-display text-base font-bold text-emerald-900 dark:text-emerald-200">
              Candidature transmise avec succès
            </h3>
            <p className="mt-1 text-sm text-emerald-800 dark:text-emerald-300">
              Un accusé de réception est enregistré dans notre système. La direction examinera votre profil prochainement.
            </p>
            <button
              type="button"
              onClick={() => setDone(false)}
              className="mt-4 text-xs font-bold text-[#ff7a00] hover:underline"
            >
              Envoyer une autre candidature
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-7 grid grid-cols-1 md:grid-cols-2 gap-4">
          <input
            required
            placeholder="Nom complet *"
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-4 py-3 text-sm"
          />
          <input
            required
            type="email"
            placeholder="Email *"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-4 py-3 text-sm"
          />
          <input
            required
            placeholder="Téléphone *"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-4 py-3 text-sm"
          />
          <select
            value={form.opportunityType}
            onChange={(e) => setForm({ ...form, opportunityType: e.target.value })}
            className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-4 py-3 text-sm"
          >
            <option value="recruitment">Recrutement</option>
            <option value="internship">Stage professionnel</option>
            <option value="collaboration">Collaboration technique</option>
            <option value="partnership">Partenariat</option>
            <option value="volunteer">Bénévolat</option>
            <option value="training">Formation pratique</option>
          </select>
          <select
            value={form.departmentId}
            onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
            className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-4 py-3 text-sm"
          >
            {departments.map((d) => (
              <option key={d.id} value={String(d.id)}>
                {d.name}
              </option>
            ))}
          </select>
          <select
            value={form.experienceLevel}
            onChange={(e) => setForm({ ...form, experienceLevel: e.target.value })}
            className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-4 py-3 text-sm"
          >
            <option>Débutant</option>
            <option>Intermédiaire</option>
            <option>Confirmé</option>
            <option>Senior</option>
          </select>
          <input
            required
            placeholder="Compétences principales *"
            value={form.skills}
            onChange={(e) => setForm({ ...form, skills: e.target.value })}
            className="md:col-span-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-4 py-3 text-sm"
          />
          <input
            placeholder="Lien Portfolio / LinkedIn / GitHub (optionnel)"
            value={form.portfolioUrl}
            onChange={(e) => setForm({ ...form, portfolioUrl: e.target.value })}
            className="md:col-span-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-4 py-3 text-sm"
          />
          <textarea
            rows={3}
            placeholder="Résumé de votre parcours / CV"
            value={form.cvSummary}
            onChange={(e) => setForm({ ...form, cvSummary: e.target.value })}
            className="md:col-span-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-4 py-3 text-sm"
          />
          <textarea
            required
            rows={4}
            placeholder="Lettre de motivation / Message complémentaire *"
            value={form.motivation}
            onChange={(e) => setForm({ ...form, motivation: e.target.value })}
            className="md:col-span-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-4 py-3 text-sm"
          />

          {error && (
            <div className="md:col-span-2 text-sm font-medium text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-[#ff7a00] hover:bg-[#ff9d2e] disabled:opacity-60 px-6 py-3 text-sm font-bold text-white transition-colors"
            >
              <Send className="h-4 w-4" />
              <span>{submitting ? 'Envoi en cours…' : 'Soumettre ma candidature'}</span>
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

export function QuoteFormView({
  onSuccess,
}: {
  onSuccess: (msg: string) => void;
}) {
  const [form, setForm] = useState({
    fullName: '',
    organization: '',
    email: '',
    phone: '',
    serviceCategory: 'Développement Web et mobile',
    budgetRange: 'À définir',
    timeline: 'Standard',
    description: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/public/quotes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erreur lors de l'envoi.");
      } else {
        setDone(true);
        onSuccess('Votre demande de devis a bien été transmise.');
      }
    } catch {
      setError('Connexion impossible.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="rounded-[28px] bg-white dark:bg-[#0d1b2b] border border-slate-200/80 dark:border-white/10 p-6 md:p-9">
      <div className="text-xs font-semibold text-[#ff7a00]">Contact &amp; Devis</div>
      <h1 className="mt-1 font-display text-3xl font-extrabold text-[#062b55] dark:text-white">
        Demander un devis personnalisé
      </h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
        Parlez-nous de votre besoin afin que nos équipes préparent une proposition technique et financière adaptée.
      </p>

      {done ? (
        <div className="mt-8 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-6 flex items-start gap-3">
          <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <h3 className="font-display text-base font-bold text-emerald-900 dark:text-emerald-200">
              Demande enregistrée
            </h3>
            <p className="mt-1 text-sm text-emerald-800 dark:text-emerald-300">
              Notre équipe vous contactera prochainement avec les prochaines étapes.
            </p>
            <button
              type="button"
              onClick={() => setDone(false)}
              className="mt-4 text-xs font-bold text-[#ff7a00] hover:underline"
            >
              Faire une nouvelle demande
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-7 grid grid-cols-1 md:grid-cols-2 gap-4">
          <input
            required
            placeholder="Nom complet *"
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-4 py-3 text-sm"
          />
          <input
            placeholder="Organisation / Entreprise"
            value={form.organization}
            onChange={(e) => setForm({ ...form, organization: e.target.value })}
            className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-4 py-3 text-sm"
          />
          <input
            required
            type="email"
            placeholder="Email professionnel *"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-4 py-3 text-sm"
          />
          <input
            required
            placeholder="Téléphone / WhatsApp *"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-4 py-3 text-sm"
          />
          <select
            value={form.serviceCategory}
            onChange={(e) => setForm({ ...form, serviceCategory: e.target.value })}
            className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-4 py-3 text-sm"
          >
            <option>Développement Web et mobile</option>
            <option>Design et création graphique</option>
            <option>Imprimerie</option>
            <option>Réseaux et systèmes</option>
            <option>Formation et PEKDEV Academy</option>
            <option>Média et studio</option>
            <option>Maintenance et support</option>
          </select>
          <select
            value={form.timeline}
            onChange={(e) => setForm({ ...form, timeline: e.target.value })}
            className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-4 py-3 text-sm"
          >
            <option>Urgent (moins de 2 semaines)</option>
            <option>Standard (1 à 2 mois)</option>
            <option>Long terme (plus de 2 mois)</option>
          </select>
          <textarea
            required
            rows={5}
            placeholder="Décrivez votre projet, vos objectifs et vos attentes *"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="md:col-span-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-4 py-3 text-sm"
          />
          {error && (
            <div className="md:col-span-2 text-sm text-red-600 dark:text-red-400">
              {error}
            </div>
          )}
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-[#ff7a00] hover:bg-[#ff9d2e] disabled:opacity-60 px-6 py-3 text-sm font-bold text-white transition-colors"
            >
              <Send className="h-4 w-4" />
              <span>{submitting ? 'Transmission…' : 'Envoyer ma demande de devis'}</span>
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

export function LegalView({
  type,
  siteSettings,
}: {
  type: 'privacy' | 'terms';
  siteSettings?: SiteSettings;
}) {
  const s = siteSettings ?? DEFAULT_SITE_SETTINGS;
  const rawText = type === 'privacy' ? s.privacyText : s.termsText;
  const paragraphs = rawText
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  return (
    <section className="rounded-[28px] bg-white dark:bg-[#0d1b2b] border border-slate-200/80 dark:border-white/10 p-6 md:p-9 prose dark:prose-invert max-w-none">
      <h1 className="font-display text-2xl md:text-3xl font-extrabold text-[#062b55] dark:text-white">
        {type === 'privacy'
          ? 'Politique de confidentialité et protection des données'
          : 'Conditions générales d’utilisation'}
      </h1>
      <div className="mt-4 space-y-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
        {paragraphs.map((p, idx) => (
          <p key={idx}>{p}</p>
        ))}
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {s.companyName} — {s.signature} · {s.location}
        </p>
      </div>
    </section>
  );
}
