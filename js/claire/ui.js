/**
 * Claire AI — Accessible ChatGPT-Style Widget UI
 * - Concise screen-reader status announcements (avoids raw HTML dumps).
 * - Privacy notice below composer reminding recruiters not to paste confidential data.
 * - Preserves cited URLs across multi-turn LLM history.
 */

import { getClaireConfig } from "./config.js";
import { escapeHtml, renderMarkdownSafe, renderSourcesStrip } from "./markdown.js";
import { generateSmartResponse } from "./glossary.js";
import { searchWebOnline } from "./search.js";
import { callLiveLLM, resolveLiveEndpoint } from "./llm.js";

export function mountClaireWidget() {
  if (document.getElementById("ai-consultant-root")) return;
  const cfg = getClaireConfig();

  const starterPrompts = cfg.isFmPage
    ? [
        { title: "English IT roles?", prompt: "Does the job need to be in French under Francophone Mobility?" },
        { title: "5 Employer steps", prompt: "What are the 5 steps for an employer to hire via Francophone Mobility C16?" },
        { title: "Define LMIA & NCLC 5", prompt: "What is an LMIA and what does NCLC 5 mean?" },
        { title: "Verify credentials", prompt: "Show all of Jordan's certification verification links" }
      ]
    : [
        { title: "Check job fit", prompt: "Check job fit — how can I paste a job description?" },
        { title: "Hire without LMIA", prompt: "How can a Canadian employer hire Jordan without an LMIA using Francophone Mobility?" },
        { title: "Explain any term", prompt: "Explain what AD DS, GPO, and RBAC are" },
        { title: "Verify credentials", prompt: "Show all of Jordan's certification verification links" }
      ];

  const root = document.createElement("div");
  root.id = "ai-consultant-root";
  root.className = "ai-widget";

  root.innerHTML = `
    <button
      type="button"
      class="ai-launcher"
      id="ai-launcher"
      aria-expanded="false"
      aria-controls="ai-panel"
      aria-label="Chat with ${escapeHtml(cfg.assistantName)}, Jordan's hiring assistant"
      title="Chat with ${escapeHtml(cfg.assistantName)}"
    >
      <svg class="ai-launcher-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 3a7 7 0 0 0-7 7c0 1.7.6 3.3 1.6 4.5L5.5 19.5l5-1.1A7 7 0 1 0 12 3z"></path>
        <path d="M12 7.5l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8.8-1.9z" fill="currentColor" stroke="none"></path>
      </svg>
      <span class="ai-launcher-status" aria-hidden="true"></span>
    </button>

    <section class="ai-panel" id="ai-panel" role="dialog" aria-label="Chat with ${escapeHtml(cfg.assistantName)}" hidden>
      <header class="ai-header">
        <div class="ai-header-id">
          <div class="ai-avatar" aria-hidden="true">C</div>
          <div>
            <h2>${escapeHtml(cfg.assistantName)}</h2>
            <p id="ai-status-text">${escapeHtml(cfg.assistantRole)} · Portfolio &amp; C16 Guide</p>
          </div>
        </div>

        <div class="ai-header-controls">
          <button type="button" class="ai-icon-btn" id="ai-reset-btn" title="New chat" aria-label="Start a new chat">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 20h9"></path>
              <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
            </svg>
          </button>
          <button type="button" class="ai-icon-btn" id="ai-close-btn" title="Close (Esc)" aria-label="Close chat">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>
      </header>

      <div class="ai-quickbar" aria-label="Quick profile and credential links">
        <a href="mailto:${encodeURIComponent(cfg.email)}" class="ai-quick-pill">Email</a>
        <a href="${escapeHtml(cfg.linkedin)}" target="_blank" rel="noopener noreferrer" class="ai-quick-pill">LinkedIn ↗</a>
        <a href="${escapeHtml(cfg.github)}" target="_blank" rel="noopener noreferrer" class="ai-quick-pill">GitHub ↗</a>
        <button type="button" class="ai-quick-pill" data-ai-prompt="Show all of Jordan's certification verification links">Certs</button>
      </div>

      <div class="ai-messages" id="ai-messages" role="log" aria-live="off"></div>
      <div class="sr-only" id="ai-sr-status" role="status" aria-live="polite"></div>

      <div class="ai-composer-wrap">
        <form class="ai-composer" id="ai-composer">
          <label for="ai-input" class="sr-only">Message ${escapeHtml(cfg.assistantName)}</label>
          <textarea
            id="ai-input"
            rows="1"
            maxlength="1200"
            placeholder="Ask ${escapeHtml(cfg.assistantName)} about Jordan, C16, or IT skills..."
            autocomplete="off"
          ></textarea>
          <button type="submit" class="ai-send-btn" id="ai-send-btn" aria-label="Send message" disabled>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
              <line x1="12" y1="19" x2="12" y2="5"></line>
              <polyline points="5 12 12 5 19 12"></polyline>
            </svg>
          </button>
        </form>
        <p class="ai-disclaimer">AI-assisted chat — please avoid pasting confidential company data.</p>
      </div>
    </section>
  `;

  document.body.appendChild(root);

  const launcher = document.getElementById("ai-launcher");
  const panel = document.getElementById("ai-panel");
  const closeBtn = document.getElementById("ai-close-btn");
  const resetBtn = document.getElementById("ai-reset-btn");
  const messagesEl = document.getElementById("ai-messages");
  const statusTextEl = document.getElementById("ai-status-text");
  const srStatus = document.getElementById("ai-sr-status");
  const composer = document.getElementById("ai-composer");
  const inputEl = document.getElementById("ai-input");
  const sendBtn = document.getElementById("ai-send-btn");

  let history = [];
  let isBusy = false;

  function syncSendButton() {
    sendBtn.disabled = isBusy || !inputEl.value.trim();
  }

  function saveHistory() {
    try {
      sessionStorage.setItem(cfg.storageKey, JSON.stringify(history.slice(-24)));
    } catch {
      // Ignore
    }
  }

  function loadHistory() {
    try {
      const raw = sessionStorage.getItem(cfg.storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) return parsed;
      }
    } catch {
      // Ignore
    }
    return [];
  }

  function renderWelcomeScreen() {
    const isFr = window.PortfolioI18n && window.PortfolioI18n.getLanguage() === "fr";
    const activeStarters = isFr
      ? cfg.isFmPage
        ? [
            { title: "Postes TI en anglais ?", prompt: "Le poste doit-il être en français dans le cadre de Mobilité francophone ?" },
            { title: "5 étapes employeur", prompt: "Quelles sont les 5 étapes pour embaucher via Mobilité francophone C16 ?" },
            { title: "Définir EIMT & NCLC 5", prompt: "Qu'est-ce qu'une EIMT et que signifie NCLC 5 ?" },
            { title: "Vérifier les diplômes", prompt: "Afficher tous les liens de vérification des certifications de Jordan" }
          ]
        : [
            { title: "Vérifier l'adéquation", prompt: "Comment puis-je comparer une description de poste avec le profil de Jordan ?" },
            { title: "Embaucher sans EIMT", prompt: "Comment un employeur canadien peut-il embaucher Jordan sans EIMT avec Mobilité francophone ?" },
            { title: "Expliquer un terme", prompt: "Explique ce que sont AD DS, GPO et RBAC" },
            { title: "Vérifier les diplômes", prompt: "Afficher tous les liens de vérification des certifications de Jordan" }
          ]
      : starterPrompts;

    const greeting = isFr ? `Bonjour, je suis ${cfg.assistantName}` : `Hi, I'm ${cfg.assistantName}`;
    const subline = isFr
      ? cfg.isFmPage
        ? "Posez-moi toute question sur Mobilité francophone (C16), les qualifications de Jordan ou le soutien TI."
        : "Posez-moi des questions sur le portfolio de Jordan, l'adéquation à un poste ou le guide canadien C16 sans EIMT."
      : cfg.isFmPage
      ? "Ask me anything about Francophone Mobility (C16), Jordan's qualifications, or IT troubleshooting."
      : "Ask me about Jordan's portfolio, check job-description fit, or explore Canada's LMIA-exempt C16 guide.";

    messagesEl.innerHTML = `
      <div class="ai-welcome" id="ai-welcome">
        <div class="ai-welcome-avatar" aria-hidden="true">C</div>
        <h3>${escapeHtml(greeting)}</h3>
        <p>${escapeHtml(subline)}</p>
        <div class="ai-starter-grid">
          ${activeStarters
            .map(
              (s) => `
            <button type="button" class="ai-starter-card" data-ai-prompt="${escapeHtml(s.prompt)}">
              <strong>${escapeHtml(s.title)}</strong>
              <span>${escapeHtml(s.prompt)}</span>
            </button>
          `
            )
            .join("")}
        </div>
      </div>
    `;
  }

  function appendMessageRow(role, html) {
    const welcome = document.getElementById("ai-welcome");
    if (welcome) welcome.remove();

    const row = document.createElement("div");
    row.className = `ai-msg ai-msg-${role}`;
    row.innerHTML =
      role === "bot"
        ? `<div class="ai-msg-avatar" aria-hidden="true">C</div><div class="ai-bubble">${html}</div>`
        : `<div class="ai-bubble">${html}</div>`;

    messagesEl.appendChild(row);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return row;
  }

  function bindDynamicActions(container) {
    container.querySelectorAll("[data-ai-copy-email]").forEach((btn) => {
      if (btn.dataset.bound) return;
      btn.dataset.bound = "1";
      btn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(cfg.email);
          btn.textContent = "Copied ✓";
          setTimeout(() => (btn.textContent = "Copy Email"), 2200);
        } catch {
          btn.textContent = cfg.email;
        }
      });
    });

    container.querySelectorAll("[data-ai-print]").forEach((btn) => {
      if (btn.dataset.bound) return;
      btn.dataset.bound = "1";
      btn.addEventListener("click", () => {
        closePanel();
        if (typeof window.openLatestResumeModal === "function") {
          window.openLatestResumeModal();
        } else {
          window.print();
        }
      });
    });
  }

  function renderAll() {
    messagesEl.innerHTML = "";
    if (!history.length) {
      renderWelcomeScreen();
      return;
    }
    history.forEach((entry) => appendMessageRow(entry.role, entry.html));
    bindDynamicActions(messagesEl);
  }

  async function sendUserMessage(text) {
    const cleaned = text.trim().slice(0, 1200);
    if (!cleaned || isBusy) return;

    isBusy = true;
    syncSendButton();

    const userHtml = `<p>${escapeHtml(cleaned).replace(/\n/g, "<br>")}</p>`;
    history.push({ role: "user", html: userHtml, plainText: cleaned });
    appendMessageRow("user", userHtml);
    saveHistory();

    const typing = document.createElement("div");
    typing.className = "ai-msg ai-msg-bot ai-typing";
    typing.innerHTML = `
      <div class="ai-msg-avatar" aria-hidden="true">C</div>
      <div class="ai-bubble"><span></span><span></span><span></span></div>
    `;
    messagesEl.appendChild(typing);
    messagesEl.scrollTop = messagesEl.scrollHeight;

    const llmTurns = history
      .filter((m) => m.plainText)
      .map((m) => ({
        role: m.role === "user" ? "user" : "assistant",
        content: m.plainText
      }));

    let botHtml = "";
    let botPlain = "";

    try {
      const endpoint = await resolveLiveEndpoint(cfg);
      if (endpoint.live) {
        const { reply, sources } = await callLiveLLM(llmTurns, cfg);
        const sourceRefs = (sources || [])
          .slice(0, 4)
          .map((s) => `${s.title || s.url}: ${s.url}`)
          .join("; ");
        // Preserve cited URLs in plainText so multi-turn memory retains them
        botPlain = sourceRefs ? `${reply}\n[Sources: ${sourceRefs}]` : reply;
        botHtml = renderMarkdownSafe(reply) + renderSourcesStrip(sources);
        if (statusTextEl) statusTextEl.textContent = `${cfg.assistantRole} · Live AI Connected`;
      } else {
        const smart = await generateSmartResponse(cleaned, cfg, searchWebOnline);
        botHtml = smart.html;
        botPlain = smart.plainText;
        if (statusTextEl) statusTextEl.textContent = `${cfg.assistantRole} · Grounded Local Mode`;
      }
    } catch (err) {
      console.warn("[Claire] Live AI unavailable — using grounded fallback:", err);
      const smart = await generateSmartResponse(cleaned, cfg, searchWebOnline);
      botHtml = smart.html;
      botPlain = smart.plainText;
      if (statusTextEl) {
        statusTextEl.textContent = `${cfg.assistantRole} · Local Fallback (Live AI offline)`;
      }
    }

    typing.remove();
    history.push({ role: "bot", html: botHtml, plainText: botPlain });
    const row = appendMessageRow("bot", botHtml);
    bindDynamicActions(row);
    saveHistory();

    if (srStatus) {
      const concise = botPlain.replace(/\[Sources:[\s\S]*$/, "").trim().slice(0, 220);
      srStatus.textContent = `${cfg.assistantName} replied: ${concise}`;
    }

    isBusy = false;
    syncSendButton();
    inputEl.focus();
  }

  function openPanel() {
    panel.hidden = false;
    launcher.setAttribute("aria-expanded", "true");
    launcher.classList.add("is-open");
    messagesEl.scrollTop = messagesEl.scrollHeight;
    setTimeout(() => inputEl.focus(), 60);
  }

  function closePanel() {
    panel.hidden = true;
    launcher.setAttribute("aria-expanded", "false");
    launcher.classList.remove("is-open");
  }

  launcher.addEventListener("click", () => {
    if (panel.hidden) openPanel();
    else closePanel();
  });

  closeBtn.addEventListener("click", closePanel);

  resetBtn.addEventListener("click", () => {
    try {
      sessionStorage.removeItem(cfg.storageKey);
    } catch {
      // Ignore
    }
    history = [];
    renderAll();
    inputEl.focus();
  });

  root.addEventListener("click", (e) => {
    const promptBtn = e.target.closest("[data-ai-prompt]");
    if (!promptBtn) return;
    const prompt = promptBtn.getAttribute("data-ai-prompt");
    if (prompt) sendUserMessage(prompt);
  });

  composer.addEventListener("submit", (e) => {
    e.preventDefault();
    const val = inputEl.value;
    if (!val.trim() || isBusy) return;
    inputEl.value = "";
    inputEl.style.height = "auto";
    syncSendButton();
    sendUserMessage(val);
  });

  inputEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      composer.dispatchEvent(new Event("submit", { cancelable: true }));
    }
  });

  inputEl.addEventListener("input", () => {
    inputEl.style.height = "auto";
    inputEl.style.height = `${Math.min(inputEl.scrollHeight, 128)}px`;
    syncSendButton();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !panel.hidden) {
      closePanel();
      launcher.focus();
    }
  });

  history = loadHistory();
  renderAll();
  syncSendButton();

  function syncClaireLanguage() {
    if (window.PortfolioI18n && typeof window.PortfolioI18n.translateDom === "function") {
      window.PortfolioI18n.translateDom(root);
    }
    if (!history.length) renderWelcomeScreen();
  }
  syncClaireLanguage();
  window.addEventListener("ajr:langchange", syncClaireLanguage);
}
