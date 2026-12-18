# Azure Key Vault

In production the [authorization server](/shuttle-access/authorization-server#production-deployment) takes its signing
and encryption certificates, and the key that protects its Data Protection key ring, from Azure Key Vault.  This page
describes the process, with the same infrastructure as [Bicep](#bicep) and as [Terraform](#terraform).

## What is provisioned

| Resource | Purpose |
| --- | --- |
| Key Vault (RBAC authorization, soft delete, purge protection) | Holds the certificates and the key |
| Certificate `access-signing` (RSA 2048, exportable, `digitalSignature`) | Signs tokens; published in `/.well-known/jwks` |
| Certificate `access-encryption` (RSA 2048, exportable, `keyEncipherment`) | Encrypts authorization codes and refresh tokens |
| Key `access-data-protection` (RSA 2048, `wrapKey` / `unwrapKey`, rotated yearly) | Wraps the Data Protection key ring at rest |
| User-assigned managed identity for the web API | Authenticates the web API to Key Vault (`DefaultAzureCredential`) |
| `Key Vault Secrets User` on the vault → web API identity | Downloads the certificates with their private keys |
| `Key Vault Crypto User` on the key → web API identity | Wraps and unwraps the Data Protection keys |

The certificates are self-signed by Key Vault: the tokens' consumers trust the keys published in the JSON Web Key Set,
not a certificate chain.  Each certificate renews itself (a new version) at 80% of its validity.  A new version is
**not** used until the web API is configured with it: see [Rotating certificates](/shuttle-access/authorization-server#rotating-certificates).

## Process

1. **Provision** the resources with [Bicep](#bicep) or [Terraform](#terraform) in the resource group of the web API.
2. **Record the outputs**:
   - the vault URI;
   - the version of each certificate;
   - the versionless identifier of the Data Protection key;
   - the client id of the web API identity.
3. **Assign the identity** to the web API's host (Container App, App Service, AKS workload identity) and set
   `AZURE_CLIENT_ID` to its client id, so that `DefaultAzureCredential` selects it.
4. **Configure the web API** with the outputs; [environment variables](#configuring-the-web-api) suit a container.
5. **Apply the migrations** of `Shuttle.Access.SqlServer`.  They include `access.DataProtectionKey`, which stores the key
   ring.
6. **Start** the web API.  It refuses to start when a certificate cannot be downloaded or the configuration is
   incomplete.  `/.well-known/jwks` then lists the signing key.
7. **Rotate** by following the [runbook](/shuttle-access/authorization-server#rotating-certificates):
   - when Key Vault renews a certificate, add the new version next to the current one with an `ActivateAt`;
   - remove the old version once `RefreshTokenLifetime` has passed.

::: warning
The certificates are data-plane objects.  The identity that creates them (the deployment script identity in Bicep, the
Terraform principal) needs `Key Vault Certificates Officer` (and `Key Vault Crypto Officer` for the key in Terraform).
It also needs network access to the vault: with `publicNetworkAccess` disabled, run the deployment from inside the
vault's network.
:::

## Bicep

ARM has no certificate resource, so `certificates.bicep` creates the certificates with a deployment script.  The script
is idempotent: it creates a certificate only when the certificate does not exist, and outputs the current versions.

The files are laid out as follows:

``` text
infrastructure/
├── main.bicep
├── main.bicepparam
└── modules/
    ├── key-vault.bicep
    ├── certificates.bicep
    └── create-certificates.sh
```

Every parameter is set in `main.bicep`, from `main.bicepparam`, and none has a default.  A missing parameter fails the
build.  An empty value fails the deployment with the parameter's name and its `Required.` description.

### `main.bicep`

```bicep
targetScope = 'resourceGroup'

@description('Required. Azure region of the resources, e.g. "southafricanorth".')
@minLength(1)
param location string

@description('Required. Globally unique name of the Key Vault (3-24 characters).')
@minLength(3)
@maxLength(24)
param keyVaultName string

@description('Required. "Enabled", or "Disabled" when the vault is reached through a private endpoint.')
@allowed([ 'Enabled', 'Disabled' ])
param publicNetworkAccess string

@description('Required. Name of the web API\'s user-assigned managed identity.')
@minLength(1)
param webApiIdentityName string

@description('Required. Name of the identity that runs the certificate deployment script.')
@minLength(1)
param deploymentScriptIdentityName string

@description('Required. Name of the signing certificate, e.g. "access-signing".')
@minLength(1)
param signingCertificateName string

@description('Required. Name of the encryption certificate, e.g. "access-encryption".')
@minLength(1)
param encryptionCertificateName string

@description('Required. Name of the Data Protection key, e.g. "access-data-protection".')
@minLength(1)
param dataProtectionKeyName string

@description('Required. Validity of the certificates in months, e.g. 24.')
@minValue(1)
@maxValue(120)
param certificateValidityInMonths int

module keyVault 'modules/key-vault.bicep' = {
  name: 'shuttle-access-key-vault'
  params: {
    location: location
    keyVaultName: keyVaultName
    publicNetworkAccess: publicNetworkAccess
    webApiIdentityName: webApiIdentityName
    dataProtectionKeyName: dataProtectionKeyName
  }
}

module certificates 'modules/certificates.bicep' = {
  name: 'shuttle-access-certificates'
  params: {
    location: location
    keyVaultName: keyVault.outputs.keyVaultName
    deploymentScriptIdentityName: deploymentScriptIdentityName
    signingCertificateName: signingCertificateName
    encryptionCertificateName: encryptionCertificateName
    certificateValidityInMonths: certificateValidityInMonths
  }
}

output keyVaultUri string = keyVault.outputs.keyVaultUri
output dataProtectionKeyIdentifier string = keyVault.outputs.dataProtectionKeyIdentifier
output webApiIdentityId string = keyVault.outputs.webApiIdentityId
output webApiIdentityClientId string = keyVault.outputs.webApiIdentityClientId
output signingCertificateVersion string = certificates.outputs.signingCertificateVersion
output encryptionCertificateVersion string = certificates.outputs.encryptionCertificateVersion
```

### `main.bicepparam`

```bicep
using 'main.bicep'

param location = 'southafricanorth'
param keyVaultName = 'kv-shuttle-access-prod'
param publicNetworkAccess = 'Enabled'
param webApiIdentityName = 'id-shuttle-access-web-api'
param deploymentScriptIdentityName = 'id-shuttle-access-deployment'
param signingCertificateName = 'access-signing'
param encryptionCertificateName = 'access-encryption'
param dataProtectionKeyName = 'access-data-protection'
param certificateValidityInMonths = 24
```

### `modules/key-vault.bicep`

```bicep
@description('Required. Azure region of the resources.')
@minLength(1)
param location string

@description('Required. Globally unique name of the Key Vault.')
@minLength(3)
@maxLength(24)
param keyVaultName string

@description('Required. "Enabled" or "Disabled".')
@allowed([ 'Enabled', 'Disabled' ])
param publicNetworkAccess string

@description('Required. Name of the web API\'s user-assigned managed identity.')
@minLength(1)
param webApiIdentityName string

@description('Required. Name of the Data Protection key.')
@minLength(1)
param dataProtectionKeyName string

var keyVaultSecretsUserRoleId = '4633458b-17de-408a-b874-0445c86b69e6'
var keyVaultCryptoUserRoleId = '12338af0-0e69-4776-bea7-57ae8d297424'

resource webApiIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: webApiIdentityName
  location: location
}

resource keyVault 'Microsoft.KeyVault/vaults@2023-07-01' = {
  name: keyVaultName
  location: location
  properties: {
    tenantId: subscription().tenantId
    sku: {
      family: 'A'
      name: 'standard'
    }
    enableRbacAuthorization: true
    enableSoftDelete: true
    softDeleteRetentionInDays: 90
    enablePurgeProtection: true
    publicNetworkAccess: publicNetworkAccess
  }
}

resource dataProtectionKey 'Microsoft.KeyVault/vaults/keys@2023-07-01' = {
  parent: keyVault
  name: dataProtectionKeyName
  properties: {
    kty: 'RSA'
    keySize: 2048
    keyOps: [ 'wrapKey', 'unwrapKey' ]
    rotationPolicy: {
      lifetimeActions: [
        {
          trigger: { timeAfterCreate: 'P1Y' }
          action: { type: 'rotate' }
        }
      ]
    }
  }
}

// downloads the certificates with their private keys (the secrets behind the certificates)
resource secretsUser 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  scope: keyVault
  name: guid(keyVault.id, webApiIdentity.id, keyVaultSecretsUserRoleId)
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', keyVaultSecretsUserRoleId)
    principalId: webApiIdentity.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

// wraps and unwraps the Data Protection keys
resource cryptoUser 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  scope: dataProtectionKey
  name: guid(dataProtectionKey.id, webApiIdentity.id, keyVaultCryptoUserRoleId)
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', keyVaultCryptoUserRoleId)
    principalId: webApiIdentity.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

output keyVaultName string = keyVault.name
output keyVaultUri string = keyVault.properties.vaultUri

// versionless, so that a rotated key version wraps new keys while older versions still unwrap
output dataProtectionKeyIdentifier string = dataProtectionKey.properties.keyUri

output webApiIdentityId string = webApiIdentity.id
output webApiIdentityClientId string = webApiIdentity.properties.clientId
```

### `modules/certificates.bicep`

```bicep
@description('Required. Azure region of the deployment script.')
@minLength(1)
param location string

@description('Required. Name of the Key Vault that holds the certificates.')
@minLength(3)
@maxLength(24)
param keyVaultName string

@description('Required. Name of the identity that runs the deployment script.')
@minLength(1)
param deploymentScriptIdentityName string

@description('Required. Name of the signing certificate.')
@minLength(1)
param signingCertificateName string

@description('Required. Name of the encryption certificate.')
@minLength(1)
param encryptionCertificateName string

@description('Required. Validity of the certificates in months.')
@minValue(1)
@maxValue(120)
param certificateValidityInMonths int

var keyVaultCertificatesOfficerRoleId = 'a4417e6f-fecd-4de8-b567-7b0420556985'

resource keyVault 'Microsoft.KeyVault/vaults@2023-07-01' existing = {
  name: keyVaultName
}

resource deploymentScriptIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: deploymentScriptIdentityName
  location: location
}

resource certificatesOfficer 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  scope: keyVault
  name: guid(keyVault.id, deploymentScriptIdentity.id, keyVaultCertificatesOfficerRoleId)
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', keyVaultCertificatesOfficerRoleId)
    principalId: deploymentScriptIdentity.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

resource createCertificates 'Microsoft.Resources/deploymentScripts@2023-08-01' = {
  name: 'create-shuttle-access-certificates'
  location: location
  kind: 'AzureCLI'
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: {
      '${deploymentScriptIdentity.id}': {}
    }
  }
  dependsOn: [
    certificatesOfficer
  ]
  properties: {
    azCliVersion: '2.67.0'
    timeout: 'PT30M'
    retentionInterval: 'PT1H'
    cleanupPreference: 'OnSuccess'
    environmentVariables: [
      { name: 'KEY_VAULT_NAME', value: keyVaultName }
      { name: 'SIGNING_CERTIFICATE_NAME', value: signingCertificateName }
      { name: 'ENCRYPTION_CERTIFICATE_NAME', value: encryptionCertificateName }
      { name: 'VALIDITY_IN_MONTHS', value: string(certificateValidityInMonths) }
    ]
    scriptContent: loadTextContent('create-certificates.sh')
  }
}

output signingCertificateVersion string = createCertificates.properties.outputs.signingCertificateVersion
output encryptionCertificateVersion string = createCertificates.properties.outputs.encryptionCertificateVersion
```

### `modules/create-certificates.sh`

```bash
#!/bin/bash
set -euo pipefail

for variable in KEY_VAULT_NAME SIGNING_CERTIFICATE_NAME ENCRYPTION_CERTIFICATE_NAME VALIDITY_IN_MONTHS; do
  if [ -z "${!variable:-}" ]; then
    echo "The '$variable' environment variable is required." >&2
    exit 1
  fi
done

policy() {
  cat <<EOF
{
  "issuerParameters": { "name": "Self" },
  "keyProperties": { "exportable": true, "keyType": "RSA", "keySize": 2048, "reuseKey": false },
  "secretProperties": { "contentType": "application/x-pkcs12" },
  "x509CertificateProperties": { "subject": "CN=$1", "keyUsage": [ "$2" ], "validityInMonths": $VALIDITY_IN_MONTHS },
  "lifetimeActions": [ { "trigger": { "lifetimePercentage": 80 }, "action": { "actionType": "AutoRenew" } } ]
}
EOF
}

# creates the certificate when it does not exist, and prints its current version
ensure_certificate() {
  local name=$1 key_usage=$2

  # a new role assignment can take a few minutes to apply, so each step is retried
  for attempt in $(seq 1 20); do
    if az keyvault certificate show --vault-name "$KEY_VAULT_NAME" --name "$name" --query id -o tsv >/dev/null 2>&1 ||
       az keyvault certificate create --vault-name "$KEY_VAULT_NAME" --name "$name" --policy "$(policy "$name" "$key_usage")" >/dev/null 2>&1; then
      break
    fi

    echo "Attempt $attempt to create '$name' failed; retrying." >&2
    sleep 30
  done

  for attempt in $(seq 1 20); do
    local id
    id=$(az keyvault certificate show --vault-name "$KEY_VAULT_NAME" --name "$name" --query id -o tsv 2>/dev/null || true)

    if [ -n "$id" ]; then
      echo "${id##*/}"
      return 0
    fi

    sleep 15
  done

  echo "The certificate '$name' could not be created." >&2
  exit 1
}

signing_version=$(ensure_certificate "$SIGNING_CERTIFICATE_NAME" digitalSignature)
encryption_version=$(ensure_certificate "$ENCRYPTION_CERTIFICATE_NAME" keyEncipherment)

jq -n \
  --arg signing "$signing_version" \
  --arg encryption "$encryption_version" \
  '{ signingCertificateVersion: $signing, encryptionCertificateVersion: $encryption }' > "$AZ_SCRIPTS_OUTPUT_PATH"
```

### Deploying

``` powershell
az deployment group create `
  --resource-group rg-shuttle-access-prod `
  --template-file infrastructure/main.bicep `
  --parameters infrastructure/main.bicepparam
```

The deployment script runs in a container instance with a temporary storage account, so the
`Microsoft.ContainerInstance` resource provider has to be registered in the subscription.  The outputs are shown with:

``` powershell
az deployment group show `
  --resource-group rg-shuttle-access-prod `
  --name main `
  --query properties.outputs
```

## Terraform

`azurerm` creates the certificates directly.  The Terraform principal is given the officer roles on the vault, and a
short wait lets the role assignments apply before the certificates and the key are created.

The files are laid out as follows:

``` text
infrastructure/
├── versions.tf
├── variables.tf
├── main.tf
├── outputs.tf
└── production.tfvars
```

Every variable is set in `production.tfvars`, and none has a default.  Each one is validated with a message that names
it.

### `versions.tf`

```hcl
terraform {
  required_version = ">= 1.6"

  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 4.0"
    }
    time = {
      source  = "hashicorp/time"
      version = "~> 0.12"
    }
  }
}

provider "azurerm" {
  features {
    key_vault {
      # purge protection is enabled, so a deleted vault, key or certificate is only soft deleted
      purge_soft_delete_on_destroy    = false
      recover_soft_deleted_key_vaults = true
    }
  }
}
```

### `variables.tf`

```hcl
variable "resource_group_name" {
  description = "Required. Name of the existing resource group of the web API."
  type        = string

  validation {
    condition     = length(trimspace(var.resource_group_name)) > 0
    error_message = "The 'resource_group_name' variable is required."
  }
}

variable "location" {
  description = "Required. Azure region of the resources, e.g. \"southafricanorth\"."
  type        = string

  validation {
    condition     = length(trimspace(var.location)) > 0
    error_message = "The 'location' variable is required."
  }
}

variable "key_vault_name" {
  description = "Required. Globally unique name of the Key Vault (3-24 characters)."
  type        = string

  validation {
    condition     = length(var.key_vault_name) >= 3 && length(var.key_vault_name) <= 24
    error_message = "The 'key_vault_name' variable is required and has to be 3-24 characters."
  }
}

variable "public_network_access_enabled" {
  description = "Required. false when the vault is reached through a private endpoint."
  type        = bool
}

variable "web_api_identity_name" {
  description = "Required. Name of the web API's user-assigned managed identity."
  type        = string

  validation {
    condition     = length(trimspace(var.web_api_identity_name)) > 0
    error_message = "The 'web_api_identity_name' variable is required."
  }
}

variable "signing_certificate_name" {
  description = "Required. Name of the signing certificate, e.g. \"access-signing\"."
  type        = string

  validation {
    condition     = length(trimspace(var.signing_certificate_name)) > 0
    error_message = "The 'signing_certificate_name' variable is required."
  }
}

variable "encryption_certificate_name" {
  description = "Required. Name of the encryption certificate, e.g. \"access-encryption\"."
  type        = string

  validation {
    condition     = length(trimspace(var.encryption_certificate_name)) > 0
    error_message = "The 'encryption_certificate_name' variable is required."
  }
}

variable "data_protection_key_name" {
  description = "Required. Name of the Data Protection key, e.g. \"access-data-protection\"."
  type        = string

  validation {
    condition     = length(trimspace(var.data_protection_key_name)) > 0
    error_message = "The 'data_protection_key_name' variable is required."
  }
}

variable "certificate_validity_in_months" {
  description = "Required. Validity of the certificates in months, e.g. 24."
  type        = number

  validation {
    condition     = var.certificate_validity_in_months >= 1 && var.certificate_validity_in_months <= 120
    error_message = "The 'certificate_validity_in_months' variable is required and has to be 1-120."
  }
}
```

### `main.tf`

```hcl
data "azurerm_client_config" "current" {}

data "azurerm_resource_group" "access" {
  name = var.resource_group_name
}

locals {
  certificates = {
    signing = {
      name      = var.signing_certificate_name
      key_usage = "digitalSignature"
    }
    encryption = {
      name      = var.encryption_certificate_name
      key_usage = "keyEncipherment"
    }
  }
}

resource "azurerm_user_assigned_identity" "web_api" {
  name                = var.web_api_identity_name
  location            = var.location
  resource_group_name = data.azurerm_resource_group.access.name
}

resource "azurerm_key_vault" "access" {
  name                          = var.key_vault_name
  location                      = var.location
  resource_group_name           = data.azurerm_resource_group.access.name
  tenant_id                     = data.azurerm_client_config.current.tenant_id
  sku_name                      = "standard"
  enable_rbac_authorization     = true
  purge_protection_enabled      = true
  soft_delete_retention_days    = 90
  public_network_access_enabled = var.public_network_access_enabled
}

# the Terraform principal creates the certificates and the key (data plane)
resource "azurerm_role_assignment" "deployer_certificates" {
  scope                = azurerm_key_vault.access.id
  role_definition_name = "Key Vault Certificates Officer"
  principal_id         = data.azurerm_client_config.current.object_id
}

resource "azurerm_role_assignment" "deployer_crypto" {
  scope                = azurerm_key_vault.access.id
  role_definition_name = "Key Vault Crypto Officer"
  principal_id         = data.azurerm_client_config.current.object_id
}

resource "time_sleep" "role_propagation" {
  depends_on      = [azurerm_role_assignment.deployer_certificates, azurerm_role_assignment.deployer_crypto]
  create_duration = "2m"
}

resource "azurerm_key_vault_certificate" "access" {
  for_each = local.certificates

  name         = each.value.name
  key_vault_id = azurerm_key_vault.access.id

  certificate_policy {
    issuer_parameters {
      name = "Self"
    }

    key_properties {
      exportable = true
      key_type   = "RSA"
      key_size   = 2048
      reuse_key  = false
    }

    lifetime_action {
      action {
        action_type = "AutoRenew"
      }

      trigger {
        lifetime_percentage = 80
      }
    }

    secret_properties {
      content_type = "application/x-pkcs12"
    }

    x509_certificate_properties {
      subject            = "CN=${each.value.name}"
      key_usage          = [each.value.key_usage]
      validity_in_months = var.certificate_validity_in_months
    }
  }

  depends_on = [time_sleep.role_propagation]
}

resource "azurerm_key_vault_key" "data_protection" {
  name         = var.data_protection_key_name
  key_vault_id = azurerm_key_vault.access.id
  key_type     = "RSA"
  key_size     = 2048
  key_opts     = ["wrapKey", "unwrapKey"]

  rotation_policy {
    automatic {
      time_after_creation = "P1Y"
    }
  }

  depends_on = [time_sleep.role_propagation]
}

# downloads the certificates with their private keys (the secrets behind the certificates)
resource "azurerm_role_assignment" "web_api_secrets" {
  scope                = azurerm_key_vault.access.id
  role_definition_name = "Key Vault Secrets User"
  principal_id         = azurerm_user_assigned_identity.web_api.principal_id
  principal_type       = "ServicePrincipal"
}

# wraps and unwraps the Data Protection keys
resource "azurerm_role_assignment" "web_api_crypto" {
  scope                = azurerm_key_vault_key.data_protection.resource_versionless_id
  role_definition_name = "Key Vault Crypto User"
  principal_id         = azurerm_user_assigned_identity.web_api.principal_id
  principal_type       = "ServicePrincipal"
}
```

::: tip
Newer `azurerm` 4.x releases may rename `enable_rbac_authorization`.  If `terraform plan` reports it as deprecated, use
the name it suggests.
:::

### `outputs.tf`

```hcl
output "key_vault_uri" {
  value = azurerm_key_vault.access.vault_uri
}

output "signing_certificate_version" {
  value = azurerm_key_vault_certificate.access["signing"].version
}

output "encryption_certificate_version" {
  value = azurerm_key_vault_certificate.access["encryption"].version
}

# versionless, so that a rotated key version wraps new keys while older versions still unwrap
output "data_protection_key_identifier" {
  value = azurerm_key_vault_key.data_protection.versionless_id
}

output "web_api_identity_id" {
  value = azurerm_user_assigned_identity.web_api.id
}

output "web_api_identity_client_id" {
  value = azurerm_user_assigned_identity.web_api.client_id
}
```

### `production.tfvars`

```hcl
resource_group_name            = "rg-shuttle-access-prod"
location                       = "southafricanorth"
key_vault_name                 = "kv-shuttle-access-prod"
public_network_access_enabled  = true
web_api_identity_name          = "id-shuttle-access-web-api"
signing_certificate_name       = "access-signing"
encryption_certificate_name    = "access-encryption"
data_protection_key_name       = "access-data-protection"
certificate_validity_in_months = 24
```

### Applying

``` powershell
terraform -chdir=infrastructure init
terraform -chdir=infrastructure plan -var-file=production.tfvars -out=production.tfplan
terraform -chdir=infrastructure apply production.tfplan
terraform -chdir=infrastructure output
```

When Key Vault renews a certificate, `terraform plan` shows the new `version` in the outputs but plans no change: the
version is not configuration.

## Configuring the web API

The outputs map to the web API's configuration.  As environment variables:

``` text
AZURE_CLIENT_ID={webApiIdentityClientId}
Shuttle__Access__AuthorizationServer__SigningCertificates__0__KeyVaultUri={keyVaultUri}
Shuttle__Access__AuthorizationServer__SigningCertificates__0__CertificateName=access-signing
Shuttle__Access__AuthorizationServer__SigningCertificates__0__Version={signingCertificateVersion}
Shuttle__Access__AuthorizationServer__EncryptionCertificates__0__KeyVaultUri={keyVaultUri}
Shuttle__Access__AuthorizationServer__EncryptionCertificates__0__CertificateName=access-encryption
Shuttle__Access__AuthorizationServer__EncryptionCertificates__0__Version={encryptionCertificateVersion}
Shuttle__Access__AuthorizationServer__DataProtection__PersistKeysToDatabase=true
Shuttle__Access__AuthorizationServer__DataProtection__KeyVaultKeyIdentifier={dataProtectionKeyIdentifier}
```

Both certificate versions are pinned, so a renewal in Key Vault changes nothing until it is rolled out with
`ActivateAt`.  For example, during a rotation of the signing certificate:

``` text
Shuttle__Access__AuthorizationServer__SigningCertificates__1__KeyVaultUri={keyVaultUri}
Shuttle__Access__AuthorizationServer__SigningCertificates__1__CertificateName=access-signing
Shuttle__Access__AuthorizationServer__SigningCertificates__1__Version={new version}
Shuttle__Access__AuthorizationServer__SigningCertificates__1__ActivateAt=2027-03-02T08:00:00+00:00
```

The new version is listed with:

``` powershell
az keyvault certificate list-versions `
  --vault-name kv-shuttle-access-prod `
  --name access-signing `
  --query "[].{version: id, created: attributes.created, expires: attributes.expires}" `
  -o table
```
