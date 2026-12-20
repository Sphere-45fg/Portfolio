/**
 * Claire AI — Centralized Configuration & Single-Source Profile Resolver
 * Reads candidate facts, certification links (including Fortinet NSE 1-3),
 * and repository URLs directly from window.PROFILE_DATA + window.PORTFOLIO_CONFIG.
 */

export function getClaireConfig() {
  const profile = (typeof window !== "undefined" && window.PROFILE_DATA) || {};
  const cfg = (typeof window !== "undefined" && window.PORTFOLIO_CONFIG) || {};
  const contactCfg = { ...(profile.contact || {}), ...(cfg.contact || {}) };
  const certCfg = cfg.certifications || {};
  const projCfg = cfg.projects || {};
  const aiCfg = cfg.ai || {};

  const certsList = Array.isArray(profile.certifications) ? profile.certifications : [];
  const findCert = (id) => certsList.find((c) => c.id === id) || {};

  const fortinetLinks =
    (certCfg["fortinet-nse"] && Array.isArray(certCfg["fortinet-nse"].verifyLinks)
      ? certCfg["fortinet-nse"].verifyLinks
      : findCert("fortinet-nse").verifyLinks) || [];

  const certLinks = {
    googleIT:
      (certCfg["google-it-support"] && certCfg["google-it-support"].verifyUrl) ||
      findCert("google-it-support").verifyUrl ||
      "https://coursera.org/share/f25d35bcea8f936ec98b258425bd80bb",
    msIT:
      (certCfg["microsoft-it-support"] && certCfg["microsoft-it-support"].verifyUrl) ||
      findCert("microsoft-it-support").verifyUrl ||
      "https://coursera.org/share/95599fffd0abaa532d6e044167909d0e",
    googleCyber:
      (certCfg["google-cybersecurity"] && certCfg["google-cybersecurity"].verifyUrl) ||
      findCert("google-cybersecurity").verifyUrl ||
      "https://coursera.org/share/1a7b0825fc43df4d9415c6b5477ecb54",
    nse1: (fortinetLinks[0] && fortinetLinks[0].url) || "https://www.credly.com/badges/3aec5c78-f469-4318-949f-42d2711700fb",
    nse2: (fortinetLinks[1] && fortinetLinks[1].url) || "https://www.credly.com/badges/947548be-b24b-4539-9973-95902b9828bf",
    nse3: (fortinetLinks[2] && fortinetLinks[2].url) || "https://www.credly.com/badges/79cde6c1-cc06-49ae-85c3-d946911eb7d3",
    fortinetLinks
  };

  const projectsList = Array.isArray(profile.projects) ? profile.projects : [];
  const findProj = (id) => projectsList.find((p) => p.id === id) || {};

  const repoLinks = {
    dnsResolver:
      (projCfg["python-dns-resolver"] && projCfg["python-dns-resolver"].repoUrl) ||
      findProj("python-dns-resolver").repoUrl ||
      "https://github.com/Sphere-45fg/DNS-Resolver",
    linuxHealth:
      (projCfg["linux-health-monitor"] && projCfg["linux-health-monitor"].repoUrl) ||
      findProj("linux-health-monitor").repoUrl ||
      "https://github.com/Sphere-45fg/System-Health-Checker"
  };

  const officialLinks = {
    fmGuide:
      "https://www.canada.ca/en/immigration-refugees-citizenship/services/work-canada/hire-temporary-foreign/francophone-mobility.html",
    employerPortal:
      "https://www.canada.ca/en/immigration-refugees-citizenship/corporate/partners-service-providers/employer-portal.html",
    fmVideo: "https://youtu.be/X-hKnYKsqbY?si=Ovz5yQcakQczssXL",
    noc22221: "https://noc.esdc.gc.ca/Structure/NocProfile?code=22221&version=2021.0",
    efset: "https://www.efset.org/",
    tcfCanada: "https://www.france-education-international.fr/en/test/tcf-canada",
    servicenow: "https://www.servicenow.com/",
    htb: "https://academy.hackthebox.com/",
    tryhackme: "https://tryhackme.com/",
    msAD: "https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/get-started/virtual-dc/active-directory-domain-services-overview",
    msGPO: "https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-policy/group-policy-overview",
    ms365: "https://www.microsoft.com/en-us/microsoft-365",
    fortinetNSE: "https://www.fortinet.com/training-certification",
    ciscoCCNA: "https://www.cisco.com/site/us/en/learn/training-certifications/certifications/enterprise/ccna/index.html",
    juniperJNCIA: "https://www.juniper.net/us/en/training/certification/tracks/junos/jncia-junos.html",
    comptiaSec: "https://www.comptia.org/certifications/security",
    ...(profile.officialLinks || {})
  };

  const isFmPage =
    typeof document !== "undefined" &&
    (document.body.classList.contains("page-fm") ||
      window.location.pathname.toLowerCase().includes("francophone-mobility"));

  return {
    assistantName: "Claire",
    assistantFull: "Claire Bennett",
    assistantRole: "Hiring Assistant",
    email: contactCfg.email || "kimsoft132@gmail.com",
    phone: String(contactCfg.phone || "").trim(),
    linkedin: contactCfg.linkedin || "https://www.linkedin.com/in/asiimwe-jordan-080859365",
    github: contactCfg.github || "https://github.com/sphere-45fg",
    portfolioUrl: contactCfg.portfolioUrl || "https://sphere-45fg.github.io/Portfolio/",
    certLinks,
    repoLinks,
    officialLinks,
    aiCfg,
    isFmPage,
    pageContext: isFmPage ? "francophone-mobility" : "portfolio",
    storageKey: "ajr-claire-chat-v5"
  };
}
