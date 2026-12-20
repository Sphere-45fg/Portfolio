/**
 * ============================================================================
 * FULL-PAGE BILINGUAL EN / FR ENGINE (CANADIAN FRENCH · CODE C16 READY)
 * ============================================================================
 * - Translates 100% of visible UI copy across BOTH `index.html` and
 *   `francophone-mobility.html` (navigation, hero, metrics, About, Certifications,
 *   Skills, Projects, Experience, Coursework, Labs, CTFs, Education, Contact,
 *   Modals, Francophone Mobility 5-step guide, Compliance, FAQ, Personal Note,
 *   and Claire AI widget chrome).
 * - Preserves icons (<svg>/<img>), inline formatting (<strong>/<em>/<code>),
 *   and DOM event listeners cleanly.
 * - Caches original English nodes in a WeakMap so switching FR -> EN restores
 *   the exact original English DOM losslessly.
 * - Persists language preference (`en` | `fr`) in `localStorage`.
 */

(function () {
  "use strict";

  const STORAGE_KEY = "ajr-portfolio-lang";

  const TITLES = {
    main: {
      en: "Asiimwe Jordan Reign — IT Support Specialist & Service Desk Analyst",
      fr: "Asiimwe Jordan Reign — Spécialiste du soutien TI & Analyste centre de services"
    },
    fm: {
      en: "Francophone Mobility Employer Guide — Asiimwe Jordan Reign",
      fr: "Guide employeur Mobilité francophone (Code C16) — Asiimwe Jordan Reign"
    }
  };

  /* --------------------------------------------------------------------------
     1. EXPLICIT KEY DICTIONARY (`data-i18n`, `data-i18n-html`, placeholders)
     -------------------------------------------------------------------------- */
  const FR_KEYS = {
    "brand.role.main": "Spécialiste du soutien informatique",
    "brand.role.fm": "Guide employeur · Mobilité francophone (C16)",
    "nav.about": "À propos",
    "nav.certs": "Certifications",
    "nav.skills": "Compétences",
    "nav.projects": "Projets",
    "nav.experience": "Expérience",
    "nav.labs": "Labos & CTF",
    "nav.contact": "Contact",
    "nav.fm": "Mobilité francophone",
    "nav.resume": "CV",
    "nav.hire": "Embaucher / Contact",
    "nav.backPortfolio": "← Portfolio",
    "nav.whyC16": "Pourquoi C16",
    "nav.readiness": "Ma préparation",
    "nav.employerSteps": "5 étapes",
    "nav.compliance": "Conformité",
    "nav.faq": "FAQ",
    "nav.personalNote": "Mot personnel",
    "nav.printGuide": "Imprimer le guide",
    "nav.connect": "Me contacter",

    "hero.status":
      "Ouvert aux postes de technicien de support TI, centre de services et soutien informatique · Cible : Toronto, ON et Canada hors Québec",
    "hero.subtitle": "Spécialiste du soutien informatique & Analyste centre de services",
    "hero.summary":
      "Professionnel du soutien TI pratique avec expérience sur <strong>Windows 11, Linux, macOS, Microsoft 365 et Active Directory</strong>. Compétent en triage d'incidents, gestion de comptes, diagnostic réseau et soutien client empathique — appuyé par <strong>250+ billets simulés</strong> et <strong>4 programmes de certification (6 badges vérifiés)</strong>.",
    "hero.c16Title": "Voie Mobilité francophone · Dispensée d'EIMT (Code C16)",
    "hero.c16Body":
      "Admissible à un permis de travail canadien lié à un employeur hors Québec dès réception d'une offre d'emploi qualifiée (les postes TI en anglais sont admissibles) · Anglais C1 avancé et français B1 vérifié (TCF Canada / NCLC 5 expression et compréhension orales).",
    "hero.c16Link": "Pour les employeurs : Comment m'embaucher sans EIMT (guide en 5 étapes) →",
    "hero.ctaContact": "Me contacter",
    "hero.ctaProjects": "Voir les projets",
    "hero.ctaCopyEmail": "Copier l'e-mail",
    "hero.ctaEditResume": "Modifier le CV",
    "hero.badgeTarget": "Cible : Toronto, ON · Offre C16",
    "hero.metaRolesLabel": "Postes ciblés",
    "hero.metaRolesVal": "Centre d'aide · Soutien TI · Service Desk",
    "hero.metaLangsLabel": "Langues",
    "hero.metaLangsVal": "Anglais (C1) · Français (B1 / NCLC 5)",
    "metric.tickets": "Billets de centre de services simulés résolus",
    "metric.certs": "Programmes de certification (Google, Microsoft, Fortinet)",
    "metric.courses": "Cours techniques (CCNA, JNCIA, Security+, Linux)",
    "metric.bilingual": "Soutien bilingue · Mobilité francophone",

    "sec.about.eyebrow": "01 · Profil et approche",
    "sec.about.title": "Calme sous pression. Rigoureux sur la cause racine.",
    "sec.certs.eyebrow": "02 · Titres vérifiés",
    "sec.certs.title": "Certifications de l'industrie",
    "sec.skills.eyebrow": "03 · Capacités techniques",
    "sec.skills.title": "Compétences clés en soutien TI et infrastructure",
    "sec.projects.eyebrow": "04 · Travaux pratiques et ingénierie",
    "sec.projects.title": "Projets phares en soutien informatique",
    "sec.projects.desc":
      "Laboratoires pratiques et utilitaires CLI démontrant des flux réels de centre de services, l'administration d'annuaire et l'automatisation de diagnostics. Cliquez sur un projet pour voir l'étude de cas complète.",
    "sec.experience.eyebrow": "05 · Expérience et forces transférables",
    "sec.experience.title": "Expérience pertinente",
    "sec.coursework.eyebrow": "06 · Perfectionnement continu",
    "sec.coursework.title": "Formations, laboratoires pratiques et CTF opérationnels",
    "sec.coursework.desc":
      "Cours suivis en autonomie, laboratoires Hack The Box en direct et défis ServiceNow / diagnostic réseau regroupés dans une vue compacte.",
    "tabs.courses": "Cours (9)",
    "tabs.labs": "Labos pratiques (3)",
    "tabs.ctfs": "CTF et simulations (3)",
    "sec.training.eyebrow": "07 · Formation pratique",
    "sec.training.title": "Modules de laboratoire pratique et fondamentaux techniques",
    "sec.ctfs.eyebrow": "08 · CTF et laboratoires opérationnels",
    "sec.ctfs.title": "CTF, simulations Help Desk et laboratoires réseau",
    "sec.credentials.eyebrow": "07 · Études et admissibilité",
    "sec.credentials.title": "Éducation, langues et autorisation de travail",
    "sec.contact.eyebrow": "08 · Entrons en contact",
    "sec.contact.title": "Prêt à contribuer à votre équipe de soutien informatique",

    "cta.c16Brief": "Fiche RH 1 page (PDF)",
    "nav.backToTop": "Retour en haut",

    "jd.openBtn": "Comparer une offre",
    "jd.eyebrow": "Analyse instantanée d'adéquation",
    "jd.title": "Comparateur d'offre d'emploi",
    "jd.trySample": "Essayer un exemple :",
    "jd.sample1": "Exemple : Help Desk TI (Toronto)",
    "jd.sample2": "Exemple : Analyste centre de services bilingue",
    "jd.label": "Coller une description de poste",
    "jd.placeholder":
      "Collez les exigences (ex. Windows 11, Active Directory, Microsoft 365, ServiceNow, DNS/DHCP, bilingue EN/FR)...",
    "jd.clear": "Effacer",
    "jd.analyze": "Analyser l'adéquation",
    "jd.matchedHeading": "Compétences et acquis correspondants",
    "jd.gapsHeading": "Domaines spécialisés hors du profil actuel",
    "jd.proofHeading": "Projets pertinents et titres vérifiés",
    "jd.c16Note":
      "Avantage embauche Canada : admissible au programme Mobilité francophone dispensé d'EIMT (Code C16) hors Québec — les postes TI en anglais sont admissibles (frais de 230 $ CA, CNP 22221 · FEER 2).",
    "jd.copySummary": "Copier le résumé",
    "jd.contactJordan": "Contacter Jordan",

    "contact.formTitle": "Envoyer un message direct",
    "contact.formIntro":
      "Des questions sur un poste en soutien TI, mes disponibilités d'entrevue ou la Mobilité francophone ? Écrivez-moi ci-dessous.",
    "contact.lblName": "Votre nom",
    "contact.lblCompany": "Entreprise / Équipe (Optionnel)",
    "contact.lblEmail": "Courriel professionnel",
    "contact.lblTopic": "Sujet",
    "contact.lblMessage": "Message",
    "contact.phMessage": "Partagez les détails du poste, vos disponibilités d'entrevue ou vos questions...",
    "contact.submit": "Envoyer le message à Jordan",
    "footer.sub.main": "Spécialiste du soutien informatique · Toronto, Ontario · Bilingue (EN/FR)",
    "footer.sub.fm": "Spécialiste du soutien TI · Guide employeur Mobilité francophone (Code C16)",
    "footer.top": "Haut de page ↑",
    "footer.fmGuide": "Guide Mobilité francophone",

    "fm.breadcrumbHome": "Portfolio & CV",
    "fm.breadcrumbCur": "Guide employeur Mobilité francophone",
    "fm.badge": "Programme de mobilité internationale d'IRCC · Code de dispense d'EIMT <strong>C16</strong>",
    "fm.title": "Recrutez un talent TI bilingue certifié",
    "fm.subtitle": "Sans Étude d'impact sur le marché du travail (EIMT)",
    "fm.summary":
      "Conçu pour les <strong>employeurs canadiens, gestionnaires d'embauche et équipes RH hors Québec</strong>. Le programme <strong>Mobilité francophone</strong> offre une voie rapide, simple et peu coûteuse pour embaucher des candidats francophones ou bilingues — même pour des <strong>postes TI en anglais</strong> — via le Portail des employeurs d'IRCC.",
    "fm.ctaSteps": "Voir les 5 étapes employeur",
    "fm.ctaWhy": "Pourquoi c'est plus simple qu'une EIMT",
    "fm.ctaNote": "Lire mon mot personnel",
    "fm.videoBar": "Présentation vidéo pour employeurs",
    "fm.videoExt": "Voir sur YouTube ↗",
    "fm.m1Val": "Sans EIMT",
    "fm.m1Lbl": "Dispensé sous le code IRCC <strong>C16</strong> — aucune démarche EIMT ni preuve d'affichage",
    "fm.m2Val": "230 $ CA",
    "fm.m2Lbl": "Frais totaux de conformité employeur IRCC (contre 1 000 $+ pour une EIMT)",
    "fm.m3Val": "Anglais accepté",
    "fm.m3Lbl": "Le poste n'a <strong>pas</strong> besoin d'être exercé en français — les rôles TI en anglais sont admissibles",
    "fm.m4Val": "FEER 0–5",
    "fm.m4Lbl": "Toutes les catégories FEER admissibles (hors agr. primaire), dont soutien TI <strong>CNP 22221</strong>",
    "fm.s1Eyebrow": "01 · Aperçu du programme pour les équipes RH",
    "fm.s1Title": "Qu'est-ce que le programme Mobilité francophone ?",
    "fm.s1Desc":
      "Administré par IRCC dans le cadre du Programme de mobilité internationale, Mobilité francophone aide les employeurs canadiens hors Québec à pourvoir rapidement leurs postes en recrutant des professionnels bilingues sans les lourdeurs d'une EIMT.",
    "fm.s2Eyebrow": "02 · Prêt dès le premier jour",
    "fm.s2Title": "Comment je satisfais déjà à chaque critère du candidat",
    "fm.s3Eyebrow": "03 · Votre rôle en tant qu'employeur",
    "fm.s3Title": "5 étapes simples pour embaucher via Mobilité francophone",
    "fm.s4Eyebrow": "04 · Transparence et sources officielles",
    "fm.s4Title": "Responsabilités de conformité employeur et liens officiels IRCC",
    "fm.s5Eyebrow": "05 · Réponses rapides pour RH et gestionnaires",
    "fm.s5Title": "Foire aux questions (FAQ)",
    "fm.s6Eyebrow": "Une demande personnelle et sincère"
  };

  /* --------------------------------------------------------------------------
     2. FULL-PAGE RICH HTML TRANSLATIONS (PRESERVES <strong>, <em>, <code>)
     -------------------------------------------------------------------------- */
  const FR_RICH = {
    "Great IT support sits at the intersection of technical precision and human empathy. Whether triaging an Active Directory lockout, diagnosing a DNS resolution failure, or guiding a non-technical user through a Microsoft 365 issue, my focus is clear communication, structured documentation, and reliable resolution within SLA targets.":
      "Un excellent soutien informatique se situe au croisement de la <strong>précision technique</strong> et de l'<strong>empathie humaine</strong>. Qu'il s'agisse de débloquer un compte Active Directory, de diagnostiquer une panne DNS ou d'accompagner un utilisateur non technique sur Microsoft 365, je privilégie une communication claire, une documentation structurée et une résolution fiable dans le respect des SLA.",
    "No skills matched your search term. Try searching for Windows, Active Directory, DNS, or Python.":
      "Aucune compétence ne correspond à votre recherche. Essayez de rechercher <code>Windows</code>, <code>Active Directory</code>, <code>DNS</code> ou <code>Python</code>.",
    "Developed a lightweight Python CLI utility (dns_resolver.py) for forward DNS resolution, hostname-to-IPv4 mapping, and deduplicated multi-address retrieval using socket.getaddrinfo().":
      "Développement d'un utilitaire CLI Python léger (<code>dns_resolver.py</code>) pour la résolution DNS directe, le mappage nom d'hôte vers IPv4 et la récupération multi-adresses dédupliquée via <code>socket.getaddrinfo()</code>.",
    "Engineered a Bash diagnostic tool (nexora-health-check.sh) auditing /proc/stat CPU load, RAM/swap ratios, disk usage, self-filtered top processes, and network reachability.":
      "Conception d'un outil de diagnostic Bash (<code>nexora-health-check.sh</code>) vérifiant la charge CPU (<code>/proc/stat</code>), les ratios RAM/swap, l'espace disque, les processus principaux filtrés et la connectivité réseau.",
    "Relevant Subject: Information and Communications Technology (ICT)":
      "Matière pertinente : <strong>Technologies de l'information et des communications (TIC)</strong>",
    "Verified French proficiency (TCF Canada · NCLC 5 Speaking & Listening) supporting eligibility for an LMIA-exempt employer-specific work permit (Code C16) upon receiving an eligible Canadian job offer outside Quebec.":
      "Maîtrise du français vérifiée (<strong>TCF Canada · NCLC 5 expression et compréhension orales</strong>) ouvrant droit à un permis de travail lié à un employeur dispensé d'EIMT (<strong>Code C16</strong>) sur réception d'une offre d'emploi canadienne admissible hors Québec.",

    // Francophone Mobility Comparison & Readiness Rich HTML
    "Mandatory LMIA Application: Requires lengthy Service Canada / ESDC review and approval.":
      "<strong>Demande d'EIMT obligatoire :</strong> Exige un long examen et une approbation de Service Canada / EDSC.",
    "4-Week Recruitment Proof: Employers must run and document extensive Job Bank and recruitment advertisements.":
      "<strong>Preuve de recrutement sur 4 semaines :</strong> L'employeur doit publier et documenter de nombreuses annonces sur Guichet-Emplois.",
    "Higher Employer Fee: $1,000+ CAD non-refundable LMIA processing fee per position.":
      "<strong>Frais employeur élevés :</strong> Plus de 1 000 $ CA non remboursables par poste pour le traitement EIMT.",
    "Longer Lead Times: Multi-month uncertainty before the worker can even apply for a work permit.":
      "<strong>Délais prolongés :</strong> Plusieurs mois d'attente avant que le travailleur puisse même déposer sa demande de permis.",
    "100% LMIA-Exempt: Submit directly in the online IRCC Employer Portal using exemption code C16.":
      "<strong>100 % dispensé d'EIMT :</strong> Soumettez directement dans le Portail des employeurs d'IRCC avec le code de dispense <code>C16</code>.",
    "No Recruitment Ad Requirement: Zero mandatory 4-week advertising or labour-market testing hurdles.":
      "<strong>Aucune annonce obligatoire :</strong> Aucune exigence d'affichage pendant 4 semaines ni d'étude du marché du travail.",
    "Low Fixed Fee: Just $230 CAD Employer Compliance Fee paid online through the portal.":
      "<strong>Frais fixes réduits :</strong> Seulement <strong>230 $ CA</strong> de frais de conformité employeur payés en ligne.",
    "Fast Employer Turnaround: Once submitted, the portal immediately issues a 7-digit Offer Number so the candidate can apply right away.":
      "<strong>Traitement rapide :</strong> Dès la soumission, le portail génère immédiatement un numéro d'offre à 7 chiffres permettant au candidat de déposer sa demande sans délai.",
    "Occupations across TEER 0, 1, 2, 3, 4, and 5 are eligible (excluding primary agriculture in TEER 4–5). IT Help Desk and Support Specialists fall under NOC 22221 (User Support Technicians · TEER 2).":
      "Les professions des catégories FEER 0, 1, 2, 3, 4 et 5 sont admissibles (sauf l'agriculture primaire en FEER 4–5). Les postes de soutien informatique relèvent de la <strong>CNP 22221</strong> (Techniciens/techniciennes aux utilisateurs · FEER 2).",
    "Any eligible Canadian employer with a work location in Ontario (such as Toronto/GTA) or any other province or territory outside Quebec can utilize LMIA Exemption Code C16.":
      "Tout employeur canadien admissible dont le lieu de travail se situe en Ontario (comme Toronto / RGT) ou dans toute autre province ou territoire hors Québec peut utiliser le code de dispense d'EIMT <strong>C16</strong>.",
    "IRCC requires intermediate French speaking and listening at NCLC 5 or higher (reading and writing are not evaluated for this permit). My TCF Canada results already satisfy this requirement.":
      "IRCC exige un niveau intermédiaire de français oral (compréhension et expression) égal ou supérieur à <strong>NCLC 5</strong> (la lecture et l'écriture ne sont pas évaluées pour ce permis). Mes résultats au TCF Canada satisfont déjà à cette exigence.",

    // 5 Steps Rich HTML
    "Prepare a written job offer for an eligible IT support role (such as IT Help Desk Technician, IT Support Specialist, or Service Desk Analyst — typically NOC 22221 · TEER 2) located in Ontario or any Canadian province/territory outside Quebec, offering fair prevailing wages and standard working conditions.":
      "Préparez une offre d'emploi écrite pour un poste de soutien TI admissible (tel que <em>Technicien de support TI</em>, <em>Spécialiste du soutien informatique</em> ou <em>Analyste centre de services</em> — généralement <strong>CNP 22221 · FEER 2</strong>) situé en Ontario ou dans toute province/territoire hors Québec, avec un salaire conforme au marché et des conditions de travail standards.",
    "Visit the official Government of Canada IRCC Employer Portal and sign in with your business GCKey or a Canadian banking Sign-In Partner. If your organization hasn't used the Employer Portal before, first-time enrollment is free and straightforward using your Canada Revenue Agency (CRA) Business Number.":
      "Accédez au <strong>Portail des employeurs d'IRCC</strong> officiel du gouvernement du Canada et connectez-vous avec votre <strong>CléGC</strong> d'entreprise ou un <strong>Partenaire de connexion</strong> bancaire canadien. Si c'est votre première utilisation, l'inscription est gratuite et rapide avec votre numéro d'entreprise de l'ARC.",
    "Submit the Offer of Employment Using LMIA Exemption Code C16":
      "Soumettre l'offre d'emploi avec le code de dispense d'EIMT <code>C16</code>",
    "Inside the Employer Portal, create a new Offer of Employment, enter the job title, NOC code (e.g., 22221), duties, wage, and location, and select LMIA Exemption Code C16 (Mobilité Francophone). Indicate how the worker meets the French-language mobility criteria—no LMIA or recruitment proof is needed.":
      "Dans le Portail des employeurs, créez une nouvelle offre d'emploi, saisissez le titre du poste, le code CNP (ex. <code>22221</code>), les tâches, le salaire et le lieu de travail, puis sélectionnez le <strong>code de dispense d'EIMT <code>C16</code> (Mobilité francophone)</strong>. Indiquez comment le candidat répond aux critères linguistiques — aucune EIMT ni preuve d'affichage n'est requise.",
    "Complete payment of the mandatory $230 CAD Employer Compliance Fee directly within the IRCC Employer Portal before final submission. All personal work permit fees, biometrics, and immigration documentation expenses are covered entirely by me as the applicant.":
      "Effectuez le paiement obligatoire des <strong>frais de conformité employeur de 230 $ CA</strong> directement dans le Portail des employeurs d'IRCC avant la soumission finale. <em>Tous les frais personnels liés au permis de travail, à la biométrie et aux documents d'immigration sont entièrement pris en charge par moi en tant que candidat.</em>",
    "Share the 7-Digit Offer Number (AXXXXXXX) & Signed Offer Letter":
      "Transmettre le numéro d'offre à 7 chiffres (<code>AXXXXXXX</code>) et la lettre d'offre signée",
    "As soon as your submission is paid and confirmed, the portal generates a unique 7-digit Offer of Employment number starting with \"A\". Simply share that number and a signed copy of the employment offer with me—I will immediately link it to my IRCC employer-specific work permit application and keep you updated until start day.":
      "Dès que votre soumission est payée et confirmée, le portail génère un <strong>numéro d'offre d'emploi unique à 7 chiffres commençant par « A »</strong>. Transmettez-moi simplement ce numéro et une copie signée de la lettre d'offre : je le lierai immédiatement à ma demande de permis de travail auprès d'IRCC et je vous tiendrai informé jusqu'au premier jour.",

    // Compliance & FAQ Rich HTML
    "Honor Offer Terms: Provide the worker with the occupation, wages, and working conditions substantially matching what was submitted in the Employer Portal.":
      "<strong>Respecter les conditions de l'offre :</strong> Offrir au travailleur la profession, le salaire et les conditions de travail correspondant essentiellement à ce qui a été soumis dans le Portail des employeurs.",
    "Safe, Compliant Workplace: Uphold applicable federal and provincial/territorial employment laws and maintain an abuse-free work environment.":
      "<strong>Milieu de travail sûr et conforme :</strong> Respecter les lois fédérales et provinciales/territoriales du travail applicables et maintenir un environnement exempt d'abus.",
    "Keep Records on File: Retain the Offer of Employment and standard payroll/employment records for the IRCC retention period in case of a routine compliance review.":
      "<strong>Conserver les dossiers :</strong> Garder l'offre d'emploi et les dossiers habituels de paie/d'emploi pendant la période de conservation d'IRCC en cas d'inspection de conformité de routine.",
    "Note: This page is an informational hiring guide summarized from official IRCC guidance and is not legal advice. Employers should confirm current portal instructions on Canada.ca or with a licensed Canadian immigration professional if needed.":
      "<em>Remarque : Cette page est un guide d'embauche informatif résumé à partir des directives officielles d'IRCC et ne constitue pas un avis juridique. Les employeurs doivent confirmer les instructions actuelles sur Canada.ca ou auprès d'un professionnel agréé en immigration canadienne au besoin.</em>",
    "No. Under the Francophone Mobility Program, the job itself does not have to require French. Your IT department can work primarily or entirely in English; eligibility is based on the candidate's verified French speaking and listening proficiency (NCLC 5+) and the job being located outside Quebec.":
      "<strong>Non.</strong> Dans le cadre de Mobilité francophone, l'emploi lui-même n'a pas à exiger le français. Votre équipe TI peut fonctionner principalement ou entièrement en anglais ; l'admissibilité repose sur la maîtrise orale vérifiée du français du candidat (NCLC 5+) et sur un lieu de travail situé hors Québec.",
    "No. Francophone Mobility uses LMIA Exemption Code C16. You bypass Service Canada's Labour Market Impact Assessment entirely and do not need to submit 4-week recruitment advertising proof.":
      "<strong>Non.</strong> Mobilité francophone utilise le <strong>code de dispense d'EIMT C16</strong>. Vous évitez complètement l'Étude d'impact sur le marché du travail de Service Canada et n'avez aucune preuve d'affichage de 4 semaines à fournir.",
    "The employer pays only the $230 CAD Employer Compliance Fee through the IRCC Employer Portal when submitting the Offer of Employment. As the candidate, I pay for my own work permit application fees, biometrics, and all personal documentation.":
      "L'employeur paie uniquement les <strong>frais de conformité employeur de 230 $ CA</strong> dans le Portail des employeurs d'IRCC lors de la soumission de l'offre. En tant que candidat, je règle moi-même mes frais de permis de travail, ma biométrie et toute ma documentation personnelle.",
    "Very little compared to traditional sponsorship. Once your company has an IRCC Employer Portal account, filling out the Offer of Employment form with code C16 and paying the $230 CAD fee is an online form that typically takes under an hour—and generates the 7-digit Offer Number immediately upon submission.":
      "Très peu comparativement au parrainage traditionnel. Une fois votre compte ouvert sur le Portail des employeurs d'IRCC, remplir le formulaire d'offre d'emploi avec le code <code>C16</code> et régler les 230 $ CA prend généralement moins d'une heure en ligne et génère instantanément le numéro d'offre à 7 chiffres.",
    "Yes. Francophone Mobility covers all TEER categories (0, 1, 2, 3, 4, and 5), excluding primary agriculture jobs in TEER 4 and 5. IT Help Desk, Service Desk, and IT Support Specialist roles (NOC 22221 — User Support Technicians, TEER 2) are fully eligible.":
      "<strong>Oui.</strong> Mobilité francophone couvre toutes les catégories FEER (0, 1, 2, 3, 4 et 5), à l'exception de l'agriculture primaire (FEER 4 et 5). Les postes de centre d'aide, centre de services et spécialiste du soutien TI (<strong>CNP 22221 — Techniciens aux utilisateurs, FEER 2</strong>) sont pleinement admissibles."
  };

  /* --------------------------------------------------------------------------
     3. FULL-PAGE PLAIN TEXT TRANSLATION MAP (ALL REMAINING COPY)
     -------------------------------------------------------------------------- */
  const FR_TEXT = {
    // Navigation & Mobile Drawer
    "Skip to main content": "Aller au contenu principal",
    "Francophone Mobility — Employer Guide (C16) →": "Mobilité francophone — Guide employeur (C16) →",
    "🔒 Edit Resume (Reign Only)": "🔒 Modifier le CV (Reign uniquement)",
    "About": "À propos",
    "Certifications": "Certifications",
    "Skills": "Compétences",
    "Projects": "Projets",
    "Experience": "Expérience",
    "Coursework": "Formations",
    "Practical Training": "Formation pratique",
    "CTFs & Labs": "CTF et labos",
    "Education & Languages": "Éducation et langues",
    "Contact": "Contact",
    "View / Download Resume": "Voir / Télécharger le CV",
    "Hire / Contact": "Embaucher / Contact",
    "4 (6 Badges)": "4 (6 badges)",

    // About & Ops Console
    "“I am an enthusiastic, determined, and passionate person with a deep interest in technology, helping others solve problems, and building a strong, lasting IT career.”":
      "« Je suis une personne enthousiaste, déterminée et passionnée, profondément intéressée par la technologie, l'entraide dans la résolution de problèmes et la construction d'une carrière TI solide et durable. »",
    "Beyond formal Google, Microsoft, and Fortinet credentials, I invest daily in hands-on labs—building Windows Server/AD environments, writing Bash and Python diagnostic tools, and studying enterprise networking across CCNA and Juniper JNCIA tracks.":
      "Au-delà des certifications officielles Google, Microsoft et Fortinet, j'investis chaque jour dans des laboratoires pratiques — création d'environnements Windows Server/AD, écriture d'outils de diagnostic Bash et Python, et étude des réseaux d'entreprise (CCNA et Juniper JNCIA).",
    "Structured Triage & RCA": "Triage structuré et analyse causale (RCA)",
    "Systematic isolation of hardware, OS, identity, and network layers with clean ticket documentation.":
      "Isolation systématique des couches matérielle, OS, identité et réseau avec documentation claire des billets.",
    "User-First Communication": "Communication centrée sur l'utilisateur",
    "Proven retail and school lab experience translating technical steps into clear, reassuring guidance in English and French.":
      "Expérience concrète en commerce et en laboratoire scolaire pour vulgariser chaque étape technique avec clarté en anglais et en français.",
    "Automation Mindset": "Esprit d'automatisation",
    "Proactive use of Bash, Python, and PowerShell to speed up diagnostics, health checks, and repeatable admin tasks.":
      "Utilisation proactive de Bash, Python et PowerShell pour accélérer les diagnostics, bilans système et tâches répétitives.",
    "Interactive CLI": "CLI interactif",

    // Certifications & Roadmap
    "Foundational and security-focused IT credentials covering enterprise troubleshooting, system administration, networking, and cyber defense.":
      "Certifications TI fondamentales et axées sur la sécurité couvrant le dépannage d'entreprise, l'administration système, le réseautage et la cyberdéfense.",
    "Google IT Support Professional Certificate": "Certificat professionnel Google en soutien informatique",
    "End-to-end IT support operations: troubleshooting, customer service, networking, OS administration (Windows & Linux), system administration, and IT security.":
      "Opérations complètes de soutien TI : dépannage, service à la clientèle, réseautage, administration OS (Windows et Linux), administration système et sécurité TI.",
    "Completed": "Terminé",
    "Verify on Coursera ↗": "Vérifier sur Coursera ↗",
    "Microsoft IT Support Specialist": "Spécialiste du soutien informatique Microsoft",
    "Enterprise Windows endpoint management, Microsoft 365 administration, identity access controls, cloud troubleshooting, and modern workplace support.":
      "Gestion des postes Windows d'entreprise, administration Microsoft 365, contrôle d'accès et identité, dépannage infonuagique et soutien au milieu de travail moderne.",
    "Google Cybersecurity Professional Certificate": "Certificat professionnel Google en cybersécurité",
    "Security frameworks, Linux & SQL fundamentals, network defense, incident response, vulnerability awareness, and Python security automation.":
      "Cadres de sécurité, fondamentaux Linux et SQL, défense réseau, réponse aux incidents, sensibilisation aux vulnérabilités et automatisation sécurité en Python.",
    "Fortinet Network Security Expert (NSE) 1–3": "Fortinet Network Security Expert (NSE) 1–3",
    "Threat landscape literacy, evolution of network security architecture, perimeter defense concepts, and enterprise security product awareness.":
      "Connaissance du paysage des menaces, évolution de l'architecture sécurité réseau, défense périmétrique et solutions de sécurité d'entreprise.",
    "Certified & Trained Across": "Certifié et formé sur",
    "Active Certification Roadmap (Study Track — Not Yet Earned)":
      "Feuille de route de certifications (en préparation — non encore obtenues)",
    "Continuing progression from foundational credentials toward proctored industry exams":
      "Progression continue des titres fondamentaux vers les examens professionnels surveillés",
    "In Progress": "En cours",
    "Completing Professor Messer training & TryHackMe blue-team labs":
      "Formation Professor Messer et laboratoires défensifs TryHackMe en cours",
    "Study Track": "En étude",
    "Endpoint hardware diagnostics, routing/switching & subnetting review":
      "Diagnostics matériels, routage/commutation et révision du sous-réseautage",
    "Planned": "Planifié",
    "Microsoft 365 & Azure identity/cloud administration foundations":
      "Fondamentaux d'administration identité et infonuagique Microsoft 365 et Azure",

    // Skills Section
    "Organized by operational domain for quick technical screening. Use the search box to check specific job-description keywords.":
      "Organisées par domaine opérationnel pour une évaluation technique rapide. Utilisez la barre de recherche pour vérifier les mots-clés d'une offre d'emploi.",
    "Filter technical skills": "Filtrer les compétences techniques",
    "IT Support & Service Desk": "Soutien TI et centre de services",
    "Incident Management": "Gestion des incidents",
    "Ticket Triage": "Triage des billets",
    "Hardware Troubleshooting": "Dépannage matériel",
    "Software Troubleshooting": "Dépannage logiciel",
    "Remote Support": "Soutien à distance",
    "Technical Documentation": "Documentation technique",
    "Root Cause Analysis": "Analyse de la cause racine",
    "Escalation Procedures": "Procédures d'escalade",
    "SLA Awareness": "Respect des SLA",
    "Ticketing Systems": "Systèmes de billetterie",
    "Identity & Access Management": "Gestion des identités et accès (IAM)",
    "User Provisioning": "Provisionnement d'utilisateurs",
    "Password Resets": "Réinitialisation de mots de passe",
    "Group Policy (GPO)": "Stratégies de groupe (GPO)",
    "Access Control (RBAC)": "Contrôle d'accès (RBAC)",
    "Operating Systems & Endpoints": "Systèmes d'exploitation et postes",
    "Workstation Diagnostics": "Diagnostic de postes de travail",
    "Software Deployment": "Déploiement logiciel",
    "Networking & Security": "Réseautage et sécurité",
    "Network Troubleshooting": "Dépannage réseau",
    "Networking Fundamentals": "Fondamentaux réseau",
    "CCNA Foundations": "Bases CCNA",
    "JNCIA-Junos Foundations": "Bases JNCIA-Junos",
    "Security+ Concepts": "Concepts Security+",
    "Cloud & Productivity Platforms": "Infonuagique et productivité",
    "M365 User Support": "Soutien utilisateurs M365",
    "Account Administration": "Administration de comptes",
    "License & Access Support": "Soutien licences et accès",
    "Scripting, Automation & CLI Tools": "Scripts, automatisation et outils CLI",
    "Linux CLI Utilities": "Utilitaires CLI Linux",
    "Socket API": "API Socket",

    // Projects Section
    "Expand ⤢": "Agrandir ⤢",
    "250+ Tickets": "250+ billets",
    "Service Desk · Incident Operations": "Centre de services · Gestion d'incidents",
    "IT Help Desk & Service Desk Operations": "Opérations Help Desk et centre de services TI",
    "Resolved 250+ simulated service desk tickets spanning Windows troubleshooting, Microsoft 365 support, Active Directory/LDAP, hardware diagnostics, software installation, and TCP/IP, DNS, and DHCP connectivity issues.":
      "Résolution de plus de 250 billets simulés couvrant Windows, Microsoft 365, Active Directory/LDAP, diagnostics matériels, installations logicielles et pannes réseau TCP/IP, DNS et DHCP.",
    "Applied structured ticket triage, escalation workflows, and SLA tracking":
      "Application d'un triage structuré des billets, de flux d'escalade et du suivi des SLA",
    "Authored clear incident documentation and root cause analysis notes":
      "Rédaction de documentation d'incidents claire et de notes d'analyse de cause racine",
    "Inspect Case Study": "Voir l'étude de cas",
    "View Runbook ↗": "Voir le guide (Runbook) ↗",
    "Enterprise IAM Lab": "Labo IAM d'entreprise",
    "Identity & Access Administration": "Administration identités et accès",
    "Active Directory & Microsoft 365 Administration Lab": "Laboratoire Active Directory et Microsoft 365",
    "Built and operated a home enterprise administration lab simulating end-user onboarding, access governance, security group structuring, and policy enforcement across Windows Server and Microsoft 365.":
      "Mise en place d'un laboratoire d'entreprise simulant l'intégration des utilisateurs, la gouvernance des accès, la structuration des groupes de sécurité et l'application de stratégies sous Windows Server et Microsoft 365.",
    "Managed user provisioning, password resets, and role-based access control":
      "Gestion du provisionnement utilisateurs, réinitialisations de mots de passe et contrôle RBAC",
    "Configured and tested Group Policy Objects (GPO) across domain units":
      "Configuration et validation de stratégies de groupe (GPO) sur les unités d'organisation",
    "PowerShell Script ↗": "Script PowerShell ↗",
    "Network Diagnostics · Automation": "Diagnostics réseau · Automatisation",
    "Python DNS Resolver": "Résolveur DNS en Python",
    "Implemented RFC-aware hostname validation and duplicate IPv4 filtering":
      "Validation stricte des noms d'hôtes (RFC) et filtrage des adresses IPv4 dupliquées",
    "Built resilient exception handling for NXDOMAIN and invalid queries":
      "Gestion robuste des exceptions NXDOMAIN et des requêtes invalides",
    "CLI Diagnostics": "Diagnostics CLI",
    "GitHub Repo ↗": "Dépôt GitHub ↗",
    "Bash Utility": "Utilitaire Bash",
    "Linux Administration · Telemetry": "Administration Linux · Télémétrie",
    "Linux System Health Monitoring Tool": "Outil Linux de surveillance de l'état système",
    "Automated resource threshold alerts and structured system health reports":
      "Alertes automatisées sur les seuils de ressources et rapports système structurés",
    "Excluded self-measurement process noise and validated CLI dependencies upfront":
      "Exclusion du bruit d'auto-mesure et validation préalable des dépendances CLI",

    // Experience Section
    "Combining hands-on school computer lab support, technical peer leadership, and multi-year front-line customer service.":
      "Alliance d'un soutien pratique en laboratoire informatique scolaire, de leadership technique et de plusieurs années en service à la clientèle.",
    "Mar 12, 2025 – Nov 16, 2025": "12 mars 2025 – 16 nov. 2025",
    "Direct IT Support": "Soutien TI direct",
    "School Assistant Computer Lab Technician": "Technicien adjoint de laboratoire informatique scolaire",
    "Assisted with daily computer lab maintenance, workstation readiness, hardware and software troubleshooting, and supporting students and teachers during live lab sessions.":
      "Maintenance quotidienne du laboratoire informatique, préparation des postes de travail, dépannage matériel/logiciel et assistance aux élèves et enseignants pendant les séances.",
    "Prepared lab workstations before classes, resolving OS boot issues, peripheral faults, and classroom application errors.":
      "Préparation des postes avant les cours, résolution des erreurs de démarrage OS, pannes de périphériques et blocages applicatifs.",
    "Guided students and faculty through step-by-step troubleshooting in clear, non-technical language.":
      "Accompagnement pas à pas des élèves et du personnel enseignant dans un langage clair et accessible.",
    "Logged recurring hardware and software issues to reduce repeat disruptions during lab periods.":
      "Journalisation des pannes matérielles et logicielles récurrentes pour réduire les interruptions en classe.",
    "Sep 2, 2024 – Dec 4, 2024": "2 sept. 2024 – 4 déc. 2024",
    "Technical Leadership": "Leadership technique",
    "School Programming Club Vice President": "Vice-président du club de programmation scolaire",
    "Co-led programming club initiatives, guided peers through foundational coding and technical troubleshooting exercises, and fostered collaborative problem-solving.":
      "Co-animation des activités du club de programmation, encadrement des pairs sur les bases du code et le débogage, et résolution collaborative de problèmes.",
    "Co-facilitated weekly technical workshops covering introductory programming logic and structured debugging.":
      "Co-animation d'ateliers techniques hebdomadaires sur la logique de programmation et le débogage structuré.",
    "Mentored peers through local development environment setup, syntax troubleshooting, and runtime error analysis.":
      "Mentorat des membres pour la configuration d'environnements locaux, la correction d'erreurs de syntaxe et l'analyse d'erreurs d'exécution.",
    "2023 – Present": "2023 – Présent",
    "Customer Support Transferable Skills": "Compétences transférables en service client",
    "Retail Sales Associate": "Associé aux ventes au détail",
    "Delivered attentive front-line customer service, practiced active listening, resolved inquiries calmly, and maintained organized daily operations—core interpersonal strengths directly transferable to IT Service Desk environments.":
      "Service à la clientèle attentif de première ligne, écoute active, résolution calme des demandes et gestion rigoureuse des opérations quotidiennes — des forces relationnelles directement transférables au centre de services TI.",
    "Handled daily front-line customer inquiries with patience, empathy, and calm de-escalation under busy retail hours.":
      "Traitement quotidien des demandes clients avec patience, empathie et désescalade calme lors des heures d'achalandage.",
    "Maintained accurate point-of-sale transactions, inventory organization, and reliable shift handoffs.":
      "Gestion précise des transactions caisse, organisation de l'inventaire et relais fiables entre quarts de travail.",

    // Coursework Section
    "Dedicated independent study across enterprise routing/switching, defensive security, Linux administration, and scripting.":
      "Apprentissage autonome approfondi en routage/commutation d'entreprise, sécurité défensive, administration Linux et automatisation par scripts.",
    "All (9)": "Tous (9)",
    "Networking (4)": "Réseautage (4)",
    "Security (2)": "Sécurité (2)",
    "Linux & Scripting (3)": "Linux et scripts (3)",
    "Networking": "Réseautage",
    "Junos OS fundamentals, routing & switching architecture, CLI administration, and operational monitoring.":
      "Fondamentaux Junos OS, architecture routage et commutation, administration CLI et surveillance opérationnelle.",
    "CCNA Complete Course": "Cours complet CCNA",
    "Deep-dive Cisco networking, subnetting, VLANs, routing protocols, ACLs, and Packet Tracer labs.":
      "Réseautage Cisco approfondi, sous-réseautage, VLAN, protocoles de routage, ACL et laboratoires Packet Tracer.",
    "Practical CCNA Course": "Cours pratique CCNA",
    "Hands-on enterprise switch/router configuration, troubleshooting labs, and real-world network diagnostics.":
      "Configuration pratique de commutateurs et routeurs d'entreprise, laboratoires de dépannage et diagnostics réseau réels.",
    "CCNA Networking Series": "Série réseau CCNA",
    "Applied TCP/IP fundamentals, DNS/DHCP workflows, subnetting intuition, and lab-driven networking practice.":
      "Fondamentaux TCP/IP appliqués, flux DNS/DHCP, maîtrise du sous-réseautage et pratique en laboratoire.",
    "Security & Blue Team": "Sécurité et Blue Team",
    "Python for the Blue Team": "Python pour la Blue Team",
    "Defensive security scripting, log inspection, alert triage automation, and incident analysis with Python.":
      "Scripts de sécurité défensive, inspection des journaux, automatisation du triage d'alertes et analyse d'incidents en Python.",
    "Security": "Sécurité",
    "CompTIA Security+ Training Course": "Formation CompTIA Security+",
    "Identity and access management, threat mitigation, endpoint hardening, security operations, and compliance basics.":
      "Gestion des identités et accès, atténuation des menaces, durcissement des postes, opérations de sécurité et bases de conformité.",
    "Linux & Scripting": "Linux et scripts",
    "Linux command-line fluency, file permissions, process control, networking utilities, and system administration.":
      "Maîtrise de la ligne de commande Linux, permissions de fichiers, contrôle des processus, outils réseau et administration système.",
    "Bash Scripting": "Scripts Bash",
    "Shell automation, variables, conditionals, loops, system health monitoring scripts, and CLI pipeline design.":
      "Automatisation shell, variables, conditions, boucles, scripts de surveillance système et pipelines CLI.",
    "Python for Beginners": "Python pour débutants",
    "Core Python programming, control flow, functions, error handling, and practical IT automation scripting.":
      "Bases de la programmation Python, structures de contrôle, fonctions, gestion d'erreurs et scripts pratiques d'automatisation TI.",

    // Practical Training & CTFs
    "Interactive, lab-verified system administration and shell scripting modules completed inside live Hack The Box environments.":
      "Modules interactifs d'administration système et de scripts shell validés en laboratoire dans des environnements Hack The Box réels.",
    "Hands-On Lab": "Labo pratique",
    "Linux Fundamentals": "Fondamentaux Linux",
    "Practical command-line administration inside live Linux targets covering filesystem hierarchy, user and permission management, package control, services, and process diagnostics.":
      "Administration pratique en ligne de commande sur cibles Linux : arborescence des fichiers, utilisateurs et permissions, paquets, services et diagnostic de processus.",
    "Permissions": "Permissions",
    "Process Control": "Gestion des processus",
    "File Systems": "Systèmes de fichiers",
    "Windows Fundamentals": "Fondamentaux Windows",
    "Applied Windows operating system administration including NTFS permissions, Windows services, Registry structure, Task Manager/CLI diagnostics, and PowerShell administration basics.":
      "Administration appliquée du système Windows : permissions NTFS, services Windows, Registre, diagnostics Gestionnaire des tâches/CLI et bases d'administration PowerShell.",
    "Windows OS": "Système Windows",
    "Services": "Services",
    "Introduction to Bash Scripting": "Introduction aux scripts Bash",
    "Hands-on shell automation covering script structure, variables, arguments, conditional logic, loops, text processing, and repeatable Linux diagnostic utilities.":
      "Automatisation shell pratique : structure de scripts, variables, arguments, logique conditionnelle, boucles, traitement de texte et utilitaires de diagnostic Linux.",
    "Automation": "Automatisation",
    "CLI Pipelines": "Pipelines CLI",
    "Diagnostics": "Diagnostics",
    "Real-world troubleshooting challenges spanning enterprise ITSM ticketing, seasonal cybersecurity CTFs, and structured network fault-isolation labs.":
      "Défis de dépannage réalistes couvrant la billetterie ITSM d'entreprise, les CTF de cybersécurité et les laboratoires structurés d'isolation de pannes réseau.",
    "ITSM Simulation": "Simulation ITSM",
    "Simulated IT Help Desk Labs": "Laboratoires simulés de centre d'aide TI",
    "Hands-on service desk workflow simulations inside ServiceNow covering incident intake, ticket categorization, priority/SLA management, escalation routing, and clear resolution documentation.":
      "Simulations pratiques de flux centre de services dans ServiceNow : prise en charge des incidents, catégorisation, gestion priorités/SLA, routage d'escalade et documentation de résolution.",
    "Incident Triage": "Triage d'incidents",
    "SLA Tracking": "Suivi des SLA",
    "ITSM Workflows": "Flux ITSM",
    "CTF Challenge": "Défi CTF",
    "Practical multi-day cybersecurity CTF challenge series practicing defensive investigation, log analysis, endpoint forensics, networking fundamentals, and rapid troubleshooting under scenario constraints.":
      "Série de défis CTF de cybersécurité sur plusieurs jours axée sur l'enquête défensive, l'analyse de journaux, l'investigation de postes, les bases réseau et le dépannage rapide.",
    "Log Analysis": "Analyse de journaux",
    "Security Ops": "Opérations sécurité",
    "Troubleshooting": "Dépannage",
    "Network Lab": "Labo réseau",
    "Network Troubleshooting Labs": "Laboratoires de dépannage réseau",
    "Structured network fault-isolation exercises diagnosing real connectivity failures across IP addressing, DNS resolution, DHCP leases, routing paths, and end-to-end packet flow.":
      "Exercices structurés d'isolation de pannes réseau diagnostiquant des coupures réelles : adressage IP, résolution DNS, baux DHCP, routage et flux de paquets.",
    "Fault Isolation": "Isolation de pannes",
    "Connectivity": "Connectivité",

    // Education, Languages & Work Auth
    "Education": "Éducation",
    "Secondary Education": "Études secondaires",
    "Languages (Verified)": "Langues (vérifiées)",
    "English": "Anglais",
    "C1 Advanced (CEFR)": "C1 Avancé (CECR)",
    "Score: 65 / 100": "Score : 65 / 100",
    "French": "Français",
    "B1 Intermediate (CEFR)": "B1 Intermédiaire (CECR)",
    "NCLC 5 Speaking & Listening": "NCLC 5 Expression et compréhension orales",
    "Canadian Immigration Pathway": "Voie d'immigration canadienne",
    "Francophone Mobility Program": "Programme Mobilité francophone",
    "Read Employer Hiring Guide (C16) →": "Lire le guide d'embauche employeur (C16) →",

    // Contact & Modals
    "Looking for an eager, certified, bilingual IT Support Specialist who takes ownership of every ticket? Reach out directly or send a quick message below.":
      "Vous recherchez un spécialiste du soutien TI motivé, certifié et bilingue qui prend chaque billet en charge jusqu'à sa résolution ? Contactez-moi directement ou envoyez un message ci-dessous.",
    "Email": "Courriel",
    "Copy": "Copier",
    "Phone Number": "Téléphone",
    "Target Location": "Lieu ciblé",
    "Toronto, Ontario (Open across Canada outside Quebec)": "Toronto, Ontario (Ouvert partout au Canada hors Québec)",
    "Personal Profiles & Resume": "Profils professionnels et CV",
    "Verified professional profiles, open-source repositories, and instant PDF / .DOCX resume downloads.":
      "Profils professionnels vérifiés, dépôts open-source et téléchargement instantané du CV en PDF / .DOCX.",
    "View / Download Current Resume": "Voir / Télécharger le CV actuel",
    "Read on site or download (PDF / .DOCX)": "Lire sur le site ou télécharger (PDF / .DOCX)",
    "IT Support Specialist Opportunity": "Opportunité — Spécialiste du soutien TI",
    "IT Help Desk / Service Desk Interview": "Entrevue — Help Desk / Centre de services",
    "Francophone Mobility Inquiry": "Question — Programme Mobilité francophone",
    "General Networking / Collaboration": "Réseautage général / Collaboration",
    "Open in Gmail Web ↗": "Ouvrir dans Gmail Web ↗",
    "Open Default Mail App": "Ouvrir l'application courriel",
    "Copy Formatted Message": "Copier le message formaté",
    "Project Category": "Catégorie du projet",
    "Project Title": "Titre du projet",
    "Overview & Objective": "Aperçu et objectif",
    "Key Technical Deliverables": "Livrables techniques clés",
    "Sample Workflow / Diagnostic Output": "Exemple de flux / Sortie diagnostique",
    "Technologies Used": "Technologies utilisées",
    "Open GitHub Repository ↗": "Ouvrir le dépôt GitHub ↗",
    "Close Preview": "Fermer l'aperçu",
    "Project Preview": "Aperçu du projet",
    "Asiimwe Jordan Reign — Resume": "Asiimwe Jordan Reign — CV",
    "View Full-Page on Website ⤢": "Afficher en pleine page ⤢",
    "Compact Preview View ⤡": "Vue aperçu compacte ⤡",
    "Read directly below, or download a clean PDF / .DOCX copy":
      "Consultez ci-dessous ou téléchargez une copie propre en PDF / .DOCX",
    "Download .DOCX": "Télécharger .DOCX",
    "Download PDF": "Télécharger PDF",
    "Last updated: —": "Dernière mise à jour : —",
    "Download Word (.DOCX)": "Télécharger Word (.DOCX)",
    "Download / Save PDF": "Télécharger / Enregistrer PDF",

    // Francophone Mobility Page Plain Copy
    "← Back to Portfolio & Resume": "← Retour au portfolio et CV",
    "Why Francophone Mobility": "Pourquoi Mobilité francophone",
    "My Pre-Verified Readiness": "Ma préparation vérifiée",
    "5 Employer Steps": "5 étapes employeur",
    "Compliance & Official Links": "Conformité et liens officiels",
    "Employer FAQ": "FAQ employeur",
    "A Humble Note of Gratitude": "Un mot sincère de gratitude",
    "Print Guide": "Imprimer le guide",
    "Connect With Me": "Me contacter",
    "Watch a quick overview of how Canada's LMIA-exempt Francophone Mobility Program works directly from this page (full playback, captions & fullscreen controls enabled).":
      "Regardez un bref aperçu du fonctionnement du programme canadien Mobilité francophone dispensé d'EIMT directement depuis cette page (lecture complète, sous-titres et plein écran activés).",
    "Traditional Foreign Hiring": "Embauche internationale classique",
    "Standard LMIA Process": "Processus EIMT standard",
    "Streamlined Pathway · Code C16": "Voie simplifiée · Code C16",
    "French Is Not Required on the Job": "Le français n'est pas requis au travail",
    "Your IT Help Desk or Service Desk can operate 100% in English. Eligibility is based on the candidate's verified French speaking and listening ability—not the day-to-day language of your workplace.":
      "Votre centre d'aide ou centre de services TI peut fonctionner à 100 % en anglais. L'admissibilité repose sur la maîtrise orale vérifiée du français du candidat, et non sur la langue quotidienne du milieu de travail.",
    "IT Support Roles Fully Qualify": "Les postes de soutien TI sont pleinement admissibles",
    "Valid Across Canada Outside Quebec": "Valable partout au Canada hors Québec",
    "I have already completed the language testing, certifications, and technical preparation on my end—so your team faces zero guesswork.":
      "J'ai déjà complété les tests de langue, les certifications et la préparation technique de mon côté — votre équipe n'a aucune incertitude à gérer.",
    "French Proficiency (NCLC 5+)": "Maîtrise du français (NCLC 5+)",
    "TCF Canada · NCLC 5 Speaking & Listening (B1 CEFR)": "TCF Canada · NCLC 5 Expression et compréhension orales (B1 CECR)",
    "Strong English Workplace Fluency": "Excellente maîtrise de l'anglais professionnel",
    "C1 Advanced (CEFR) · EF SET 65/100": "C1 Avancé (CECR) · EF SET 65/100",
    "Ready to communicate clearly with end users, write crisp ticket documentation, and collaborate seamlessly with English-speaking teams—while offering bilingual French support as an added bonus.":
      "Prêt à communiquer clairement avec les utilisateurs, rédiger une documentation de billets précise et collaborer aisément avec des équipes anglophones — avec le soutien bilingue en français en prime.",
    "Certified IT Support Foundation": "Base certifiée en soutien informatique",
    "NOC 22221 · User Support Technicians (TEER 2)": "CNP 22221 · Techniciens aux utilisateurs (FEER 2)",
    "Equipped with 4 industry certifications (Google IT Support, Microsoft IT Support Specialist, Google Cybersecurity, Fortinet NSE 1–3) and 250+ simulated service desk tickets across Windows, Linux, M365, and Active Directory.":
      "Titulaire de 4 certifications reconnues (Google IT Support, Microsoft IT Support Specialist, Google Cybersecurity, Fortinet NSE 1–3) et fort de 250+ billets simulés sous Windows, Linux, M365 et Active Directory.",
    "Your team only handles the online Offer of Employment submission—typically completed in under an hour. Once you share the generated 7-digit Offer Number, I take care of the entire work permit application myself.":
      "Votre équipe s'occupe uniquement de soumettre l'offre d'emploi en ligne — généralement en moins d'une heure. Dès que vous me partagez le numéro d'offre à 7 chiffres, je gère moi-même l'intégralité de ma demande de permis de travail.",
    "Interactive Walkthrough": "Parcours interactif",
    "0 of 5 steps reviewed": "0 sur 5 étapes consultées",
    "Reviewed": "Consulté",
    "Employer Action": "Action employeur",
    "Standard Hiring Flow": "Processus d'embauche standard",
    "Extend a Qualifying Job Offer Outside Quebec": "Présenter une offre d'emploi admissible hors Québec",
    "IRCC Online Portal": "Portail en ligne IRCC",
    "~10 Minutes Setup": "Configuration ~10 min",
    "Sign In or Register on the IRCC Employer Portal": "Se connecter ou s'inscrire au Portail des employeurs d'IRCC",
    "Key Portal Selection": "Sélection clé du portail",
    "Use Exemption Code C16": "Utiliser le code de dispense C16",
    "Quick Reference Codes:": "Codes de référence rapide :",
    "Copy Exemption Code: C16": "Copier le code de dispense : C16",
    "Copy IT Support NOC: 22221": "Copier le code CNP TI : 22221",
    "IRCC Portal Fee": "Frais du portail IRCC",
    "$230 CAD One-Time": "230 $ CA (paiement unique)",
    "Pay the $230 CAD Employer Compliance Fee": "Payer les frais de conformité employeur de 230 $ CA",
    "Handoff to Candidate": "Transmission au candidat",
    "Instant Generation": "Génération instantanée",
    "Under Canada's International Mobility Program, employers uphold standard, straightforward Canadian workplace commitments—the same good practices reputable employers already follow every day.":
      "Dans le cadre du Programme de mobilité internationale, les employeurs respectent des engagements canadiens simples et standards — les mêmes bonnes pratiques déjà appliquées chaque jour par tout employeur sérieux.",
    "Standard Employer Commitments": "Engagements standards de l'employeur",
    "Verify Directly on Canada.ca": "Vérifier directement sur Canada.ca",
    "For full legal accuracy and the latest Government of Canada instructions, you can review IRCC's official Francophone Mobility employer pages directly:":
      "Pour une exactitude juridique complète et les directives les plus récentes du gouvernement du Canada, consultez directement les pages officielles d'IRCC :",
    "IRCC: Hire a Worker Through Francophone Mobility ↗": "IRCC : Embaucher un travailleur via Mobilité francophone ↗",
    "Official eligibility, Code C16 rules, and employer instructions on Canada.ca":
      "Admissibilité officielle, règles du code C16 et instructions aux employeurs sur Canada.ca",
    "IRCC Employer Portal Login & Enrollment Guide ↗": "Portail des employeurs d'IRCC : Connexion et inscription ↗",
    "Official Government of Canada portal to submit offers and pay the $230 fee":
      "Portail officiel du gouvernement du Canada pour soumettre une offre et payer les 230 $",
    "Does our IT Support role need to be conducted in French?":
      "Notre poste de soutien TI doit-il être exercé en français ?",
    "Do we have to advertise the role or apply for an LMIA first?":
      "Devons-nous publier une annonce ou demander une EIMT au préalable ?",
    "What is the total government fee for the employer?":
      "Quel est le coût gouvernemental total pour l'employeur ?",
    "How much administrative effort does this take for our HR team?":
      "Quelle charge administrative cela représente-t-il pour notre équipe RH ?",
    "Can I hire someone in an entry-level IT Support / Help Desk role under this program?":
      "Puis-je embaucher pour un poste de soutien TI / centre d'aide débutant via ce programme ?",
    "Thank You for Taking the Time to Read This": "Merci d'avoir pris le temps de lire ce guide",
    "Dear Hiring Manager or Employer,": "Madame, Monsieur le gestionnaire d'embauche ou employeur,",
    "I truly understand that hiring through an immigration pathway—even a streamlined, LMIA-exempt one like Francophone Mobility—takes an extra step of openness, trust, and willingness to look beyond the standard process. I do not take that lightly for a single moment.":
      "Je comprends pleinement qu'embaucher par une voie d'immigration — même simplifiée et dispensée d'EIMT comme Mobilité francophone — demande une ouverture d'esprit, une confiance et une volonté d'aller au-delà du processus habituel. Je ne prends jamais cela à la légère.",
    "If you have an opening on your IT Support, Help Desk, or Service Desk team and are willing to consider helping me through the Francophone Mobility Program, I humbly ask for the opportunity to interview and prove what I can contribute to your organization.":
      "Si vous avez un poste ouvert au sein de votre équipe de soutien informatique, Help Desk ou centre de services et que vous envisagez le programme Mobilité francophone, je vous demande humblement la chance d'une entrevue pour vous démontrer ce que je peux apporter à votre organisation.",
    "Should you choose to open this door and support my Offer of Employment through the Employer Portal, I would be deeply and genuinely grateful. I promise to honor your trust every single day—by showing up prepared, treating every user with patience and respect, learning your systems quickly, documenting every ticket thoroughly, and working with full dedication to make you proud that you gave me a chance.":
      "Si vous choisissez de m'ouvrir cette porte et d'appuyer mon offre d'emploi sur le Portail des employeurs, je vous en serais profondément et sincèrement reconnaissant. Je m'engage à honorer votre confiance chaque jour : en arrivant préparé, en traitant chaque utilisateur avec patience et respect, en assimilant rapidement vos systèmes, en documentant rigoureusement chaque billet et en travaillant avec un dévouement total.",
    "Thank you sincerely for your time, your kindness, and your consideration.":
      "Merci sincèrement pour votre temps, votre bienveillance et votre considération.",
    "With sincere gratitude,": "Avec ma sincère gratitude,",
    "IT Support Specialist Candidate · Toronto, Ontario · Bilingual (EN/FR)":
      "Candidat spécialiste du soutien TI · Toronto, Ontario · Bilingue (EN/FR)",
    "Reach Out by Email": "Me contacter par courriel",
    "Copy Email Address": "Copier l'adresse courriel",
    "← Back to Full Portfolio": "← Retour au portfolio complet",

    // Claire AI Widget Chrome
    "AI Hiring Assistant · Portfolio & C16 Guide": "Assistante IA de recrutement · Portfolio & Guide C16",
    "Certs": "Certifs",
    "AI-assisted chat — please avoid pasting confidential company data.":
      "Clavardage assisté par IA — veuillez éviter de coller des données confidentielles d'entreprise.",
    "Check job fit": "Vérifier l'adéquation",
    "Hire without LMIA": "Embaucher sans EIMT",
    "Explain any term": "Expliquer un terme",
    "Verify credentials": "Vérifier les diplômes",
    "English IT roles?": "Postes TI en anglais ?",
    "5 Employer steps": "5 étapes employeur",
    "Define LMIA & NCLC 5": "Définir EIMT & NCLC 5"
  };

  const FR_PLACEHOLDERS = {
    "Search skills (e.g. Active Directory, DNS, Bash)...":
      "Rechercher une compétence (ex. Active Directory, DNS, Bash)...",
    "Share role details, interview availability, or questions...":
      "Partagez les détails du poste, vos disponibilités d'entrevue ou vos questions...",
    "Ask Claire about Jordan, C16, or IT skills...":
      "Posez une question à Claire sur Jordan, le code C16 ou les compétences TI..."
  };

  /* --------------------------------------------------------------------------
     4. LOSSLESS DOM TRANSLATION ENGINE
     -------------------------------------------------------------------------- */
  const originalDomCache = new WeakMap();
  const originalPhCache = new WeakMap();

  function normText(s) {
    return String(s || "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function sanitize(html) {
    return window.HtmlSanitizer ? window.HtmlSanitizer.sanitizeHtml(html) : html;
  }

  function getSavedLang() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === "fr" || saved === "en") return saved;
    } catch {
      // Ignore storage errors
    }
    return "en";
  }

  function saveLang(lang) {
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Ignore
    }
  }

  function isSkippedNode(el) {
    if (!el || el.nodeType !== 1) return true;
    if (el.closest("script, style, pre, code, .terminal-output, .modal-code, .resume-dl-paper, .lang-toggle, #reign-mfa-modal")) {
      return true;
    }
    if (el.getAttribute("aria-hidden") === "true") return true;
    return false;
  }

  function hasInteractiveOrBlockChildren(el) {
    return Boolean(
      el.querySelector("div, section, article, ul, ol, p, h1, h2, h3, h4, form, details, input, button, select, textarea, [data-i18n], [data-i18n-html]")
    );
  }

  function getVisibleTextWithoutMedia(el) {
    const clone = el.cloneNode(true);
    clone.querySelectorAll("svg, img").forEach((n) => n.remove());
    return normText(clone.textContent);
  }

  function translateElement(el, lang) {
    if (isSkippedNode(el)) return;

    // 1. Explicit data-i18n / data-i18n-html
    if (el.hasAttribute("data-i18n")) {
      const key = el.getAttribute("data-i18n");
      if (!originalDomCache.has(el)) originalDomCache.set(el, { mode: "text", val: el.textContent });
      const orig = originalDomCache.get(el);
      if (lang === "fr" && Object.prototype.hasOwnProperty.call(FR_KEYS, key)) {
        el.textContent = FR_KEYS[key];
      } else {
        el.textContent = orig.val;
      }
      return;
    }

    if (el.hasAttribute("data-i18n-html")) {
      const key = el.getAttribute("data-i18n-html");
      if (!originalDomCache.has(el)) originalDomCache.set(el, { mode: "html", val: el.innerHTML });
      const orig = originalDomCache.get(el);
      if (lang === "fr" && Object.prototype.hasOwnProperty.call(FR_KEYS, key)) {
        el.innerHTML = sanitize(FR_KEYS[key]);
      } else {
        el.innerHTML = sanitize(orig.val);
      }
      return;
    }

    // 2. Auto-matched elements via FR_RICH / FR_TEXT
    if (hasInteractiveOrBlockChildren(el)) return;

    if (!originalDomCache.has(el)) {
      const key = getVisibleTextWithoutMedia(el);
      if (!key) return;
      const hasRich = Object.prototype.hasOwnProperty.call(FR_RICH, key);
      const hasPlain = Object.prototype.hasOwnProperty.call(FR_TEXT, key);
      if (!hasRich && !hasPlain) return;

      const hasMedia = Boolean(el.querySelector("svg, img"));
      if (hasRich && !hasMedia) {
        originalDomCache.set(el, { mode: "rich", key, val: el.innerHTML });
      } else if (hasPlain) {
        // Capture child text nodes cleanly when an SVG/IMG icon sits alongside text
        const textNodes = [];
        el.childNodes.forEach((n, idx) => {
          if (n.nodeType === 3 && normText(n.nodeValue)) {
            textNodes.push({ idx, val: n.nodeValue });
          }
        });
        originalDomCache.set(el, { mode: hasMedia && textNodes.length ? "textnode" : "text", key, val: el.textContent, textNodes });
      }
    }

    const cached = originalDomCache.get(el);
    if (!cached) return;

    if (cached.mode === "rich") {
      el.innerHTML = sanitize(lang === "fr" ? FR_RICH[cached.key] : cached.val);
    } else if (cached.mode === "textnode") {
      if (lang === "fr") {
        const first = cached.textNodes[0];
        if (el.childNodes[first.idx]) el.childNodes[first.idx].nodeValue = ` ${FR_TEXT[cached.key]} `;
        for (let i = 1; i < cached.textNodes.length; i += 1) {
          const tn = cached.textNodes[i];
          if (el.childNodes[tn.idx]) el.childNodes[tn.idx].nodeValue = "";
        }
      } else {
        cached.textNodes.forEach((tn) => {
          if (el.childNodes[tn.idx]) el.childNodes[tn.idx].nodeValue = tn.val;
        });
      }
    } else {
      el.textContent = lang === "fr" ? FR_TEXT[cached.key] : cached.val;
    }
  }

  function translatePlaceholders(root, lang) {
    root.querySelectorAll("input[placeholder], textarea[placeholder]").forEach((el) => {
      if (!originalPhCache.has(el)) {
        originalPhCache.set(el, el.getAttribute("placeholder") || "");
      }
      const orig = originalPhCache.get(el);
      const explicitKey = el.getAttribute("data-i18n-placeholder");
      if (lang === "fr") {
        if (explicitKey && Object.prototype.hasOwnProperty.call(FR_KEYS, explicitKey)) {
          el.setAttribute("placeholder", FR_KEYS[explicitKey]);
        } else if (Object.prototype.hasOwnProperty.call(FR_PLACEHOLDERS, orig)) {
          el.setAttribute("placeholder", FR_PLACEHOLDERS[orig]);
        }
      } else {
        el.setAttribute("placeholder", orig);
      }
    });
  }

  function translateDom(root = document, lang = getCurrentLanguage()) {
    if (!root || !root.querySelectorAll) return;
    const selector =
      "[data-i18n], [data-i18n-html], h1, h2, h3, h4, p, li, a, button, label, option, summary, blockquote, span, strong, small";
    root.querySelectorAll(selector).forEach((el) => translateElement(el, lang));
    translatePlaceholders(root, lang);
  }

  function getCurrentLanguage() {
    return document.documentElement.lang === "fr" ? "fr" : "en";
  }

  function t(enText) {
    if (getCurrentLanguage() !== "fr") return enText;
    const key = normText(enText);
    return FR_TEXT[key] || FR_KEYS[key] || enText;
  }

  function applyLanguage(lang, announce = false) {
    const normalized = lang === "fr" ? "fr" : "en";
    document.documentElement.lang = normalized;

    const isFm = document.body && document.body.classList.contains("page-fm");
    const titleSet = isFm ? TITLES.fm : TITLES.main;
    document.title = titleSet[normalized];

    translateDom(document, normalized);

    document.querySelectorAll("[data-i18n-aria]").forEach((el) => {
      const key = el.getAttribute("data-i18n-aria");
      if (el.dataset.i18nAriaEn === undefined) {
        el.dataset.i18nAriaEn = el.getAttribute("aria-label") || "";
      }
      if (normalized === "fr" && Object.prototype.hasOwnProperty.call(FR_KEYS, key)) {
        el.setAttribute("aria-label", FR_KEYS[key]);
      } else {
        el.setAttribute("aria-label", el.dataset.i18nAriaEn);
      }
    });

    document.querySelectorAll("[data-lang-toggle]").forEach((btn) => {
      btn.setAttribute("data-active-lang", normalized);
      btn.setAttribute(
        "aria-label",
        normalized === "fr" ? "Passer en anglais (English)" : "Switch to French (Français)"
      );
      const enSpan = btn.querySelector("[data-lang-opt='en']");
      const frSpan = btn.querySelector("[data-lang-opt='fr']");
      if (enSpan) enSpan.classList.toggle("is-active", normalized === "en");
      if (frSpan) frSpan.classList.toggle("is-active", normalized === "fr");
    });

    saveLang(normalized);
    window.dispatchEvent(new CustomEvent("ajr:langchange", { detail: { lang: normalized } }));

    if (announce) {
      const toast = document.getElementById("toast");
      if (toast) {
        toast.textContent =
          normalized === "fr" ? "Langue : Français (Canada)" : "Language: English (Canada)";
        toast.hidden = false;
        clearTimeout(window.__i18nToastTimer);
        window.__i18nToastTimer = setTimeout(() => {
          toast.hidden = true;
        }, 2600);
      }
    }
  }

  function initI18n() {
    document.querySelectorAll("[data-lang-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = getCurrentLanguage() === "fr" ? "en" : "fr";
        applyLanguage(next, true);
      });
    });

    const initial = getSavedLang();
    applyLanguage(initial, false);
  }

  window.PortfolioI18n = {
    getLanguage: getCurrentLanguage,
    setLanguage: (lang) => applyLanguage(lang, true),
    translateDom,
    t,
    dictionary: FR_KEYS,
    richDictionary: FR_RICH,
    textDictionary: FR_TEXT,
    placeholderDictionary: FR_PLACEHOLDERS
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initI18n);
  } else {
    initI18n();
  }
})();
