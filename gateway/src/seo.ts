export interface SeoPageConfig {
  title: string;
  description: string;
  path: string;
  keywords?: string[];
  ogType?: 'website' | 'article';
  image?: string;
  imageAlt?: string;
  noindex?: boolean;
  schemas?: Record<string, any>[];
  geoRegion?: string;
  geoPlacename?: string;
  geoPosition?: string;
  dateModified?: string;
}

export const CANONICAL_ORIGIN =
  process.env.CANONICAL_ORIGIN ||
  (process.env.PUBLIC_ORIGIN && !process.env.PUBLIC_ORIGIN.includes('localhost')
    ? process.env.PUBLIC_ORIGIN
    : 'https://one.playsole.xyz');
export const BASE_URL = CANONICAL_ORIGIN;
export const DEFAULT_OG_IMAGE = `${BASE_URL}/logo.png`;
export const BRAND_NAME = 'Playsole One';
export const TWITTER_HANDLE = '@getplaysole';
export const LAST_MODIFIED_DATE = '2026-12-24';

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildBreadcrumbSchema(items: Array<{ name: string; path: string }>): Record<string, any> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: `${BASE_URL}${item.path.startsWith('/') ? item.path : `/${item.path}`}`,
    })),
  };
}

export function renderSeoHead(config: SeoPageConfig): string {
  const canonicalUrl = `${BASE_URL}${config.path.startsWith('/') ? config.path : `/${config.path}`}`;
  const ogImage = config.image || DEFAULT_OG_IMAGE;
  const imageAlt = config.imageAlt || `${BRAND_NAME} — Unified Identity & Auth Infrastructure`;
  const robots = config.noindex
    ? 'noindex, nofollow, noarchive'
    : 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1';
  const keywords =
    config.keywords && config.keywords.length > 0
      ? config.keywords.join(', ')
      : 'Playsole One, OpenID Connect, OIDC, OAuth 2.0, PKCE S256, DPoP, SSO, Passkeys, WebAuthn, TOTP MFA, Identity Provider, Authentication Infrastructure';

  const defaultSchemas = [
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      '@id': `${BASE_URL}/#organization`,
      name: 'Playsole Ltd.',
      alternateName: BRAND_NAME,
      url: BASE_URL,
      logo: {
        '@type': 'ImageObject',
        url: `${BASE_URL}/logo.png`,
      },
      sameAs: [
        'https://github.com/Playsole',
        'https://x.com/getplaysole',
        'https://linkedin.com/company/playsole',
      ],
      knowsAbout: [
        'OpenID Connect (OIDC)',
        'OAuth 2.0 Authorization Code Flow with PKCE S256',
        'DPoP (RFC 9449) Sender-Constrained Tokens',
        'Refresh Token Rotation and Reuse Detection',
        'Backend-for-Frontend (BFF) HttpOnly Session Management',
        'WebAuthn Passkeys and TOTP Multi-Factor Authentication',
        'Single Sign-On (SSO) and Cross-Device Session Handoff',
      ],
      contactPoint: {
        '@type': 'ContactPoint',
        email: 'support@playsole.xyz',
        contactType: 'technical support',
        availableLanguage: ['English'],
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      '@id': `${BASE_URL}/#website`,
      name: BRAND_NAME,
      url: BASE_URL,
      inLanguage: 'en-US',
      publisher: { '@id': `${BASE_URL}/#organization` },
      potentialAction: {
        '@type': 'SearchAction',
        target: `${BASE_URL}/developers?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
  ];

  const allSchemas = [...defaultSchemas, ...(config.schemas || [])];
  const schemasHtml = allSchemas
    .map((s) => `<script type="application/ld+json">${JSON.stringify(s)}</script>`)
    .join('\n');

  const articleMeta =
    config.ogType === 'article'
      ? `\n<meta property="article:publisher" content="${BASE_URL}">\n<meta property="article:modified_time" content="${config.dateModified || LAST_MODIFIED_DATE}T00:00:00Z">`
      : '';

  const safeTitle = escapeAttr(config.title);
  const safeDesc = escapeAttr(config.description);
  const safeAlt = escapeAttr(imageAlt);
  const safeKeywords = escapeAttr(keywords);
  const hostname = (() => {
    try {
      return new URL(BASE_URL).hostname;
    } catch {
      return 'one.playsole.xyz';
    }
  })();

  return `<!-- Primary SEO Meta -->
<title>${safeTitle}</title>
<meta name="description" content="${safeDesc}">
<meta name="keywords" content="${safeKeywords}">
<meta name="author" content="Playsole Ltd.">
<meta name="publisher" content="Playsole Ltd.">
<meta name="robots" content="${robots}">
<meta name="googlebot" content="${robots}">
<link rel="canonical" href="${canonicalUrl}">

<!-- GEO, Localization & AI Crawler Discovery -->
<meta name="geo.region" content="${config.geoRegion || 'US'}">
<meta name="geo.placename" content="${config.geoPlacename || 'Global Edge Network'}">
<meta name="geo.position" content="${config.geoPosition || '37.7749;-122.4194'}">
<meta name="ICBM" content="${config.geoPosition ? config.geoPosition.replace(';', ', ') : '37.7749, -122.4194'}">
<meta http-equiv="content-language" content="en-US">
<link rel="alternate" hreflang="x-default" href="${canonicalUrl}">
<link rel="alternate" hreflang="en" href="${canonicalUrl}">
<link rel="alternate" type="text/plain" href="${BASE_URL}/llms.txt" title="Playsole One LLM Context">
<link rel="alternate" type="text/plain" href="${BASE_URL}/llms-full.txt" title="Playsole One Full Documentation for LLMs">
<link rel="alternate" type="application/json" href="${BASE_URL}/.well-known/openid-configuration" title="OpenID Connect Discovery">

<!-- OpenGraph / Facebook / LinkedIn / Discord / Slack -->
<meta property="og:site_name" content="${BRAND_NAME}">
<meta property="og:title" content="${safeTitle}">
<meta property="og:description" content="${safeDesc}">
<meta property="og:url" content="${canonicalUrl}">
<meta property="og:type" content="${config.ogType || 'website'}">
<meta property="og:image" content="${ogImage}">
<meta property="og:image:secure_url" content="${ogImage}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${safeAlt}">
<meta property="og:locale" content="en_US">${articleMeta}

<!-- Twitter / X Cards -->
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="${TWITTER_HANDLE}">
<meta name="twitter:creator" content="${TWITTER_HANDLE}">
<meta name="twitter:domain" content="${hostname}">
<meta name="twitter:url" content="${canonicalUrl}">
<meta name="twitter:title" content="${safeTitle}">
<meta name="twitter:description" content="${safeDesc}">
<meta name="twitter:image" content="${ogImage}">
<meta name="twitter:image:alt" content="${safeAlt}">

<!-- Mobile, Theme & App Manifest -->
<link rel="manifest" href="/site.webmanifest">
<link rel="apple-touch-icon" sizes="180x180" href="/logo.png">
<meta name="theme-color" content="#0076FE" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#000000" media="(prefers-color-scheme: dark)">
<meta name="apple-mobile-web-app-title" content="${BRAND_NAME}">
<meta name="application-name" content="${BRAND_NAME}">
<meta name="format-detection" content="telephone=no">

<!-- Structured Data (SEO + GEO) -->
${schemasHtml}`;
}

export const landingSeo: SeoPageConfig = {
  title: 'Playsole One — Unified Identity, Auth & Session Infrastructure',
  description:
    'Playsole One is the modern authentication, authorization, and session layer for web applications. Standards-compliant OpenID Connect, S256 PKCE, DPoP, Passkeys, and zero-trust BFF session security.',
  path: '/',
  keywords: [
    'Playsole One',
    'OpenID Connect provider',
    'OAuth 2.0 PKCE S256',
    'BFF session authentication',
    'DPoP RFC 9449',
    'Passkeys WebAuthn MFA',
    'Single Sign-On infrastructure',
  ],
  ogType: 'website',
  image: `${BASE_URL}/logo.png`,
  imageAlt: 'Playsole One Identity & Auth Platform',
  schemas: [
    {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: 'Playsole One',
      applicationCategory: 'SecurityApplication',
      applicationSubCategory: 'Identity and Access Management',
      operatingSystem: 'All',
      url: BASE_URL,
      documentation: `${BASE_URL}/developers`,
      softwareHelp: `${BASE_URL}/developers`,
      publisher: { '@id': `${BASE_URL}/#organization` },
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
      description:
        'Standards-compliant OpenID Connect, S256 PKCE, DPoP, and zero-trust BFF session security layer for modern web applications.',
      softwareVersion: '2.0.0',
      featureList: [
        'OpenID Connect 1.0 & OAuth 2.0 Authorization Code Flow with mandatory S256 PKCE',
        'RS256 JWT ID Tokens & Access Tokens verified via /.well-known/jwks.json',
        'Rotating Refresh Tokens with automatic family reuse/theft detection',
        'DPoP (RFC 9449) sender-constrained token binding',
        'Backend-for-Frontend (BFF) opaque HttpOnly session cookies',
        'WebAuthn Passkeys, TOTP 2FA, and single-use backup codes',
        'Cross-subdomain Single Sign-On (SSO), Account Chooser, and cross-device handoff',
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: 'What is Playsole One?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Playsole One is a unified identity, authentication, authorization, and session platform built by Playsole Ltd. It provides standards-compliant OpenID Connect (OIDC) and OAuth 2.0 over Authorization Code Flow with S256 PKCE, RS256 JWKS signing, DPoP sender-constrained tokens, WebAuthn Passkeys, TOTP MFA, and single sign-on across Playsole and third-party web applications.',
          },
        },
        {
          '@type': 'Question',
          name: 'How does Playsole One secure user sessions?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Playsole One uses a Backend-for-Frontend (BFF) session model where the browser only holds an opaque HttpOnly, Secure, SameSite cookie (__Host-playsole_session or __Secure-playsole_session). Access and refresh tokens remain server-side, browser sessions are isolated from OAuth client token sessions, and refresh tokens rotate on every use with automatic token-family revocation if reuse is detected.',
          },
        },
        {
          '@type': 'Question',
          name: 'How do developers integrate Playsole One OIDC?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Developers register an OAuth client to receive a client_id, redirect users to https://one.playsole.xyz/authorize with an S256 PKCE code_challenge, exchange the returned authorization code at https://one.playsole.xyz/token, and verify the RS256 id_token against https://one.playsole.xyz/.well-known/jwks.json.',
          },
        },
        {
          '@type': 'Question',
          name: 'Does Playsole One support Passkeys, TOTP 2FA, and DPoP?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Yes. Playsole One natively supports WebAuthn Passkeys, TOTP authenticator apps, single-use recovery backup codes, per-client MFA step-up policies, and RFC 9449 DPoP proof-of-possession token binding.',
          },
        },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      '@id': `${BASE_URL}/#webpage`,
      url: BASE_URL,
      name: 'Playsole One — Unified Identity, Auth & Session Infrastructure',
      isPartOf: { '@id': `${BASE_URL}/#website` },
      about: { '@id': `${BASE_URL}/#organization` },
      inLanguage: 'en-US',
      speakable: {
        '@type': 'SpeakableSpecification',
        cssSelector: ['h1', '.hero-sub', '.sub'],
      },
    },
  ],
};

