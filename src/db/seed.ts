import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  departments,
  memberAssignments,
  memberDocuments,
  members,
  memberSkills,
  pekdevYears,
  positions,
  projects,
} from './schema.ts';

const OFFICIAL_DEPARTMENTS = [
  { name: 'Direction générale', slug: 'direction-generale', description: 'Orientation stratégique, gouvernance et partenariats institutionnels.', sortOrder: 1 },
  { name: 'Direction administrative', slug: 'direction-administrative', description: 'Organisation interne, gestion documentaire et ressources humaines.', sortOrder: 2 },
  { name: 'Direction financière', slug: 'direction-financiere', description: 'Budget, facturation, suivi financier et conformité.', sortOrder: 3 },
  { name: 'Développement Web et mobile', slug: 'developpement-web-mobile', description: 'Conception de sites web, applications métiers, APIs et solutions mobiles.', sortOrder: 4 },
  { name: 'Design et création graphique', slug: 'design-creation-graphique', description: 'Identité visuelle, UI/UX, chartes graphiques et supports de communication.', sortOrder: 5 },
  { name: 'Imprimerie', slug: 'imprimerie', description: 'Impression professionnelle grand et petit format, supports corporate.', sortOrder: 6 },
  { name: 'Réseaux et systèmes', slug: 'reseaux-systemes', description: 'Administration serveurs, câblage structuré, sécurité et infrastructure IT.', sortOrder: 7 },
  { name: 'Communication et marketing', slug: 'communication-marketing', description: 'Stratégie digitale, gestion de communauté et image de marque.', sortOrder: 8 },
  { name: 'Formation et PEKDEV Academy', slug: 'pekdev-academy', description: 'Ateliers pratiques, bootcamps et renforcement de capacités numériques.', sortOrder: 9 },
  { name: 'Média et studio', slug: 'media-studio', description: 'Photographie corporate, production vidéo, montage et couverture événementielle.', sortOrder: 10 },
  { name: 'Commercial', slug: 'commercial', description: 'Développement commercial, relation client et accompagnement des devis.', sortOrder: 11 },
  { name: 'Recherche et innovation', slug: 'recherche-innovation', description: 'Prototypage, veille technologique, IA appliquée et projets pilotes.', sortOrder: 12 },
  { name: 'Maintenance et support', slug: 'maintenance-support', description: 'Support technique, supervision, mises à jour et continuité de service.', sortOrder: 13 },
];

const OFFICIAL_POSITIONS = [
  { title: 'Fondateur & CEO', description: 'Direction générale et vision stratégique de PEKDEV.', level: 1 },
  { title: 'Directeur Administratif', description: 'Coordination administrative et RH.', level: 2 },
  { title: 'Directeur Financier', description: 'Pilotage budgétaire et financier.', level: 2 },
  { title: 'Responsable de Département', description: 'Animation d’équipe et suivi des livrables.', level: 3 },
  { title: 'Développeur Full-Stack', description: 'Ingénierie web, mobile et APIs.', level: 4 },
  { title: 'Designer Graphique & UI/UX', description: 'Création visuelle et expérience utilisateur.', level: 4 },
  { title: 'Administrateur Réseaux & Systèmes', description: 'Infrastructure, sécurité et serveurs.', level: 4 },
  { title: 'Formateur PEKDEV Academy', description: 'Animation de sessions et mentorat.', level: 4 },
  { title: 'Chargé Média & Studio', description: 'Production visuelle et audiovisuelle.', level: 4 },
  { title: 'Stagiaire', description: 'Immersion et participation encadrée aux projets.', level: 5 },
  { title: 'Collaborateur', description: 'Appui ponctuel ou partenariat technique.', level: 5 },
];

let seedPromise: Promise<void> | null = null;

