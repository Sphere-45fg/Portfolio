/**
 * ============================================================================
 * ASIIMWE JORDAN REIGN — PORTFOLIO INTERACTIVITY
 * ============================================================================
 * - Hydrates candidate & project details from single-source `window.PROFILE_DATA`
 * - Zero unescaped `innerHTML` sinks (strict `HtmlSanitizer` + safe DOM APIs)
 * - Zero 404/405 console spam on GitHub Pages (uses shared `PortfolioBackend`)
 * - Native `<dialog>` modals (free WCAG focus trap + Escape handling)
 * - Accessible click/keyboard project media & explicit lightbox button
 * - Lite-YouTube privacy-enhanced facade (`youtube-nocookie.com`)
 * - Resilient Contact Form (SQLite backend, optional Formspree, or Gmail/Copy/Mailto)
 */

(function () {
  "use strict";

  const config = window.PORTFOLIO_CONFIG || {};
  const profile = window.PROFILE_DATA || {};
  const EMAIL_RE = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,24}$/;

  function esc(str) {
    if (window.HtmlSanitizer) return window.HtmlSanitizer.escapeHtml(str);
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function sanitize(html) {
    return window.HtmlSanitizer ? window.HtmlSanitizer.sanitizeHtml(html) : String(html || "");
  }

  /* --------------------------------------------------------------------------
     SINGLE-SOURCE PROJECT DETAILS & TERMINAL COMMANDS
     -------------------------------------------------------------------------- */
  const PROJECT_DETAILS = {};
  (profile.projects || []).forEach((p) => {
    PROJECT_DETAILS[p.id] = p;
  });

  const cand = profile.candidate || {};
  const contactData = { ...(profile.contact || {}), ...(config.contact || {}) };

  const TERMINAL_COMMANDS = {
    whoami: {
      cmd: "whoami --verbose",
      lines: [
        { key: "name:", val: cand.fullName || "Asiimwe Jordan Reign" },
        { key: "role:", val: cand.headline || "IT Support Specialist · Service Desk Analyst" },
        { key: "location:", val: contactData.location || "Toronto, Ontario, Canada" },
        { key: "tickets:", val: "250+ simulated service desk tickets resolved", cls: "term-ok" },
        { key: "strengths:", val: "Incident triage, AD/M365 admin, calm user empathy" },
        { key: "languages:", val: "English (C1 Advanced) · French (B1 / NCLC 5)" }
      ]
    },
    stack: {
      cmd: "skills --core",
      lines: [
        { key: "os:", val: "Windows 11, Linux, macOS, iOS, Android" },
        { key: "iam:", val: "Active Directory (AD DS), LDAP, GPO, RBAC" },
        { key: "cloud:", val: "Microsoft 365 Administration & Support" },
        { key: "network:", val: "TCP/IP, DNS, DHCP, CCNA & JNCIA-Junos study" },
        { key: "automation:", val: "Bash, Python (socket.getaddrinfo), PowerShell, Linux CLI" },
        { key: "ops:", val: "ServiceNow, Ticket Triage, RCA, Escalation, SLA" }
      ]
    },
    certs: {
      cmd: "certs --list",
      lines: [
        { prefix: "[✓]", val: "Google IT Support Professional Certificate", cls: "term-ok" },
        { prefix: "[✓]", val: "Microsoft IT Support Specialist", cls: "term-ok" },
        { prefix: "[✓]", val: "Google Cybersecurity Professional Certificate", cls: "term-ok" },
        { prefix: "[✓]", val: "Fortinet Network Security Expert (NSE) 1–3 (3 Credly badges)", cls: "term-ok" },
        { dim: "--- Active Study Track & 9 Specialized Courses ---" },
        { dim: "CompTIA A+/Net+/Sec+ study, MS-900/AZ-900 planned · JNCIA, CCNA (×3), Linux, Bash, Python" }
      ]
    },
    status: {
      cmd: "status --canada",
      lines: [
        { key: "availability:", val: "OPEN FOR INTERVIEWS (Seeking C16 Job Offer)", cls: "term-ok" },
        { key: "target_roles:", val: "IT Help Desk · IT Support Technician · Service Desk (NOC 22221)" },
        { key: "pathway:", val: "Francophone Mobility Program (LMIA-Exempt Code C16)" },
        { key: "french_test:", val: "TCF Canada | NCLC 5 Speaking & Listening" },
        { key: "goal:", val: "Qualifying Canadian job offer outside Quebec & employer-specific work permit" },
        { key: "contact:", val: contactData.email || "kimsoft132@gmail.com" }
      ]
    }
  };

  /* --------------------------------------------------------------------------
     TOAST UTILITY
     -------------------------------------------------------------------------- */
  let toastTimer = null;
  function showToast(message) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 3200);
  }

  /* --------------------------------------------------------------------------
     1. SAFE CONFIG HYDRATION (ZERO UNESCAPED innerHTML OR TEMPLATE ARTIFACTS)
     -------------------------------------------------------------------------- */
  function hydrateFromConfig() {
    // Portrait photo with graceful SVG monogram fallback
    const portraitImg = document.getElementById("profile-photo-img");
    if (portraitImg && config.profilePhoto) {
      const probe = new Image();
      probe.onload = () => {
        portraitImg.src = config.profilePhoto;
      };
      probe.onerror = () => {
        portraitImg.src = config.profileFallback || "assets/images/profile-placeholder.svg";
      };
      probe.src = config.profilePhoto;
    }

    // Contact email & phone (hide Phone card completely when phone is empty!)
    if (contactData.email) {
      document.querySelectorAll("[data-contact-email]").forEach((el) => {
        el.textContent = contactData.email;
        if (el.tagName === "A") el.href = `mailto:${encodeURIComponent(contactData.email)}`;
      });
    }

    const phoneCard = document.getElementById("contact-phone-card");
    const phoneEl = document.getElementById("contact-phone-display");
    const hasPhone = Boolean(contactData.phone && contactData.phone.trim());
    if (phoneCard) phoneCard.hidden = !hasPhone;
    if (phoneEl && hasPhone) {
      phoneEl.textContent = contactData.phone.trim();
      if (phoneEl.tagName === "A") {
        phoneEl.href = `tel:${contactData.phone.trim().replace(/[^\d+]/g, "")}`;
      }
    }

    // Profile links
    document.querySelectorAll("[data-profile-link]").forEach((link) => {
      const key = link.getAttribute("data-profile-link");
      const val = contactData[key];
      if (!val) return;
      link.href = key === "email" ? `mailto:${encodeURIComponent(val)}` : val;
    });

    // Certification verification links (safe DOM construction)
    const certs = config.certifications || {};
    document.querySelectorAll("[data-cert-id]").forEach((card) => {
      const id = card.getAttribute("data-cert-id");
      const certCfg = certs[id];
      const group = card.querySelector("[data-verify-group]");

      if (group && certCfg && Array.isArray(certCfg.verifyLinks) && certCfg.verifyLinks.length) {
        const brand = group.getAttribute("data-verify-brand");
        group.textContent = "";
        certCfg.verifyLinks.forEach((item) => {
          if (!item || !item.url || (window.HtmlSanitizer && !window.HtmlSanitizer.isSafeHref(item.url))) {
            return;
          }
          const a = document.createElement("a");
          a.href = item.url;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          a.className = "cert-verify-link is-live";
          if (brand === "credly") {
            const icon = document.createElement("img");
            icon.src = "assets/logos/credly.svg";
            icon.alt = "";
            icon.className = "btn-brand-icon";
            icon.width = 14;
            icon.height = 14;
            a.appendChild(icon);
          }
          const span = document.createElement("span");
          span.textContent = item.label || "Verify ↗";
          a.appendChild(span);
          group.appendChild(a);
        });
        return;
      }

      const link = card.querySelector("[data-verify-link]");
      if (!link || !certCfg || !certCfg.verifyUrl) return;
      if (window.HtmlSanitizer && !window.HtmlSanitizer.isSafeHref(certCfg.verifyUrl)) return;

      link.href = certCfg.verifyUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.classList.add("is-live");
    });

    // Project images and GitHub repo links (no dead template buttons)
    const projects = config.projects || {};
    Object.keys(projects).forEach((id) => {
      const pCfg = projects[id];
      const repoBtn = document.querySelector(`[data-project-repo="${id}"]`);
      if (repoBtn && pCfg.repoUrl) {
        repoBtn.href = pCfg.repoUrl;
        repoBtn.target = "_blank";
        repoBtn.rel = "noopener noreferrer";
        repoBtn.textContent = "GitHub Repo ↗";
      }
    });
  }

  /* --------------------------------------------------------------------------
     2. THEME TOGGLE (Light / Dark — Pre-paint handled by js/theme-init.js)
     -------------------------------------------------------------------------- */
  function initTheme() {
    const html = document.documentElement;
    const btn = document.getElementById("theme-toggle");
    if (!btn) return;

    btn.addEventListener("click", () => {
      const next = html.getAttribute("data-theme") === "dark" ? "light" : "dark";
      html.setAttribute("data-theme", next);
      try {
        localStorage.setItem("ajr-portfolio-theme", next);
      } catch {
        // Ignore storage restrictions
      }
      showToast(next === "dark" ? "Ops Dark Mode enabled" : "Light Mode enabled");
    });
  }

  /* --------------------------------------------------------------------------
     3. MOBILE MENU & SCROLL SPY
     -------------------------------------------------------------------------- */
  function initNavigation() {
    const toggle = document.getElementById("nav-toggle");
    const mobileNav = document.getElementById("mobile-nav");

    if (toggle && mobileNav) {
      toggle.addEventListener("click", () => {
        const isOpen = !mobileNav.hidden;
        mobileNav.hidden = isOpen;
        toggle.setAttribute("aria-expanded", String(!isOpen));
      });

      mobileNav.querySelectorAll("a").forEach((link) => {
        link.addEventListener("click", () => {
          mobileNav.hidden = true;
          toggle.setAttribute("aria-expanded", "false");
        });
      });
    }

    ["print-resume-btn", "mobile-print-btn"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("click", () => window.print());
    });

    const navLinks = Array.from(document.querySelectorAll(".nav-desktop a")).filter((a) => {
      const href = a.getAttribute("href") || "";
      return href.startsWith("#") && href.length > 1;
    });
    const sections = navLinks.map((a) => document.querySelector(a.getAttribute("href"))).filter(Boolean);

    if ("IntersectionObserver" in window && sections.length) {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              const id = entry.target.id;
              navLinks.forEach((a) => {
                a.classList.toggle("is-active", a.getAttribute("href") === `#${id}`);
              });
            }
          });
        },
        { rootMargin: "-30% 0px -55% 0px" }
      );
      sections.forEach((sec) => observer.observe(sec));
    }
  }

  /* --------------------------------------------------------------------------
     4. INTERACTIVE OPS TERMINAL
     -------------------------------------------------------------------------- */
  function initTerminal() {
    const output = document.getElementById("terminal-output");
    const tabs = document.querySelectorAll(".term-tab");
    if (!output || !tabs.length) return;

    function renderCommand(key) {
      const data = TERMINAL_COMMANDS[key] || TERMINAL_COMMANDS.whoami;
      output.textContent = "";

      const prompt = document.createElement("div");
      prompt.className = "term-prompt";
      prompt.append(
        document.createTextNode("jordan@toronto-it:~$ "),
        Object.assign(document.createElement("span"), { className: "term-cmd-text", textContent: data.cmd })
      );
      output.appendChild(prompt);

      data.lines.forEach((item) => {
        const line = document.createElement("div");
        line.className = "term-line";
        if (item.dim) {
          line.appendChild(Object.assign(document.createElement("span"), { className: "term-dim", textContent: item.dim }));
        } else if (item.prefix) {
          line.append(
            Object.assign(document.createElement("span"), { className: item.cls || "term-ok", textContent: item.prefix }),
            document.createTextNode(` ${item.val}`)
          );
        } else {
          const pad = " ".repeat(Math.max(1, 14 - item.key.length));
          line.append(
            Object.assign(document.createElement("span"), { className: "term-key", textContent: item.key }),
            document.createTextNode(pad)
          );
          if (item.cls) {
            line.appendChild(Object.assign(document.createElement("span"), { className: item.cls, textContent: item.val }));
          } else {
            line.appendChild(document.createTextNode(item.val));
          }
        }
        output.appendChild(line);
      });
    }

    tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        tabs.forEach((t) => {
          t.classList.remove("is-active");
          t.setAttribute("aria-selected", "false");
        });
        tab.classList.add("is-active");
        tab.setAttribute("aria-selected", "true");
        renderCommand(tab.getAttribute("data-cmd"));
      });
    });

    renderCommand("whoami");
  }

  /* --------------------------------------------------------------------------
     5. LIVE SKILL SEARCH FILTER
     -------------------------------------------------------------------------- */
  function initSkillSearch() {
    const input = document.getElementById("skill-search");
    const groups = document.querySelectorAll(".skill-group");
    const emptyState = document.getElementById("skill-search-empty");
    if (!input || !groups.length) return;

    input.addEventListener("input", () => {
      const query = input.value.trim().toLowerCase();
      let totalMatches = 0;

      groups.forEach((group) => {
        const tags = group.querySelectorAll(".skill-tag");
        let groupHasMatch = false;

        tags.forEach((tag) => {
          const isMatch = query !== "" && tag.textContent.toLowerCase().includes(query);
          tag.classList.toggle("is-match", isMatch);
          if (isMatch) {
            groupHasMatch = true;
            totalMatches += 1;
          }
        });

        const heading = group.querySelector("h3");
        if (heading && query !== "" && heading.textContent.toLowerCase().includes(query)) {
          groupHasMatch = true;
          totalMatches += 1;
        }

        group.classList.toggle("is-dimmed", query !== "" && !groupHasMatch);
      });

      if (emptyState) emptyState.hidden = !(query !== "" && totalMatches === 0);
    });
  }

  /* --------------------------------------------------------------------------
     6. PROJECT CASE STUDY MODAL & ACCESSIBLE IMAGE LIGHTBOX (<dialog>)
     -------------------------------------------------------------------------- */
  function initProjectModalAndLightbox() {
    const modal = document.getElementById("project-modal");
    const closeBtn = document.getElementById("modal-close");
    const doneBtn = document.getElementById("modal-done-btn");
    if (!modal) return;

    const categoryEl = document.getElementById("modal-category");
    const titleEl = document.getElementById("modal-title");
    const imgEl = document.getElementById("modal-image");
    const overviewEl = document.getElementById("modal-overview");
    const deliverablesEl = document.getElementById("modal-deliverables");
    const snippetEl = document.getElementById("modal-snippet");
    const techEl = document.getElementById("modal-tech");
    const repoLink = document.getElementById("modal-repo-link");

    let lastTrigger = null;

    function openProjectModal(projectId, trigger) {
      const details = PROJECT_DETAILS[projectId];
      if (!details) return;
      const pCfg = (config.projects && config.projects[projectId]) || {};

      lastTrigger = trigger || document.activeElement;
      categoryEl.textContent = details.category || "";
      titleEl.textContent = details.title || "";
      imgEl.src = pCfg.image || details.image || "";
      imgEl.alt = `${details.title} preview`;

      const modalImgWrap = imgEl.closest(".modal-image-wrap");
      if (modalImgWrap) {
        modalImgWrap.classList.toggle("is-real-screenshot", Boolean(pCfg.isRealScreenshot || details.isRealScreenshot));
      }

      overviewEl.textContent = details.overview || "";
      deliverablesEl.textContent = "";
      (details.deliverables || []).forEach((item) => {
        const li = document.createElement("li");
        li.textContent = item;
        deliverablesEl.appendChild(li);
      });

      snippetEl.textContent = details.snippet || "";
      techEl.textContent = "";
      (details.tech || []).forEach((t) => {
        const sp = document.createElement("span");
        sp.textContent = t;
        techEl.appendChild(sp);
      });

      const finalRepoUrl = pCfg.repoUrl || details.repoUrl || "";
      if (finalRepoUrl) {
        repoLink.hidden = false;
        repoLink.href = finalRepoUrl;
        repoLink.textContent =
          window.PortfolioI18n && window.PortfolioI18n.getLanguage() === "fr"
            ? "Ouvrir le dépôt GitHub ↗"
            : "Open GitHub Repository ↗";
      } else {
        repoLink.hidden = true;
      }

      if (window.PortfolioI18n && typeof window.PortfolioI18n.translateDom === "function") {
        window.PortfolioI18n.translateDom(modal);
      }

      if (!modal.open) modal.showModal();
      closeBtn.focus();
    }

    function closeProjectModal() {
      if (modal.open) modal.close();
      if (lastTrigger && typeof lastTrigger.focus === "function") lastTrigger.focus();
    }

    document.querySelectorAll("[data-open-project]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openProjectModal(btn.getAttribute("data-open-project"), btn);
      });
    });

    closeBtn.addEventListener("click", closeProjectModal);
    doneBtn.addEventListener("click", closeProjectModal);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeProjectModal();
    });
    modal.addEventListener("close", () => {
      if (lastTrigger && typeof lastTrigger.focus === "function") lastTrigger.focus();
    });

    // Accessible Full-Image Lightbox (<dialog>) + Keyboard-Accessible Project Media
    const lightbox = document.getElementById("image-lightbox-modal");
    const lightboxImg = document.getElementById("hover-lightbox-img");
    const lightboxTitle = document.getElementById("hover-lightbox-title");
    const lightboxClose = document.getElementById("lightbox-close-btn");
    let lightboxTrigger = null;

    function openLightbox(src, alt, title, trigger) {
      if (!lightbox || !lightboxImg || !lightboxTitle) return;
      lightboxTrigger = trigger || document.activeElement;
      lightboxImg.src = src;
      lightboxImg.alt = alt;
      lightboxTitle.textContent = title || "Full Project Preview";
      if (!lightbox.open) lightbox.showModal();
      if (lightboxClose) lightboxClose.focus();
    }

    if (lightbox) {
      if (lightboxClose) lightboxClose.addEventListener("click", () => lightbox.close());
      lightbox.addEventListener("click", (e) => {
        if (e.target === lightbox) lightbox.close();
      });
      lightbox.addEventListener("close", () => {
        if (lightboxTrigger && typeof lightboxTrigger.focus === "function") lightboxTrigger.focus();
      });
    }

    document.querySelectorAll(".project-card .project-media").forEach((media) => {
      const card = media.closest(".project-card");
      const projectId = card ? card.getAttribute("data-project-id") : null;
      const img = media.querySelector("img");
      const titleEl = card ? card.querySelector("h3") : null;
      const expandBtn = media.querySelector(".expand-btn");
      if (!img || !projectId) return;

      // Keyboard & pointer direct Case Study open
      media.addEventListener("click", (e) => {
        if (e.target.closest(".expand-btn")) return;
        openProjectModal(projectId, media);
      });
      media.addEventListener("keydown", (e) => {
        if (e.target.closest(".expand-btn")) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openProjectModal(projectId, media);
        }
      });

      if (expandBtn) {
        expandBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          openLightbox(
            img.currentSrc || img.src,
            img.alt || "",
            titleEl ? titleEl.textContent.trim() : "Project Screenshot",
            expandBtn
          );
        });
      }
    });
  }

  /* --------------------------------------------------------------------------
     7. COURSEWORK CATEGORY FILTER
     -------------------------------------------------------------------------- */
  function initCourseFilters() {
    const buttons = document.querySelectorAll("[data-course-filter]");
    const cards = document.querySelectorAll(".course-card");
    if (!buttons.length || !cards.length) return;

    buttons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const filter = btn.getAttribute("data-course-filter");
        buttons.forEach((b) => {
          const active = b === btn;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-pressed", String(active));
        });
        cards.forEach((card) => {
          const cat = card.getAttribute("data-course-category");
          card.hidden = filter !== "all" && cat !== filter;
        });
      });
    });
  }

  /* --------------------------------------------------------------------------
     8. COPY UTILITIES & RESILIENT CONTACT FORM
     -------------------------------------------------------------------------- */
  function initContactUtilities() {
    const email = contactData.email || "kimsoft132@gmail.com";

    document.querySelectorAll("[data-copy-email]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(email);
          showToast(`Copied ${email} to clipboard`);
        } catch {
          showToast(`Email: ${email}`);
        }
      });
    });

    document.querySelectorAll("[data-copy-text]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const text = btn.getAttribute("data-copy-text") || "";
        try {
          await navigator.clipboard.writeText(text);
          showToast(`Copied "${text}" to clipboard`);
        } catch {
          showToast(`Reference code: ${text}`);
        }
      });
    });

    document.querySelectorAll("[data-contact-email-cta]").forEach((link) => {
      const subject = "Francophone Mobility — IT Support Opportunity";
      link.href = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}`;
    });

    const form = document.getElementById("contact-form");
    const status = document.getElementById("form-status");
    const fallbackBox = document.getElementById("contact-fallback-actions");
    if (!form || !status) return;

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (fallbackBox) fallbackBox.hidden = true;

      const name = form.name.value.trim();
      const company = form.company.value.trim();
      const senderEmail = form.email.value.trim();
      const subject = form.subject.value.trim();
      const message = form.message.value.trim();
      const honeypot = form.website ? form.website.value.trim() : "";

      if (honeypot) {
        form.reset();
        status.textContent = "Message received. Thank you!";
        return;
      }

      if (!name || !senderEmail || !message) {
        status.textContent = "Please fill in your name, work email, and message.";
        status.classList.add("is-error");
        return;
      }

      if (!EMAIL_RE.test(senderEmail)) {
        status.textContent = "Please enter a valid email address (e.g. recruiter@company.com).";
        status.classList.add("is-error");
        form.email.focus();
        return;
      }

      status.classList.remove("is-error");

      // Path A: Cloudflare D1 or Local Python/SQLite backend
      const backend = window.PortfolioBackend ? await window.PortfolioBackend.detect() : { available: false };
      if (backend.available) {
        try {
          const base = window.PortfolioBackend.getApiBase();
          const res = await fetch(`${base}/api/inquiries`, {
            method: "POST",
            credentials: backend.isCrossOrigin ? "omit" : "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, company, email: senderEmail, subject, message, website: honeypot })
          });
          if (res.ok) {
            form.reset();
            status.textContent = `Message saved directly to Jordan's inbox! Thank you, ${name}.`;
            showToast("Message delivered to Jordan's Employer Inbox ✓");
            return;
          }
        } catch {
          // Fall through cleanly
        }
      }

      // Path B: Optional configured Formspree / Web3Forms HTTPS endpoint
      const formEndpoint = String(contactData.formEndpoint || "").trim();
      if (formEndpoint && /^https:\/\//i.test(formEndpoint)) {
        try {
          const res = await fetch(formEndpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({ name, company, email: senderEmail, subject, message })
          });
          if (res.ok) {
            form.reset();
            status.textContent = `Message sent directly to Jordan! Thank you, ${name}.`;
            showToast("Message delivered ✓");
            return;
          }
        } catch {
          // Fall through to resilient static delivery options
        }
      }

      // Path C: Resilient static-site delivery panel (Gmail Web + Default Mail App + Copy Message)
      const fullSubject = `[Portfolio] ${subject} — ${name}${company ? ` (${company})` : ""}`;
      const bodyText = [
        "Hi Asiimwe Jordan Reign,",
        "",
        message,
        "",
        "---",
        `From: ${name}${company ? ` | ${company}` : ""}`,
        `Reply-To: ${senderEmail}`
      ].join("\n");

      const mailtoUrl = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(fullSubject)}&body=${encodeURIComponent(bodyText)}`;
      const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email)}&su=${encodeURIComponent(fullSubject)}&body=${encodeURIComponent(bodyText)}`;

      status.textContent = `Ready to send to ${email} — choose your preferred delivery option below:`;

      if (fallbackBox) {
        const mailLink = fallbackBox.querySelector("[data-fallback-mailto]");
        const gmailLink = fallbackBox.querySelector("[data-fallback-gmail]");
        const copyBtn = fallbackBox.querySelector("[data-fallback-copy]");
        if (mailLink) mailLink.href = mailtoUrl;
        if (gmailLink) gmailLink.href = gmailUrl;
        if (copyBtn) {
          copyBtn.onclick = async () => {
            try {
              await navigator.clipboard.writeText(`To: ${email}\nSubject: ${fullSubject}\n\n${bodyText}`);
              showToast("Formatted message copied to clipboard ✓");
            } catch {
              showToast(`Email directly: ${email}`);
            }
          };
        }
        fallbackBox.hidden = false;
      } else {
        window.location.href = mailtoUrl;
      }
    });
  }

  /* --------------------------------------------------------------------------
     9. FRANCOPHONE MOBILITY CHECKLIST & LITE-YOUTUBE FACADE
     -------------------------------------------------------------------------- */
  function initEmployerChecklist() {
    const checkboxes = Array.from(document.querySelectorAll(".fm-step-checkbox"));
    const progressText = document.getElementById("fm-progress-text");
    const progressBar = document.getElementById("fm-progress-bar");
    if (!checkboxes.length || !progressText || !progressBar) return;

    function updateProgress() {
      const done = checkboxes.filter((cb) => cb.checked).length;
      const total = checkboxes.length;
      const pct = Math.round((done / total) * 100);
      const isFr = window.PortfolioI18n && window.PortfolioI18n.getLanguage() === "fr";
      progressText.textContent = isFr
        ? done === total
          ? `Les ${total} étapes consultées — prêt à embaucher !`
          : `${done} sur ${total} étapes consultées`
        : done === total
        ? `All ${total} steps reviewed — ready to hire!`
        : `${done} of ${total} steps reviewed`;
      progressBar.style.setProperty("--progress", `${pct}%`);
      const barTrack = progressBar.parentElement;
      if (barTrack) barTrack.setAttribute("aria-valuenow", String(pct));

      checkboxes.forEach((cb) => {
        const card = cb.closest(".step-card");
        if (card) card.classList.toggle("is-checked", cb.checked);
      });
    }

    checkboxes.forEach((cb) => cb.addEventListener("change", updateProgress));
    window.addEventListener("ajr:langchange", updateProgress);
    updateProgress();
  }

  function initLiteYouTube() {
    document.querySelectorAll(".lite-yt-facade[data-yt-id]").forEach((facade) => {
      const videoId = facade.getAttribute("data-yt-id");
      const title = facade.getAttribute("data-yt-title") || "YouTube video";
      const playBtn = facade.querySelector(".lite-yt-play");
      if (!videoId || !playBtn) return;

      function activate() {
        const iframe = document.createElement("iframe");
        iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?rel=0&autoplay=1`;
        iframe.title = title;
        iframe.allow =
          "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
        iframe.referrerPolicy = "strict-origin-when-cross-origin";
        iframe.allowFullscreen = true;
        facade.textContent = "";
        facade.appendChild(iframe);
      }

      playBtn.addEventListener("click", activate);
    });
  }

  /* --------------------------------------------------------------------------
     10. RESUME VIEWER MODAL (<dialog>) & PRIVACY-FRIENDLY ANALYTICS
     -------------------------------------------------------------------------- */
  function initResumeHub() {
    document.querySelectorAll("[data-edit-resume]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (window.ReignAuth) window.ReignAuth.openMfaFlow();
      });
    });

    if (!window.ResumeStore) return;

    function syncResumeLabels() {
      const current = window.ResumeStore.getCurrentVersion();
      const isFr = window.PortfolioI18n && window.PortfolioI18n.getLanguage() === "fr";
      document.querySelectorAll("[data-resume-live-label]").forEach((el) => {
        el.textContent = isFr
          ? `Voir / Télécharger le CV (v${current.versionNumber})`
          : `View / Download Resume (v${current.versionNumber})`;
      });
      document.querySelectorAll("[data-resume-slot-sub]").forEach((el) => {
        el.textContent = isFr
          ? `v${current.versionNumber} · Lire sur le site ou télécharger (PDF / .DOCX)`
          : `v${current.versionNumber} · Read on site or download (PDF / .DOCX)`;
      });
    }
    window.addEventListener("ajr:langchange", syncResumeLabels);

    async function pingAnalytics(eventName, detail = "") {
      if (!window.PortfolioBackend) return;
      const info = await window.PortfolioBackend.detect();
      if (!info.available) return;
      const base = window.PortfolioBackend.getApiBase();
      fetch(`${base}/api/analytics`, {
        method: "POST",
        credentials: info.isCrossOrigin ? "omit" : "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event: eventName, detail })
      }).catch(() => {});
    }

    if (document.body.classList.contains("page-fm")) {
      pingAnalytics("c16_view");
    }

    syncResumeLabels();
    window.ResumeStore.syncFromBackend().then((res) => {
      if (res && res.synced) syncResumeLabels();
    });

    const dlModal = document.getElementById("resume-download-modal");
    const dlClose = document.getElementById("resume-dl-close");
    const dlVersion = document.getElementById("resume-dl-version");
    const dlPreview = document.getElementById("resume-dl-preview");
    const dlUpdated = document.getElementById("resume-dl-updated");
    const dlPdfBtn = document.getElementById("resume-dl-pdf-btn");
    const dlDocBtn = document.getElementById("resume-dl-doc-btn");
    const dlPdfTopBtn = document.getElementById("resume-dl-pdf-top-btn");
    const dlDocTopBtn = document.getElementById("resume-dl-doc-top-btn");
    const viewToggleBtn = document.getElementById("resume-view-toggle-btn");
    let dlLastTrigger = null;

    function openDownloadModal(trigger) {
      pingAnalytics("resume_view");
      const current = window.ResumeStore.getCurrentVersion();
      if (!dlModal || !dlPreview) {
        window.ResumeStore.downloadAsPdfPrint(current);
        return;
      }
      dlLastTrigger = trigger || document.activeElement;
      dlModal.classList.remove("is-fullscreen-reader");
      const isFr = window.PortfolioI18n && window.PortfolioI18n.getLanguage() === "fr";
      if (viewToggleBtn) {
        viewToggleBtn.textContent = isFr ? "Afficher en pleine page ⤢" : "View Full-Page on Website ⤢";
      }
      dlVersion.textContent = isFr
        ? `Version active · v${current.versionNumber} (${current.label})`
        : `Current Active Version · v${current.versionNumber} (${current.label})`;
      dlUpdated.textContent = isFr
        ? `Enregistré : ${window.ResumeStore.formatTimestamp(current.savedAt)}`
        : `Saved: ${window.ResumeStore.formatTimestamp(current.savedAt)}`;
      // Always sanitize resume HTML before rendering
      dlPreview.innerHTML = sanitize(current.html);
      if (current.settings) {
        dlPreview.style.fontFamily = current.settings.fontFamily || "";
        dlPreview.style.lineHeight = current.settings.lineHeight || "1.45";
      }
      if (!dlModal.open) dlModal.showModal();
      if (dlClose) dlClose.focus();
    }

    function closeDownloadModal() {
      if (dlModal && dlModal.open) dlModal.close();
      if (dlModal) dlModal.classList.remove("is-fullscreen-reader");
    }

    function triggerPdfDownload() {
      pingAnalytics("resume_pdf");
      window.ResumeStore.downloadAsPdfPrint();
    }

    function triggerDocxDownload() {
      pingAnalytics("resume_doc");
      window.ResumeStore.downloadAsWordDocx();
      showToast("Downloaded genuine Word (.docx) resume.");
    }

    document.querySelectorAll("[data-download-resume]").forEach((btn) => {
      btn.addEventListener("click", () => openDownloadModal(btn));
    });

    if (viewToggleBtn && dlModal) {
      viewToggleBtn.addEventListener("click", () => {
        const isFull = dlModal.classList.toggle("is-fullscreen-reader");
        const isFr = window.PortfolioI18n && window.PortfolioI18n.getLanguage() === "fr";
        viewToggleBtn.textContent = isFull
          ? isFr
            ? "Vue aperçu compacte ⤡"
            : "Compact Preview View ⤡"
          : isFr
          ? "Afficher en pleine page ⤢"
          : "View Full-Page on Website ⤢";
      });
    }

    if (dlClose) dlClose.addEventListener("click", closeDownloadModal);
    if (dlModal) {
      dlModal.addEventListener("click", (e) => {
        if (e.target === dlModal) closeDownloadModal();
      });
      dlModal.addEventListener("close", () => {
        dlModal.classList.remove("is-fullscreen-reader");
        if (dlLastTrigger && typeof dlLastTrigger.focus === "function") dlLastTrigger.focus();
      });
    }
    if (dlPdfBtn) dlPdfBtn.addEventListener("click", triggerPdfDownload);
    if (dlPdfTopBtn) dlPdfTopBtn.addEventListener("click", triggerPdfDownload);
    if (dlDocBtn) dlDocBtn.addEventListener("click", triggerDocxDownload);
    if (dlDocTopBtn) dlDocTopBtn.addEventListener("click", triggerDocxDownload);

    window.openLatestResumeModal = openDownloadModal;

    window.addEventListener("storage", (e) => {
      if (e.key === "ajr-resume-versions-v2") syncResumeLabels();
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    hydrateFromConfig();
    initTheme();
    initNavigation();
    initTerminal();
    initSkillSearch();
    initProjectModalAndLightbox();
    initCourseFilters();
    initContactUtilities();
    initEmployerChecklist();
    initLiteYouTube();
    initResumeHub();
  });
})();