export const developersSeo: SeoPageConfig = {
  title: 'Developer Documentation & API Reference — Playsole One',
  description:
    'Complete integration guide for Playsole One OpenID Connect, S256 PKCE authorization codes, RS256 JWKS public keys, DPoP proofs, refresh token rotation, and OAuth 2.0 token exchange.',
  path: '/developers',
  keywords: [
    'Playsole One API',
    'OpenID Connect documentation',
    'OIDC PKCE S256 guide',
    'JWKS verification',
    'OAuth 2.0 token endpoint',
    'DPoP RFC 9449',
    'Playsole One SDK',
  ],
  ogType: 'article',
  dateModified: LAST_MODIFIED_DATE,
  image: `${BASE_URL}/logo.png`,
  imageAlt: 'Playsole One Developer Documentation',
  schemas: [
    buildBreadcrumbSchema([
      { name: 'Home', path: '/' },
      { name: 'Developers', path: '/developers' },
    ]),
    {
      '@context': 'https://schema.org',
      '@type': 'TechArticle',
      headline: 'Playsole One Developer Documentation & API Reference',
      description:
        'Integration guide for OpenID Connect, S256 PKCE authorization flows, JWKS public keys, DPoP proofs, and OAuth 2.0 token exchanges.',
      url: `${BASE_URL}/developers`,
      image: `${BASE_URL}/logo.png`,
      proficiencyLevel: 'Beginner to Expert',
      dateModified: `${LAST_MODIFIED_DATE}T00:00:00Z`,
      inLanguage: 'en-US',
      author: { '@id': `${BASE_URL}/#organization` },
      publisher: { '@id': `${BASE_URL}/#organization` },
      speakable: {
        '@type': 'SpeakableSpecification',
        cssSelector: ['h1', 'h2', 'p'],
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebAPI',
      name: 'Playsole One OpenID Connect & OAuth 2.0 API',
      description:
        'Standards-compliant OpenID Connect 1.0 and OAuth 2.0 identity API supporting Authorization Code + PKCE S256, RS256 JWKS, Refresh Token Rotation, Token Revocation (RFC 7009), and DPoP (RFC 9449).',
      url: `${BASE_URL}/.well-known/openid-configuration`,
      documentation: `${BASE_URL}/developers`,
      provider: { '@id': `${BASE_URL}/#organization` },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'HowTo',
      name: 'How to Integrate Playsole One OpenID Connect with PKCE S256',
      description:
        'Step-by-step guide to authenticate users in your web application using Playsole One OIDC and S256 PKCE.',
      step: [
        {
          '@type': 'HowToStep',
          position: 1,
          name: 'Register an OAuth Client',
          text: 'Create an application in the Playsole One Developer Dashboard to obtain your client_id, client_secret (for confidential clients), and register exact redirect_uris.',
        },
        {
          '@type': 'HowToStep',
          position: 2,
          name: 'Generate PKCE Verifier and Challenge',
          text: 'Generate a cryptographically random code_verifier and compute its Base64URL-encoded SHA-256 hash as code_challenge.',
        },
        {
          '@type': 'HowToStep',
          position: 3,
          name: 'Redirect to /authorize',
          text: 'Redirect the user to https://one.playsole.xyz/authorize with response_type=code, client_id, redirect_uri, code_challenge, code_challenge_method=S256, scope=openid profile email, and state.',
        },
        {
          '@type': 'HowToStep',
          position: 4,
          name: 'Exchange Code at /token',
          text: 'POST grant_type=authorization_code with the returned code, code_verifier, redirect_uri, and client credentials to https://one.playsole.xyz/token.',
        },
        {
          '@type': 'HowToStep',
          position: 5,
          name: 'Verify the RS256 ID Token via JWKS',
          text: 'Verify the id_token signature using public keys from https://one.playsole.xyz/.well-known/jwks.json and validate iss, aud, and exp claims.',
        },
      ],
    },
  ],
};

export const statusSeo: SeoPageConfig = {
  title: 'Real-Time System & Service Status — Playsole One',
  description:
    'Live operational status, uptime telemetry, and health metrics for Playsole One distributed edge clusters and identity microservices.',
  path: '/status',
  ogType: 'website',
  image: `${BASE_URL}/logo.png`,
  imageAlt: 'Playsole One Platform Status',
  schemas: [
    buildBreadcrumbSchema([
      { name: 'Home', path: '/' },
      { name: 'System Status', path: '/status' },
    ]),
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'Playsole One Real-Time Platform Status',
      description:
        'Live uptime telemetry, latency metrics, and operational health status across all Playsole One distributed edge clusters.',
      url: `${BASE_URL}/status`,
      isPartOf: { '@id': `${BASE_URL}/#website` },
      publisher: { '@id': `${BASE_URL}/#organization` },
      inLanguage: 'en-US',
    },
  ],
};

