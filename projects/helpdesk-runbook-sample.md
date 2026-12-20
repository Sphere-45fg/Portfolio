# Tier 1 / Tier 1.5 Service Desk Incident Triage Runbook

**Author:** Asiimwe Jordan Reign — IT Support Specialist & Service Desk Analyst  
**Scope:** Windows 11, Microsoft 365, Active Directory (AD DS / LDAP), TCP/IP / DNS / DHCP, Endpoint Hardware & Software  
**Reference:** Standardized SOP used across 250+ simulated Service Desk tickets

---

## 1. Priority & SLA Matrix

| Priority | Business Impact | Initial Response SLA | Target Resolution SLA | Escalation Trigger |
| --- | --- | --- | --- | --- |
| **P1 (Critical)** | Site-wide outage, DC / M365 tenant unavailable | 15 mins | 2 hours | Immediate warm handoff to Tier 2 / SysAdmin |
| **P2 (High)** | Department share down, VIP / multi-user lockout | 30 mins | 4 hours | Escalate if unresolved after 60 mins of triage |
| **P3 (Medium)** | Single user workstation, printer, app install | 2 hours | 1 business day | Escalate if admin/vendor license action needed |
| **P4 (Low)** | How-to guidance, standard access request | 4 hours | 3 business days | Standard approval queue |

---

## 2. Sample Resolved Incident (`INC-0247`)

```text
Ticket ID       : INC-0247
Priority        : P2 (High) | SLA Target: 4h | Resolution Time: 14 mins
Reported By     : J. Martin (Finance Operations)
Symptom         : Unable to open shared Finance drive (\\FS01\Finance) or Outlook Web
```

### Structured OSI & Identity Triage
1. **Verify Account State (AD DS):** Checked `Get-ADUser j.martin -Properties LockedOut, PasswordExpired, BadPwdCount` → account locked after 5 failed attempts.
2. **Isolate Network Layer:** Confirmed valid DHCP IPv4 lease (`10.14.2.48/24`), gateway ping `< 2 ms`, and internal DNS resolution for `dc01.corp.local` & `fs01.corp.local`.
3. **Root Cause Analysis:** User changed domain password via mobile yesterday; Windows Credential Manager on laptop still cached the previous credential and repeatedly re-locked the account when reconnecting mapped drives.
4. **Remediation & Verification:**
   - Cleared stale cached credentials in Windows Credential Manager (`cmdkey /list` → `cmdkey /delete`).
   - Unlocked account via `Unlock-ADAccount -Identity j.martin` and verified `SG_Finance_RW` RBAC group membership.
   - Confirmed Outlook Web and `\\FS01\Finance` opened cleanly with the end user on the call.
5. **Knowledge Base Documentation (`KB-108`):** Logged resolution note advising users to lock/unlock or sign out of Windows immediately after remote password resets to refresh cached tokens.

---

## 3. Standard Tier 2 Escalation Handoff Checklist

Before escalating any incident beyond Tier 1, every ticket includes:
- Exact error message / Event Viewer Event ID and timestamp
- Scope confirmation (single workstation vs. subnet vs. tenant-wide)
- Network checks performed (`ipconfig /all`, `nslookup`, `Test-NetConnection`)
- Identity checks performed (AD lockout status, RBAC group membership, M365 license assignment)
- End-user callback availability and preferred language (English / Français)
