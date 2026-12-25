/**
 * Admin Email Beautifier & Resend HTTP Transport (Cloudflare Workers + Node compatible).
 * Uses native fetch() against https://api.resend.com/emails and /emails/batch
 * with zero platform-locked SDK dependencies.
 */

export type EmailAccent = 'blue' | 'emerald' | 'amber' | 'rose' | 'slate';

export interface AdminEmailTemplateInput {
  subject: string;
  senderName?: string;
  preheader?: string;
  badge?: string;
  headline?: string;
  body: string;
  ctaLabel?: string;
  ctaUrl?: string;
  replyTo?: string;
  accent?: EmailAccent;
}

export interface EmailRecipient {
  email: string;
  name?: string;
}

export interface SendBatchResult {
  sentCount: number;
  failedCount: number;
  errors: string[];
}

const ACCENT_PALETTE: Record<EmailAccent, { primary: string; badgeBg: string; badgeText: string; calloutBg: string; calloutBorder: string }> = {
  blue: {
    primary: '#0076FE',
    badgeBg: '#EFF6FF',
    badgeText: '#1D4ED8',
    calloutBg: '#F0F7FF',
    calloutBorder: '#0076FE',
  },
  emerald: {
    primary: '#10B981',
    badgeBg: '#ECFDF5',
    badgeText: '#047857',
    calloutBg: '#ECFDF5',
    calloutBorder: '#10B981',
  },
  amber: {
    primary: '#D97706',
    badgeBg: '#FFFBEB',
    badgeText: '#B45309',
    calloutBg: '#FFFBEB',
    calloutBorder: '#F59E0B',
  },
  rose: {
    primary: '#E11D48',
    badgeBg: '#FFF1F2',
    badgeText: '#BE123C',
    calloutBg: '#FFF1F2',
    calloutBorder: '#E11D48',
  },
  slate: {
    primary: '#0F172A',
    badgeBg: '#F1F5F9',
    badgeText: '#334155',
    calloutBg: '#F8FAFC',
    calloutBorder: '#475569',
  },
};

