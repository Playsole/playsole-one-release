import { describe, it, expect } from 'vitest';
import request from 'supertest';
import gatewayApp from '../../gateway/src/index';

describe('SEO & GEO Optimization Suite', () => {
  it('GET /robots.txt serves valid crawler directives with sitemap reference', async () => {
    const res = await request(gatewayApp).get('/robots.txt');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/plain');
    expect(res.text).toContain('User-agent: *');
    expect(res.text).toContain('Disallow: /api/');
    expect(res.text).toContain('Disallow: /mfa/');
    expect(res.text).toContain('Disallow: /dashboard');
    expect(res.text).toContain('Sitemap: https://one.playsole.xyz/sitemap.xml');
  });

  it('GET /sitemap.xml serves XML sitemap with canonical pages and xhtml alternates', async () => {
    const res = await request(gatewayApp).get('/sitemap.xml');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('xml');
    expect(res.text).toContain('<loc>https://one.playsole.xyz/</loc>');
    expect(res.text).toContain('<loc>https://one.playsole.xyz/developers</loc>');
    expect(res.text).toContain('<loc>https://one.playsole.xyz/status</loc>');
    expect(res.text).toContain('<loc>https://one.playsole.xyz/privacy</loc>');
    expect(res.text).toContain('<loc>https://one.playsole.xyz/terms</loc>');
    expect(res.text).toContain('hreflang="x-default"');
  });

  it('GET /site.webmanifest serves PWA manifest', async () => {
    const res = await request(gatewayApp).get('/site.webmanifest');
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Playsole One Identity');
    expect(res.body.short_name).toBe('Playsole One');
    expect(res.body.start_url).toBe('/');
    expect(res.body.theme_color).toBe('#0076FE');
  });

  it('GET / includes rich SEO, Geo meta tags, @getplaysole X card, and JSON-LD schema with Playsole Ltd.', async () => {
    const res = await request(gatewayApp).get('/');
    expect(res.status).toBe(200);
    expect(res.headers['content-language']).toBe('en-US');
    expect(res.headers['vary']).toContain('Accept-Language');

    // Canonical & Geo
    expect(res.text).toContain('<link rel="canonical" href="https://one.playsole.xyz/">');
    expect(res.text).toContain('<meta name="geo.region" content="US">');
    expect(res.text).toContain('<meta name="geo.placename" content="Global Edge Network">');
    expect(res.text).toContain('<link rel="alternate" hreflang="x-default" href="https://one.playsole.xyz/">');

    // OpenGraph & Twitter
    expect(res.text).toContain('<meta property="og:site_name" content="Playsole One">');
    expect(res.text).toContain('<meta name="twitter:card" content="summary_large_image">');
    expect(res.text).toContain('<meta name="twitter:site" content="@getplaysole">');
    expect(res.text).toContain('<meta name="twitter:creator" content="@getplaysole">');

    // Schema JSON-LD & Company entity
    expect(res.text).toContain('"@type":"Organization"');
    expect(res.text).toContain('"name":"Playsole Ltd."');
    expect(res.text).toContain('https://x.com/getplaysole');
    expect(res.text).not.toContain('Playsole Inc');
  });

  it('GET /developers includes developer documentation SEO & Article schema', async () => {
    const res = await request(gatewayApp).get('/developers');
    expect(res.status).toBe(200);
    expect(res.text).toContain('<link rel="canonical" href="https://one.playsole.xyz/developers">');
    expect(res.text).toContain('<meta name="twitter:site" content="@getplaysole">');
    expect(res.text).toContain('"@type":"TechArticle"');
    expect(res.text).toContain('"name":"Playsole Ltd."');
  });

  it('GET /status includes system status SEO & WebPage schema', async () => {
    const res = await request(gatewayApp).get('/status');
    expect(res.status).toBe(200);
    expect(res.text).toContain('<link rel="canonical" href="https://one.playsole.xyz/status">');
    expect(res.text).toContain('<meta name="twitter:site" content="@getplaysole">');
    expect(res.text).toContain('Playsole One Real-Time Platform Status');
    expect(res.text).toContain('"@type":"BreadcrumbList"');
  });

  it('GET /llms.txt and GET /llms-full.txt serve GEO AI-crawler documentation', async () => {
    const res = await request(gatewayApp).get('/llms.txt');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/plain');
    expect(res.text).toContain('# Playsole One');
    expect(res.text).toContain('https://one.playsole.xyz/.well-known/openid-configuration');
    expect(res.text).toContain('https://one.playsole.xyz/llms-full.txt');

    const full = await request(gatewayApp).get('/llms-full.txt');
    expect(full.status).toBe(200);
    expect(full.headers['content-type']).toContain('text/plain');
    expect(full.text).toContain('PKCE S256');
    expect(full.text).toContain('Refresh Token Rotation');
    expect(full.text).toContain('DPoP');
  });

  it('GET /.well-known/security.txt serves RFC 9116 security policy', async () => {
    const res = await request(gatewayApp).get('/.well-known/security.txt');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/plain');
    expect(res.text).toContain('Contact: mailto:security@playsole.xyz');
    expect(res.text).toContain('Canonical: https://one.playsole.xyz/.well-known/security.txt');
  });

  it('welcomes AI search crawlers in /robots.txt and lists /llms.txt in /sitemap.xml', async () => {
    const robots = await request(gatewayApp).get('/robots.txt');
    expect(robots.text).toContain('User-agent: OAI-SearchBot');
    expect(robots.text).toContain('User-agent: PerplexityBot');
    expect(robots.text).toContain('User-agent: ClaudeBot');
    expect(robots.text).toContain('Allow: /llms.txt');

    const sitemap = await request(gatewayApp).get('/sitemap.xml');
    expect(sitemap.text).toContain('<loc>https://one.playsole.xyz/llms.txt</loc>');
    expect(sitemap.text).toContain('<loc>https://one.playsole.xyz/llms-full.txt</loc>');
  });

  it('emits GEO Link + X-Robots-Tag headers on public pages and noindex on auth routes', async () => {
    const home = await request(gatewayApp).get('/');
    expect(home.headers['x-robots-tag']).toContain('index, follow');
    expect(home.headers['link']).toContain('https://one.playsole.xyz/llms.txt');
    expect(home.text).toContain('"@type":"FAQPage"');
    expect(home.text).toContain('"@type":"SpeakableSpecification"');
    expect(home.text).toContain('rel="alternate" type="text/plain" href="https://one.playsole.xyz/llms.txt"');

    const devs = await request(gatewayApp).get('/developers');
    expect(devs.text).toContain('"@type":"WebAPI"');
    expect(devs.text).toContain('"@type":"HowTo"');
    expect(devs.text).toContain('"@type":"BreadcrumbList"');

    const login = await request(gatewayApp).get('/login');
    expect(login.headers['x-robots-tag']).toBe('noindex, nofollow, noarchive');
  });
});
