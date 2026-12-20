/**
 * ============================================================================
 * PORTFOLIO RUNTIME CONFIGURATION
 * ============================================================================
 * Candidate profile facts, credentials, projects, and experience are maintained
 * in a single source of truth: `data/profile.json` (synced to `js/profile-data.js`
 * via `npm run sync-data`).
 *
 * Use this file for deployment runtime toggles (headshot path, optional static
 * form endpoint, Cloudflare Worker proxy URL, and local backend toggle).
 */

window.PORTFOLIO_CONFIG = {
  // Never display developer "Template" badges on the live public portfolio
  showTemplateBadges: false,

  // Backend API Configuration:
  //   - On localhost/127.0.0.1: automatically prefers local Python+SQLite if running,
  //     and falls back cleanly to the live Cloudflare D1 Worker (`backendUrl`).
  //   - On GitHub Pages: connects directly to `backendUrl` (Cloudflare Worker + D1)
  //     with zero 404/405 console errors.
  enableLocalBackend: "auto",
  backendUrl: "https://portfolio-api.kimsoft132.workers.dev",

  // Personal Portrait Photo
  // Drop your headshot at: assets/images/profile-photo.jpg (4:5 or 1:1 ratio, < 80 KB)
  // Automatically falls back to the editorial AJR monogram SVG if absent.
  profilePhoto: "assets/images/profile-photo.jpg",
  profileFallback: "assets/images/profile-placeholder.svg",

  // Contact & Profile Links (synced with data/profile.json)
  contact: {
    email: "kimsoft132@gmail.com",
    phone: "",
    location: "Toronto, Ontario, Canada",
    linkedin: "https://www.linkedin.com/in/asiimwe-jordan-080859365",
    github: "https://github.com/sphere-45fg",
    portfolioUrl: "https://sphere-45fg.github.io/Portfolio/",
    // Optional: Paste a Formspree or Web3Forms HTTPS endpoint for direct static-site submissions
    formEndpoint: ""
  },

  // Certification Verification Links (Coursera & Credly)
  certifications: {
    "google-it-support": {
      verifyUrl: "https://coursera.org/share/f25d35bcea8f936ec98b258425bd80bb"
    },
    "microsoft-it-support": {
      verifyUrl: "https://coursera.org/share/95599fffd0abaa532d6e044167909d0e"
    },
    "google-cybersecurity": {
      verifyUrl: "https://coursera.org/share/1a7b0825fc43df4d9415c6b5477ecb54"
    },
    "fortinet-nse": {
      verifyLinks: [
        {
          label: "NSE 1 ↗",
          url: "https://www.credly.com/badges/3aec5c78-f469-4318-949f-42d2711700fb"
        },
        {
          label: "NSE 2 ↗",
          url: "https://www.credly.com/badges/947548be-b24b-4539-9973-95902b9828bf"
        },
        {
          label: "NSE 3 ↗",
          url: "https://www.credly.com/badges/79cde6c1-cc06-49ae-85c3-d946911eb7d3"
        }
      ]
    }
  },

  // Project Media & Repository Links
  projects: {
    "help-desk-ops": {
      image: "assets/images/project-helpdesk.webp",
      fallbackImage: "assets/images/project-helpdesk.jpg",
      isTemplateImage: false,
      repoUrl: "https://github.com/Sphere-45fg/Portfolio/blob/main/projects/helpdesk-runbook-sample.md",
      secondaryLabel: "View Runbook ↗"
    },
    "ad-m365-lab": {
      image: "assets/images/project-ad-m365.webp",
      fallbackImage: "assets/images/project-ad-m365.jpg",
      isTemplateImage: false,
      repoUrl: "https://github.com/Sphere-45fg/Portfolio/blob/main/projects/ad-m365-provisioning-lab.ps1",
      secondaryLabel: "PowerShell Script ↗"
    },
    "python-dns-resolver": {
      image: "assets/images/project-dns-resolver-real.png",
      fallbackImage: "assets/images/project-dns-resolver-real.png",
      isTemplateImage: false,
      isRealScreenshot: true,
      repoUrl: "https://github.com/Sphere-45fg/DNS-Resolver"
    },
    "linux-health-monitor": {
      image: "assets/images/project-linux-monitor-real.png",
      fallbackImage: "assets/images/project-linux-monitor-real.png",
      isTemplateImage: false,
      isRealScreenshot: true,
      repoUrl: "https://github.com/Sphere-45fg/System-Health-Checker"
    }
  },

  // ==========================================================================
  // LIVE LLM PROXY CONFIGURATION (Secrets stay strictly server-side!)
  // ==========================================================================
  // Deploy `api/cloudflare-worker.js` using `api/wrangler.jsonc` (Worker name:
  // `claire-portfolio-ai`). Model allowlist, system prompt, and API keys live
  // strictly on Cloudflare's edge — never in client-side JS.
  ai: {
    proxyUrl: "https://claire-portfolio-ai.kimsoft132.workers.dev",
    maxHistoryTurns: 12,
    turnstileSiteKey: ""
  }
};
