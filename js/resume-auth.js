/**
 * ============================================================================
 * REIGN RESUME STUDIO — SERVER-VERIFIED TOTP MFA AUTHENTICATION CLIENT
 * ============================================================================
 * Security Architecture (Zero Client-Side Auth Theater):
 *   - Works seamlessly with BOTH the live Cloudflare Worker + D1 cloud backend
 *     (GitHub Pages) AND the local Python + SQLite server (`backend/server.py`).
 *   - Password verification (PBKDF2-SHA256 / scrypt) and 6-digit RFC 6238 TOTP
 *     Authenticator App verification run strictly server-side with lockout and
 *     replay protection.
 *   - Zero hardcoded password hashes, zero client EmailJS keys, zero preview OTPs.
 *   - Every session is verified against the server database (`/api/auth/session`).
 */

(function () {
  "use strict";

  const AUTHORIZED_EMAIL =
    (window.PROFILE_DATA && window.PROFILE_DATA.contact && window.PROFILE_DATA.contact.email) ||
    "kimsoft132@gmail.com";
  const WELCOME_FLAG_KEY = "ajr-reign-show-welcome-v2";
  const SESSION_TOKEN_KEY = "ajr-reign-session-token-v2";

  let sessionMeta = null;

  function getStoredToken() {
    try {
      return sessionStorage.getItem(SESSION_TOKEN_KEY) || "";
    } catch {
      return "";
    }
  }

  function setStoredToken(token) {
    try {
      if (token) sessionStorage.setItem(SESSION_TOKEN_KEY, token);
      else sessionStorage.removeItem(SESSION_TOKEN_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  function getAuthHeaders(includeJson = false) {
    const headers = {};
    if (includeJson) headers["Content-Type"] = "application/json";
    const tok = getStoredToken();
    if (tok) headers.Authorization = `Bearer ${tok}`;
    if (sessionMeta && sessionMeta.csrfToken) {
      headers["X-CSRF-Token"] = sessionMeta.csrfToken;
    }
    return headers;
  }

  function getCredentialsMode(info) {
    return info && info.isCrossOrigin ? "omit" : "same-origin";
  }

  async function refreshSession() {
    const info = window.PortfolioBackend ? await window.PortfolioBackend.detect() : { available: false };
    if (!info.available) {
      sessionMeta = null;
      return null;
    }
    try {
      const res = await fetch(`${info.base}/api/auth/session`, {
        cache: "no-store",
        credentials: getCredentialsMode(info),
        headers: getAuthHeaders(false)
      });
      if (!res.ok) {
        sessionMeta = null;
        return null;
      }
      const data = await res.json();
      if (data && data.authenticated) {
        sessionMeta = {
          email: data.email || AUTHORIZED_EMAIL,
          csrfToken: data.csrfToken || "",
          issuedAt: data.issuedAt || Date.now(),
          expiresAt: data.expiresAt || Date.now() + 12 * 60 * 60 * 1000
        };
        return sessionMeta;
      }
    } catch {
      // Fall through cleanly
    }
    setStoredToken("");
    sessionMeta = null;
    return null;
  }

  function isAuthenticated() {
    return Boolean(sessionMeta && Date.now() < sessionMeta.expiresAt);
  }

  function getCsrfToken() {
    return (sessionMeta && sessionMeta.csrfToken) || "";
  }

  function getSessionRemainingText() {
    if (!sessionMeta) return "";
    const diffMs = Math.max(0, sessionMeta.expiresAt - Date.now());
    const hrs = Math.floor(diffMs / (60 * 60 * 1000));
    const mins = Math.floor((diffMs % (60 * 60 * 1000)) / (60 * 1000));
    return hrs > 0 ? `${hrs}h ${mins}m left` : `${mins}m left`;
  }

  function consumeWelcomeFlag() {
    try {
      const shouldShow = sessionStorage.getItem(WELCOME_FLAG_KEY) === "1";
      if (shouldShow) sessionStorage.removeItem(WELCOME_FLAG_KEY);
      return shouldShow;
    } catch {
      return false;
    }
  }

  async function clearSession() {
    const info = window.PortfolioBackend ? await window.PortfolioBackend.detect() : { available: false };
    const headers = getAuthHeaders(true);
    sessionMeta = null;
    setStoredToken("");
    try {
      sessionStorage.removeItem(WELCOME_FLAG_KEY);
    } catch {
      // Ignore
    }
    if (info.available) {
      await fetch(`${info.base}/api/auth/logout`, {
        method: "POST",
        credentials: getCredentialsMode(info),
        headers,
        body: "{}"
      }).catch(() => {});
    }
  }

  /* --------------------------------------------------------------------------
     NATIVE <dialog> 3-STAGE TOTP MFA MODAL CONTROLLER
     -------------------------------------------------------------------------- */
  let pendingOnSuccess = null;

  function ensureMfaDialog() {
    let dialog = document.getElementById("reign-mfa-modal");
    if (dialog) return dialog;

    dialog = document.createElement("dialog");
    dialog.id = "reign-mfa-modal";
    dialog.className = "native-modal mfa-dialog";
    dialog.setAttribute("aria-labelledby", "mfa-title");

    dialog.innerHTML = `
      <div class="modal-header">
        <div>
          <span class="modal-category" id="mfa-step-badge">Step 1 of 3 · Server-Verified Access</span>
          <h2 id="mfa-title">Owner Verification Required</h2>
        </div>
        <button type="button" class="icon-btn modal-close" id="mfa-close-btn" aria-label="Close authentication modal">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>

      <div class="mfa-body">
        <div class="mfa-stage" id="mfa-stage-unavailable" hidden>
          <div class="mfa-warning-banner" role="alert">
            <div>
              <strong>Authentication Backend Unreachable</strong>
              <p>Could not reach the Resume Studio authentication API right now. Please check your internet connection (or start <code>./start-portfolio.ps1</code> locally) and try again.</p>
            </div>
          </div>
          <div class="mfa-actions">
            <button type="button" class="btn btn-primary btn-sm" id="mfa-unavail-close">Close</button>
          </div>
        </div>

        <div class="mfa-stage" id="mfa-stage-warning">
          <div class="mfa-warning-banner" role="alert">
            <div class="mfa-warning-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
                <line x1="12" y1="9" x2="12" y2="13"></line>
                <line x1="12" y1="17" x2="12.01" y2="17"></line>
              </svg>
            </div>
            <div>
              <strong>Restricted Area — Only Reign Is Allowed to Edit</strong>
              <p>Resume Studio is locked behind server-verified Multi-Factor Authentication (authorized email, salted password verification, and a 6-digit Authenticator App TOTP code).</p>
            </div>
          </div>
          <p class="mfa-note">If you are an employer or recruiter looking for Jordan's resume, please close this window and use <strong>View / Download Resume</strong> instead.</p>
          <div class="mfa-actions">
            <button type="button" class="btn btn-secondary btn-sm" id="mfa-cancel-btn">Cancel</button>
            <button type="button" class="btn btn-primary btn-sm" id="mfa-proceed-btn">I Am Reign — Continue to MFA →</button>
          </div>
        </div>

        <form class="mfa-stage" id="mfa-stage-creds" hidden novalidate>
          <p class="mfa-intro">Enter Reign's authorized email address and owner password. Credentials are verified server-side with brute-force lockout protection.</p>

          <div class="form-field">
            <label for="mfa-email">Authorized Email Address</label>
            <input type="email" id="mfa-email" placeholder="${AUTHORIZED_EMAIL}" autocomplete="username" required />
          </div>

          <div class="form-field">
            <label for="mfa-password">Owner Password</label>
            <input type="password" id="mfa-password" placeholder="Enter owner password" autocomplete="current-password" required />
          </div>

          <p class="mfa-error" id="mfa-creds-error" role="alert"></p>

          <div class="mfa-actions">
            <button type="button" class="btn btn-ghost btn-sm" id="mfa-back-warning">← Back</button>
            <button type="submit" class="btn btn-primary btn-sm" id="mfa-send-otp-btn">Verify Credentials →</button>
          </div>
        </form>

        <form class="mfa-stage" id="mfa-stage-otp" hidden novalidate>
          <div class="mfa-otp-status" id="mfa-otp-status"></div>

          <div class="form-field">
            <label for="mfa-otp-input">Enter 6-Digit Authenticator Code</label>
            <input
              type="text"
              id="mfa-otp-input"
              class="mfa-otp-input"
              inputmode="numeric"
              pattern="[0-9 ]{6,9}"
              maxlength="9"
              placeholder="000000"
              autocomplete="one-time-code"
              required
            />
          </div>

          <p class="mfa-error" id="mfa-otp-error" role="alert"></p>

          <div class="mfa-actions">
            <button type="button" class="btn btn-ghost btn-sm" id="mfa-resend-btn">← Back</button>
            <button type="submit" class="btn btn-primary btn-sm" id="mfa-verify-otp-btn">Unlock Resume Studio ✓</button>
          </div>
        </form>
      </div>
    `;

    document.body.appendChild(dialog);

    const stepBadge = dialog.querySelector("#mfa-step-badge");
    const titleEl = dialog.querySelector("#mfa-title");
    const stageUnavailable = dialog.querySelector("#mfa-stage-unavailable");
    const stageWarning = dialog.querySelector("#mfa-stage-warning");
    const stageCreds = dialog.querySelector("#mfa-stage-creds");
    const stageOtp = dialog.querySelector("#mfa-stage-otp");

    const emailInput = dialog.querySelector("#mfa-email");
    const passInput = dialog.querySelector("#mfa-password");
    const credsError = dialog.querySelector("#mfa-creds-error");
    const sendOtpBtn = dialog.querySelector("#mfa-send-otp-btn");

    const otpStatus = dialog.querySelector("#mfa-otp-status");
    const otpInput = dialog.querySelector("#mfa-otp-input");
    const otpError = dialog.querySelector("#mfa-otp-error");
    const verifyOtpBtn = dialog.querySelector("#mfa-verify-otp-btn");

    // Ephemeral in-memory credentials held only between Stage 2 and Stage 3 (cleared on close/success)
    let pendingCreds = { email: "", password: "" };

    function showStage(stage) {
      stageUnavailable.hidden = stage !== "unavailable";
      stageWarning.hidden = stage !== "warning";
      stageCreds.hidden = stage !== "creds";
      stageOtp.hidden = stage !== "otp";
      credsError.textContent = "";
      otpError.textContent = "";

      if (stage === "unavailable") {
        stepBadge.textContent = "Backend Offline";
        titleEl.textContent = "Server Required";
      } else if (stage === "warning") {
        stepBadge.textContent = "Step 1 of 3 · Server-Verified Access";
        titleEl.textContent = "Owner Verification Required";
      } else if (stage === "creds") {
        stepBadge.textContent = "Step 2 of 3 · Owner Credentials";
        titleEl.textContent = "Verify Reign's Identity";
        setTimeout(() => emailInput.focus(), 40);
      } else if (stage === "otp") {
        stepBadge.textContent = "Step 3 of 3 · Authenticator MFA";
        titleEl.textContent = "Enter 6-Digit Authenticator Code";
        setTimeout(() => otpInput.focus(), 40);
      }
    }

    function closeMfa() {
      pendingCreds = { email: "", password: "" };
      emailInput.value = "";
      passInput.value = "";
      otpInput.value = "";
      credsError.textContent = "";
      otpError.textContent = "";
      if (dialog.open) dialog.close();
    }

    dialog.querySelector("#mfa-close-btn").addEventListener("click", closeMfa);
    dialog.querySelector("#mfa-cancel-btn").addEventListener("click", closeMfa);
    dialog.querySelector("#mfa-unavail-close").addEventListener("click", closeMfa);
    dialog.addEventListener("click", (e) => {
      if (e.target === dialog) closeMfa();
    });

    dialog.querySelector("#mfa-proceed-btn").addEventListener("click", () => showStage("creds"));
    dialog.querySelector("#mfa-back-warning").addEventListener("click", () => showStage("warning"));
    dialog.querySelector("#mfa-resend-btn").addEventListener("click", () => {
      pendingCreds = { email: "", password: "" };
      otpInput.value = "";
      showStage("creds");
    });

    stageCreds.addEventListener("submit", async (e) => {
      e.preventDefault();
      credsError.textContent = "";
      const email = emailInput.value.trim().toLowerCase();
      const password = passInput.value;

      if (!email || !password) {
        credsError.textContent = "Please enter both your authorized email and password.";
        return;
      }

      const info = window.PortfolioBackend ? await window.PortfolioBackend.detect() : { available: false };
      if (!info.available) {
        showStage("unavailable");
        return;
      }

      sendOtpBtn.disabled = true;
      sendOtpBtn.textContent = "Verifying…";

      try {
        const res = await fetch(`${info.base}/api/auth/request-otp`, {
          method: "POST",
          credentials: getCredentialsMode(info),
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password })
        });
        const data = await res.json().catch(() => ({}));

        if (!res.ok || !data.ok) {
          passInput.value = "";
          credsError.textContent = data.error || "Authentication failed.";
          passInput.focus();
          return;
        }

        pendingCreds = { email, password };
        passInput.value = "";

        const msgText =
          data.delivery === "totp"
            ? "Open Google Authenticator, Microsoft Authenticator, or Authy and enter your current 6-digit code for Jordan's Resume Studio."
            : data.delivery === "server-terminal"
            ? "Check your local Python server terminal for your 6-digit one-time passcode."
            : `A 6-digit verification code was dispatched server-side to ${AUTHORIZED_EMAIL}.`;

        otpStatus.textContent = "";
        const box = document.createElement("div");
        box.className = "mfa-info-box mfa-info-ok";
        const strong = document.createElement("strong");
        strong.textContent =
          data.delivery === "totp" ? "Credentials Verified — Enter Authenticator Code" : "One-Time Passcode Dispatched";
        const p = document.createElement("p");
        p.textContent = msgText;
        box.append(strong, p);
        otpStatus.appendChild(box);

        otpInput.value = "";
        showStage("otp");
      } catch {
        credsError.textContent = "Could not reach the authentication server.";
      } finally {
        sendOtpBtn.disabled = false;
        sendOtpBtn.textContent = "Verify Credentials →";
      }
    });

    stageOtp.addEventListener("submit", async (e) => {
      e.preventDefault();
      otpError.textContent = "";
      const entered = otpInput.value.replace(/\s+/g, "");
      if (!/^\d{6}$/.test(entered)) {
        otpError.textContent = "Enter the 6-digit numeric code from your authenticator app.";
        return;
      }

      const info = window.PortfolioBackend ? await window.PortfolioBackend.detect() : { available: false };
      if (!info.available) {
        showStage("unavailable");
        return;
      }

      verifyOtpBtn.disabled = true;
      verifyOtpBtn.textContent = "Verifying…";

      try {
        const res = await fetch(`${info.base}/api/auth/verify-otp`, {
          method: "POST",
          credentials: getCredentialsMode(info),
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: pendingCreds.email,
            password: pendingCreds.password,
            otp: entered
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          otpError.textContent = data.error || "Invalid 6-digit code.";
          otpInput.select();
          return;
        }

        if (data.token) {
          setStoredToken(data.token);
        }
        sessionMeta = {
          email: data.email || AUTHORIZED_EMAIL,
          csrfToken: data.csrfToken || "",
          issuedAt: data.issuedAt || Date.now(),
          expiresAt: data.expiresAt || Date.now() + 12 * 60 * 60 * 1000
        };
        try {
          sessionStorage.setItem(WELCOME_FLAG_KEY, "1");
        } catch {
          // Ignore
        }

        const cb = pendingOnSuccess;
        closeMfa();
        if (typeof cb === "function") cb();
        else window.location.href = "resume-editor.html";
      } catch {
        otpError.textContent = "Server connection interrupted. Please try again.";
      } finally {
        verifyOtpBtn.disabled = false;
        verifyOtpBtn.textContent = "Unlock Resume Studio ✓";
      }
    });

    dialog._showStage = showStage;
    return dialog;
  }

  async function openMfaFlow(options = {}) {
    const dialog = ensureMfaDialog();
    const info = window.PortfolioBackend ? await window.PortfolioBackend.detect() : { available: false };

    if (!info.available) {
      dialog._showStage("unavailable");
      if (!dialog.open) dialog.showModal();
      return;
    }

    const existing = await refreshSession();
    if (existing && !options.forceReauth) {
      try {
        sessionStorage.setItem(WELCOME_FLAG_KEY, "1");
      } catch {
        // Ignore
      }
      if (typeof options.onSuccess === "function") options.onSuccess();
      else window.location.href = "resume-editor.html";
      return;
    }

    pendingOnSuccess =
      options.onSuccess ||
      (() => {
        window.location.href = "resume-editor.html";
      });

    dialog._showStage("warning");
    if (!dialog.open) dialog.showModal();
  }

  window.ReignAuth = {
    AUTHORIZED_EMAIL,
    refreshSession,
    isAuthenticated,
    getCsrfToken,
    getAuthHeaders,
    getSessionRemainingText,
    clearSession,
    consumeWelcomeFlag,
    openMfaFlow
  };
})();