export async function ensureSeedData(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runSeed(): Promise<void> {
  // 1. Years (PEKDEV Exercises)
  const existingYears = await db.select().from(pekdevYears);
  let y2526 = existingYears.find((y) => y.label === '2025-2026');
  let y2627 = existingYears.find((y) => y.label === '2026-2027');

  if (!y2526) {
    const [inserted] = await db
      .insert(pekdevYears)
      .values({
        label: '2025-2026',
        title: 'Équipe PEKDEV — Exercice 2025-2026',
        subtitle: "Une équipe engagée pour construire les bases d'une entreprise technologique burundaise.",
        startDate: '2025-09-01',
        endDate: '2026-08-31',
        theme: 'Fondations, structuration et lancement des pôles numériques',
        objectives: 'Structurer la gouvernance, lancer les premiers services web/mobile/design et formaliser PEKDEV Academy.',
        results: 'Identité officielle validée, structuration en 13 départements et lancement des offres entreprises et écoles.',
        status: 'closed',
        isActive: false,
      })
      .returning();
    y2526 = inserted;
  }

  if (!y2627) {
    const [inserted] = await db
      .insert(pekdevYears)
      .values({
        label: '2026-2027',
        title: 'Équipe PEKDEV — Exercice 2026-2027',
        subtitle: 'Consolidation, innovation et développement des solutions numériques.',
        startDate: '2026-09-01',
        endDate: '2027-08-31',
        theme: 'Consolidation, innovation et expansion institutionnelle',
        objectives: 'Déployer la plateforme collaborative PEKDEV, élargir les partenariats éducatifs et renforcer les pôles IA, réseaux et média.',
        results: 'Exercice en cours — les nominations et réalisations sont validées progressivement par la direction.',
        status: 'active',
        isActive: true,
      })
      .returning();
    y2627 = inserted;
  }

  // 2. Departments
  const existingDepts = await db.select().from(departments);
  let dirGen = existingDepts.find((d) => d.slug === 'direction-generale');
  if (!dirGen) {
    const [inserted] = await db
      .insert(departments)
      .values(OFFICIAL_DEPARTMENTS[0])
      .onConflictDoNothing()
      .returning();
    dirGen = inserted ?? (await db.select().from(departments).where(eq(departments.slug, 'direction-generale')))[0];
  }

  for (const dept of OFFICIAL_DEPARTMENTS.slice(1)) {
    await db
      .insert(departments)
      .values({
        ...dept,
        parentDepartmentId: dirGen?.id ?? null,
      })
      .onConflictDoNothing();
  }

  const allDepts = await db.select().from(departments);
  const deptBySlug = new Map(allDepts.map((d) => [d.slug, d]));

  // 3. Positions
  for (const pos of OFFICIAL_POSITIONS) {
    await db.insert(positions).values(pos).onConflictDoNothing();
  }
  const allPos = await db.select().from(positions);
  const ceoPos = allPos.find((p) => p.title === 'Fondateur & CEO');

  // 4. Official validated founder member (strictly MUGISHA Elvis as specified — zero fabricated members)
  const existingFounder = await db
    .select()
    .from(members)
    .where(eq(members.memberCode, 'PKD-001'))
    .limit(1);

  let founder = existingFounder[0];
  if (!founder) {
    const [inserted] = await db
      .insert(members)
      .values({
        memberCode: 'PKD-001',
        firstName: 'Elvis',
        lastName: 'MUGISHA',
        displayName: 'MUGISHA Elvis',
        profilePhoto: '/src/assets/images/pekdev_founder_portrait_1798445493742.jpg',
        biography:
          "Entrepreneur numérique et développeur Web & Mobile, MUGISHA Elvis est le fondateur et CEO de PEKDEV. Il œuvre au développement de solutions numériques adaptées aux besoins des entreprises, des institutions et des communautés.",
        missions:
          'Définition de la vision stratégique, supervision des pôles techniques et créatifs, représentation officielle et pilotage des partenariats institutionnels.',
        certifications: 'Direction de projets numériques & Entrepreneuriat technologique',
        professionalEmail: process.env['ADMIN_EMAIL'] || 'pequenakiduga1@gmail.com',
        joinedAt: '2025-09-01',
        status: 'founder',
        isPublic: true,
        showEmailPublic: true,
        showPhonePublic: false,
        consentAt: new Date(),
      })
      .returning();
    founder = inserted;

    const founderSkills = [
      { name: 'Développement Web', level: 95 },
      { name: 'Développement mobile', level: 90 },
      { name: 'Design graphique', level: 88 },
      { name: 'Administration réseaux et systèmes', level: 85 },
      { name: 'Entrepreneuriat numérique', level: 94 },
      { name: 'Gestion de projets', level: 92 },
      { name: 'Innovation technologique', level: 93 },
    ];
    for (const s of founderSkills) {
      await db.insert(memberSkills).values({
        memberId: founder.id,
        skillName: s.name,
        proficiencyLevel: s.level,
      });
    }

    if (dirGen && ceoPos) {
      await db
        .update(departments)
        .set({ headMemberId: founder.id })
        .where(eq(departments.id, dirGen.id));

      for (const yr of [y2526, y2627]) {
        if (yr) {
          await db.insert(memberAssignments).values({
            memberId: founder.id,
            pekdevYearId: yr.id,
            departmentId: dirGen.id,
            positionId: ceoPos.id,
            startDate: yr.startDate,
            endDate: yr.status === 'closed' ? yr.endDate : null,
            status: 'active',
            isPublic: true,
          });
        }
      }
    }

    await db.insert(memberDocuments).values({
      memberId: founder.id,
      documentType: 'nomination',
      title: 'Acte fondateur — Direction générale PEKDEV',
      contentSummary: 'Document institutionnel de structuration de la Direction générale pour les exercices 2025-2026 et 2026-2027.',
      visibility: 'public',
    });
  }

  // 5. Public service/program showcase initiatives (grounded in PEKDEV's real departments)
  const existingProjects = await db.select().from(projects);
  if (existingProjects.length === 0) {
    const devDept = deptBySlug.get('developpement-web-mobile');
    const netDept = deptBySlug.get('reseaux-systemes');
    const acadDept = deptBySlug.get('pekdev-academy');
    const mediaDept = deptBySlug.get('media-studio');

    await db.insert(projects).values([
      {
        title: 'Plateforme institutionnelle PEKDEV',
        slug: 'plateforme-institutionnelle-pekdev',
        category: 'Développement Web',
        description: "Portail officiel d'entreprise intégrant la gouvernance des exercices annuels, l'organigramme interactif, l'espace membre et la gestion administrative.",
        impactMetric: '13 départements structurés',
        pekdevYearId: y2627?.id ?? null,
        departmentId: devDept?.id ?? null,
        status: 'in_progress',
        isPublic: true,
        imageKey: 'hero',
      },
      {
        title: 'Programme PEKDEV Academy',
        slug: 'programme-pekdev-academy',
        category: 'Formation',
        description: 'Parcours pratiques en développement web, design graphique, bureautique avancée et culture numérique destinés aux jeunes et organisations.',
        impactMetric: 'Ateliers modulaires certifiants',
        pekdevYearId: y2627?.id ?? null,
        departmentId: acadDept?.id ?? null,
        status: 'in_progress',
        isPublic: true,
        imageKey: 'academy',
      },
      {
        title: 'Pôle Réseaux & Infrastructure',
        slug: 'pole-reseaux-infrastructure',
        category: 'Réseaux & Systèmes',
        description: 'Installation de réseaux locaux sécurisés, maintenance de parcs informatiques, configuration serveurs et accompagnement technique continu.',
        impactMetric: 'Support & maintenance dédiés',
        pekdevYearId: y2526?.id ?? null,
        departmentId: netDept?.id ?? null,
        status: 'completed',
        isPublic: true,
        imageKey: 'network',
      },
      {
        title: 'Studio Identité & Production Média',
        slug: 'studio-identite-production-media',
        category: 'Design & Média',
        description: 'Création de logos, chartes graphiques, supports imprimés et production de capsules vidéo institutionnelles pour entreprises et institutions.',
        impactMetric: 'Print & digital intégrés',
        pekdevYearId: y2526?.id ?? null,
        departmentId: mediaDept?.id ?? null,
        status: 'completed',
        isPublic: true,
        imageKey: 'media',
      },
    ]);
  }
}