export function escapeEmailHtml(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

export function applyPersonalization(text: string, recipient: EmailRecipient): string {
  const safeName = (recipient.name || '').trim() || 'there';
  const safeEmail = (recipient.email || '').trim();
  return (text || '')
    .replace(/\{\{\s*name\s*\}\}/gi, safeName)
    .replace(/\{\{\s*email\s*\}\}/gi, safeEmail);
}

function formatInlineMarkdown(escapedLine: string, accentPrimary: string): string {
  let out = escapedLine;
  // Links: [label](https://...)
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label: string, rawUrl: string) => {
    const unescapedUrl = rawUrl.replace(/&amp;/g, '&').trim();
    if (!isSafeHttpUrl(unescapedUrl)) return label;
    return `<a href="${escapeEmailHtml(unescapedUrl)}" style="color:${accentPrimary};text-decoration:underline;font-weight:500;" target="_blank" rel="noopener noreferrer">${label}</a>`;
  });
  // Inline code: `code`
  out = out.replace(/`([^`]+)`/g, '<code style="background:#F1F5F9;color:#0F172A;padding:2px 6px;border-radius:4px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13px;">$1</code>');
  // Bold: **text**
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong style="color:#0F172A;font-weight:600;">$1</strong>');
  // Italic: *text*
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  return out;
}

/**
 * Convert safe Markdown-like formatting into email-client-compatible inline-styled HTML.
 */
export function renderFormattedBodyHtml(rawBody: string, accent: EmailAccent = 'blue'): string {
  const palette = ACCENT_PALETTE[accent] || ACCENT_PALETTE.blue;
  const lines = (rawBody || '').replace(/\r\n/g, '\n').split('\n');
  const blocks: string[] = [];

  let i = 0;
  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      i++;
      continue;
    }

    // Heading 1: # Title
    if (trimmed.startsWith('# ')) {
      const text = formatInlineMarkdown(escapeEmailHtml(trimmed.slice(2).trim()), palette.primary);
      blocks.push(`<h2 style="margin:20px 0 10px;font-size:20px;line-height:1.3;font-weight:700;color:#0F172A;letter-spacing:-0.02em;">${text}</h2>`);
      i++;
      continue;
    }

    // Heading 2: ## Subtitle
    if (trimmed.startsWith('## ')) {
      const text = formatInlineMarkdown(escapeEmailHtml(trimmed.slice(3).trim()), palette.primary);
      blocks.push(`<h3 style="margin:18px 0 8px;font-size:16px;line-height:1.35;font-weight:700;color:#0F172A;">${text}</h3>`);
      i++;
      continue;
    }

    // Divider: ---
    if (trimmed === '---' || trimmed === '***') {
      blocks.push('<hr style="border:none;border-top:1px solid #E2E8F0;margin:20px 0;">');
      i++;
      continue;
    }

    // Callout / blockquote: > Note
    if (trimmed.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        quoteLines.push(formatInlineMarkdown(escapeEmailHtml(lines[i].trim().slice(2).trim()), palette.primary));
        i++;
      }
      blocks.push(
        `<div style="margin:16px 0;padding:14px 16px;background:${palette.calloutBg};border-left:3px solid ${palette.calloutBorder};border-radius:0 8px 8px 0;font-size:14px;line-height:1.6;color:#1E293B;">${quoteLines.join('<br>')}</div>`
      );
      continue;
    }

    // Bullet list: - item or * item
    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      const items: string[] = [];
      while (i < lines.length && (lines[i].trim().startsWith('- ') || lines[i].trim().startsWith('* '))) {
        const itemText = formatInlineMarkdown(escapeEmailHtml(lines[i].trim().slice(2).trim()), palette.primary);
        items.push(`<li style="margin:0 0 6px;color:#334155;">${itemText}</li>`);
        i++;
      }
      blocks.push(`<ul style="margin:12px 0 16px;padding-left:20px;font-size:15px;line-height:1.65;">${items.join('')}</ul>`);
      continue;
    }

    // Regular paragraph (group consecutive plain lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('# ') &&
      !lines[i].trim().startsWith('## ') &&
      !lines[i].trim().startsWith('> ') &&
      !lines[i].trim().startsWith('- ') &&
      !lines[i].trim().startsWith('* ') &&
      lines[i].trim() !== '---' &&
      lines[i].trim() !== '***'
    ) {
      paraLines.push(formatInlineMarkdown(escapeEmailHtml(lines[i].trim()), palette.primary));
      i++;
    }
    blocks.push(`<p style="margin:0 0 14px;font-size:15px;line-height:1.68;color:#334155;">${paraLines.join('<br>')}</p>`);
  }

  return blocks.join('\n');
}

export function renderPlainTextEmail(input: AdminEmailTemplateInput, recipient: EmailRecipient): string {
  const parts: string[] = [];
  if (input.badge?.trim()) parts.push(`[${applyPersonalization(input.badge.trim(), recipient).toUpperCase()}]`);
  if (input.headline?.trim()) parts.push(applyPersonalization(input.headline.trim(), recipient));
  const cleanBody = applyPersonalization(input.body || '', recipient)
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)');
  parts.push(cleanBody);
  if (input.ctaLabel?.trim() && input.ctaUrl?.trim() && isSafeHttpUrl(input.ctaUrl)) {
    parts.push(`${input.ctaLabel.trim()}: ${input.ctaUrl.trim()}`);
  }
  parts.push('---\nPlaysole One Identity Platform • https://one.playsole.xyz');
  return parts.join('\n\n');
}

export function renderBrandedEmailHtml(input: AdminEmailTemplateInput, recipient: EmailRecipient): string {
  const accent: EmailAccent = input.accent && ACCENT_PALETTE[input.accent] ? input.accent : 'blue';
  const palette = ACCENT_PALETTE[accent];
  const baseUrl = (process.env.PUBLIC_ORIGIN || process.env.BASE_URL || 'https://one.playsole.xyz').replace(/\/+$/, '');

  const subject = applyPersonalization(input.subject || 'Message from Playsole One', recipient);
  const preheader = input.preheader ? applyPersonalization(input.preheader, recipient) : '';
  const badge = input.badge ? applyPersonalization(input.badge.trim(), recipient) : '';
  const headline = input.headline ? applyPersonalization(input.headline.trim(), recipient) : '';
  const bodyHtml = renderFormattedBodyHtml(applyPersonalization(input.body || '', recipient), accent);

  const hasCta = Boolean(input.ctaLabel?.trim() && input.ctaUrl?.trim() && isSafeHttpUrl(input.ctaUrl));
  const ctaBlock = hasCta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 8px;">
        <tr>
          <td style="border-radius:9999px;background:${palette.primary};">
            <a href="${escapeEmailHtml(input.ctaUrl!.trim())}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 26px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:14px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:9999px;">
              ${escapeEmailHtml(applyPersonalization(input.ctaLabel!.trim(), recipient))}
            </a>
          </td>
        </tr>
      </table>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeEmailHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  ${preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeEmailHtml(preheader)}</div>` : ''}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F8FAFC;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden;box-shadow:0 4px 20px rgba(15,23,42,0.05);">
          <!-- Top Accent Bar -->
          <tr>
            <td style="height:4px;background:${palette.primary};font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <!-- Brand Header -->
          <tr>
            <td style="padding:24px 32px 16px;border-bottom:1px solid #F1F5F9;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <img src="${escapeEmailHtml(baseUrl)}/logo.png" alt="Playsole One" width="26" height="26" style="vertical-align:middle;border-radius:6px;margin-right:10px;">
                    <span style="font-size:16px;font-weight:700;color:#0F172A;vertical-align:middle;letter-spacing:-0.02em;">Playsole One</span>
                  </td>
                  ${badge ? `<td align="right" style="vertical-align:middle;">
                    <span style="display:inline-block;padding:4px 10px;border-radius:9999px;background:${palette.badgeBg};color:${palette.badgeText};font-size:11px;font-weight:700;letter-spacing:0.05em;text-transform:uppercase;">${escapeEmailHtml(badge)}</span>
                  </td>` : ''}
                </tr>
              </table>
            </td>
          </tr>
          <!-- Body Content -->
          <tr>
            <td style="padding:28px 32px 24px;">
              ${headline ? `<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;font-weight:700;color:#0F172A;letter-spacing:-0.025em;">${escapeEmailHtml(headline)}</h1>` : ''}
              ${bodyHtml}
              ${ctaBlock}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding:18px 32px 24px;background-color:#F8FAFC;border-top:1px solid #F1F5F9;">
              <p style="margin:0 0 6px;font-size:12px;line-height:1.5;color:#64748B;">
                This message was sent by <strong>Playsole One</strong> regarding your account${recipient.email ? ` (${escapeEmailHtml(recipient.email)})` : ''}.
              </p>
              <p style="margin:0;font-size:12px;line-height:1.5;color:#94A3B8;">
                <a href="${escapeEmailHtml(baseUrl)}/dashboard" style="color:#64748B;text-decoration:underline;">Account Dashboard</a>
                &nbsp;&bull;&nbsp;
                <a href="${escapeEmailHtml(baseUrl)}/security" style="color:#64748B;text-decoration:underline;">Security</a>
                &nbsp;&bull;&nbsp;
                <a href="${escapeEmailHtml(baseUrl)}/status" style="color:#64748B;text-decoration:underline;">System Status</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.trim());
}

