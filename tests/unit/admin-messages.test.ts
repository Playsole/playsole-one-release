import { describe, it, expect } from 'vitest';
import {
  renderBrandedEmailHtml,
  renderPlainTextEmail,
  renderFormattedBodyHtml,
  isSafeHttpUrl,
  formatResendFromHeader,
} from '../../gateway/src/adminMailer';
import { adminMessagesPage } from '../../gateway/src/adminMessagesView';

describe('Admin Messages & Resend Email Beautifier', () => {
  it('renders branded HTML email with personalization, formatting, accent, and CTA', () => {
    const html = renderBrandedEmailHtml(
      {
        subject: 'Update for {{name}}',
        preheader: 'Important news',
        badge: 'SECURITY NOTICE',
        headline: 'Hello {{name}}',
        body: '# Title\n\nCheck **bold**, *italic*, `code`, and [Playsole](https://one.playsole.xyz).\n\n- Item 1\n- Item 2\n\n> Callout for {{email}}',
        ctaLabel: 'Open Security',
        ctaUrl: 'https://one.playsole.xyz/security',
        accent: 'emerald',
      },
      { email: 'ada@example.com', name: 'Ada' },
    );

    expect(html).toContain('Playsole One');
    expect(html).toContain('SECURITY NOTICE');
    expect(html).toContain('Hello Ada');
    expect(html).toContain('<strong');
    expect(html).toContain('<em>italic</em>');
    expect(html).toContain('Callout for ada@example.com');
    expect(html).toContain('https://one.playsole.xyz/security');
    expect(html).toContain('Open Security');
    expect(html).toContain('#10B981');
  });

  it('escapes raw HTML and blocks javascript: URLs in body and CTA', () => {
    const bodyHtml = renderFormattedBodyHtml(
      '<script>alert(1)</script> [click](javascript:alert(1))',
      'blue',
    );
    expect(bodyHtml).not.toContain('<script>');
    expect(bodyHtml).toContain('&lt;script&gt;');
    expect(bodyHtml).not.toContain('javascript:');
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('https://one.playsole.xyz')).toBe(true);
    expect(formatResendFromHeader('noreply@one.playsole.xyz', 'Ada from Playsole')).toBe('Ada from Playsole <noreply@one.playsole.xyz>');
    expect(formatResendFromHeader('Playsole One <noreply@one.playsole.xyz>', 'Bad <Inject>\r\nName')).toBe('Bad InjectName <noreply@one.playsole.xyz>');
    expect(formatResendFromHeader('noreply@one.playsole.xyz')).toBe('Playsole One <noreply@one.playsole.xyz>');
  });

  it('generates clean plain-text email fallback', () => {
    const text = renderPlainTextEmail(
      {
        subject: 'Hello',
        badge: 'ANNOUNCEMENT',
        headline: 'Hi {{name}}',
        body: 'Visit **Playsole** at [Dashboard](https://one.playsole.xyz/dashboard).',
        ctaLabel: 'Open',
        ctaUrl: 'https://one.playsole.xyz/dashboard',
      },
      { email: 'ada@example.com', name: 'Ada' },
    );

    expect(text).toContain('[ANNOUNCEMENT]');
    expect(text).toContain('Hi Ada');
    expect(text).toContain('Visit Playsole at Dashboard (https://one.playsole.xyz/dashboard).');
    expect(text).toContain('Open: https://one.playsole.xyz/dashboard');
  });

  it('renders /admin/messages composer page with segments, preview iframe, and valid JS', () => {
    const html = adminMessagesPage({
      currentAdmin: { displayName: 'Admin', email: 'admin@playsole.xyz' },
      users: [
        { id: 'u1', email: 'verified@example.com', displayName: 'Verified User', emailVerified: true, mfaEnabled: true, status: 'active' },
        { id: 'u2', email: 'unverified@example.com', displayName: 'New User', emailVerified: false, mfaEnabled: false, status: 'active' },
      ],
      segmentCounts: { active: 2, all: 2, verified: 1, unverified: 1, no_mfa: 1, mfa_enabled: 1, suspended: 0 },
      history: [],
      resendConfigured: true,
      fromEmail: 'noreply@one.playsole.xyz',
      defaultSenderName: 'Playsole One',
      initialPreviewHtml: '<html><body>Preview</body></html>',
    });

    expect(html).toContain('Messages &amp; Email Broadcasts');
    expect(html).toContain('data-seg="verified"');
    expect(html).toContain('data-seg="unverified"');
    expect(html).toContain('data-seg="selected"');
    expect(html).toContain('id="previewFrame"');
    expect(html).toContain('id="msgMobileMenuBtn"');
    expect(html).toContain('id="sendConfirmModal"');
    expect(html).toContain('id="selectedChipsWrap"');
    expect(html).toContain('id="msgReplyTo"');
    expect(html).not.toContain('window.confirm(');
    expect(html).toContain('renderLivePreviewHtml');
    expect(html).toContain('/admin/messages/send');
    expect(html).toContain("x-csrf-token");

    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
    expect(scripts.length).toBeGreaterThan(1);
    for (const match of scripts) {
      expect(() => new Function(match[1])).not.toThrow();
    }

    // Execute the composer script in a lightweight mock DOM and verify realtime preview updates on input
    const els: Record<string, any> = {};
    const mk = (id: string) => ({
      id,
      value: '',
      srcdoc: '',
      style: {},
      textContent: '',
      classList: { add() {}, remove() {}, toggle() {} },
      setAttribute() {},
      getAttribute() { return ''; },
      addEventListener(ev: string, fn: Function) { (this as any)['on_' + ev] = fn; },
      querySelectorAll() { return []; },
      querySelector() { return null; },
    });
    const doc = {
      cookie: '',
      getElementById(id: string) { return els[id] || (els[id] = mk(id)); },
      querySelectorAll() { return []; },
      createElement() { return mk('el'); },
    };
    const win = { location: { origin: 'https://one.playsole.xyz' } };

    new Function('document', 'window', scripts[1][1])(doc, win);
    els.msgSubject.value = 'Live Test Subject';
    els.msgSenderName.value = 'Ada from Playsole';
    els.msgHeadline.value = 'Hi {{name}}';
    els.msgBody.value = 'Hello **World** and *italic* with [Link](https://one.playsole.xyz)';
    els.msgBody.on_input();

    expect(els.inboxPreviewFrom.textContent).toBe('From: Ada from Playsole <noreply@one.playsole.xyz>');
    expect(els.inboxPreviewSubject.textContent).toBe('Live Test Subject');
    expect(els.sendRealBtn.textContent).toBe('Send to 2 Users');
    expect(els.previewFrame.srcdoc).toContain('Hi Admin');
    expect(els.previewFrame.srcdoc).toContain('<strong');
    expect(els.previewFrame.srcdoc).toContain('World');
    expect(els.previewFrame.srcdoc).toContain('<em>italic</em>');
    expect(els.previewFrame.srcdoc).toContain('https://one.playsole.xyz');
  });
});