export const privacySeo: SeoPageConfig = {
  title: 'Privacy Policy — Playsole One',
  description:
    'Learn how Playsole One protects your data with cryptographic hashing, explicit consent controls, and GDPR-compliant identity privacy.',
  path: '/privacy',
  ogType: 'article',
  dateModified: LAST_MODIFIED_DATE,
  image: `${BASE_URL}/logo.png`,
  imageAlt: 'Playsole One Privacy Policy',
  schemas: [
    buildBreadcrumbSchema([
      { name: 'Home', path: '/' },
      { name: 'Privacy Policy', path: '/privacy' },
    ]),
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'Playsole One Privacy Policy',
      description:
        'Data privacy practices, account data encryption, consent grant auditing, and GDPR compliance at Playsole One.',
      url: `${BASE_URL}/privacy`,
      isPartOf: { '@id': `${BASE_URL}/#website` },
      publisher: { '@id': `${BASE_URL}/#organization` },
      inLanguage: 'en-US',
    },
  ],
};

export const termsSeo: SeoPageConfig = {
  title: 'Terms of Service — Playsole One',
  description:
    'Read the terms of service, acceptable use policies, and developer guidelines for building on Playsole One.',
  path: '/terms',
  ogType: 'article',
  dateModified: LAST_MODIFIED_DATE,
  image: `${BASE_URL}/logo.png`,
  imageAlt: 'Playsole One Terms of Service',
  schemas: [
    buildBreadcrumbSchema([
      { name: 'Home', path: '/' },
      { name: 'Terms of Service', path: '/terms' },
    ]),
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'Playsole One Terms of Service',
      description:
        'Terms of service, acceptable use policy, API quotas, and platform terms for Playsole One.',
      url: `${BASE_URL}/terms`,
      isPartOf: { '@id': `${BASE_URL}/#website` },
      publisher: { '@id': `${BASE_URL}/#organization` },
      inLanguage: 'en-US',
    },
  ],
};

