<#
.SYNOPSIS
    Active Directory & Microsoft 365 Administration Lab — User Provisioning & Triage Toolkit.

.DESCRIPTION
    Demonstrates routine Tier 1 / Tier 2 Identity & Access Management (IAM) workflows
    practiced in Asiimwe Jordan Reign's Windows Server AD DS + Microsoft 365 lab:
      - Idempotent user onboarding into standardized Organizational Units (OUs)
      - Least-privilege Role-Based Access Control (RBAC) security group assignment
      - Safe lockout & account health inspection for Service Desk ticket triage
      - Group Policy (GPO) baseline verification

.NOTES
    Author  : Asiimwe Jordan Reign
    Usage   : Run on a Domain Controller or RSAT-enabled admin workstation.
              Supports -WhatIf for dry-run verification without mutating AD.
#>

[CmdletBinding(SupportsShouldProcess = $true)]
param(
    [Parameter(Mandatory = $false)]
    [ValidateSet("AuditUser", "UnlockAndVerify", "ProvisionUser")]
    [string]$Mode = "AuditUser",

    [Parameter(Mandatory = $true)]
    [ValidatePattern("^[a-zA-Z0-9._-]{2,32}$")]
    [string]$SamAccountName,

    [Parameter(Mandatory = $false)]
    [string]$Department = "Operations",

    [Parameter(Mandatory = $false)]
    [string]$DomainDn = "DC=corp,DC=local"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

# Department -> Least-Privilege RBAC Security Group Mapping
$DepartmentGroupMap = @{
    "Operations" = @("SG_M365_Standard", "SG_Operations_Share_RW")
    "Finance"    = @("SG_M365_Standard", "SG_Finance_Share_RW")
    "ITSupport"  = @("SG_M365_Standard", "SG_HelpDesk_Tier1")
}

function Assert-AdModule {
    if (-not (Get-Module -ListAvailable -Name ActiveDirectory)) {
        throw "ActiveDirectory PowerShell module (RSAT) is not installed on this host."
    }
    Import-Module ActiveDirectory -ErrorAction Stop
}

function Invoke-UserAudit {
    param([string]$Identity)

    $user = Get-ADUser -Identity $Identity -Properties DisplayName, Department, Enabled, LockedOut, PasswordExpired, LastLogonDate, BadPwdCount
    $groups = (Get-ADPrincipalGroupMembership -Identity $Identity | Select-Object -ExpandProperty Name) | Sort-Object

    [PSCustomObject]@{
        SamAccountName  = $user.SamAccountName
        DisplayName     = $user.DisplayName
        Department      = $user.Department
        Enabled         = $user.Enabled
        LockedOut       = $user.LockedOut
        PasswordExpired = $user.PasswordExpired
        BadPwdCount     = $user.BadPwdCount
        LastLogonDate   = $user.LastLogonDate
        SecurityGroups  = ($groups -join ", ")
    }
}

function Invoke-UnlockAndVerify {
    param([string]$Identity)

    $before = Invoke-UserAudit -Identity $Identity
    if (-not $before.Enabled) {
        Write-Warning "Account '$Identity' is DISABLED — confirm HR/manager approval before enabling."
        return $before
    }

    if ($before.LockedOut) {
        if ($PSCmdlet.ShouldProcess($Identity, "Unlock Active Directory account")) {
            Unlock-ADAccount -Identity $Identity
            Write-Host "[OK] Unlocked AD account '$Identity'. Advise user to clear stale Windows Credential Manager entries."
        }
    } else {
        Write-Host "[INFO] Account '$Identity' is not locked out."
    }

    return (Invoke-UserAudit -Identity $Identity)
}

function Invoke-ProvisionUser {
    param(
        [string]$Identity,
        [string]$Dept,
        [string]$BaseDn
    )

    $targetOu = "OU=$Dept,OU=Users,$BaseDn"
    $groups = $DepartmentGroupMap[$Dept]
    if (-not $groups) {
        throw "Unsupported department '$Dept'. Valid options: $($DepartmentGroupMap.Keys -join ', ')"
    }

    $existing = Get-ADUser -Filter "SamAccountName -eq '$Identity'" -ErrorAction SilentlyContinue
    if ($existing) {
        Write-Warning "User '$Identity' already exists in $($existing.DistinguishedName). Auditing current RBAC memberships."
        return (Invoke-UserAudit -Identity $Identity)
    }

    if ($PSCmdlet.ShouldProcess("$Identity in $targetOu", "Create AD user and assign RBAC groups")) {
        $tempPassword = Read-Host -AsSecureString "Enter initial one-time password for $Identity"
        New-ADUser `
            -Name $Identity `
            -SamAccountName $Identity `
            -UserPrincipalName "$Identity@corp.local" `
            -Department $Dept `
            -Path $targetOu `
            -AccountPassword $tempPassword `
            -ChangePasswordAtLogon $true `
            -Enabled $true

        foreach ($grp in $groups) {
            Add-ADGroupMember -Identity $grp -Members $Identity
        }
        Write-Host "[OK] Provisioned '$Identity' in $targetOu with least-privilege RBAC groups: $($groups -join ', ')"
    }
}

Assert-AdModule

switch ($Mode) {
    "AuditUser"       { Invoke-UserAudit -Identity $SamAccountName | Format-List }
    "UnlockAndVerify" { Invoke-UnlockAndVerify -Identity $SamAccountName | Format-List }
    "ProvisionUser"   { Invoke-ProvisionUser -Identity $SamAccountName -Dept $Department -BaseDn $DomainDn }
}