export function extractFromAddress(rawFromEnv?: string): { defaultName: string; address: string } {
  const raw = (rawFromEnv || '').trim();
  const angleMatch = raw.match(/^(.*?)<\s*([^<>\s]+@[^<>\s]+)\s*>$/);
  if (angleMatch) {
    const parsedName = angleMatch[1].replace(/["<>]/g, '').trim();
    return {
      defaultName: parsedName || 'Playsole One',
      address: angleMatch[2].trim(),
    };
  }
  if (raw.includes('@')) {
    return { defaultName: 'Playsole One', address: raw };
  }
  return { defaultName: 'Playsole One', address: 'no-reply@one.playsole.xyz' };
}

export function formatResendFromHeader(rawFromEnv?: string, senderName?: string): string {
  const { defaultName, address } = extractFromAddress(rawFromEnv);
  const cleanName = (senderName || '')
    .replace(/[<>"\r\n]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  const finalName = cleanName || defaultName || 'Playsole One';
  return `${finalName} <${address}>`;
}

/**
 * Send personalized branded emails to 1..N recipients using Resend's HTTP API
 * (/emails for single recipient, /emails/batch in chunks of 100 for broadcasts).
 */
export async function sendResendAdminEmails(
  input: AdminEmailTemplateInput,
  recipients: EmailRecipient[],
): Promise<SendBatchResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('RESEND_API_KEY is not configured in environment variables.');
  }
  const from = formatResendFromHeader(process.env.RESEND_FROM_EMAIL, input.senderName);
  const replyTo = (input.replyTo || process.env.RESEND_REPLY_TO || 'support@playsole.xyz').trim();
  const replyToField = replyTo && replyTo.includes('@') ? { reply_to: replyTo } : {};

  const validRecipients = recipients.filter((r) => r.email && r.email.includes('@'));
  if (validRecipients.length === 0) {
    return { sentCount: 0, failedCount: 0, errors: ['No valid recipient email addresses found.'] };
  }

  let sentCount = 0;
  let failedCount = 0;
  const errors: string[] = [];

  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  const postResendWithRetry = async (url: string, body: unknown): Promise<Response> => {
    const res = await globalThis.fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (res.status === 429) {
      const retryAfterSec = parseInt(res.headers.get('retry-after') || '1', 10);
      await sleep(Math.min(Math.max(retryAfterSec, 1), 3) * 1000);
      return globalThis.fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });
    }
    return res;
  };

  // Single recipient: use /emails
  if (validRecipients.length === 1) {
    const r = validRecipients[0];
    const payload = {
      from,
      ...replyToField,
      to: [r.email],
      subject: applyPersonalization(input.subject, r),
      html: renderBrandedEmailHtml(input, r),
      text: renderPlainTextEmail(input, r),
    };
    const res = await postResendWithRetry('https://api.resend.com/emails', payload);
    if (res.ok) {
      sentCount = 1;
    } else {
      failedCount = 1;
      const errBody = await res.text().catch(() => '');
      errors.push(`Resend HTTP ${res.status}: ${errBody.slice(0, 200)}`);
    }
    return { sentCount, failedCount, errors };
  }

  // Multiple recipients: use /emails/batch in chunks of 100 with polite 550ms pacing
  const CHUNK_SIZE = 100;
  for (let i = 0; i < validRecipients.length; i += CHUNK_SIZE) {
    if (i > 0) await sleep(550);
    const chunk = validRecipients.slice(i, i + CHUNK_SIZE);
    const batchPayload = chunk.map((r) => ({
      from,
      ...replyToField,
      to: [r.email],
      subject: applyPersonalization(input.subject, r),
      html: renderBrandedEmailHtml(input, r),
      text: renderPlainTextEmail(input, r),
    }));

    try {
      const res = await postResendWithRetry('https://api.resend.com/emails/batch', batchPayload);
      if (res.ok) {
        sentCount += chunk.length;
      } else {
        failedCount += chunk.length;
        const errBody = await res.text().catch(() => '');
        errors.push(`Batch ${Math.floor(i / CHUNK_SIZE) + 1} failed (HTTP ${res.status}): ${errBody.slice(0, 200)}`);
      }
    } catch (err: any) {
      failedCount += chunk.length;
      errors.push(`Batch ${Math.floor(i / CHUNK_SIZE) + 1} error: ${err?.message || String(err)}`);
    }
  }

  return { sentCount, failedCount, errors };
}