/**
 * GEO: Concise llms.txt specification (https://llmstxt.org)
 * Helps AI search & answer engines (ChatGPT, Perplexity, Claude, Gemini)
 * accurately index, cite, and integrate Playsole One.
 */
export const LLMS_TXT = `# Playsole One

> Unified identity, authentication, authorization, and session infrastructure built by Playsole Ltd. Standards-compliant OpenID Connect 1.0 and OAuth 2.0 with mandatory S256 PKCE, RS256 JWKS, DPoP (RFC 9449), WebAuthn Passkeys, TOTP MFA, and BFF HttpOnly session security.

## Key Facts
- **Canonical Origin / Issuer:** ${BASE_URL}
- **Company:** Playsole Ltd.
- **Standards:** OpenID Connect 1.0, OAuth 2.0 Authorization Code + PKCE (S256), RFC 8252 Native/Mobile Public Clients, RFC 7009 Token Revocation, RFC 9449 DPoP, WebAuthn / Passkeys, TOTP (RFC 6238)
- **Support:** support@playsole.xyz

## Core Pages
- [Sign In](${BASE_URL}/): Playsole One sign-in portal and unified account access.
- [Developer Documentation](${BASE_URL}/developers): Complete OIDC/OAuth 2.0 integration guide for web and mobile apps, PKCE examples, JWKS verification, and API reference.
- [System Status](${BASE_URL}/status): Live 30-day and 90-day uptime telemetry and health checks across gateway, auth, session, profile, consent, security, database, and Redis services.
- [Privacy Policy](${BASE_URL}/privacy): Data encryption, consent auditing, and GDPR compliance.
- [Terms of Service](${BASE_URL}/terms): Platform terms and developer guidelines.

## OpenID Connect Endpoints
- [OIDC Discovery Document](${BASE_URL}/.well-known/openid-configuration): Machine-readable issuer metadata.
- [JWKS Public Keys](${BASE_URL}/.well-known/jwks.json): RS256 public keys for verifying ID tokens and access tokens.
- Authorization Endpoint: \`${BASE_URL}/authorize\`
- Token Endpoint: \`${BASE_URL}/token\`
- UserInfo Endpoint: \`${BASE_URL}/userinfo\`
- Revocation Endpoint: \`${BASE_URL}/revoke\`
- End-Session (RP-Initiated Logout) Endpoint: \`${BASE_URL}/sso/logout\`

## Extended Documentation for LLMs
- [Full Technical Reference (llms-full.txt)](${BASE_URL}/llms-full.txt): End-to-end integration guide, token lifetimes, session architecture, and security model.
`;

