# Authorization server

The Shuttle.Access web API can also act as an OAuth2 / OpenID Connect authorization server (built on
[OpenIddict](https://documentation.openiddict.com/)).  With it, Shuttle.Access issues its own tokens: services use the
client credentials grant, and users sign in on the issuer's own pages with the authorization code flow and PKCE.  The
Shuttle Portal works this way.  Every token carries the caller's Shuttle.Access session, so permissions, sessions and
sign-out work as they do for any other credential.

```json
{
  "Shuttle": {
    "Access": {
      "AuthorizationServer": {
        "Enabled": true,
        "Issuer": "https://access.example.com/"
      }
    }
  }
}
```

The issuer is always taken from configuration, never from the request.

## Endpoints

| Endpoint | Purpose |
| --- | --- |
| `GET /.well-known/openid-configuration` | Discovery document |
| `GET /.well-known/jwks` | JSON Web Key Set used to validate the access tokens |
| `GET/POST /connect/authorize` | Authorization code flow with PKCE |
| `POST /connect/token` | `authorization_code`, `refresh_token` and `client_credentials` grants |
| `GET/POST /connect/userinfo` | `sub`, plus `name` and `preferred_username` with the `profile` scope |
| `GET/POST /connect/endsession` | Signs out everywhere and redirects to a registered post-logout redirect URI |
| `POST /connect/introspect` | Token introspection, for confidential clients |
| `POST /connect/revoke` | Token revocation |

Scopes: `openid`, `profile`, `offline_access` (refresh tokens) and `access`, which issues a token for Shuttle.Access
(audience `shuttle-access`).

## Clients

Clients are managed in the Portal (or through `/v1/clients`) and are event-sourced like every other Shuttle.Access
entity.  A client has:

- a type: `Public` (a browser or native application, always required to use PKCE) or `Confidential` (has a secret);
- a consent type: `Implicit`, or `Explicit` to ask the user for consent;
- grant types, scopes, redirect URIs and post-logout redirect URIs (exact matches, `https` outside development);
- for the `client_credentials` grant, the identity the client acts as: the token's permissions are that identity's.

Clients may also be seeded from `Shuttle:Access:ClientRegistration:SeedClients` when they do not exist yet.

```http
POST /connect/token
Authorization: Basic {base64(client_id:client_secret)}
Content-Type: application/x-www-form-urlencoded

grant_type=client_credentials&scope=access
```

With the REST client, `UseClientCredentialsAuthenticationProvider` obtains and renews such a token.

## Interactive sign-in

Users sign in on the issuer's origin (`/signin`), with a password or with a configured upstream OAuth provider
(`/signin/external/{provider}`, which returns to `{Issuer}signin/callback`).  The sign-in is remembered in a
`__Host-` cookie that expires with the session.  The pages are rate limited, served with a strict content security policy,
and always report the same error for a failed sign-in.  For an identity with an authenticator, the password is followed
by a code (`/signin/mfa`) — see [multi-factor authentication](/shuttle-access/multi-factor-authentication).

Each identity has a single session, and every token carries its id (`sid`).  Deleting the session — from the sessions
view, through `DELETE /v1/sessions/self`, or by signing out through `/connect/endsession` — revokes the identity's
authorizations and refresh tokens, so the identity is signed out everywhere.

## Resource servers

An application secured with `Shuttle.Access.AspNetCore` accepts the server's access tokens without any change: by
default the token is forwarded to the Shuttle.Access web API like any other credential (see
[Sessions](/shuttle-access/sessions)).

To avoid a call per request, an application can validate the tokens itself:

```c#
builder.Services.AddAccessAuthorization(options =>
{
    options.BaseAddress = "https://access.example.com";
    options.TokenValidation = AccessTokenValidation.Local; // Delegated (default) | Local
});

// alongside the application's Hopper configuration
hopperBuilder.AddAccessSessionCacheInvalidation();
```

- The token's signature, issuer, lifetime and audience are checked in-process against the discovery document and key
  set, which are cached (and re-fetched when a token is signed with an unknown key).
- The session, with its permissions, is fetched once per session id and cached, so Shuttle.Access is called once per
  session rather than once per request.
- `AddAccessSessionCacheInvalidation()` subscribes to the session events: a changed session (e.g. a role's
  permissions) is reloaded, and the tokens of a deleted session are refused at once, even before they expire.
- Session tokens and tokens of other issuers are still forwarded to Shuttle.Access.

| Property (`Shuttle:Access:Authorization`) | Default | Description |
| --- | --- | --- |
| `TokenValidation` | `Delegated` | `Local` validates the server's access tokens in-process |
| `Audience` | `shuttle-access` | Audience a locally validated token has to carry |
| `RequireHttpsMetadata` | `true` | Whether discovery and the key set have to use `https` |
| `SessionCacheDuration` | `00:05:00` | How long a session is cached when no change is published |
| `RevokedSessionRetention` | `01:00:00` | How long the tokens of a deleted session keep being refused |

## Configuration

`Shuttle:Access:AuthorizationServer`:

| Property | Default | Description |
| --- | --- | --- |
| `Enabled` | `false` | Enables the authorization server |
| `Issuer` | *(empty)* | Absolute issuer URI; `https` unless `Development:AllowHttp` |
| `AccessTokenLifetime` | `00:10:00` | At most one hour outside development |
| `AuthorizationCodeLifetime` | `00:01:00` | |
| `IdentityTokenLifetime` | `00:10:00` | |
| `RefreshTokenLifetime` | `14.00:00:00` | Refresh tokens are rotated on every use |
| `RefreshTokenReuseLeeway` | `00:00:30` | How long a redeemed refresh token may be redeemed again (concurrent requests) |
| `UseReferenceRefreshTokens` | `true` | Stores refresh tokens so that they can be revoked |
| `RequirePkceForConfidentialClients` | `true` | Requires PKCE of confidential clients as well; public clients always |
| `SigningCertificates` | `[]` | Sign tokens; all are published in the key set |
| `EncryptionCertificates` | `[]` | Encrypt authorization codes and refresh tokens |
| `DataProtection` | | The shared key ring — see [Production deployment](#production-deployment) |
| `SignIn:CookieName` | `__Host-shuttle-access` | Name of the sign-in cookie |
| `PruneInterval` | `01:00:00` | How often expired tokens and authorizations are pruned; `00:00:00` disables pruning |
| `PruneAfter` | `14.00:00:00` | Minimum age before pruning |

A certificate comes from exactly one of:

| Source | Properties |
| --- | --- |
| Azure Key Vault | `KeyVaultUri`, `CertificateName`, `Version` (latest when empty) |
| PKCS#12 file | `Path`, `Password` |
| Certificate store | `Thumbprint`, `StoreName` (`My`), `StoreLocation` (`CurrentUser`) |

`ActivateAt` delays the use of a certificate until then (see [Rotating certificates](#rotating-certificates)).

For local development, `Development:Enabled` allows `Development:AllowHttp` and either
`Development:UseDevelopmentCertificates` or `Development:UseEphemeralKeys`; all of these are refused in the
`Production` environment.

## Production deployment

Outside development the web API refuses to start unless certificates and a shared, protected Data Protection key ring
are configured:

```json
{
  "Shuttle": {
    "Access": {
      "Api": {
        "ForwardedHeaders": {
          "KnownNetworks": [ "10.0.0.0/23" ]
        }
      },
      "AuthorizationServer": {
        "Enabled": true,
        "Issuer": "https://access.example.com/",
        "SigningCertificates": [
          { "KeyVaultUri": "https://kv.vault.azure.net/", "CertificateName": "access-signing", "Version": "{version}" }
        ],
        "EncryptionCertificates": [
          { "KeyVaultUri": "https://kv.vault.azure.net/", "CertificateName": "access-encryption" }
        ],
        "DataProtection": {
          "PersistKeysToDatabase": true,
          "KeyVaultKeyIdentifier": "https://kv.vault.azure.net/keys/access-data-protection"
        }
      }
    }
  }
}
```

- **Key Vault**: see [Azure Key Vault](/shuttle-access/azure-key-vault) for the process, and the Bicep and Terraform
  that provision the vault, the certificates, the key, the identity and its roles.  The web API authenticates with `DefaultAzureCredential` — typically a managed identity (set
  `AZURE_CLIENT_ID` for a user-assigned one).  It needs `Key Vault Secrets User` to download the certificates with their
  private keys and `Key Vault Crypto User` for the Data Protection key.  Create the certificates with an exportable RSA
  key (2048 bits or more); the signing certificate needs the digital signature key usage, the encryption certificate key
  encipherment.
- **Data Protection**: the key ring protects the sign-in cookie and the antiforgery tokens of the sign-in pages.
  `PersistKeysToDatabase` stores it in `access.DataProtectionKey`, so every instance shares it, and
  `KeyVaultKeyIdentifier` (or `Certificate`, with `PreviousCertificates` while replacing it) encrypts it at rest.
  `ApplicationName` (`Shuttle.Access`) has to be the same on every instance.
- **Proxies**: behind a TLS-terminating proxy or ingress, list it in `Api:ForwardedHeaders` (`KnownProxies` as IP
  addresses or `KnownNetworks` in CIDR notation, e.g. an Azure Container Apps infrastructure subnet).  Without it the
  server refuses the requests (they do not arrive over `https`), and the sign-in rate limit treats every caller as the
  proxy.  Only the listed proxies are trusted.
- `UseHsts()` is applied outside the `Development` environment.

## Rotating certificates

OpenIddict signs with the certificate that **expires last**, so simply adding a renewed certificate would sign with it
at once — before resource servers that cache the key set have seen it.  `ActivateAt` publishes a certificate first and
uses it later.

**Signing certificate**

1. Create a new version of the certificate in Key Vault (or let Key Vault renew it).
2. Add the new version to `SigningCertificates`, next to the current one, with `Version` pinned and `ActivateAt` set to
   *now + key set cache period + `AccessTokenLifetime`*.  `Local` validation and `Microsoft.IdentityModel` re-fetch the
   key set when they meet an unknown key; clients that do not may cache it for up to a day, so 24 hours is a safe
   period.  Deploy.
3. The new key is in `/.well-known/jwks` at once; at `ActivateAt` every instance starts signing with it, without a
   deployment.
4. After `RefreshTokenLifetime` (refresh tokens and authorization codes are signed too), remove the old version and
   deploy.

**Encryption certificate**

Encryption certificates are not published, so `ActivateAt` only has to cover the rollout (e.g. one hour), so that every
instance can decrypt before any instance encrypts with the new one.  Remove the old certificate after
`RefreshTokenLifetime`, since it decrypts the stored refresh tokens.

**Data Protection key**

Data Protection rotates its own keys every 90 days.  To replace the protecting certificate, set the new one as
`Certificate` and move the old one to `PreviousCertificates` until the keys it protects have expired.  A Key Vault key
is rotated in the vault; its versions remain usable for unwrapping.

**Compromise**

If a private key may have been exposed, remove the certificate at once (without waiting), revoke it in Key Vault and
delete all sessions (`DELETE /v1/sessions`): every token signed or encrypted with it becomes invalid and everyone signs
in again.

## Conformance

The server is checked with the [OpenID Foundation conformance suite](https://openid.net/certification/about-conformance-suite/)
on a staging deployment, against the *Basic OP*, *Config OP* and *RP-Initiated Logout* profiles.  The
[`conformance`](https://github.com/Shuttle/Shuttle.Access/tree/master/conformance) folder holds the staging overlay (two
confidential clients for the hosted suite, with `RequirePkceForConfidentialClients` switched off), the suite configuration
and the procedure.
