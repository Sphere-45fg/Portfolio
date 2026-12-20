/**
 * ============================================================================
 * REIGN RESUME STUDIO — MODERNIZED DOCUMENT EDITOR CONTROLLER
 * ============================================================================
 * Improvements implemented:
 * - Server-verified HttpOnly cookie + CSRF session guard (zero client MFA theater)
 * - Modern Selection/Range formatting engine (zero deprecated execCommand)
 * - Full snapshot Undo/Redo stack (Ctrl+Z undoes Replace All & insertions)
 * - Custom TreeWalker Range Find & Replace (zero non-standard window.find)
 * - Native <dialog> custom modals (zero native prompt() / confirm() calls)
 * - Strict HTML sanitization on load, paste, link insertion, and save
 * - Automatic unsaved draft recovery buffer
 * - Dynamic margin-aligned ruler, genuine .docx export, dark mode toggle,
 *   and zero third-party IP geolocation tracking (local Intl timezone only)
 */

(function () {
  "use strict";

  const DRAFT_KEY = "ajr-resume-draft-v2";
  let isDirty = false;
  let toastTimer = null;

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

  function showToast(msg) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = msg;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 3400);
  }

  /* --------------------------------------------------------------------------
     NATIVE <dialog> PROMPT & CONFIRM REPLACEMENTS (ZERO window.prompt/confirm)
     -------------------------------------------------------------------------- */
  function openPromptDialog({ title, label, placeholder = "", defaultValue = "", confirmText = "Apply", validate = null }) {
    return new Promise((resolve) => {
      const dialog = document.getElementById("editor-prompt-dialog");
      const titleEl = document.getElementById("prompt-dialog-title");
      const labelEl = document.getElementById("prompt-dialog-label");
      const inputEl = document.getElementById("prompt-dialog-input");
      const errEl = document.getElementById("prompt-dialog-error");
      const okBtn = document.getElementById("prompt-dialog-ok");
      const cancelBtn = document.getElementById("prompt-dialog-cancel");
      const form = document.getElementById("prompt-dialog-form");

      titleEl.textContent = title;
      labelEl.textContent = label;
      inputEl.placeholder = placeholder;
      inputEl.value = defaultValue;
      errEl.textContent = "";
      okBtn.textContent = confirmText;

      function cleanup(val) {
        form.onsubmit = null;
        cancelBtn.onclick = null;
        dialog.oncancel = null;
        if (dialog.open) dialog.close();
        resolve(val);
      }

      form.onsubmit = (e) => {
        e.preventDefault();
        const val = inputEl.value;
        if (typeof validate === "function") {
          const err = validate(val);
          if (err) {
            errEl.textContent = err;
            inputEl.focus();
            return;
          }
        }
        cleanup(val);
      };
      cancelBtn.onclick = () => cleanup(null);
      dialog.oncancel = (e) => {
        e.preventDefault();
        cleanup(null);
      };

      dialog.showModal();
      setTimeout(() => {
        inputEl.focus();
        inputEl.select();
      }, 20);
    });
  }

  function openConfirmDialog({ title, message, confirmText = "Confirm", danger = false }) {
    return new Promise((resolve) => {
      const dialog = document.getElementById("editor-confirm-dialog");
      const titleEl = document.getElementById("confirm-dialog-title");
      const msgEl = document.getElementById("confirm-dialog-message");
      const okBtn = document.getElementById("confirm-dialog-ok");
      const cancelBtn = document.getElementById("confirm-dialog-cancel");

      titleEl.textContent = title;
      msgEl.textContent = message;
      okBtn.textContent = confirmText;
      okBtn.classList.toggle("btn-danger", Boolean(danger));

      function cleanup(result) {
        okBtn.onclick = null;
        cancelBtn.onclick = null;
        dialog.oncancel = null;
        if (dialog.open) dialog.close();
        resolve(result);
      }

      okBtn.onclick = () => cleanup(true);
      cancelBtn.onclick = () => cleanup(false);
      dialog.oncancel = (e) => {
        e.preventDefault();
        cleanup(false);
      };

      dialog.showModal();
      setTimeout(() => okBtn.focus(), 20);
    });
  }

  async function initEditorApp() {
    const lockScreen = document.getElementById("editor-lock-screen");
    const lockMsg = document.getElementById("editor-lock-message");
    const appShell = document.getElementById("word-app");
    const unlockBtn = document.getElementById("unlock-mfa-btn");

    if (!window.ReignAuth || !window.ResumeStore) return;

    const backendInfo = window.PortfolioBackend
      ? await window.PortfolioBackend.detect()
      : { available: false };

    if (!backendInfo.available) {
      appShell.hidden = true;
      lockScreen.hidden = false;
      if (lockMsg) {
        lockMsg.innerHTML =
          "Could not connect to the Resume Studio backend right now. Please check your internet connection (or start <code>./start-portfolio.ps1</code> locally) and refresh.";
      }
      if (unlockBtn) unlockBtn.hidden = true;
      return;
    }

    async function checkAndMount() {
      const sess = await window.ReignAuth.refreshSession();
      if (sess) {
        lockScreen.hidden = true;
        appShell.hidden = false;
        mountWordWorkspace();
      } else {
        appShell.hidden = true;
        lockScreen.hidden = false;
        if (unlockBtn) unlockBtn.hidden = false;
      }
    }

    unlockBtn.addEventListener("click", () => {
      window.ReignAuth.openMfaFlow({
        onSuccess: async () => {
          await checkAndMount();
          showToast("Server MFA verified — welcome back, Reign!");
        }
      });
    });

    await checkAndMount();
  }

  let workspaceMounted = false;
  function mountWordWorkspace() {
    if (workspaceMounted) return;
    workspaceMounted = true;

    const appShell = document.getElementById("word-app");
    const canvas = document.getElementById("resume-canvas");
    const versionPill = document.getElementById("version-pill");
    const saveStateEl = document.getElementById("save-state");
    const statVersion = document.getElementById("stat-version");
    const statWords = document.getElementById("stat-words");
    const statChars = document.getElementById("stat-chars");
    const statPages = document.getElementById("stat-pages");

    const btnSave = document.getElementById("btn-save-version");
    const btnRollback = document.getElementById("btn-rollback-prev");
    const btnHistory = document.getElementById("btn-open-history");
    const btnExportPdf = document.getElementById("btn-export-pdf");
    const btnExportDoc = document.getElementById("btn-export-doc");
    const btnSignOut = document.getElementById("btn-sign-out");
    const btnTheme = document.getElementById("btn-editor-theme");

    const selBlockStyle = document.getElementById("sel-block-style");
    const selFontFamily = document.getElementById("sel-font-family");
    const selFontSize = document.getElementById("sel-font-size");
    const selLineHeight = document.getElementById("sel-line-height");
    const selMargins = document.getElementById("sel-margins");
    const selZoom = document.getElementById("sel-zoom");
    const inpForeColor = document.getElementById("inp-fore-color");
    const inpHiliteColor = document.getElementById("inp-hilite-color");

    const sheetWrap = document.getElementById("word-sheet-wrap");
    const ruler = document.getElementById("word-ruler");
    const findBar = document.getElementById("word-findbar");
    const findInput = document.getElementById("find-query");
    const replaceInput = document.getElementById("replace-query");
    const findStatus = document.getElementById("findbar-status");

    const draftBanner = document.getElementById("draft-recovery-banner");
    const btnRestoreDraft = document.getElementById("btn-restore-draft");
    const btnDiscardDraft = document.getElementById("btn-discard-draft");

    const historyDrawer = document.getElementById("history-drawer");
    const historyList = document.getElementById("history-list");

    /* ------------------------------------------------------------------------
       CUSTOM SNAPSHOT UNDO / REDO STACK (SUPPORTS REPLACE ALL & DOM EDITS)
       ------------------------------------------------------------------------ */
    const undoStack = [];
    const redoStack = [];
    const MAX_SNAPSHOTS = 60;
    let snapshotDebounce = null;
    let draftDebounce = null;

    function pushUndoSnapshot(force = false) {
      const snap = canvas.innerHTML;
      if (!force && undoStack.length && undoStack[undoStack.length - 1] === snap) return;
      undoStack.push(snap);
      if (undoStack.length > MAX_SNAPSHOTS) undoStack.shift();
      redoStack.length = 0;
    }

    function performUndo() {
      if (undoStack.length <= 1) {
        showToast("Nothing left to undo.");
        return;
      }
      const current = undoStack.pop();
      redoStack.push(current);
      canvas.innerHTML = sanitize(undoStack[undoStack.length - 1]);
      setDirty(true);
      updateCounts();
    }

    function performRedo() {
      if (!redoStack.length) {
        showToast("Nothing left to redo.");
        return;
      }
      const next = redoStack.pop();
      undoStack.push(next);
      canvas.innerHTML = sanitize(next);
      setDirty(true);
      updateCounts();
    }

    function saveDraftSnapshot() {
      try {
        localStorage.setItem(
          DRAFT_KEY,
          JSON.stringify({
            html: sanitize(canvas.innerHTML),
            settings: getCurrentSettings(),
            updatedAt: new Date().toISOString()
          })
        );
      } catch {
        // Ignore quota error for transient draft
      }
    }

    function clearDraftSnapshot() {
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        // Ignore
      }
      if (draftBanner) draftBanner.hidden = true;
    }

    function checkUnsavedDraft() {
      if (!draftBanner) return;
      try {
        const raw = localStorage.getItem(DRAFT_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && parsed.html && parsed.html !== canvas.innerHTML) {
          draftBanner.hidden = false;
          btnRestoreDraft.onclick = () => {
            pushUndoSnapshot(true);
            canvas.innerHTML = sanitize(parsed.html);
            applyPageSettings(parsed.settings);
            pushUndoSnapshot(true);
            setDirty(true);
            updateCounts();
            draftBanner.hidden = true;
            showToast("Recovered unsaved local draft.");
          };
          btnDiscardDraft.onclick = () => {
            clearDraftSnapshot();
            showToast("Discarded previous unsaved draft.");
          };
        }
      } catch {
        // Ignore
      }
    }

    function setDirty(dirty) {
      isDirty = dirty;
      saveStateEl.textContent = dirty ? "Unsaved changes" : "Saved";
      saveStateEl.classList.toggle("is-dirty", dirty);
      if (dirty) {
        clearTimeout(draftDebounce);
        draftDebounce = setTimeout(saveDraftSnapshot, 600);
      }
    }

    function syncRulerMargins(preset) {
      if (!ruler) return;
      ruler.classList.remove("ruler-narrow", "ruler-normal", "ruler-wide");
      ruler.classList.add(`ruler-${preset || "normal"}`);
    }

    function applyPageSettings(settings) {
      const s = { ...window.ResumeStore.DEFAULT_SETTINGS, ...(settings || {}) };
      canvas.style.fontFamily = s.fontFamily;
      canvas.style.lineHeight = s.lineHeight;
      canvas.classList.remove("margin-narrow", "margin-wide");
      if (s.marginPreset === "narrow") canvas.classList.add("margin-narrow");
      if (s.marginPreset === "wide") canvas.classList.add("margin-wide");
      syncRulerMargins(s.marginPreset);

      selFontFamily.value = s.fontFamily;
      selLineHeight.value = s.lineHeight;
      selMargins.value = s.marginPreset || "normal";
    }

    function getCurrentSettings() {
      return {
        fontFamily: selFontFamily.value,
        fontSize: selFontSize.value || "11pt",
        lineHeight: selLineHeight.value,
        marginPreset: selMargins.value
      };
    }

    function updateCounts() {
      const plain = (canvas.innerText || "").trim();
      const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
      const chars = plain.length;
      const pages = Math.max(1, Math.ceil(canvas.scrollHeight / 1056));
      statWords.textContent = `${words} words`;
      statChars.textContent = `${chars} characters`;
      statPages.textContent = `Est. ${pages} page${pages === 1 ? "" : "s"}`;
    }

    function syncVersionUI() {
      const state = window.ResumeStore.getState();
      const current = state.versions[state.currentIndex];
      versionPill.textContent = `v${current.versionNumber} · ${current.label}`;
      statVersion.textContent = `Active: v${current.versionNumber} (${current.label})`;
      btnRollback.disabled = state.currentIndex <= 0;
      const ownerSub = document.querySelector(".word-owner-sub");
      if (ownerSub && window.ReignAuth && window.ReignAuth.getSessionRemainingText) {
        const rem = window.ReignAuth.getSessionRemainingText();
        ownerSub.textContent = "";
        ownerSub.append(
          document.createTextNode("Signed in as "),
          Object.assign(document.createElement("strong"), { textContent: window.ReignAuth.AUTHORIZED_EMAIL }),
          document.createTextNode(rem ? ` (Server MFA · ${rem})` : " (Server MFA Verified)")
        );
      }
      renderHistoryList();
    }

    function loadActiveVersionIntoCanvas() {
      const current = window.ResumeStore.getCurrentVersion();
      canvas.innerHTML = sanitize(current.html);
      applyPageSettings(current.settings);
      undoStack.length = 0;
      redoStack.length = 0;
      pushUndoSnapshot(true);
      setDirty(false);
      syncVersionUI();
      updateCounts();
    }

    async function saveCurrentEdits() {
      const note = await openPromptDialog({
        title: "Save New Resume Version",
        label: "Optional version note",
        placeholder: "e.g. Tailored for Service Desk Analyst role",
        confirmText: "Save Live Version"
      });
      if (note === null) return;

      const cleanHtml = sanitize(canvas.innerHTML);
      canvas.innerHTML = cleanHtml;

      const opts = {
        label: note.trim() ? note.trim().slice(0, 32) : "Saved Edit",
        note: note.trim() || "Saved in Resume Studio",
        settings: getCurrentSettings()
      };

      try {
        const result = await window.ResumeStore.saveNewVersion(cleanHtml, opts);
        clearDraftSnapshot();
        setDirty(false);
        syncVersionUI();
        if (result.storageWarning) {
          showToast(`Saved v${result.version.versionNumber} to server (local browser storage near quota).`);
        } else {
          showToast(
            result.synced
              ? `Saved v${result.version.versionNumber} to live database — updated for all visitors!`
              : `Saved v${result.version.versionNumber} locally.`
          );
        }
      } catch (err) {
        showToast(err && err.message ? err.message : "Could not save resume version.");
      }
    }

    async function performQuickRollback() {
      if (isDirty) {
        const ok = await openConfirmDialog({
          title: "Discard Unsaved Edits?",
          message: "You have unsaved edits. Roll back to the previous saved version anyway?",
          confirmText: "Roll Back",
          danger: true
        });
        if (!ok) return;
      }
      const res = await window.ResumeStore.rollbackToIndex();
      if (!res.ok) {
        showToast(res.reason || "Already at the earliest version.");
        return;
      }
      clearDraftSnapshot();
      loadActiveVersionIntoCanvas();
      showToast(`Rolled back to v${res.version.versionNumber} (${res.version.label}).`);
    }

    function renderHistoryList() {
      const state = window.ResumeStore.getState();
      historyList.innerHTML = [...state.versions]
        .map((v, idx) => ({ v, idx }))
        .reverse()
        .map(({ v, idx }) => {
          const isCurrent = idx === state.currentIndex;
          return `
            <div class="history-item ${isCurrent ? "is-current" : ""}">
              <div class="history-item-top">
                <strong>v${esc(v.versionNumber)} — ${esc(v.label)}</strong>
                ${isCurrent ? `<span class="history-current-tag">CURRENT LIVE</span>` : ""}
              </div>
              <div class="history-meta">${esc(window.ResumeStore.formatTimestamp(v.savedAt))} · ${esc(v.note || "")}</div>
              <div class="history-item-actions">
                ${
                  isCurrent
                    ? `<button type="button" class="btn btn-ghost btn-xs" disabled>Active Version</button>`
                    : `<button type="button" class="btn btn-primary btn-xs" data-restore-idx="${idx}">Restore v${esc(v.versionNumber)}</button>`
                }
                <button type="button" class="btn btn-secondary btn-xs" data-pdf-idx="${idx}">PDF</button>
              </div>
            </div>
          `;
        })
        .join("");
    }

    /* ------------------------------------------------------------------------
       MODERN SELECTION & RANGE FORMATTING (ZERO DEPRECATED execCommand)
       ------------------------------------------------------------------------ */
    function getCanvasSelectionRange() {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return null;
      const range = sel.getRangeAt(0);
      if (!canvas.contains(range.commonAncestorContainer)) return null;
      return { sel, range };
    }

    function findClosestBlock(node) {
      let cur = node && node.nodeType === 3 ? node.parentElement : node;
      while (cur && cur !== canvas) {
        if (/^(H1|H2|H3|P|LI|DIV|TD|TH)$/.test(cur.tagName)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }

    function wrapInline(tagName, styleObj = null) {
      canvas.focus();
      const ctx = getCanvasSelectionRange();
      if (!ctx || ctx.range.collapsed) {
        showToast("Select text inside the document to apply inline formatting.");
        return;
      }
      pushUndoSnapshot();
      const { sel, range } = ctx;
      const ancestor =
        range.commonAncestorContainer.nodeType === 3
          ? range.commonAncestorContainer.parentElement
          : range.commonAncestorContainer;

      // Toggle unwrap if already inside the exact same formatting tag (without custom style)
      if (!styleObj && ancestor && ancestor.tagName === tagName.toUpperCase() && canvas.contains(ancestor)) {
        const parent = ancestor.parentNode;
        while (ancestor.firstChild) parent.insertBefore(ancestor.firstChild, ancestor);
        parent.removeChild(ancestor);
      } else {
        const wrapper = document.createElement(tagName);
        if (styleObj) Object.assign(wrapper.style, styleObj);
        const contents = range.extractContents();
        wrapper.appendChild(contents);
        range.insertNode(wrapper);
        const newRange = document.createRange();
        newRange.selectNodeContents(wrapper);
        sel.removeAllRanges();
        sel.addRange(newRange);
      }
      pushUndoSnapshot(true);
      setDirty(true);
      updateCounts();
    }

    function clearInlineFormatting() {
      canvas.focus();
      const ctx = getCanvasSelectionRange();
      if (!ctx || ctx.range.collapsed) return;
      pushUndoSnapshot();
      const text = ctx.range.toString();
      ctx.range.deleteContents();
      ctx.range.insertNode(document.createTextNode(text));
      pushUndoSnapshot(true);
      setDirty(true);
      updateCounts();
    }

    function applyBlockTag(tagName) {
      canvas.focus();
      const ctx = getCanvasSelectionRange();
      if (!ctx) return;
      const block = findClosestBlock(ctx.range.startContainer);
      if (!block || !block.parentNode || block.tagName === "LI") return;
      pushUndoSnapshot();
      const replacement = document.createElement(tagName.toLowerCase());
      replacement.innerHTML = sanitize(block.innerHTML);
      block.parentNode.replaceChild(replacement, block);
      const r = document.createRange();
      r.selectNodeContents(replacement);
      r.collapse(false);
      ctx.sel.removeAllRanges();
      ctx.sel.addRange(r);
      pushUndoSnapshot(true);
      setDirty(true);
      updateCounts();
    }

    function applyBlockAlign(alignValue) {
      canvas.focus();
      const ctx = getCanvasSelectionRange();
      if (!ctx) return;
      const block = findClosestBlock(ctx.range.startContainer);
      if (!block) return;
      pushUndoSnapshot();
      block.style.textAlign = alignValue;
      pushUndoSnapshot(true);
      setDirty(true);
    }

    function toggleList(listTag) {
      canvas.focus();
      const ctx = getCanvasSelectionRange();
      if (!ctx) return;
      const block = findClosestBlock(ctx.range.startContainer);
      if (!block || !block.parentNode) return;
      pushUndoSnapshot();
      if (block.tagName === "LI" && block.parentElement && /^(UL|OL)$/.test(block.parentElement.tagName)) {
        const list = block.parentElement;
        const p = document.createElement("p");
        p.innerHTML = sanitize(block.innerHTML);
        list.parentNode.insertBefore(p, list.nextSibling);
        block.remove();
        if (!list.children.length) list.remove();
      } else {
        const list = document.createElement(listTag.toLowerCase());
        const li = document.createElement("li");
        li.innerHTML = sanitize(block.innerHTML || "List item");
        list.appendChild(li);
        block.parentNode.replaceChild(list, block);
      }
      pushUndoSnapshot(true);
      setDirty(true);
      updateCounts();
    }

    function insertSafeHtmlAtCaret(rawHtml) {
      canvas.focus();
      const clean = sanitize(rawHtml);
      pushUndoSnapshot();
      const ctx = getCanvasSelectionRange();
      const tpl = document.createElement("template");
      tpl.innerHTML = clean;
      const frag = tpl.content;
      if (ctx) {
        ctx.range.deleteContents();
        ctx.range.insertNode(frag);
      } else {
        canvas.appendChild(frag);
      }
      pushUndoSnapshot(true);
      setDirty(true);
      updateCounts();
    }

    /* ------------------------------------------------------------------------
       RIBBON CONTROLS
       ------------------------------------------------------------------------ */
    document.querySelectorAll(".rib-btn[data-cmd]").forEach((btn) => {
      btn.addEventListener("mousedown", (e) => e.preventDefault());
      btn.addEventListener("click", () => {
        const cmd = btn.getAttribute("data-cmd");
        if (cmd === "undo") performUndo();
        else if (cmd === "redo") performRedo();
        else if (cmd === "bold") wrapInline("strong");
        else if (cmd === "italic") wrapInline("em");
        else if (cmd === "underline") wrapInline("u");
        else if (cmd === "strikeThrough") wrapInline("s");
        else if (cmd === "superscript") wrapInline("sup");
        else if (cmd === "removeFormat") clearInlineFormatting();
        else if (cmd === "justifyLeft") applyBlockAlign("left");
        else if (cmd === "justifyCenter") applyBlockAlign("center");
        else if (cmd === "justifyRight") applyBlockAlign("right");
        else if (cmd === "justifyFull") applyBlockAlign("justify");
        else if (cmd === "insertUnorderedList") toggleList("UL");
        else if (cmd === "insertOrderedList") toggleList("OL");
      });
    });

    selBlockStyle.addEventListener("change", () => applyBlockTag(selBlockStyle.value));

    selFontFamily.addEventListener("change", () => {
      canvas.style.fontFamily = selFontFamily.value;
      setDirty(true);
    });

    selFontSize.addEventListener("change", () => {
      canvas.style.fontSize = selFontSize.value;
      setDirty(true);
      updateCounts();
    });

    selLineHeight.addEventListener("change", () => {
      canvas.style.lineHeight = selLineHeight.value;
      setDirty(true);
      updateCounts();
    });

    selMargins.addEventListener("change", () => {
      canvas.classList.remove("margin-narrow", "margin-wide");
      if (selMargins.value === "narrow") canvas.classList.add("margin-narrow");
      if (selMargins.value === "wide") canvas.classList.add("margin-wide");
      syncRulerMargins(selMargins.value);
      setDirty(true);
      updateCounts();
    });

    selZoom.addEventListener("change", () => {
      const z = Number(selZoom.value) || 1;
      sheetWrap.style.transform = `scale(${z})`;
    });

    inpForeColor.addEventListener("change", () => wrapInline("span", { color: inpForeColor.value }));
    inpHiliteColor.addEventListener("change", () =>
      wrapInline("span", { backgroundColor: inpHiliteColor.value })
    );

    document.getElementById("btn-insert-link").addEventListener("click", async () => {
      const ctx = getCanvasSelectionRange();
      const selectedText = ctx ? ctx.range.toString().trim() : "";
      const url = await openPromptDialog({
        title: "Insert Hyperlink",
        label: "Destination URL (https://, http://, or mailto: only)",
        placeholder: "https://github.com/sphere-45fg",
        defaultValue: "https://",
        confirmText: "Insert Link",
        validate: (v) =>
          window.HtmlSanitizer && window.HtmlSanitizer.isSafeHref(v)
            ? null
            : "URL must start with https://, http://, or mailto: (javascript: links are blocked)."
      });
      if (!url) return;
      const safeUrl = url.trim();
      const label = selectedText || safeUrl.replace(/^https?:\/\//i, "");
      insertSafeHtmlAtCaret(
        `<a href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`
      );
    });

    document.getElementById("btn-insert-hr").addEventListener("click", () => {
      insertSafeHtmlAtCaret('<hr class="doc-divider">');
    });

    document.getElementById("btn-insert-section").addEventListener("click", async () => {
      const title = await openPromptDialog({
        title: "Insert Resume Section",
        label: "Section heading",
        placeholder: "AWARDS & ACHIEVEMENTS",
        confirmText: "Insert Section",
        validate: (v) => (v.trim() ? null : "Section heading cannot be empty.")
      });
      if (!title) return;
      insertSafeHtmlAtCaret(
        `<h2>${esc(title.trim().toUpperCase())}</h2><ul><li>Describe your measurable achievement or technical responsibility here.</li></ul>`
      );
    });

    document.getElementById("btn-insert-table").addEventListener("click", () => {
      insertSafeHtmlAtCaret(
        `<table><tbody><tr><td><strong>Category / Role</strong></td><td>Details / Dates</td></tr><tr><td>Item 1</td><td>Description</td></tr></tbody></table><p><br></p>`
      );
    });

    document.getElementById("btn-toggle-ruler").addEventListener("click", () => {
      ruler.hidden = !ruler.hidden;
    });

    // Strict paste sanitization (prevents pasting scripts / inline event handlers from Word or web)
    canvas.addEventListener("paste", (e) => {
      e.preventDefault();
      const htmlData = e.clipboardData && e.clipboardData.getData("text/html");
      const textData = (e.clipboardData && e.clipboardData.getData("text/plain")) || "";
      if (htmlData) {
        insertSafeHtmlAtCaret(sanitize(htmlData));
      } else if (textData) {
        insertSafeHtmlAtCaret(`<p>${esc(textData).replace(/\r?\n/g, "<br>")}</p>`);
      }
    });

    /* ------------------------------------------------------------------------
       STANDARDS-COMPLIANT FIND & REPLACE (TREEWALKER + RANGE, UNDOABLE)
       ------------------------------------------------------------------------ */
    let findCursorIndex = -1;

    function collectMatches(query) {
      const matches = [];
      if (!query) return matches;
      const lowerQ = query.toLowerCase();
      const walker = document.createTreeWalker(canvas, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        const text = node.nodeValue || "";
        const lowerT = text.toLowerCase();
        let pos = 0;
        while ((pos = lowerT.indexOf(lowerQ, pos)) !== -1) {
          matches.push({ node, start: pos, end: pos + query.length });
          pos += query.length;
        }
      }
      return matches;
    }

    function toggleFindBar(forceOpen) {
      findBar.hidden = typeof forceOpen === "boolean" ? !forceOpen : !findBar.hidden;
      if (!findBar.hidden) {
        findCursorIndex = -1;
        findInput.focus();
        findInput.select();
      }
    }

    document.getElementById("btn-toggle-find").addEventListener("click", () => toggleFindBar());
    document.getElementById("btn-close-find").addEventListener("click", () => toggleFindBar(false));

    document.getElementById("btn-find-next").addEventListener("click", () => {
      const q = findInput.value;
      const matches = collectMatches(q);
      if (!matches.length) {
        findStatus.textContent = q ? `No matches for "${q}"` : "";
        return;
      }
      findCursorIndex = (findCursorIndex + 1) % matches.length;
      const m = matches[findCursorIndex];
      const range = document.createRange();
      range.setStart(m.node, m.start);
      range.setEnd(m.node, m.end);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      if (m.node.parentElement && m.node.parentElement.scrollIntoView) {
        m.node.parentElement.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      findStatus.textContent = `Match ${findCursorIndex + 1} of ${matches.length}`;
    });

    document.getElementById("btn-replace-all").addEventListener("click", () => {
      const findVal = findInput.value;
      const repVal = replaceInput.value;
      if (!findVal) return;

      pushUndoSnapshot();
      const walker = document.createTreeWalker(canvas, NodeFilter.SHOW_TEXT);
      const nodes = [];
      let n;
      while ((n = walker.nextNode())) nodes.push(n);

      let count = 0;
      const regex = new RegExp(findVal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
      nodes.forEach((textNode) => {
        const val = textNode.nodeValue || "";
        const m = val.match(regex);
        if (m) {
          count += m.length;
          textNode.nodeValue = val.replace(regex, repVal);
        }
      });

      if (count > 0) {
        pushUndoSnapshot(true);
        setDirty(true);
        updateCounts();
        findStatus.textContent = `Replaced ${count} occurrence${count === 1 ? "" : "s"} (Ctrl+Z to undo)`;
      } else {
        findStatus.textContent = `No matches for "${findVal}"`;
      }
    });

    /* ------------------------------------------------------------------------
       DRAWERS WITH INERT BACKGROUND & FOCUS RESTORE
       ------------------------------------------------------------------------ */
    let activeDrawerTrigger = null;

    function openDrawer(drawerEl, triggerEl) {
      activeDrawerTrigger = triggerEl || document.activeElement;
      drawerEl.hidden = false;
      if (appShell) appShell.inert = true;
      const closeBtn = drawerEl.querySelector("button");
      if (closeBtn) closeBtn.focus();
    }

    function closeDrawer(drawerEl) {
      drawerEl.hidden = true;
      if (appShell) appShell.inert = false;
      if (activeDrawerTrigger && typeof activeDrawerTrigger.focus === "function") {
        activeDrawerTrigger.focus();
      }
      activeDrawerTrigger = null;
    }

    btnSave.addEventListener("click", saveCurrentEdits);
    btnRollback.addEventListener("click", performQuickRollback);

    btnHistory.addEventListener("click", () => {
      renderHistoryList();
      openDrawer(historyDrawer, btnHistory);
    });
    document.getElementById("btn-close-history").addEventListener("click", () => closeDrawer(historyDrawer));
    document.getElementById("history-backdrop").addEventListener("click", () => closeDrawer(historyDrawer));

    historyList.addEventListener("click", async (e) => {
      const restoreBtn = e.target.closest("[data-restore-idx]");
      if (restoreBtn) {
        const idx = Number(restoreBtn.getAttribute("data-restore-idx"));
        const res = await window.ResumeStore.rollbackToIndex(idx);
        if (res.ok) {
          clearDraftSnapshot();
          loadActiveVersionIntoCanvas();
          closeDrawer(historyDrawer);
          showToast(`Restored v${res.version.versionNumber} as your active live resume!`);
        }
        return;
      }

      const pdfBtn = e.target.closest("[data-pdf-idx]");
      if (pdfBtn) {
        const idx = Number(pdfBtn.getAttribute("data-pdf-idx"));
        const state = window.ResumeStore.getState();
        if (state.versions[idx]) window.ResumeStore.downloadAsPdfPrint(state.versions[idx]);
      }
    });

    document.getElementById("btn-reset-original").addEventListener("click", async () => {
      const ok = await openConfirmDialog({
        title: "Reset to Original Resume (v1)?",
        message: "Restore the Original Resume (v1) as the current active version?",
        confirmText: "Restore v1"
      });
      if (!ok) return;
      const res = await window.ResumeStore.rollbackToIndex(0);
      if (res.ok) {
        clearDraftSnapshot();
        loadActiveVersionIntoCanvas();
        closeDrawer(historyDrawer);
        showToast("Restored Original Resume (v1) as active version.");
      }
    });

    /* ------------------------------------------------------------------------
       EMPLOYER INBOX & ANALYTICS DRAWER
       ------------------------------------------------------------------------ */
    const inboxDrawer = document.getElementById("inbox-drawer");
    const inboxList = document.getElementById("inbox-list");
    const btnOpenInbox = document.getElementById("btn-open-inbox");

    async function loadEmployerInbox() {
      if (!inboxList) return;
      inboxList.innerHTML = `<p class="history-meta">Loading Employer Inbox &amp; analytics…</p>`;
      try {
        const info = window.PortfolioBackend ? await window.PortfolioBackend.detect() : { available: false };
        if (!info.available) throw new Error("Backend unavailable");
        const headers =
          window.ReignAuth && typeof window.ReignAuth.getAuthHeaders === "function"
            ? window.ReignAuth.getAuthHeaders(false)
            : {};
        const res = await fetch(`${info.base}/api/inquiries`, {
          credentials: info.isCrossOrigin ? "omit" : "same-origin",
          headers
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const stats = data.analytics || {};
        const items = data.inquiries || [];

        const alertActionHtml =
          info.mode === "cloudflare-d1"
            ? `<div class="history-item-actions"><button type="button" class="btn btn-secondary btn-xs" id="btn-test-phone-alert">Send Test Phone Alert</button></div>`
            : "";

        const statsHtml = `
          <div class="history-item is-current">
            <div class="history-item-top"><strong>Live Portfolio Analytics (${esc(info.mode === "cloudflare-d1" ? "Cloudflare D1" : "Local SQLite")})</strong></div>
            <div class="history-meta">
              Resume Views: <strong>${esc(stats.resume_view || 0)}</strong> ·
              PDF Downloads: <strong>${esc(stats.resume_pdf || 0)}</strong> ·
              DOCX Downloads: <strong>${esc(stats.resume_doc || 0)}</strong> ·
              C16 Guide Views: <strong>${esc(stats.c16_view || 0)}</strong>
            </div>
            ${alertActionHtml}
          </div>
        `;

        const inboxHtml = items.length
          ? items
              .map(
                (m) => `
              <div class="history-item">
                <div class="history-item-top">
                  <strong>${esc(m.name)}${m.company ? ` (${esc(m.company)})` : ""}</strong>
                </div>
                <div class="history-meta">${esc(m.subject)} · ${esc(window.ResumeStore.formatTimestamp(m.created_at))}</div>
                <p class="inbox-message-body">${esc(m.message)}</p>
                <div class="history-item-actions">
                  <a href="mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent("Re: " + m.subject)}" class="btn btn-primary btn-xs">Reply to ${esc(m.email)} ✉</a>
                </div>
              </div>
            `
              )
              .join("")
          : `<div class="history-item"><strong>No inquiries yet</strong><p class="history-meta">Messages submitted through your portfolio Contact form will appear here.</p></div>`;

        inboxList.innerHTML = statsHtml + inboxHtml;
        const testAlertBtn = document.getElementById("btn-test-phone-alert");
        if (testAlertBtn) {
          testAlertBtn.onclick = async () => {
            testAlertBtn.disabled = true;
            testAlertBtn.textContent = "Sending…";
            try {
              const r = await fetch(`${info.base}/api/notifications/test`, {
                method: "POST",
                credentials: info.isCrossOrigin ? "omit" : "same-origin",
                headers: window.ReignAuth.getAuthHeaders(true),
                body: "{}"
              });
              const j = await r.json().catch(() => ({}));
              if (r.ok && j.ok) showToast("Test push alert sent to your phone!");
              else showToast(j.error || "Could not send test alert.");
            } catch {
              showToast("Could not reach notification endpoint.");
            } finally {
              testAlertBtn.disabled = false;
              testAlertBtn.textContent = "Send Test Phone Alert";
            }
          };
        }
      } catch (err) {
        inboxList.innerHTML = `<div class="history-item"><strong>Could not load Employer Inbox</strong><p class="history-meta">${esc(String(err))}</p></div>`;
      }
    }

    if (btnOpenInbox && inboxDrawer) {
      btnOpenInbox.addEventListener("click", () => {
        openDrawer(inboxDrawer, btnOpenInbox);
        loadEmployerInbox();
      });
      document.getElementById("btn-close-inbox").addEventListener("click", () => closeDrawer(inboxDrawer));
      document.getElementById("inbox-backdrop").addEventListener("click", () => closeDrawer(inboxDrawer));
    }

    if (btnTheme) {
      btnTheme.addEventListener("click", () => {
        const html = document.documentElement;
        const next = html.getAttribute("data-theme") === "dark" ? "light" : "dark";
        html.setAttribute("data-theme", next);
        try {
          localStorage.setItem("ajr-portfolio-theme", next);
        } catch {
          // Ignore
        }
        showToast(next === "dark" ? "Dark Mode enabled" : "Light Mode enabled");
      });
    }

    btnExportPdf.addEventListener("click", () => {
      const current = window.ResumeStore.getCurrentVersion();
      window.ResumeStore.downloadAsPdfPrint({
        ...current,
        html: sanitize(canvas.innerHTML),
        settings: getCurrentSettings()
      });
    });

    btnExportDoc.addEventListener("click", () => {
      const current = window.ResumeStore.getCurrentVersion();
      window.ResumeStore.downloadAsWordDocx({
        ...current,
        html: sanitize(canvas.innerHTML),
        settings: getCurrentSettings()
      });
      showToast("Downloaded genuine Word (.docx) copy of your resume.");
    });

    btnSignOut.addEventListener("click", async () => {
      if (isDirty) {
        const ok = await openConfirmDialog({
          title: "Sign Out With Unsaved Edits?",
          message: "You have unsaved edits. Sign out and return to the portfolio anyway?",
          confirmText: "Sign Out",
          danger: true
        });
        if (!ok) return;
      }
      await window.ReignAuth.clearSession();
      window.location.href = "index.html";
    });

    /* ------------------------------------------------------------------------
       LIVE TRACKING & KEYBOARD SHORTCUTS
       ------------------------------------------------------------------------ */
    canvas.addEventListener("input", () => {
      setDirty(true);
      updateCounts();
      clearTimeout(snapshotDebounce);
      snapshotDebounce = setTimeout(() => pushUndoSnapshot(), 450);
    });

    document.addEventListener("keydown", (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveCurrentEdits();
      } else if (mod && e.key.toLowerCase() === "f") {
        e.preventDefault();
        toggleFindBar(true);
      } else if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        performUndo();
      } else if (mod && (e.key.toLowerCase() === "y" || (e.shiftKey && e.key.toLowerCase() === "z"))) {
        e.preventDefault();
        performRedo();
      } else if (e.key === "Escape") {
        if (!historyDrawer.hidden) closeDrawer(historyDrawer);
        if (inboxDrawer && !inboxDrawer.hidden) closeDrawer(inboxDrawer);
        if (!findBar.hidden) toggleFindBar(false);
      }
    });

    window.addEventListener("beforeunload", (e) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    });

    /* ------------------------------------------------------------------------
       LOCAL-ONLY WELCOME DIALOG (ZERO EXTERNAL IP GEOLOCATION TRACKING)
       ------------------------------------------------------------------------ */
    function showWelcomePopupIfFresh() {
      if (!window.ReignAuth || !window.ReignAuth.consumeWelcomeFlag()) return;

      const welcomeDialog = document.getElementById("welcome-reign-modal");
      const welcomeTitle = document.getElementById("welcome-reign-title");
      const welcomeTzPill = document.getElementById("welcome-tz-pill");
      const welcomeVer = document.getElementById("welcome-version-label");
      const startBtn = document.getElementById("welcome-start-btn");
      if (!welcomeDialog) return;

      const current = window.ResumeStore.getCurrentVersion();
      if (welcomeVer) welcomeVer.textContent = `v${current.versionNumber} · ${current.label}`;

      const now = new Date();
      const hour = now.getHours();
      const greeting =
        hour >= 5 && hour < 12
          ? "Good morning, Reign!"
          : hour >= 12 && hour < 17
          ? "Good afternoon, Reign!"
          : hour >= 17 && hour < 22
          ? "Good evening, Reign!"
          : "Good night, Reign!";
      const tz =
        (Intl.DateTimeFormat && Intl.DateTimeFormat().resolvedOptions().timeZone) || "Local Time";
      const timeStr = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

      if (welcomeTitle) welcomeTitle.textContent = greeting;
      if (welcomeTzPill) welcomeTzPill.textContent = `${timeStr} · ${tz}`;

      function closeWelcome() {
        if (welcomeDialog.open) welcomeDialog.close();
        canvas.focus();
      }

      if (startBtn) startBtn.onclick = closeWelcome;
      welcomeDialog.onclick = (e) => {
        if (e.target === welcomeDialog) closeWelcome();
      };
      welcomeDialog.showModal();
      if (startBtn) setTimeout(() => startBtn.focus(), 30);
    }

    loadActiveVersionIntoCanvas();
    window.ResumeStore.syncFromBackend().then((res) => {
      if (res && res.synced) loadActiveVersionIntoCanvas();
      checkUnsavedDraft();
    });
    showWelcomePopupIfFresh();
  }

  document.addEventListener("DOMContentLoaded", initEditorApp);
})();