/**
 * GEO: Comprehensive llms-full.txt reference for coding agents and AI answer engines.
 */
export const LLMS_FULL_TXT = `# Playsole One — Full Technical & Integration Reference

> Playsole One (${BASE_URL}) is the unified identity, OpenID Connect (OIDC), OAuth 2.0, and session security platform by Playsole Ltd.

## 1. Architecture Overview
All public traffic flows through the Playsole One Edge Gateway (${BASE_URL}), which orchestrates internal microservices:
- **Auth Service:** OIDC Discovery, JWKS (RS256), \`/authorize\`, \`/token\`, \`/userinfo\`, \`/revoke\`, login, registration, and magic links.
- **Session Service:** Server-side session lifecycle, authorization codes, and rotating refresh tokens with reuse/theft detection.
- **Profile Service:** User identity profiles, avatars, and locale settings.
- **Consent Service:** Per-client OAuth scope consent grants (first-party Playsole apps bypass consent).
- **Security Service:** WebAuthn Passkeys, TOTP 2FA, backup codes, device risk telemetry, and per-client MFA policies.

## 2. OpenID Connect Integration (Authorization Code + PKCE S256)

### Discovery & Keys
- Discovery: \`GET ${BASE_URL}/.well-known/openid-configuration\`
- JWKS: \`GET ${BASE_URL}/.well-known/jwks.json\`

### Step 1: Authorize
Redirect the browser (or system browser / ASWebAuthenticationSession / Chrome Custom Tabs on mobile per RFC 8252) to:
\`\`\`
GET ${BASE_URL}/authorize
  ?response_type=code
  &client_id={CLIENT_ID}
  &redirect_uri={EXACT_REGISTERED_CALLBACK_URL}
  &code_challenge={BASE64URL_SHA256_OF_CODE_VERIFIER}
  &code_challenge_method=S256
  &scope=openid+profile+email+offline_access
  &state={RANDOM_CSRF_STATE}
  &nonce={RANDOM_OIDC_NONCE}
\`\`\`

### Step 2: Token Exchange
Send a \`POST\` request (server-side with \`client_secret\` for confidential web/backend apps, or directly with PKCE S256 and \`token_endpoint_auth_method=none\` for public native/mobile apps):
\`\`\`
POST ${BASE_URL}/token
Content-Type: application/x-www-form-urlencoded

grant_type=authorization_code
&code={AUTHORIZATION_CODE}
&code_verifier={ORIGINAL_CODE_VERIFIER}
&redirect_uri={EXACT_REGISTERED_CALLBACK_URL}
&client_id={CLIENT_ID}
&client_secret={CLIENT_SECRET_IF_CONFIDENTIAL}
\`\`\`
Returns RS256 \`access_token\` (15 min / 900s default), RS256 \`id_token\` (with \`nonce\` echoed when sent), and opaque rotating \`refresh_token\` (30 days / 2,592,000s default).

### Step 3: Validate ID Token
Verify the RS256 signature against \`${BASE_URL}/.well-known/jwks.json\` and assert:
- \`iss === "${BASE_URL}"\`
- \`aud === "{CLIENT_ID}"\`
- \`nonce === "{ORIGINAL_NONCE}"\` (when sent)
- \`exp\` is in the future
- Use \`sub\` as the immutable user identifier.

### Step 4: Refresh Token Rotation & Theft Detection
\`\`\`
POST ${BASE_URL}/token
Content-Type: application/x-www-form-urlencoded

grant_type=refresh_token
&refresh_token={REFRESH_TOKEN}
&client_id={CLIENT_ID}
\`\`\`
Every refresh returns a new refresh token and invalidates the previous one. Replaying an already-consumed refresh token automatically revokes the entire token family and backing session.

### Step 5: UserInfo & Revocation
- \`GET ${BASE_URL}/userinfo\` with \`Authorization: Bearer {access_token}\` (or \`Authorization: DPoP {access_token}\` + \`DPoP\` proof header for sender-constrained tokens). Claims are scoped by \`openid\`, \`profile\`, and \`email\`.
- \`POST ${BASE_URL}/revoke\` (RFC 7009) with \`token={refresh_token}\`.

## 3. Session & Cookie Security Model
- **BFF Pattern:** The browser only holds an opaque UUID session cookie (\`__Host-playsole_session\` or \`__Secure-playsole_session\` when cross-subdomain SSO is active).
- **Cookie Flags:** \`HttpOnly\`, \`Secure\`, \`SameSite=Lax\`, \`Path=/\`, 30-day maxAge.
- **Session Pool Isolation:** Browser sessions (max 5 concurrent, deduplicated per user-agent) are isolated from OAuth client token sessions (capped per client) so app token exchanges never evict browser sessions.
- **Single Sign-Out:** Navigating to \`${BASE_URL}/logout\` or \`${BASE_URL}/sso/logout\` destroys the server-side session and clears all session cookies.

## 4. Security Features
- WebAuthn Passkeys, TOTP 2FA, and single-use backup codes.
- Per-client and tenant-wide MFA enforcement policies.
- DPoP (RFC 9449) sender-constrained access and refresh tokens.
- Double-submit CSRF protection with constant-time verification on all state-changing endpoints.
- Strict open-redirect validation on all \`return_to\` parameters.
`;

/**
 * RFC 9116 security.txt for domain trust and responsible vulnerability disclosure.
 */
export const SECURITY_TXT = `Contact: mailto:security@playsole.xyz
Contact: mailto:support@playsole.xyz
Expires: 2027-12-31T23:59:59.000Z
Preferred-Languages: en
Canonical: ${BASE_URL}/.well-known/security.txt
Policy: ${BASE_URL}/privacy
`;
