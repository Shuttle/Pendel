# Multi-factor authentication

A password sign-in can require a second factor.  This is a code from an authenticator app such as Microsoft
Authenticator, Google Authenticator or 1Password, or one of the identity's single-use recovery codes.  The codes are
time-based one-time passwords (TOTP, RFC 6238): 6 digits that change every 30 seconds.  Sign-ins through an upstream
OAuth provider are not affected; they rely on that provider's own MFA.

```json
{
  "Shuttle": {
    "Access": {
      "Mfa": {
        "Required": true,
        "Issuer": "Shuttle Access (Production)"
      }
    }
  }
}
```

## Registering an authenticator

Each identity registers its own authenticator:

- in the Portal: profile drawer → **Authenticator** → **Set up authenticator**;
- through the [API](#endpoints): `setup`, then confirm with a first code;
- during the [interactive sign-in](/shuttle-access/authorization-server#interactive-sign-in), right after the password,
  when `Mfa:Required` is set and the identity has none (`/signin/mfa/enrol`).

The app scans a QR code; the key can also be entered by hand.  The first code confirms the registration, which then
returns `Mfa:RecoveryCodeCount` recovery codes.  They are shown only once, so they have to be saved.

## Signing in

Once an identity has an authenticator, every password sign-in also needs a code:

| Sign-in | Second step |
| --- | --- |
| Interactive (`/signin`) | `/signin/mfa` asks for the code after the password; nothing is signed in until it has been verified |
| `POST /v1/sessions` | `Result` is `SecondFactorRequired`; send the request again with the password and the code in `OneTimeCode` |

When `Mfa:Required` is set and the identity has no authenticator, `POST /v1/sessions` returns
`SecondFactorEnrolmentRequired`.  The identity then has to register one, either through the interactive sign-in or
the Portal.

- A code is accepted only once.  It must fall within `Mfa:TimeStepTolerance` time steps of the server's clock.
- Wrong codes count towards the same lockout as wrong passwords (`SignInMaxFailedAttempts`).
- A recovery code can be entered instead of a code; each works once.
- The ID token's `amr` claim is:
  - `pwd`, `otp` and `mfa` after an authenticator code;
  - `pwd` and `mfa` after a recovery code.

## Managing the authenticator

A current code (or a recovery code) is needed to issue new recovery codes, which replace the old ones, or to remove
the authenticator.  When both the device and the recovery codes are lost, an administrator removes the
authenticator.  In the Portal this is in the **Sign in** section of the identity; through the API it is
`DELETE /v1/identities/{id}/authenticator`, which needs `access://identities/manage` in the system tenant.  The identity then signs in
with its password and registers a new authenticator.

## Endpoints

| Endpoint | Purpose |
| --- | --- |
| `GET /v1/identities/self/authenticator` | `RegisteredAt` and `RecoveryCodesRemaining` |
| `POST /v1/identities/self/authenticator/setup` | A new secret: `Secret`, `Uri` (`otpauth://`), `QrCodeSvg` and a `SetupToken` valid for 10 minutes |
| `POST /v1/identities/self/authenticator` | `{ "setupToken", "code" }` registers the authenticator and returns the recovery codes |
| `POST /v1/identities/self/authenticator/recovery-codes` | `{ "code" }` replaces the recovery codes |
| `DELETE /v1/identities/self/authenticator` | `{ "code" }` removes the caller's authenticator |
| `DELETE /v1/identities/{id}/authenticator` | Removes an identity's authenticator (administrators) |

The endpoints need a session and, except for `GET`, are rate limited with the sign-in policy.

## Storage

The shared secret is encrypted with the Data Protection key ring and stored in the identity's event stream; recovery
codes are stored as SHA-256 hashes.  The read model only records when the authenticator was registered
(`AuthenticatorRegisteredAt`, also on the `Identity` contract).

::: warning
Losing the Data Protection key ring makes every registered authenticator unusable (recovery codes still work).  In
production, persist and protect the key ring as described under
[production deployment](/shuttle-access/authorization-server#production-deployment).
:::

## Configuration

`Shuttle:Access:Mfa`:

| Property | Default | Description |
| --- | --- | --- |
| `Required` | `false` | Requires a second factor for every password sign-in |
| `Issuer` | `Shuttle Access` | The issuer shown in the authenticator app (no colon) |
| `RecoveryCodeCount` | `10` | Recovery codes issued with an authenticator (1–20) |
| `TimeStepTolerance` | `1` | 30-second time steps before and after the current one whose codes are accepted (0–2) |
