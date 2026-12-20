/**
 * Claire AI — Typo Normalizer, Intent Classifier, Glossary & Grounded Local Engine
 */

import { escapeHtml, formatInlineMarkdown, sanitizeUrl } from "./markdown.js";

const CLIENT_STOPWORDS = new Set([
  "a", "an", "the", "is", "are", "was", "were", "be", "been", "being", "to", "of",
  "in", "on", "at", "for", "with", "by", "from", "as", "into", "about", "what",
  "which", "who", "whom", "where", "when", "why", "how", "does", "do", "did",
  "can", "could", "should", "would", "will", "it", "its", "this", "that", "these",
  "those", "and", "or", "but", "not", "my", "your", "me", "you", "please", "tell",
  "explain", "define", "search", "online", "web", "find", "info", "information"
]);

export function normalizeTypos(text) {
  return String(text || "")
    .replace(/\b(whta|waht|wat|wht)\b/gi, "what")
    .replace(/\b(si|iz)\b/gi, "is")
    .replace(/\b(teh|hte)\b/gi, "the")
    .replace(/\b(whos|who's)\b/gi, "who is")
    .replace(/\b(whats|what's)\b/gi, "what is")
    .replace(/\b(abouth|abotu|abut)\b/gi, "about")
    .replace(/\b(explian|explan)\b/gi, "explain")
    .replace(/\b(defien|dfine)\b/gi, "define")
    .replace(/\b(serach|saerch)\b/gi, "search")
    .replace(/\b(frendly|freindly)\b/gi, "friendly")
    .replace(/\b(jordan'?s?)\b/gi, "Jordan")
    .replace(/\s+/g, " ")
    .trim();
}

export function tokenizeClientQuery(text) {
  const words = String(text || "").toLowerCase().match(/[a-z0-9+#.-]{2,}/g) || [];
  return words.filter((w) => !CLIENT_STOPWORDS.has(w));
}

export function classifyClientIntent(text) {
  const q = String(text || "").toLowerCase();
  if (/\b(canada|ircc|lmia|francophone|c16|teer|noc|nclc|work\s+permit)\b/.test(q)) return "canada_ircc";
  if (/\b(how\s+to|how\s+do\s+i|fix|troubleshoot|error|command|steps\s+to|configure|install|reset|flush|setup|set\s+up)\b/.test(q)) return "howto";
  if (/\b(vs\.?|versus|difference\s+between|compare|comparison)\b/.test(q)) return "comparison";
  if (/\b(github|repo|repository|library|package|open[\s-]source|cli\s+tool)\b/.test(q)) return "opensource";
  if (/\b(http|https|cors|html|css|javascript|dom|tls|ssl|headers?|csp|cookie|api|rest|websocket|browser)\b/.test(q)) return "webdev";
  if (/\b(what\s+is|what\s+are|define|meaning\s+of|explain|who\s+is)\b/.test(q)) return "definition";
  return "general";
}

export function cleanSearchTopic(rawQuery) {
  const normalized = normalizeTypos(rawQuery);
  return normalized
    .replace(
      /^(please\s+)?(search\s+online(\s+for)?|search\s+the\s+web(\s+for)?|web\s+search(\s+for)?|browse(\s+for)?|look\s+up|google|find\s+(more\s+)?(info|information)\s+(on|about)|what\s+is(\s+a|\s+an|\s+the)?|what\s+are(\s+the)?|what\s+does|define(\s+the)?|explain(\s+what|\s+how|\s+the)?|tell\s+me\s+(more\s+)?about|who\s+is|can\s+you\s+(explain|define|tell\s+me\s+about))\s+/i,
      ""
    )
    .replace(/\s+(mean|means|is|used\s+for)\??$/i, "")
    .replace(/[?!.]+$/g, "")
    .trim();
}

/**
 * Detects short conversational follow-ups where triggering live Wikipedia/Stack Exchange
 * web searches adds latency and injects irrelevant snippets.
 */
export function isConversationalFollowUp(rawText) {
  const q = normalizeTypos(rawText).toLowerCase().replace(/[?!.]+$/g, "").trim();
  if (!q || q.length < 7) return true;
  if (/^(hi|hello|hey|thanks|thank you|ok|okay|yes|no|sure|cool|great|got it|bye|bonjour|salut)\b/i.test(q)) {
    return true;
  }
  if (
    /^(tell me more|more details?|elaborate|go on|continue|keep going|summarize( that| it)?|give me a (short |bullet )?summary|bullet (points|summary)|make (that|it) shorter|rephrase( that| it)?( shorter)?|say that simpler|explain (that|it) simply|in french|translate (that|it) to french|anything else|what else)\b/i.test(
      q
    )
  ) {
    return true;
  }
  return false;
}

export function buildSiteGlossary(cfg) {
  const { certLinks, repoLinks, officialLinks, github, linkedin } = cfg;
  return [
    {
      title: "Python (Programming Language)",
      patterns: [/\bpython\b/i, /socket api/i, /getaddrinfo/i],
      summary:
        "**Python** is a widely used, high-level programming language known for readability and rapid automation—heavily used in IT support, network diagnostics, system administration, and blue-team security scripting.",
      relevance:
        "Jordan built `dns_resolver.py` (using `socket.getaddrinfo()` for deduplicated multi-IPv4 resolution) and completed both **Python for Beginners** (NetworkChuck) and **Python for the Blue Team** (Red Team Leaders).",
      sources: [
        { label: "Jordan's DNS Resolver Repo ↗", url: repoLinks.dnsResolver },
        { label: "Python Official Site ↗", url: "https://www.python.org/" }
      ]
    },
    {
      title: "Microsoft (Enterprise Ecosystem)",
      patterns: [/\bmicrosoft\b(?!\s*365)/i],
      summary:
        "**Microsoft** builds Windows, Windows Server, Active Directory, Microsoft 365, and Azure cloud services—the backbone of most corporate IT help desks.",
      relevance:
        "Jordan earned the **Microsoft IT Support Specialist** certificate and has hands-on lab experience supporting **Windows 11, Windows Server, Active Directory (AD DS/GPO), PowerShell, and Microsoft 365**.",
      sources: [
        { label: "Verify Microsoft IT Cert ↗", url: certLinks.msIT },
        { label: "Microsoft Official Site ↗", url: "https://www.microsoft.com/" }
      ]
    },
    {
      title: "Google Career Certificates",
      patterns: [/\bgoogle\b(?!\s*(it|cyber))/i],
      summary:
        "**Google Career Certificates** are practitioner-designed IT and cybersecurity credentials covering troubleshooting, networking, OS administration, and defensive security.",
      relevance:
        "Jordan holds **two verified Google certificates**: **Google IT Support** and **Google Cybersecurity**.",
      sources: [
        { label: "Verify Google IT Cert ↗", url: certLinks.googleIT },
        { label: "Verify Google Cyber Cert ↗", url: certLinks.googleCyber }
      ]
    },
    {
      title: "Fortinet (NSE 1–3)",
      patterns: [/\bfortinet\b/i, /\bnse\s*[1-3]?\b/i],
      summary:
        "**Fortinet** is an enterprise network security vendor best known for FortiGate firewalls and its NSE training badges.",
      relevance:
        "Jordan holds verified **Fortinet NSE 1, NSE 2, and NSE 3** Credly badges covering threat landscape literacy and network security fundamentals.",
      sources: [
        { label: "Fortinet NSE 1 ↗", url: certLinks.nse1 },
        { label: "Fortinet NSE 2 ↗", url: certLinks.nse2 },
        { label: "Fortinet NSE 3 ↗", url: certLinks.nse3 },
        { label: "Fortinet Training ↗", url: officialLinks.fortinetNSE }
      ]
    },
    {
      title: "Linux & Bash (Nexora Health Checker)",
      patterns: [/\blinux\b/i, /\bkali\b/i, /\bbash\b/i, /\bawk\b/i, /\bnexora\b/i, /\buname\b/i],
      summary:
        "**Linux** is an open-source operating system powering most servers and infrastructure; **Bash** and native utilities (`awk`, `df`, `free`, `ps`, `uname`, `/proc/stat`) automate diagnostics.",
      relevance:
        "Jordan engineered `nexora-health-check.sh` in Bash (monitoring `/proc/stat` CPU, RAM, disk, swap, network, and self-filtered top processes) and completed **Hack The Box Linux Fundamentals** and **Intro to Bash Scripting**.",
      sources: [
        { label: "Nexora GitHub Repo ↗", url: repoLinks.linuxHealth },
        { label: "Linux on Wikipedia ↗", url: "https://en.wikipedia.org/wiki/Linux" }
      ]
    },
    {
      title: "Windows 11, Windows Server & PowerShell",
      patterns: [/\bwindows(\s*11|\s*server)?\b/i, /\bpowershell\b/i],
      summary:
        "**Windows 11** and **Windows Server** power enterprise desktops and Active Directory domains; **PowerShell** automates endpoint, AD, and Microsoft 365 administration.",
      relevance:
        "Jordan completed **HTB Windows Fundamentals**, holds the **Microsoft IT Support Specialist** cert, operated an **AD & Windows Server Lab**, and resolved 250+ simulated Windows tickets.",
      sources: [
        { label: "Verify Microsoft IT Cert ↗", url: certLinks.msIT },
        { label: "Microsoft PowerShell Docs ↗", url: "https://learn.microsoft.com/en-us/powershell/" }
      ]
    },
    {
      title: "GitHub & LinkedIn",
      patterns: [/\bgithub\b/i, /\blinkedin\b/i],
      summary:
        "**GitHub** hosts open-source repositories and code portfolios; **LinkedIn** connects employers and IT candidates.",
      relevance:
        "Jordan hosts his portfolio and IT CLI utilities (**DNS-Resolver** and **System-Health-Checker**) on GitHub and maintains his profile on LinkedIn.",
      sources: [
        { label: "Jordan's GitHub ↗", url: github },
        { label: "Jordan's LinkedIn ↗", url: linkedin }
      ]
    },
    {
      title: "LMIA (Labour Market Impact Assessment)",
      patterns: [/\blmia\b/i, /labour market impact/i, /labor market impact/i],
      summary:
        "An **LMIA** is an ESDC / Service Canada authorization typically costing $1,000+ CAD with 4 weeks of mandatory recruitment advertising before hiring a foreign worker.",
      relevance:
        "Under **Francophone Mobility (Code C16)**, hiring Jordan outside Quebec is **100% LMIA-exempt**, reducing the employer IRCC fee to **$230 CAD** with zero ad proof.",
      sources: [
        { label: "IRCC Francophone Mobility ↗", url: officialLinks.fmGuide },
        { label: "Employer Guide on Site →", url: "francophone-mobility.html#overview" }
      ]
    },
    {
      title: "Code C16 (Mobilité Francophone)",
      patterns: [/\bc16\b/i, /exemption code/i, /mobilit[eé]\s+francophone/i],
      summary:
        "**Code C16** is the official IRCC International Mobility Program LMIA exemption code for the Francophone Mobility stream.",
      relevance:
        "Canadian employers outside Quebec select **C16** in the IRCC Employer Portal ($230 CAD fee). The IT role does not need to be performed in French.",
      sources: [
        { label: "IRCC Official C16 Rules ↗", url: officialLinks.fmGuide },
        { label: "IRCC Employer Portal ↗", url: officialLinks.employerPortal }
      ]
    },
    {
      title: "NCLC 5 & TCF Canada",
      patterns: [/\bnclc\b/i, /\btcf\b/i],
      summary:
        "**NCLC** is Canada's 12-level French scale; **TCF Canada** is an IRCC-approved French language exam.",
      relevance:
        "Francophone Mobility (C16) requires **NCLC 5+ in Speaking & Listening**. Jordan already holds verified **B1 / TCF Canada NCLC 5 Speaking & Listening**.",
      sources: [
        { label: "TCF Canada Official Info ↗", url: officialLinks.tcfCanada },
        { label: "IRCC Language Rules ↗", url: officialLinks.fmGuide }
      ]
    },
    {
      title: "EF SET & CEFR (C1 Advanced / B1 Intermediate)",
      patterns: [/\bef\s*set\b/i, /\bcefr\b/i, /\bc1 advanced\b/i, /\bb1 intermediate\b/i],
      summary:
        "**CEFR** is the international language proficiency standard (A1–C2); **EF SET** measures English alignment to CEFR.",
      relevance:
        "Jordan scored **65/100 (C1 Advanced)** on EF SET for English alongside **B1 Intermediate** French (TCF Canada NCLC 5).",
      sources: [{ label: "EF SET Official Site ↗", url: officialLinks.efset }]
    },
    {
      title: "NOC 22221 & TEER 2 (User Support Technicians)",
      patterns: [/\bnoc\b/i, /\b22221\b/i, /\bteer\b/i, /user support technician/i],
      summary:
        "Canada's **NOC 22221 (TEER 2)** classifies User Support Technicians (IT Help Desk, Desktop Support, and Service Desk Analysts).",
      relevance:
        "Francophone Mobility covers all **TEER 0–5 roles** (excluding primary agriculture in TEER 4–5), making IT Support roles (**NOC 22221**) fully eligible.",
      sources: [
        { label: "Official NOC 22221 Profile ↗", url: officialLinks.noc22221 },
        { label: "IRCC Francophone Mobility ↗", url: officialLinks.fmGuide }
      ]
    },
    {
      title: "Active Directory (AD DS), LDAP, GPO & RBAC",
      patterns: [/\bad\s*ds\b/i, /\bactive directory\b/i, /\bgpo\b/i, /group policy/i, /\bldap\b/i, /\brbac\b/i],
      summary:
        "**AD DS** manages enterprise users and endpoints; **LDAP** queries directory objects; **GPO** enforces domain-wide policies; **RBAC** enforces least-privilege security groups.",
      relevance:
        "Jordan administered an **Active Directory & M365 Lab** covering provisioning, password resets, RBAC groups, and GPO baselines, plus AD/LDAP tickets across 250+ simulations.",
      sources: [
        { label: "Microsoft AD DS Docs ↗", url: officialLinks.msAD },
        { label: "Microsoft Group Policy Docs ↗", url: officialLinks.msGPO }
      ]
    },
    {
      title: "Microsoft 365 (M365)",
      patterns: [/\bm365\b/i, /microsoft 365/i, /office 365/i],
      summary:
        "**Microsoft 365** is Microsoft's cloud productivity suite (Outlook/Exchange, Teams, SharePoint, OneDrive, and identity administration).",
      relevance:
        "Jordan holds the **Microsoft IT Support Specialist** cert and practiced M365 user and license support across 250+ service desk ticket simulations.",
      sources: [
        { label: "Verify Microsoft IT Cert ↗", url: certLinks.msIT },
        { label: "Microsoft 365 Overview ↗", url: officialLinks.ms365 }
      ]
    },
    {
      title: "TCP/IP, DNS & DHCP",
      patterns: [/\btcp\/?ip\b/i, /\bdns\b/i, /\bdhcp\b/i],
      summary:
        "**TCP/IP** powers network transport; **DNS** maps hostnames to IP addresses; **DHCP** dynamically assigns IP configuration to client endpoints.",
      relevance:
        "Jordan built `dns_resolver.py`, triaged DNS/DHCP/TCP-IP incidents across 250+ tickets, and completed **Ping My Network** labs + 4 CCNA/JNCIA networking courses.",
      sources: [
        { label: "Jordan's DNS Resolver Repo ↗", url: repoLinks.dnsResolver },
        { label: "DNS on Wikipedia ↗", url: "https://en.wikipedia.org/wiki/Domain_Name_System" }
      ]
    },
    {
      title: "ServiceNow, SLA, RCA & Ticket Triage (ITSM)",
      patterns: [/\bsla\b/i, /\brca\b/i, /root cause/i, /ticket triage/i, /\bitsm\b/i, /\bservicenow\b/i],
      summary:
        "**ServiceNow** is a leading enterprise ITSM platform for incident triage, **SLA** tracking, escalation workflows, and **Root Cause Analysis (RCA)**.",
      relevance:
        "Jordan completed **ServiceNow Simulated IT Help Desk Labs** and resolved **250+ simulated tickets** with structured RCA and SLA documentation.",
      sources: [
        { label: "ServiceNow Platform ↗", url: officialLinks.servicenow },
        { label: "CTFs & Labs Section →", url: "index.html#ctfs-labs" }
      ]
    },
    {
      title: "Hack The Box, TryHackMe & Ping My Network Labs",
      patterns: [/hack\s*the\s*box/i, /\bhtb\b/i, /\bctf\b/i, /try\s*hack\s*me/i, /advent of cyber/i, /ping my network/i],
      summary:
        "Hands-on technical labs where learners troubleshoot real Linux/Windows targets, analyze defensive security logs, and isolate network faults.",
      relevance:
        "Jordan completed **HTB Linux, Windows, and Bash Fundamentals**, **TryHackMe Advent of Cyber**, and **Ping My Network Troubleshooting Labs**.",
      sources: [
        { label: "HTB Academy ↗", url: officialLinks.htb },
        { label: "TryHackMe ↗", url: officialLinks.tryhackme }
      ]
    },
    {
      title: "Resume Viewer, DOCX Export & Server-Verified Resume Studio",
      patterns: [/edit resume/i, /resume studio/i, /\bmfa\b/i, /\botp\b/i, /download.*resume/i, /view.*resume/i],
      summary:
        "Employers can read Jordan's sanitized live resume directly on-site or export a clean **PDF** or genuine **Microsoft Word `.docx`** file. The owner-only **Resume Studio** runs strictly behind server-side authentication (`scrypt` password hashing, server-dispatched OTP, and `HttpOnly; SameSite=Strict` sessions with CSRF protection) on the local Python/SQLite backend; public GitHub Pages stays read-only.",
      relevance:
        "This architecture avoids fake client-side MFA while keeping live resume viewing and `.docx`/PDF downloads fast for every employer.",
      sources: [{ label: "View / Download Current Resume", action: "openResume" }]
    },
    {
      title: "UCE (Uganda Certificate of Education)",
      patterns: [/\buce\b/i, /uganda certificate/i],
      summary:
        "The **Uganda Certificate of Education (UCE)** is Uganda's national secondary-school graduation credential administered by UNEB.",
      relevance:
        "Jordan completed his UCE with **Information and Communications Technology (ICT)** and built on it with 4 industry certification programs (6 verified badges) and 15+ technical courses and labs.",
      sources: [
        { label: "UCE on Wikipedia ↗", url: "https://en.wikipedia.org/wiki/Uganda_Certificate_of_Education" }
      ]
    }
  ];
}

const SKILL_EVIDENCE = [
  {
    name: "Windows 11 / Windows Server",
    keywords: ["windows", "win11", "windows 11", "windows server", "desktop support", "workstation", "endpoint"],
    proof: "Hands-on across 250+ simulated tickets, Microsoft IT Support Specialist cert, HTB Windows Fundamentals, and AD/Windows Server lab."
  },
  {
    name: "Active Directory (AD DS, GPO, LDAP, RBAC)",
    keywords: ["active directory", "ad ds", "ldap", "gpo", "group policy", "rbac", "user provisioning", "password reset", "iam", "identity", "access control"],
    proof: "Built & operated Active Directory + M365 Administration Lab (user provisioning, resets, RBAC groups, GPO)."
  },
  {
    name: "Microsoft 365 (M365) Support",
    keywords: ["microsoft 365", "m365", "office 365", "o365", "outlook", "exchange", "teams", "entra", "azure ad"],
    proof: "Microsoft IT Support Specialist certified + hands-on M365 user support in 250+ service desk ticket simulations."
  },
  {
    name: "IT Help Desk, ServiceNow ITSM, Ticket Triage & SLA/RCA",
    keywords: ["help desk", "helpdesk", "service desk", "ticket", "ticketing", "triage", "incident", "sla", "escalation", "root cause", "rca", "itsm", "itil", "remote support", "documentation", "jira", "servicenow", "zendesk", "freshdesk"],
    proof: "Resolved 250+ simulated IT tickets + completed ServiceNow Simulated IT Help Desk Labs (triage, escalation, SLA tracking, RCA & documentation)."
  },
  {
    name: "Hardware & Software Troubleshooting",
    keywords: ["hardware", "software", "troubleshoot", "troubleshooting", "diagnostics", "printer", "peripheral", "install", "deployment", "lab"],
    proof: "Served as School Assistant Computer Lab Technician (Saviour High School, Mar–Nov 2025) plus 250+ diagnostic ticket simulations."
  },
  {
    name: "Networking (TCP/IP, DNS, DHCP)",
    keywords: ["network", "networking", "tcp/ip", "tcp", "dns", "dhcp", "ip", "ipv4", "connectivity", "vlan", "routing", "switching", "ccna", "juniper", "junos", "cisco"],
    proof: "Built dns_resolver.py (socket.getaddrinfo) + Ping My Network troubleshooting labs + 4 networking courses (JNCIA-Junos & 3 CCNA series)."
  },
  {
    name: "Linux & Bash Scripting",
    keywords: ["linux", "bash", "shell", "cli", "ubuntu", "kali", "awk", "monitoring", "telemetry", "wsl"],
    proof: "Engineered Nexora Linux System Health Checker (Bash) + HTB Linux Fundamentals & Intro to Bash Scripting."
  },
  {
    name: "Python & PowerShell Automation",
    keywords: ["python", "powershell", "script", "scripting", "automation", "socket", "blue team"],
    proof: "Built Python DNS Resolver CLI (socket.getaddrinfo), PowerShell AD workflows, plus Python for Beginners & Python for the Blue Team."
  },
  {
    name: "macOS & Mobile Devices (iOS / Android)",
    keywords: ["macos", "mac os", "mac", "apple", "ios", "android", "mobile", "mdm"],
    proof: "Core OS & endpoint support stack covers Windows 11, Linux, macOS, iOS, and Android."
  },
  {
    name: "Cybersecurity & Blue-Team Fundamentals",
    keywords: ["security", "cybersecurity", "fortinet", "nse", "security+", "firewall", "threat", "phishing", "endpoint security", "soc", "blue team", "ctf", "tryhackme"],
    proof: "Google Cybersecurity cert, Fortinet NSE 1–3 (Credly), CompTIA Security+ study track, TryHackMe Advent of Cyber CTF, and Python for the Blue Team."
  },
  {
    name: "Customer Service & Bilingual Support (EN / FR)",
    keywords: ["customer", "communication", "bilingual", "french", "english", "empathy", "client", "user support", "phone", "retail"],
    proof: "English C1 Advanced (EF SET 65/100), French B1 (TCF Canada NCLC 5), plus front-line retail customer care (2023–Present)."
  }
];

const COMMON_GAPS_TO_FLAG = [
  { key: "aws", label: "AWS Cloud Engineering" },
  { key: "kubernetes", label: "Kubernetes" },
  { key: "docker", label: "Docker" },
  { key: "intune", label: "Microsoft Intune (Enterprise MDM)" },
  { key: "sccm", label: "SCCM / MECM" },
  { key: "vmware", label: "VMware vSphere" },
  { key: "5+ years", label: "5+ Years Senior Experience" },
  { key: "senior", label: "Senior / Tier 3 Architecture" }
];

export function analyzeJobDescriptionLocal(text, cfg) {
  const lower = String(text || "").toLowerCase();
  const matched = SKILL_EVIDENCE.filter((item) => item.keywords.some((kw) => lower.includes(kw)));
  const probes = COMMON_GAPS_TO_FLAG.filter((g) => lower.includes(g.key)).map((g) => g.label);

  if (!matched.length) {
    return {
      html: `<p>Paste any IT Help Desk or IT Support job description (e.g., <em>Windows 11, Active Directory, Microsoft 365, ServiceNow, DNS/DHCP, Linux</em>) and I'll map exact verified evidence from Jordan's portfolio.</p>`,
      plainText: "Paste an IT Support job description and I will map exact verified evidence from Jordan's portfolio."
    };
  }

  const fitLevel =
    matched.length >= 5
      ? "Strong Match — Entry-Level IT Support / Service Desk"
      : matched.length >= 3
      ? "Solid Match — Core IT Support Alignment"
      : "Targeted Match — Worth Reviewing Further";

  const matchItemsHtml = matched
    .map((m) => `<li><strong>${escapeHtml(m.name)}:</strong> ${escapeHtml(m.proof)}</li>`)
    .join("");
  const probeHtml = probes.length
    ? `<p><strong>Honest Interview Probes:</strong> ${probes.map((p) => `<code>${escapeHtml(p)}</code>`).join(", ")} aren't directly listed on Jordan's resume yet—great topics to discuss in an interview.</p>`
    : `<p><strong>Summary:</strong> Jordan is an entry-level IT Support Specialist backed by 250+ simulated tickets, 4 certification programs (6 badges), HTB practical training, and ServiceNow/TryHackMe labs.</p>`;

  return {
    html: `
      <div class="ai-callout"><strong>${fitLevel}</strong> (${matched.length} domain${matched.length > 1 ? "s" : ""} matched)</div>
      <ul>${matchItemsHtml}</ul>
      ${probeHtml}
      <div class="ai-link-row">
        <a href="${escapeHtml(cfg.certLinks.googleIT)}" target="_blank" rel="noopener noreferrer" class="ai-link-btn">Google IT Cert ↗</a>
        <a href="${escapeHtml(cfg.certLinks.msIT)}" target="_blank" rel="noopener noreferrer" class="ai-link-btn">Microsoft IT Cert ↗</a>
        <a href="francophone-mobility.html" class="ai-link-btn">C16 Guide →</a>
      </div>
    `,
    plainText: `${fitLevel}: Matched ${matched.map((m) => m.name).join(", ")}.`
  };
}

export function matchSiteGlossary(rawInput, cfg) {
  const normalized = normalizeTypos(rawInput);
  const q = normalized.toLowerCase();

  if (/^(how\s+to|how\s+do\s+i|fix|troubleshoot|difference\s+between|compare|vs\b)/i.test(q)) return null;
  if (/\b(ssl|tls|x\.509|docker|kubernetes|aws|azure\s+devops|react|node\.?js|nginx|apache|firewall\s+rules|replication|flush|install|error)\b/i.test(q)) {
    return null;
  }

  const isDefinitionAsk =
    /^(what\s+is|what\s+are|what\s+does|define|explain|meaning\s+of|tell\s+me\s+about|how\s+does)\b/i.test(q) ||
    q.trim().split(/\s+/).length <= 3;

  if (!isDefinitionAsk) return null;
  if (/(jordan|reign|asiimwe|his\s+cert|verify|verification|link)/i.test(q)) return null;

  const topicOnly = cleanSearchTopic(normalized);
  if (!topicOnly || topicOnly.split(/\s+/).length > 5) return null;

  const glossary = buildSiteGlossary(cfg);
  const matches = glossary.filter((entry) => entry.patterns.some((rx) => rx.test(topicOnly)));
  if (!matches.length) return null;

  matches.sort((a, b) => b.title.length - a.title.length);
  const primary = matches[0];
  const sourceLinks = (primary.sources || [])
    .map((s) => {
      if (s.action === "openResume") {
        return `<button type="button" class="ai-link-btn ai-link-primary" data-ai-print>${escapeHtml(s.label)}</button>`;
      }
      const ext = /^https?:\/\//i.test(s.url) ? ' target="_blank" rel="noopener noreferrer"' : "";
      return `<a href="${escapeHtml(sanitizeUrl(s.url))}"${ext} class="ai-link-btn">${escapeHtml(s.label)}</a>`;
    })
    .join("");

  return {
    html: `
      <div class="ai-callout"><strong>${escapeHtml(primary.title)}</strong></div>
      <p>${formatInlineMarkdown(escapeHtml(primary.summary))}</p>
      <p><strong>On Jordan's Portfolio:</strong> ${formatInlineMarkdown(escapeHtml(primary.relevance))}</p>
      <p class="ai-sources-label"><strong>Sources &amp; Links:</strong></p>
      <div class="ai-link-row">${sourceLinks}</div>
    `,
    plainText: `${primary.title}: ${primary.summary} ${primary.relevance}`
  };
}

export async function generateSmartResponse(rawInput, cfg, searchWebOnlineFn) {
  const text = normalizeTypos(rawInput);
  const q = text.toLowerCase();

  const asksAboutCandidate =
    /\b(jordan|reign|asiimwe|he|him|his|candidate|applicant|your|portfolio|resume|cv)\b/i.test(q);
  const isGeneralKnowledgeAsk =
    /^(what\s+is|what\s+are|what\s+does|how\s+to|how\s+do\s+i|how\s+does|why\s+is|why\s+does|who\s+is|when\s+did|where\s+is|difference\s+between|compare|define)\b/i.test(q) &&
    !asksAboutCandidate;

  if (/^(search\s+online|search\s+the\s+web|web\s+search|look\s+up|google\s+|find\s+online)/i.test(q)) {
    return await searchWebOnlineFn(text);
  }

  const looksLikeJD =
    text.length > 110 &&
    /(responsibilit|requirement|qualif|experience with|we are looking|duties|must have|nice to have|job description|help desk|service desk|active directory|microsoft 365)/i.test(text);

  if (looksLikeJD || /^(check|match|analyze|evaluate)\s+(jd|job|fit|role)/i.test(q)) {
    if (text.length < 45) {
      return {
        html: `<p>Sure—paste any IT Support or Help Desk job description right here, and I'll map exact verified evidence from Jordan's portfolio plus honest interview probes.</p>`,
        plainText: "Paste a job description and I'll map Jordan's matching skills and experience."
      };
    }
    return analyzeJobDescriptionLocal(text, cfg);
  }

  if (/^(hi|hello|hey|good morning|good afternoon|good evening|bonjour|salut|who are you|what is your name|what can you do)\b/i.test(q)) {
    return {
      html: `
        <p>Hi! I'm <strong>${escapeHtml(cfg.assistantName)}</strong>, Jordan's hiring assistant. Ask me anything:</p>
        <ul>
          <li>Explain <strong>anything on Jordan's portfolio</strong> (skills, 6 verified badges, projects, HTB/ServiceNow labs)</li>
          <li>Walk employers through <strong>Francophone Mobility (Code C16 — No LMIA)</strong></li>
          <li>Check <strong>job-description fit</strong> when you paste a JD</li>
          <li>Answer <strong>technical IT questions</strong> with verified sources</li>
        </ul>
      `,
      plainText: `Hi! I'm ${cfg.assistantName}. I can explain anything on Jordan's portfolio, check job fit, guide employers on Francophone Mobility (C16), or answer technical questions with verified sources.`
    };
  }

  if (
    (asksAboutCandidate &&
      /(friendly|nice|kind|polite|patient|approachable|empathy|empathetic|personality|attitude|character|culture|team\s*player|reliable|dependable|hardworking|motivated|passionate|enthusiastic|determined|strengths?|soft\s*skills?|work\s*ethic|good\s+with\s+(people|users|customers))/i.test(q)) ||
    /(why\s+(should\s+we\s+)?hire|what\s+are\s+his\s+strengths|soft\s*skills)/i.test(q)
  ) {
    return {
      html: `
        <p><strong>Yes — warm, user-first communication is one of Asiimwe Jordan Reign's core strengths.</strong></p>
        <ul>
          <li><strong>Proven Customer Empathy:</strong> Multi-year front-line customer care as a <strong>Retail Sales Associate</strong> (2023 – Present), resolving inquiries calmly and patiently.</li>
          <li><strong>Collaborative Leadership:</strong> Served as <strong>Programming Club Vice President</strong> and <strong>School Assistant Computer Lab Technician</strong> supporting students and faculty daily.</li>
          <li><strong>Bilingual Support:</strong> English <strong>C1 Advanced</strong> and French <strong>B1 · NCLC 5</strong>.</li>
        </ul>
        <div class="ai-link-row">
          <a href="index.html#about" class="ai-link-btn">Read About Jordan →</a>
          <a href="mailto:${encodeURIComponent(cfg.email)}?subject=${encodeURIComponent("Interview Invitation — IT Support Specialist")}" class="ai-link-btn ai-link-primary">Meet Jordan in an Interview ✉</a>
        </div>
      `,
      plainText: "Jordan combines hands-on lab troubleshooting with multi-year retail customer care (2023–Present), peer technical leadership, and bilingual EN/FR communication."
    };
  }

  const glossaryHit = matchSiteGlossary(text, cfg);
  if (glossaryHit) return glossaryHit;

  if (
    /(need french|speak french|in french|english role|english speaking|language of the job|work in french)/i.test(q) &&
    /(job|role|work|hire|francophone|c16|lmia|jordan|he|canada|mobility|employer|position)/i.test(q)
  ) {
    return {
      html: `
        <p><strong>No — the IT Support role does not need to be in French.</strong></p>
        <p>Under IRCC's <strong>Francophone Mobility Program (Code C16)</strong>, your IT team can operate completely in English. Eligibility is based on Jordan's verified French speaking &amp; listening (<strong>TCF Canada · NCLC 5</strong>) and a job location <strong>outside Quebec</strong>.</p>
        <div class="ai-link-row">
          <a href="francophone-mobility.html#overview" class="ai-link-btn">Employer C16 Guide →</a>
          <a href="${escapeHtml(cfg.officialLinks.fmGuide)}" target="_blank" rel="noopener noreferrer" class="ai-link-btn">IRCC Canada.ca ↗</a>
        </div>
      `,
      plainText: "No, the job does not need to be in French. English IT Support roles outside Quebec qualify under Code C16."
    };
  }

  if (
    /(step|how to hire|employer portal|offer number|how do i hire|process|c16 steps|sponsor|sponsorship|work permit)/i.test(q) &&
    /(francophone|c16|lmia|hire|permit|portal|sponsor|canada|immigration|visa|mobil|jordan)/i.test(q)
  ) {
    return {
      html: `
        <p>Hiring through <strong>Francophone Mobility (Code <code>C16</code>)</strong> is <strong>100% LMIA-exempt</strong>. Here are the 5 employer steps:</p>
        <ol>
          <li>Extend a qualifying job offer outside Quebec (e.g., IT Support / <code>NOC 22221</code> · TEER 2).</li>
          <li>Sign in or enroll on the <strong>IRCC Employer Portal</strong>.</li>
          <li>Submit the Offer of Employment selecting <strong>LMIA Exemption Code <code>C16</code></strong>.</li>
          <li>Pay the one-time <strong>$230 CAD Employer Compliance Fee</strong> online.</li>
          <li>Share the 7-digit Offer Number (<code>AXXXXXXX</code>) &amp; signed offer with Jordan—he submits the work permit application himself.</li>
        </ol>
        <div class="ai-link-row">
          <a href="francophone-mobility.html#employer-steps" class="ai-link-btn">5-Step Checklist →</a>
          <a href="${escapeHtml(cfg.officialLinks.employerPortal)}" target="_blank" rel="noopener noreferrer" class="ai-link-btn">IRCC Employer Portal ↗</a>
          <a href="${escapeHtml(cfg.officialLinks.fmGuide)}" target="_blank" rel="noopener noreferrer" class="ai-link-btn">IRCC C16 Rules ↗</a>
        </div>
      `,
      plainText: "5 Employer Steps for Code C16: 1) Offer outside Quebec, 2) IRCC Employer Portal, 3) Submit with Code C16, 4) Pay $230 CAD fee, 5) Share 7-digit Offer Number with Jordan."
    };
  }

  if (
    /(francophone|mobility|\bc16\b|\blmia\b|employer\s+compliance|230\s*cad)/i.test(q) ||
    (/\b(quebec|cost|fee|compliance|obligation|audit)\b/i.test(q) &&
      /(hire|hiring|permit|employer|c16|lmia|francophone|jordan|canada|visa|sponsor)/i.test(q))
  ) {
    return {
      html: `
        <p>Key <strong>Francophone Mobility (Code <code>C16</code>)</strong> facts for Canadian employers:</p>
        <ul>
          <li><strong>Employer Fee:</strong> Only $230 CAD Employer Compliance Fee (no $1,000+ LMIA).</li>
          <li><strong>No LMIA / No Ad Proof:</strong> Exempt under Code <code>C16</code>.</li>
          <li><strong>Eligible Roles:</strong> TEER 0–5 (excl. primary ag.), including IT Support <strong>NOC 22221 (TEER 2)</strong>.</li>
          <li><strong>Location:</strong> Anywhere in Canada outside Quebec.</li>
        </ul>
        <div class="ai-link-row">
          <a href="francophone-mobility.html" class="ai-link-btn">Employer Guide &amp; Video →</a>
          <a href="${escapeHtml(cfg.officialLinks.fmGuide)}" target="_blank" rel="noopener noreferrer" class="ai-link-btn">Canada.ca Official Rules ↗</a>
        </div>
      `,
      plainText: "Francophone Mobility (C16) is LMIA-exempt, costs $230 CAD, covers NOC 22221 (TEER 2), and applies outside Quebec."
    };
  }

  if (
    !/(ssl|tls|x\.509|https|birth|marriage|death|digital\s+cert)/i.test(q) &&
    (/(coursera|credly|\bnse\s*[1-3]?\b|verify\s+(his|jordan|cert|credential)|certification\s+links?|credential\s+links?)/i.test(q) ||
      (/(cert|certs|certificate|certification|credential|badge)/i.test(q) && (asksAboutCandidate || !isGeneralKnowledgeAsk)))
  ) {
    return {
      html: `
        <p>Jordan holds <strong>4 certification programs (6 verified badges)</strong>:</p>
        <ul>
          <li><strong>Google IT Support Professional Certificate</strong></li>
          <li><strong>Microsoft IT Support Specialist</strong></li>
          <li><strong>Google Cybersecurity Professional Certificate</strong></li>
          <li><strong>Fortinet Network Security Expert (NSE) 1–3</strong> (3 Credly badges)</li>
        </ul>
        <p><em>Active Study Track (In Progress / Planned):</em> CompTIA A+/Network+ core review, CompTIA Security+ (SY0-701), and Microsoft MS-900 / AZ-900 fundamentals.</p>
        <div class="ai-link-row">
          <a href="${escapeHtml(cfg.certLinks.googleIT)}" target="_blank" rel="noopener noreferrer" class="ai-link-btn">Google IT ↗</a>
          <a href="${escapeHtml(cfg.certLinks.msIT)}" target="_blank" rel="noopener noreferrer" class="ai-link-btn">Microsoft IT ↗</a>
          <a href="${escapeHtml(cfg.certLinks.googleCyber)}" target="_blank" rel="noopener noreferrer" class="ai-link-btn">Google Cyber ↗</a>
          <a href="${escapeHtml(cfg.certLinks.nse1)}" target="_blank" rel="noopener noreferrer" class="ai-link-btn">NSE 1 ↗</a>
          <a href="${escapeHtml(cfg.certLinks.nse2)}" target="_blank" rel="noopener noreferrer" class="ai-link-btn">NSE 2 ↗</a>
          <a href="${escapeHtml(cfg.certLinks.nse3)}" target="_blank" rel="noopener noreferrer" class="ai-link-btn">NSE 3 ↗</a>
        </div>
      `,
      plainText: "Jordan holds 4 certification programs (6 verified badges): Google IT Support, Microsoft IT Support Specialist, Google Cybersecurity, and Fortinet NSE 1-3."
    };
  }

  if (
    !isGeneralKnowledgeAsk &&
    /(practical training|hack the box|tryhackme|servicenow|ping my network|advent of cyber|\bctfs?\b)/i.test(q)
  ) {
    return {
      html: `
        <p>Jordan's hands-on <strong>Practical Training</strong> and <strong>CTFs / Operational Labs</strong>:</p>
        <ul>
          <li><strong>Hack The Box Practical Training:</strong> Linux Fundamentals, Windows Fundamentals, and Introduction to Bash Scripting.</li>
          <li><strong>ServiceNow:</strong> Simulated IT Help Desk Labs (ITSM triage, SLAs, escalation &amp; documentation).</li>
          <li><strong>TryHackMe:</strong> Advent of Cyber CTF challenge series.</li>
          <li><strong>Ping My Network:</strong> Applied Network Troubleshooting Labs.</li>
        </ul>
        <div class="ai-link-row">
          <a href="index.html#practical-training" class="ai-link-btn">Practical Training →</a>
          <a href="index.html#ctfs-labs" class="ai-link-btn">CTFs &amp; Labs →</a>
        </div>
      `,
      plainText: "Jordan completed Hack The Box Linux, Windows, and Bash labs plus ServiceNow Help Desk Labs, TryHackMe Advent of Cyber, and Ping My Network Labs."
    };
  }

  if (
    !isGeneralKnowledgeAsk &&
    (/(dns resolver|health checker|health monitor|nexora|250\s*\+?\s*tickets?)/i.test(q) ||
      (/(projects?|github|repos?|active directory\s+lab|m365\s+lab)/i.test(q) && (asksAboutCandidate || /\b(show|list|view|see|his|jordan)\b/i.test(q))))
  ) {
    return {
      html: `
        <p>Jordan's <strong>4 hands-on IT Support projects</strong>:</p>
        <ul>
          <li><strong>IT Help Desk &amp; Service Desk Operations:</strong> 250+ simulated tickets across Windows 11, M365, AD/LDAP, DNS/DHCP/TCP-IP, SLA &amp; RCA.</li>
          <li><strong>Active Directory &amp; M365 Admin Lab:</strong> Windows Server AD DS provisioning, password resets, RBAC groups &amp; GPO.</li>
          <li><strong>Python DNS Resolver (<code>dns_resolver.py</code>):</strong> Multi-IPv4 resolution and deduplication via <code>socket.getaddrinfo()</code>.</li>
          <li><strong>Nexora Linux System Health Checker (<code>nexora-health-check.sh</code>):</strong> Bash telemetry for <code>/proc/stat</code> CPU, RAM, disk, swap, network &amp; self-filtered top processes.</li>
        </ul>
        <div class="ai-link-row">
          <a href="${escapeHtml(cfg.repoLinks.dnsResolver)}" target="_blank" rel="noopener noreferrer" class="ai-link-btn">DNS Resolver Repo ↗</a>
          <a href="${escapeHtml(cfg.repoLinks.linuxHealth)}" target="_blank" rel="noopener noreferrer" class="ai-link-btn">Linux Health Repo ↗</a>
          <a href="${escapeHtml(cfg.github)}" target="_blank" rel="noopener noreferrer" class="ai-link-btn">GitHub Profile ↗</a>
        </div>
      `,
      plainText: "Jordan built 4 IT Support projects: 250+ Help Desk tickets, Active Directory & M365 Lab, Python DNS Resolver, and Nexora Linux System Health Checker."
    };
  }

  if (
    !isGeneralKnowledgeAsk &&
    (/(coursework|juniper|jeremy|bombal|networkchuck|messer|red team leaders|python for the blue team)/i.test(q) ||
      (/(courses?|training)/i.test(q) && asksAboutCandidate))
  ) {
    return {
      html: `
        <p>Jordan completed <strong>9 specialized technical courses</strong>:</p>
        <ul>
          <li><strong>Networking (4):</strong> JNCIA-Junos (Juniper), CCNA (Jeremy's IT Lab, David Bombal, NetworkChuck).</li>
          <li><strong>Security (2):</strong> Python for the Blue Team (Red Team Leaders), CompTIA Security+ (Professor Messer).</li>
          <li><strong>Linux &amp; Scripting (3):</strong> Linux for Hackers, Bash Scripting, Python for Beginners (NetworkChuck).</li>
        </ul>
        <div class="ai-link-row"><a href="index.html#coursework" class="ai-link-btn">View Coursework →</a></div>
      `,
      plainText: "Jordan completed 9 technical courses across JNCIA-Junos, CCNA, Security+, Python for the Blue Team, Linux, Bash, and Python."
    };
  }

  if (/(skill|stack|tech|tool|windows|linux|macos|powershell|python|ios|android)/i.test(q) && /(jordan|his|he|resume|portfolio|skill|stack|know|have)/i.test(q)) {
    return {
      html: `
        <p>Jordan's core stack covers <strong>Windows 11/Server, Linux, macOS, iOS, Android, Active Directory (AD DS/LDAP/GPO/RBAC), Microsoft 365, ServiceNow ITSM, TCP/IP, DNS, DHCP, Bash, Python, PowerShell</strong>, and service desk operations (triage, RCA, escalation, SLA &amp; documentation).</p>
        <div class="ai-link-row"><a href="index.html#skills" class="ai-link-btn">Interactive Skills Search →</a></div>
      `,
      plainText: "Jordan's skills include Windows 11, Linux, macOS, Active Directory, Microsoft 365, ServiceNow, TCP/IP, DNS, DHCP, Bash, Python, and PowerShell."
    };
  }

  if (
    /(saviour high|princess diana|nakitende|work history|who is jordan|who is reign|about jordan|about reign|tell me about jordan)/i.test(q) ||
    (asksAboutCandidate && /(experience|retail|education|uganda|language|english|french|bilingual|location|toronto|background|about)/i.test(q))
  ) {
    return {
      html: `
        <p><strong>Asiimwe Jordan Reign — Background:</strong></p>
        <ul>
          <li><strong>Experience:</strong> School Assistant Computer Lab Technician (Saviour High School, Mar–Nov 2025), Programming Club VP (Princess Diana High School, Sep–Dec 2024), Retail Sales Associate (Nakitende Milly Investments, 2023 – Present).</li>
          <li><strong>Education:</strong> Uganda Certificate of Education (UCE), Secondary Education (ICT).</li>
          <li><strong>Languages:</strong> English C1 Advanced (EF SET 65/100) &amp; French B1 (TCF Canada · NCLC 5 Speaking &amp; Listening).</li>
        </ul>
        <div class="ai-link-row">
          <a href="index.html#experience" class="ai-link-btn">View Experience →</a>
          <button type="button" class="ai-link-btn" data-ai-print>View / Download Resume</button>
        </div>
      `,
      plainText: "Jordan has school lab tech, programming club leadership, and retail experience (2023–Present), UCE (ICT), English C1, and French B1 (NCLC 5)."
    };
  }

  if (
    /(interview|hire him|contact jordan|reach jordan|email jordan|download.*resume|view.*resume|latest.*resume)/i.test(q) ||
    (!isGeneralKnowledgeAsk &&
      !/(encryption|smtp|imap|pop3|protocol|wifi|wi-fi|bluetooth|vpn|sql|database|file\s+format|adobe)/i.test(q) &&
      /(contact|email|phone|reach|linkedin|resume|schedule\s+a\s+call|profile\s+links?)/i.test(q))
  ) {
    const inviteSubject = encodeURIComponent("Interview Invitation — IT Support Specialist (Francophone Mobility)");
    const inviteBody = encodeURIComponent(
      "Hi Asiimwe Jordan Reign,\n\nWe reviewed your IT Support Specialist portfolio and would like to schedule an interview.\n\nRole:\nCompany:\nProposed Interview Times:\n\nBest regards,"
    );
    return {
      html: `
        <p>Reach <strong>Asiimwe Jordan Reign</strong> directly:</p>
        <ul>
          <li><strong>Email:</strong> <a href="mailto:${encodeURIComponent(cfg.email)}">${escapeHtml(cfg.email)}</a></li>
          ${cfg.phone ? `<li><strong>Phone:</strong> <a href="tel:${encodeURIComponent(cfg.phone)}">${escapeHtml(cfg.phone)}</a></li>` : ""}
          <li><strong>Target Location:</strong> Toronto, Ontario, Canada (open outside Quebec via C16)</li>
        </ul>
        <div class="ai-link-row">
          <a href="mailto:${encodeURIComponent(cfg.email)}?subject=${inviteSubject}&body=${inviteBody}" class="ai-link-btn ai-link-primary">Draft Interview Invite ✉</a>
          <button type="button" class="ai-link-btn" data-ai-copy-email>Copy Email</button>
          <button type="button" class="ai-link-btn" data-ai-print>View / Download Resume</button>
          <a href="${escapeHtml(cfg.linkedin)}" target="_blank" rel="noopener noreferrer" class="ai-link-btn">LinkedIn ↗</a>
          <a href="${escapeHtml(cfg.github)}" target="_blank" rel="noopener noreferrer" class="ai-link-btn">GitHub ↗</a>
        </div>
      `,
      plainText: `Email: ${cfg.email}, LinkedIn: ${cfg.linkedin}, GitHub: ${cfg.github}.`
    };
  }

  if (/\b(jordan|reign|asiimwe|he|him|his|candidate|applicant)\b/i.test(q)) {
    return {
      html: `
        <p>That specific detail about <strong>Asiimwe Jordan Reign</strong> isn't listed on his portfolio, and I never fabricate candidate details.</p>
        <p>Feel free to contact him directly at <a href="mailto:${encodeURIComponent(cfg.email)}">${escapeHtml(cfg.email)}</a> or inspect his full resume.</p>
        <div class="ai-link-row">
          <a href="mailto:${encodeURIComponent(cfg.email)}" class="ai-link-btn ai-link-primary">Email Jordan Directly ✉</a>
          <button type="button" class="ai-link-btn" data-ai-print>View / Download Resume</button>
        </div>
      `,
      plainText: `That specific detail about Jordan isn't listed on his portfolio. Please reach out to him at ${cfg.email}.`
    };
  }

  // Skip external search for short follow-ups when in offline fallback mode
  if (isConversationalFollowUp(text)) {
    return {
      html: `<p>Sure—let me know which specific part of Jordan's background, projects, credentials, or Canada's Francophone Mobility (Code C16) guide you'd like me to expand on!</p>`,
      plainText: "Let me know which part of Jordan's background, projects, credentials, or Francophone Mobility (C16) you'd like expanded."
    };
  }

  try {
    const webResult = await searchWebOnlineFn(text);
    if (webResult) return webResult;
  } catch (err) {
    console.warn("[Claire Web Search Fallback]", err);
  }

  return {
    html: `
      <p>I couldn't reach live online search right now, so here is a direct web search link for <strong>${escapeHtml(text)}</strong>—or feel free to ask anything about Jordan's resume, certs, projects, or Francophone Mobility (C16)!</p>
      <div class="ai-link-row">
        <a href="https://duckduckgo.com/?q=${encodeURIComponent(text)}" target="_blank" rel="noopener noreferrer" class="ai-link-btn">Search Online ↗</a>
        <a href="mailto:${encodeURIComponent(cfg.email)}" class="ai-link-btn">Email Jordan ✉</a>
      </div>
    `,
    plainText: `Could not reach online search. Provided a direct link to search for ${text}.`
  };
}
