import { injectTheme } from './theme';

export interface AdminMessageUser {
  id: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  mfaEnabled: boolean;
  status: string;
}

export interface AdminMessageHistoryItem {
  id: string;
  senderEmail: string;
  audienceSegment: string;
  audienceLabel: string;
  recipientCount: number;
  sentCount: number;
  failedCount: number;
  subject: string;
  status: string;
  createdAt: string;
}

export interface AdminMessagesPageData {
  currentAdmin: {
    displayName: string;
    email: string;
  };
  users: AdminMessageUser[];
  segmentCounts: {
    active: number;
    all: number;
    verified: number;
    unverified: number;
    no_mfa: number;
    mfa_enabled: number;
    suspended: number;
  };
  history: AdminMessageHistoryItem[];
  resendConfigured: boolean;
  fromEmail: string;
  defaultSenderName?: string;
  replyToEmail?: string;
  initialPreviewHtml: string;
}

function escapeHtml(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function adminMessagesPage(data: AdminMessagesPageData): string {
  const safeUsersJson = JSON.stringify(data.users).replace(/</g, '\\u003c');
  const safeCountsJson = JSON.stringify(data.segmentCounts);

  const historyRows = data.history.length > 0
    ? data.history.map((h) => {
        const badgeClass = h.status === 'sent' ? 'pill-ok' : h.status === 'test' ? 'pill-info' : h.status === 'partial' ? 'pill-warn' : 'pill-err';
        return `
          <div class="hist-row">
            <div class="hist-main">
              <div class="hist-subject">${escapeHtml(h.subject)}</div>
              <div class="hist-meta">
                <span>${escapeHtml(h.audienceLabel)}</span>
                &middot;
                <span>${h.sentCount}/${h.recipientCount} delivered</span>
                &middot;
                <time class="local-time" datetime="${escapeHtml(h.createdAt)}">${escapeHtml(new Date(h.createdAt).toLocaleString())}</time>
              </div>
            </div>
            <span class="hist-pill ${badgeClass}">${escapeHtml(h.status)}</span>
          </div>`;
      }).join('')
    : `<div class="hist-empty">No messages sent yet. Use the composer to send a test email or broadcast.</div>`;

  return injectTheme(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<title>Messages & Broadcasts — Playsole One Admin Studio</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
<link rel="icon" type="image/png" href="/logo.png">
<style>
  :root {
    --brand: #0076FE;
    --brand-hover: #0060D0;
    --bg-canvas: #F8FAFC;
    --surface-island: rgba(255, 255, 255, 0.85);
    --surface-card: #FFFFFF;
    --surface-subtle: #F1F5F9;
    --border-glass: rgba(226, 232, 240, 0.8);
    --border-color: rgba(226, 232, 240, 0.85);
    --text-primary: #090D16;
    --text-secondary: #475569;
    --text-muted: #94A3B8;
    --success: #10B981;
    --warning: #F59E0B;
    --danger: #EF4444;
    --danger-surface: #FEF2F2;
    --dock-height: 62px;
    --radius-xl: 20px;
    --radius-lg: 14px;
    --radius-md: 10px;
    --radius-pill: 9999px;
    --shadow-island: 0 10px 30px -5px rgba(0, 0, 0, 0.06), 0 4px 12px -2px rgba(0, 0, 0, 0.03);
    --shadow-card: 0 4px 20px -2px rgba(15, 23, 42, 0.04), 0 1px 3px 0 rgba(15, 23, 42, 0.03);
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: 'Plus Jakarta Sans', 'Inter', -apple-system, sans-serif;
    background: var(--bg-canvas);
    color: var(--text-primary);
    min-height: 100vh;
    -webkit-font-smoothing: antialiased;
    overflow-x: hidden;
    position: relative;
  }
  body::before {
    content: "";
    position: fixed;
    top: -200px;
    left: 50%;
    transform: translateX(-50%);
    width: 1100px;
    height: 450px;
    background: radial-gradient(circle, rgba(245, 158, 11, 0.05) 0%, rgba(0, 118, 254, 0.06) 45%, transparent 70%);
    pointer-events: none;
    z-index: 0;
  }

  /* Identical Admin Studio Floating Omni-Dock */
  .island-dock-container {
    position: sticky;
    top: 18px;
    z-index: 100;
    width: 100%;
    max-width: 1160px;
    margin: 0 auto;
    padding: 0 20px;
  }
  .island-dock {
    background: var(--surface-island);
    backdrop-filter: blur(24px);
    -webkit-backdrop-filter: blur(24px);
    border: 1px solid var(--border-glass);
    box-shadow: var(--shadow-island);
    border-radius: var(--radius-pill);
    height: var(--dock-height);
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 10px 0 16px;
  }
  .dock-brand {
    display: flex; align-items: center; gap: 10px; text-decoration: none; cursor: pointer;
  }
  .dock-brand-logo { width: 28px; height: 28px; border-radius: 8px; object-fit: contain; }
  .dock-brand-text {
    font-weight: 700; font-size: 15px; letter-spacing: -0.02em; color: var(--text-primary);
    display: flex; align-items: center; gap: 6px;
  }
  .dock-brand-badge {
    font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em;
    background: rgba(245, 158, 11, 0.12); color: #d97706; padding: 2px 7px; border-radius: var(--radius-pill);
  }
  .dock-nav-segment {
    display: flex; align-items: center; background: rgba(241, 245, 249, 0.8);
    border: 1px solid rgba(226, 232, 240, 0.6); padding: 4px; border-radius: var(--radius-pill); gap: 4px;
  }
  .dock-btn {
    border: none; background: transparent; padding: 7px 15px; border-radius: var(--radius-pill);
    font-size: 13px; font-weight: 600; color: var(--text-secondary); cursor: pointer;
    display: flex; align-items: center; gap: 7px; transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
    white-space: nowrap; font-family: inherit; text-decoration: none;
  }
  .dock-btn:hover { color: var(--text-primary); }
  .dock-btn.active { background: #ffffff; color: var(--brand); box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06); }
  .dock-badge-num {
    font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 999px;
    background: rgba(0, 118, 254, 0.1); color: var(--brand);
  }
  .dock-dropdown { position: relative; display: inline-flex; align-items: center; }
  .dock-dropdown-caret { transition: transform 0.18s ease; opacity: 0.7; }
  .dock-dropdown:hover .dock-dropdown-caret, .dock-dropdown:focus-within .dock-dropdown-caret { transform: rotate(180deg); opacity: 1; }
  .dock-dropdown-menu {
    position: absolute; top: 100%; left: 50%; transform: translateX(-50%) translateY(6px);
    padding-top: 10px; opacity: 0; visibility: hidden; pointer-events: none;
    transition: opacity 0.16s ease, transform 0.16s ease, visibility 0.16s ease; z-index: 200; min-width: 210px;
  }
  .dock-dropdown:hover .dock-dropdown-menu, .dock-dropdown:focus-within .dock-dropdown-menu {
    opacity: 1; visibility: visible; pointer-events: auto; transform: translateX(-50%) translateY(0);
  }
  .dock-dropdown-panel {
    background: rgba(255, 255, 255, 0.96); backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px);
    border: 1px solid rgba(226, 232, 240, 0.9); border-radius: 14px; padding: 6px;
    box-shadow: 0 14px 36px -6px rgba(15, 23, 42, 0.14), 0 4px 12px -2px rgba(15, 23, 42, 0.06);
    display: flex; flex-direction: column; gap: 2px;
  }
  .dock-dropdown-item {
    width: 100%; border: none; background: transparent; padding: 9px 12px; border-radius: 10px;
    font-size: 13px; font-weight: 600; color: var(--text-secondary); cursor: pointer;
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    text-decoration: none; font-family: inherit; transition: background 0.14s ease, color 0.14s ease; text-align: left;
  }
  .dock-dropdown-item-left { display: inline-flex; align-items: center; gap: 8px; }
  .dock-dropdown-item:hover { background: rgba(0, 118, 254, 0.08); color: var(--text-primary); }
  .dock-dropdown-item.active { background: rgba(0, 118, 254, 0.12); color: var(--brand); }
  .dock-user-capsule {
    display: flex; align-items: center; gap: 10px; padding: 4px 6px 4px 12px;
    border-radius: var(--radius-pill); background: rgba(255, 255, 255, 0.6); border: 1px solid rgba(226, 232, 240, 0.6);
  }
  .dock-back-btn {
    font-size: 12px; font-weight: 600; color: var(--text-secondary); text-decoration: none;
    padding: 4px 10px; border-radius: var(--radius-pill); transition: all 0.15s ease;
  }
  .dock-back-btn:hover { color: var(--brand); background: rgba(0, 118, 254, 0.08); }
  .dock-signout-btn {
    width: 32px; height: 32px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
    color: var(--text-muted); text-decoration: none; background: transparent; transition: all 0.15s ease;
  }
  .dock-signout-btn:hover { color: var(--danger); background: var(--danger-surface); }
  .admin-avatar-pill {
    width: 32px; height: 32px; border-radius: 50%; background: #2563eb; color: #fff;
    display: flex; align-items: center; justify-content: center; font-weight: 600; font-size: 13px; user-select: none;
  }

  /* Main Stage */
  .stage { position: relative; z-index: 1; max-width: 1160px; margin: 0 auto; padding: 34px 20px 60px; }
  .page-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; margin-bottom: 20px; flex-wrap: wrap; }
  .page-title { font-family: 'Plus Jakarta Sans', sans-serif; font-size: 24px; font-weight: 700; letter-spacing: -0.025em; }
  .page-sub { font-size: 13.5px; color: var(--text-secondary); margin-top: 4px; }
  .sender-chip { font-size: 12px; color: var(--text-secondary); background: var(--surface-card); border: 1px solid var(--border-color); padding: 7px 12px; border-radius: var(--radius-pill); font-family: 'JetBrains Mono', monospace; }

  .alert-banner {
    padding: 12px 16px; border-radius: var(--radius-md); margin-bottom: 18px; font-size: 13px; font-weight: 500;
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
  }
  .alert-warn { background: #FFFBEB; border: 1px solid #FDE68A; color: #92400E; }
  .alert-ok { background: #ECFDF5; border: 1px solid #A7F3D0; color: #065F46; }
  .alert-err { background: #FEF2F2; border: 1px solid #FECACA; color: #991B1B; }

  .studio-grid { display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr); gap: 20px; align-items: start; }
  .card {
    background: var(--surface-card); border: 1px solid var(--border-color); border-radius: var(--radius-xl);
    padding: 20px; box-shadow: var(--shadow-card);
  }
  .card-title { font-family: 'Plus Jakarta Sans', sans-serif; font-size: 15px; font-weight: 700; margin-bottom: 14px; display: flex; align-items: center; justify-content: space-between; gap: 8px; }

  /* Audience Segments */
  .segment-grid { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
  .seg-btn {
    border: 1px solid var(--border-color); background: var(--surface-card); color: var(--text-secondary);
    padding: 7px 12px; border-radius: var(--radius-pill); font-size: 12.5px; font-weight: 600; cursor: pointer;
    display: inline-flex; align-items: center; gap: 6px; transition: all 0.15s ease;
  }
  .seg-btn:hover { border-color: var(--brand); color: var(--text-primary); }
  .seg-btn.active { background: var(--brand); border-color: var(--brand); color: #FFFFFF; }
  .seg-count { font-size: 11px; padding: 1px 6px; border-radius: 999px; background: rgba(15,23,42,0.08); }
  .seg-btn.active .seg-count { background: rgba(255,255,255,0.22); color: #FFFFFF; }

  /* User Picker */
  .picker-box { border: 1px solid var(--border-color); border-radius: var(--radius-md); padding: 12px; background: var(--bg-canvas); margin-bottom: 16px; display: none; }
  .picker-box.open { display: block; }
  .picker-search { width: 100%; padding: 8px 12px; border: 1px solid var(--border-color); border-radius: 8px; font-size: 13px; background: var(--surface-card); color: var(--text-primary); margin-bottom: 8px; }
  .picker-list { max-height: 200px; overflow-y: auto; display: flex; flex-direction: column; gap: 4px; }
  .picker-item {
    display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 8px;
    border-radius: 8px; cursor: pointer; font-size: 12.5px;
  }
  .picker-item:hover { background: rgba(0, 118, 254, 0.06); }
  .picker-item label { display: flex; align-items: center; gap: 8px; cursor: pointer; flex: 1; min-width: 0; }
  .picker-email { font-weight: 600; color: var(--text-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .picker-name { color: var(--text-muted); font-size: 11.5px; }
  .picker-tag { font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 5px; }
  .tag-v { background: rgba(16,185,129,0.12); color: #059669; }
  .tag-u { background: rgba(245,158,11,0.12); color: #D97706; }

  /* Presets & Accents */
  .preset-row { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 16px; }
  .preset-btn {
    font-size: 11.5px; font-weight: 600; padding: 5px 10px; border-radius: 8px;
    border: 1px solid var(--border-color); background: var(--surface-subtle); color: var(--text-secondary); cursor: pointer;
  }
  .preset-btn:hover { border-color: var(--brand); color: var(--brand); }

  .field { margin-bottom: 12px; }
  .field label { display: block; font-size: 12px; font-weight: 600; color: var(--text-secondary); margin-bottom: 5px; }
  .field input, .field textarea {
    width: 100%; padding: 9px 12px; border: 1px solid var(--border-color); border-radius: var(--radius-md);
    font-size: 13.5px; font-family: inherit; background: var(--surface-card); color: var(--text-primary);
  }
  .field input:focus, .field textarea:focus { outline: none; border-color: var(--brand); box-shadow: 0 0 0 3px rgba(0,118,254,0.12); }
  .row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }

  .accent-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .swatch {
    width: 26px; height: 26px; border-radius: 50%; border: 2px solid transparent; cursor: pointer;
    transition: transform 0.12s ease; display: inline-flex; align-items: center; justify-content: center;
  }
  .swatch:hover { transform: scale(1.1); }
  .swatch.active { box-shadow: 0 0 0 2px var(--surface-card), 0 0 0 4px var(--text-primary); }

  /* Formatting Toolbar */
  .toolbar {
    display: flex; flex-wrap: wrap; gap: 4px; padding: 6px; background: var(--surface-subtle);
    border: 1px solid var(--border-color); border-bottom: none; border-radius: var(--radius-md) var(--radius-md) 0 0;
  }
  .tb-btn {
    border: 1px solid transparent; background: transparent; color: var(--text-secondary);
    font-size: 12px; font-weight: 600; padding: 4px 8px; border-radius: 6px; cursor: pointer;
    font-family: 'Inter', sans-serif;
  }
  .tb-btn:hover { background: var(--surface-card); color: var(--text-primary); border-color: var(--border-color); }
  .tb-sep { width: 1px; background: var(--border-color); margin: 2px 4px; }
  #msgBody { border-radius: 0 0 var(--radius-md) var(--radius-md); min-height: 190px; resize: vertical; line-height: 1.55; font-family: 'JetBrains Mono', monospace; font-size: 12.5px; }

  /* Action Bar */
  .action-bar { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 16px; flex-wrap: wrap; }
  .recip-summary { font-size: 12.5px; font-weight: 600; color: var(--text-secondary); }
  .btn-group { display: flex; align-items: center; gap: 8px; }
  .btn {
    height: 40px; padding: 0 18px; border-radius: var(--radius-pill); font-size: 13px; font-weight: 600;
    cursor: pointer; border: 1px solid transparent; display: inline-flex; align-items: center; gap: 7px; transition: all 0.15s ease;
  }
  .btn-secondary { background: var(--surface-card); border-color: var(--border-color); color: var(--text-primary); }
  .btn-secondary:hover { border-color: var(--brand); color: var(--brand); }
  .btn-primary { background: var(--brand); color: #FFFFFF; }
  .btn-primary:hover { background: var(--brand-hover); }
  .btn:disabled { opacity: 0.55; cursor: not-allowed; }

  /* Preview Pane */
  .preview-controls { display: flex; align-items: center; gap: 6px; }
  .vp-btn {
    font-size: 11.5px; font-weight: 600; padding: 4px 10px; border-radius: 999px;
    border: 1px solid var(--border-color); background: var(--surface-subtle); color: var(--text-secondary); cursor: pointer;
  }
  .vp-btn.active { background: var(--brand); color: #FFFFFF; border-color: var(--brand); }
  .preview-stage {
    background: #E2E8F0; border-radius: var(--radius-lg); padding: 14px;
    display: flex; justify-content: center; overflow: hidden;
  }
  #previewFrame {
    width: 100%; height: 540px; border: none; border-radius: 10px; background: #F8FAFC;
    transition: width 0.2s ease;
  }
  #previewFrame.mobile { width: 375px; }

  /* History */
  .hist-list { display: flex; flex-direction: column; gap: 8px; }
  .hist-row {
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 10px 12px; border: 1px solid var(--border-color); border-radius: var(--radius-md); background: var(--bg-canvas);
  }
  .hist-subject { font-size: 13px; font-weight: 600; color: var(--text-primary); }
  .hist-meta { font-size: 11.5px; color: var(--text-muted); margin-top: 2px; }
  .hist-pill { font-size: 10.5px; font-weight: 700; text-transform: uppercase; padding: 3px 8px; border-radius: 999px; }
  .pill-ok { background: rgba(16,185,129,0.12); color: #059669; }
  .pill-info { background: rgba(0,118,254,0.12); color: #0076FE; }
  .pill-warn { background: rgba(245,158,11,0.12); color: #D97706; }
  .pill-err { background: rgba(239,68,68,0.12); color: #DC2626; }
  .hist-empty { font-size: 12.5px; color: var(--text-muted); padding: 10px 0; }

  [data-theme="dark"], html.dark {
    --bg-canvas: #000000;
    --surface-island: rgba(18, 18, 22, 0.9);
    --surface-card: #0A0A0D;
    --surface-subtle: #141418;
    --border-glass: rgba(255, 255, 255, 0.12);
    --border-color: rgba(255, 255, 255, 0.12);
    --text-primary: #F8FAFC;
    --text-secondary: #94A3B8;
    --text-muted: #64748B;
    --danger-surface: rgba(239, 68, 68, 0.15);
  }
  [data-theme="dark"] .island-dock { background: rgba(15, 15, 18, 0.9); border-color: rgba(255,255,255,0.12); }
  [data-theme="dark"] .dock-nav-segment { background: rgba(255,255,255,0.06); border-color: rgba(255,255,255,0.1); }
  [data-theme="dark"] .dock-btn.active { background: rgba(255,255,255,0.12); color: #60A5FA; }
  [data-theme="dark"] .dock-dropdown-panel { background: rgba(18, 18, 22, 0.96); border-color: rgba(255,255,255,0.12); box-shadow: 0 16px 40px -6px rgba(0,0,0,0.55); }
  [data-theme="dark"] .dock-user-capsule { background: rgba(255,255,255,0.06); border-color: rgba(255,255,255,0.1); }
  [data-theme="dark"] .preview-stage { background: #141418; }
  [data-theme="dark"] .seg-count { background: rgba(255,255,255,0.1); color: #CBD5E1; }
  [data-theme="dark"] .alert-warn { background: rgba(245,158,11,0.14); border-color: rgba(245,158,11,0.35); color: #FDE68A; }
  [data-theme="dark"] .alert-ok { background: rgba(16,185,129,0.14); border-color: rgba(16,185,129,0.35); color: #A7F3D0; }
  [data-theme="dark"] .alert-err { background: rgba(239,68,68,0.14); border-color: rgba(239,68,68,0.35); color: #FECACA; }

  /* Sticky preview card & Inbox meta header */
  .preview-card { position: sticky; top: 96px; }
  .inbox-meta-bar {
    background: var(--bg-canvas); border: 1px solid var(--border-color); border-radius: var(--radius-md);
    padding: 10px 12px; margin-bottom: 12px; display: flex; flex-direction: column; gap: 3px;
  }
  .inbox-meta-from { font-size: 11.5px; color: var(--text-muted); font-family: 'JetBrains Mono', monospace; }
  .inbox-meta-subject { font-size: 13.5px; font-weight: 700; color: var(--text-primary); }
  .inbox-meta-preheader { font-size: 12px; color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  /* Selected-user chips */
  .selected-chips-wrap { display: none; flex-wrap: wrap; align-items: center; gap: 6px; margin-bottom: 8px; }
  .selected-chips-wrap.has-chips { display: flex; }
  .user-chip {
    display: inline-flex; align-items: center; gap: 5px; font-size: 11.5px; font-weight: 600;
    padding: 3px 8px; border-radius: 999px; background: rgba(0,118,254,0.12); color: var(--brand);
  }
  .user-chip button { border: none; background: transparent; color: inherit; cursor: pointer; font-size: 13px; line-height: 1; padding: 0 1px; }
  .clear-chips-btn { border: none; background: transparent; color: var(--text-muted); font-size: 11.5px; font-weight: 600; cursor: pointer; padding: 2px 6px; }
  .clear-chips-btn:hover { color: var(--danger); }

  /* Mobile Hamburger & Slide-Over Drawer */
  .dock-mobile-hamburger {
    display: none; align-items: center; justify-content: center; flex-direction: column; gap: 4px;
    width: 38px; height: 38px; border-radius: 50%; border: 1px solid var(--border-color);
    background: var(--surface-card); cursor: pointer;
  }
  .hamburger-bar { width: 16px; height: 2px; background: var(--text-primary); border-radius: 2px; }
  .mobile-drawer-backdrop {
    position: fixed; inset: 0; background: rgba(15,23,42,0.45); backdrop-filter: blur(4px);
    z-index: 300; display: none; justify-content: flex-end;
  }
  .mobile-drawer-backdrop.open { display: flex; }
  .mobile-drawer {
    width: min(300px, 85vw); height: 100%; background: var(--surface-card); border-left: 1px solid var(--border-color);
    padding: 20px; display: flex; flex-direction: column; gap: 10px;
  }
  .mobile-drawer-head { display: flex; align-items: center; justify-content: space-between; padding-bottom: 12px; border-bottom: 1px solid var(--border-color); }
  .mobile-drawer-close { border: none; background: transparent; font-size: 22px; color: var(--text-secondary); cursor: pointer; }
  .mobile-nav-link {
    display: flex; align-items: center; justify-content: space-between; padding: 10px 12px; border-radius: 10px;
    text-decoration: none; color: var(--text-secondary); font-size: 13.5px; font-weight: 600;
  }
  .mobile-nav-link:hover { background: var(--surface-subtle); color: var(--text-primary); }
  .mobile-nav-link.active { background: rgba(0,118,254,0.12); color: var(--brand); }

  /* Styled Confirmation Modal */
  .confirm-backdrop {
    position: fixed; inset: 0; background: rgba(15,23,42,0.5); backdrop-filter: blur(6px);
    z-index: 400; display: none; align-items: center; justify-content: center; padding: 16px;
  }
  .confirm-backdrop.open { display: flex; }
  .confirm-card {
    width: 100%; max-width: 440px; background: var(--surface-card); border: 1px solid var(--border-color);
    border-radius: var(--radius-xl); padding: 24px; box-shadow: 0 24px 48px -12px rgba(15,23,42,0.28);
  }
  .confirm-title { font-family: 'Plus Jakarta Sans', sans-serif; font-size: 17px; font-weight: 700; margin-bottom: 8px; }
  .confirm-desc { font-size: 13.5px; color: var(--text-secondary); line-height: 1.55; margin-bottom: 18px; }
  .confirm-actions { display: flex; justify-content: flex-end; gap: 8px; }

  @media (max-width: 980px) {
    .studio-grid { grid-template-columns: 1fr; }
    .preview-card { position: static; }
    .dock-nav-segment { display: none; }
    .dock-back-btn { display: none; }
    .dock-mobile-hamburger { display: inline-flex; }
  }
  @media (max-width: 600px) {
    .row-2 { grid-template-columns: 1fr; }
  }
  @media (max-width: 480px) {
    .dock-brand-badge { display: none; }
    .island-dock-container { padding: 0 10px; }
    .island-dock { padding: 0 8px 0 12px; }
  }
</style>
</head>
<body>
  <div class="island-dock-container">
    <div class="island-dock">
      <a href="/admin" class="dock-brand">
        <img src="/logo.png" alt="Playsole One" class="dock-brand-logo">
        <span class="dock-brand-text">Playsole One <span class="dock-brand-badge">ADMIN STUDIO</span></span>
      </a>

      <div class="dock-nav-segment">
        <a href="/admin?tab=users" class="dock-btn">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
          Users
          <span class="dock-badge-num">${data.segmentCounts.all}</span>
        </a>

        <div class="dock-dropdown">
          <button type="button" class="dock-btn" aria-haspopup="true">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
            Platform
            <svg class="dock-dropdown-caret" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg>
          </button>
          <div class="dock-dropdown-menu" role="menu">
            <div class="dock-dropdown-panel">
              <a href="/admin?tab=clients" class="dock-dropdown-item" role="menuitem">
                <span class="dock-dropdown-item-left">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
                  OAuth Clients
                </span>
              </a>
              <a href="/admin?tab=tenants" class="dock-dropdown-item" role="menuitem">
                <span class="dock-dropdown-item-left">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
                  Tenants
                </span>
              </a>
            </div>
          </div>
        </div>

        <div class="dock-dropdown">
          <button type="button" class="dock-btn active" aria-haspopup="true">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
            Operations
            <svg class="dock-dropdown-caret" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg>
          </button>
          <div class="dock-dropdown-menu" role="menu">
            <div class="dock-dropdown-panel">
              <a href="/admin/messages" class="dock-dropdown-item active" role="menuitem">
                <span class="dock-dropdown-item-left">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
                  Messages
                </span>
              </a>
              <a href="/admin?tab=audit-logs" class="dock-dropdown-item" role="menuitem">
                <span class="dock-dropdown-item-left">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                  Audit Logs
                </span>
              </a>
            </div>
          </div>
        </div>
      </div>

      <div style="display:flex;align-items:center;gap:8px;">
        <div class="dock-user-capsule">
          <a href="/dashboard" class="dock-back-btn">&larr; User Dashboard</a>
          <div class="admin-avatar-pill" title="${escapeHtml(data.currentAdmin.email)}">${escapeHtml((data.currentAdmin.displayName || data.currentAdmin.email || 'A').trim().charAt(0).toUpperCase())}</div>
          <a href="/logout" class="dock-signout-btn" title="Sign out">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
          </a>
        </div>
        <button type="button" class="dock-mobile-hamburger" id="msgMobileMenuBtn" aria-label="Open navigation menu" aria-expanded="false">
          <span class="hamburger-bar"></span>
          <span class="hamburger-bar"></span>
          <span class="hamburger-bar"></span>
        </button>
      </div>
    </div>
  </div>

  <!-- Mobile Navigation Drawer -->
  <div class="mobile-drawer-backdrop" id="msgMobileDrawer" aria-hidden="true">
    <div class="mobile-drawer">
      <div class="mobile-drawer-head">
        <span style="font-weight:700;font-size:14px;">Admin Studio</span>
        <button type="button" class="mobile-drawer-close" id="msgMobileCloseBtn" aria-label="Close menu">&times;</button>
      </div>
      <a href="/admin?tab=users" class="mobile-nav-link"><span>Users</span><span class="dock-badge-num">${data.segmentCounts.all}</span></a>
      <a href="/admin?tab=clients" class="mobile-nav-link"><span>OAuth Clients</span></a>
      <a href="/admin?tab=tenants" class="mobile-nav-link"><span>Tenants</span></a>
      <a href="/admin/messages" class="mobile-nav-link active"><span>Messages</span></a>
      <a href="/admin?tab=audit-logs" class="mobile-nav-link"><span>Audit Logs</span></a>
      <div style="border-top:1px solid var(--border-color);margin:8px 0;"></div>
      <a href="/dashboard" class="mobile-nav-link"><span>&larr; User Dashboard</span></a>
      <a href="/logout" class="mobile-nav-link" style="color:var(--danger);"><span>Sign Out</span></a>
    </div>
  </div>

  <!-- Styled Broadcast Confirmation Modal -->
  <div class="confirm-backdrop" id="sendConfirmModal" role="dialog" aria-modal="true" aria-labelledby="confirmModalTitle">
    <div class="confirm-card">
      <h3 class="confirm-title" id="confirmModalTitle">Confirm Broadcast</h3>
      <p class="confirm-desc" id="confirmModalDesc"></p>
      <div class="confirm-actions">
        <button type="button" class="btn btn-secondary" id="confirmCancelBtn">Cancel</button>
        <button type="button" class="btn btn-primary" id="confirmProceedBtn">Send Now</button>
      </div>
    </div>
  </div>

  <main class="stage">
    <div class="page-head">
      <div>
        <h1 class="page-title">Messages &amp; Email Broadcasts</h1>
        <p class="page-sub">Send formatted, branded Playsole One emails to an individual user or targeted audience segments via Resend.</p>
      </div>
      <div class="sender-chip">From: ${escapeHtml(data.fromEmail)}</div>
    </div>

    ${!data.resendConfigured ? `
      <div class="alert-banner alert-warn">
        <span><strong>RESEND_API_KEY is not set</strong> in this environment. You can compose and preview emails, but sending requires configuring <code>RESEND_API_KEY</code> and <code>RESEND_FROM_EMAIL</code>.</span>
      </div>
    ` : ''}

    <div id="statusBanner" style="display:none;" class="alert-banner">
      <span id="statusBannerText"></span>
      <button type="button" id="statusBannerClose" aria-label="Dismiss" style="border:none;background:transparent;color:inherit;font-size:18px;line-height:1;cursor:pointer;padding:0 4px;">&times;</button>
    </div>

    <div class="studio-grid">
      <!-- Left: Audience & Composer -->
      <div class="card">
        <div class="card-title">
          <span>1. Choose Audience</span>
          <span id="audienceSummaryBadge" style="font-size:12px;color:var(--brand);font-weight:600;">${data.segmentCounts.active} recipients</span>
        </div>

        <div class="segment-grid" id="segmentGrid">
          <button type="button" class="seg-btn active" data-seg="active">All Active <span class="seg-count">${data.segmentCounts.active}</span></button>
          <button type="button" class="seg-btn" data-seg="verified">Verified <span class="seg-count">${data.segmentCounts.verified}</span></button>
          <button type="button" class="seg-btn" data-seg="unverified">Unverified <span class="seg-count">${data.segmentCounts.unverified}</span></button>
          <button type="button" class="seg-btn" data-seg="no_mfa">No MFA <span class="seg-count">${data.segmentCounts.no_mfa}</span></button>
          <button type="button" class="seg-btn" data-seg="mfa_enabled">MFA Enabled <span class="seg-count">${data.segmentCounts.mfa_enabled}</span></button>
          <button type="button" class="seg-btn" data-seg="suspended">Suspended <span class="seg-count">${data.segmentCounts.suspended}</span></button>
          <button type="button" class="seg-btn" data-seg="all">All Users <span class="seg-count">${data.segmentCounts.all}</span></button>
          <button type="button" class="seg-btn" data-seg="selected">Pick User(s) <span class="seg-count" id="pickedCount">0</span></button>
        </div>

        <div class="picker-box" id="userPickerBox">
          <div class="selected-chips-wrap" id="selectedChipsWrap"></div>
          <input type="text" id="userSearchInput" class="picker-search" placeholder="Search users by email or name...">
          <div class="picker-list" id="userPickerList"></div>
        </div>

        <div class="card-title" style="margin-top:8px;">
          <span>2. Beautify &amp; Compose</span>
          <div class="accent-row" id="accentRow" title="Email accent color">
            <button type="button" class="swatch active" data-accent="blue" style="background:#0076FE;" aria-label="Brand Blue"></button>
            <button type="button" class="swatch" data-accent="emerald" style="background:#10B981;" aria-label="Emerald"></button>
            <button type="button" class="swatch" data-accent="amber" style="background:#D97706;" aria-label="Amber"></button>
            <button type="button" class="swatch" data-accent="rose" style="background:#E11D48;" aria-label="Rose"></button>
            <button type="button" class="swatch" data-accent="slate" style="background:#0F172A;" aria-label="Slate"></button>
          </div>
        </div>

        <div class="preset-row">
          <button type="button" class="preset-btn" data-preset="announcement">Announcement</button>
          <button type="button" class="preset-btn" data-preset="security">Security Notice</button>
          <button type="button" class="preset-btn" data-preset="maintenance">Maintenance</button>
          <button type="button" class="preset-btn" data-preset="verify">Verify Email</button>
          <button type="button" class="preset-btn" id="clearDraftBtn" style="margin-left:auto;color:var(--danger);">Clear Draft</button>
        </div>

        <div class="field">
          <label for="msgSubject">Email Subject *</label>
          <input type="text" id="msgSubject" placeholder="e.g. Important update to your Playsole One account" value="Welcome to the new Playsole One">
        </div>

        <div class="row-2">
          <div class="field">
            <label for="msgBadge">Header Badge (optional)</label>
            <input type="text" id="msgBadge" placeholder="e.g. ANNOUNCEMENT" value="ANNOUNCEMENT">
          </div>
          <div class="field">
            <label for="msgSenderName">Sender Name (shown in inbox)</label>
            <input type="text" id="msgSenderName" placeholder="e.g. Ada from Playsole, Playsole Security" value="${escapeHtml(data.defaultSenderName || 'Playsole One')}" maxlength="80">
          </div>
        </div>

        <div class="field">
          <label for="msgHeadline">Email Headline (optional)</label>
          <input type="text" id="msgHeadline" placeholder="Bold heading inside the email card" value="Hello {{name}},">
        </div>

        <div class="field">
          <label for="msgBody">Message Body *</label>
          <div class="toolbar">
            <button type="button" class="tb-btn" data-fmt="h1" title="Insert Heading 1 (# Heading)">H1</button>
            <button type="button" class="tb-btn" data-fmt="h2" title="Insert Subheading (## Subheading)">H2</button>
            <button type="button" class="tb-btn" data-fmt="bold" title="Bold (Ctrl+B)"><strong>B</strong></button>
            <button type="button" class="tb-btn" data-fmt="italic" title="Italic (Ctrl+I)"><em>I</em></button>
            <button type="button" class="tb-btn" data-fmt="code" title="Inline Code (\`code\`)">&lt;/&gt;</button>
            <button type="button" class="tb-btn" data-fmt="link" title="Insert Hyperlink ([text](https://...))">Link</button>
            <button type="button" class="tb-btn" data-fmt="list" title="Insert Bullet List (- item)">List</button>
            <button type="button" class="tb-btn" data-fmt="callout" title="Insert Highlighted Callout (> note)">Callout</button>
            <button type="button" class="tb-btn" data-fmt="hr" title="Insert Horizontal Divider (---)">Divider</button>
            <span class="tb-sep"></span>
            <button type="button" class="tb-btn" data-insert="{{name}}" title="Insert recipient's display name">{{name}}</button>
            <button type="button" class="tb-btn" data-insert="{{email}}" title="Insert recipient's email address">{{email}}</button>
          </div>
          <textarea id="msgBody">We're writing to share an important update on **Playsole One**.

- Faster sign-in and improved passkey support
- Stronger session protection across all connected apps

> Need help? Reply to support@playsole.xyz anytime.</textarea>
        </div>

        <div class="row-2">
          <div class="field">
            <label for="msgCtaLabel">CTA Button Label (optional)</label>
            <input type="text" id="msgCtaLabel" placeholder="e.g. Open Dashboard" value="Open Playsole One">
          </div>
          <div class="field">
            <label for="msgCtaUrl">CTA Button URL (https://...)</label>
            <input type="url" id="msgCtaUrl" placeholder="https://one.playsole.xyz/dashboard" value="https://one.playsole.xyz/dashboard">
          </div>
        </div>

        <div class="field">
          <label for="msgReplyTo">Reply-To Email (optional)</label>
          <input type="email" id="msgReplyTo" placeholder="support@playsole.xyz" value="${escapeHtml(data.replyToEmail || 'support@playsole.xyz')}">
        </div>

        <div class="action-bar">
          <span class="recip-summary" id="recipSummaryText">Ready to send to ${data.segmentCounts.active} active user(s)</span>
          <div class="btn-group">
            <button type="button" class="btn btn-secondary" id="sendTestBtn">Send Test to Me</button>
            <button type="button" class="btn btn-primary" id="sendRealBtn">Send Message</button>
          </div>
        </div>
      </div>

      <!-- Right: Sticky Live Preview -->
      <div class="card preview-card">
        <div class="card-title">
          <span>Live Email Preview</span>
          <div class="preview-controls">
            <button type="button" class="vp-btn active" id="vpDesktop">Desktop</button>
            <button type="button" class="vp-btn" id="vpMobile">Mobile</button>
          </div>
        </div>
        <div class="inbox-meta-bar">
          <div class="inbox-meta-from" id="inboxPreviewFrom">From: ${escapeHtml(data.defaultSenderName || 'Playsole One')} &lt;${escapeHtml(data.fromEmail)}&gt;</div>
          <div class="inbox-meta-subject" id="inboxPreviewSubject">Welcome to the new Playsole One</div>
        </div>
        <div class="preview-stage">
          <iframe id="previewFrame" sandbox="allow-same-origin allow-popups" title="Live branded email preview"></iframe>
        </div>
      </div>
    </div>

    <!-- Full-Width Recent Broadcasts Below Composer & Preview -->
    <div class="card" style="margin-top:20px;">
      <div class="card-title">
        <span>Recent Broadcasts</span>
        <span style="font-size:11.5px;color:var(--text-muted);font-weight:500;">Latest 20</span>
      </div>
      <div class="hist-list" id="historyList">
        ${historyRows}
      </div>
    </div>
  </main>

  <script>
  (function() {
    var allUsers = ${safeUsersJson};
    var segCounts = ${safeCountsJson};
    var resendConfigured = ${data.resendConfigured ? 'true' : 'false'};
    var fromAddress = ${JSON.stringify(data.fromEmail).replace(/</g, '\\u003c')};
    var defaultSenderName = ${JSON.stringify(data.defaultSenderName || 'Playsole One').replace(/</g, '\\u003c')};
    var currentAdminInfo = ${JSON.stringify(data.currentAdmin).replace(/</g, '\\u003c')};
    var previewBaseUrl = window.location.origin;
    var initialPreview = ${JSON.stringify(data.initialPreviewHtml).replace(/</g, '\\u003c')};

    var activeSeg = 'active';
    var activeAccent = 'blue';
    var selectedIds = new Set();

    var segGrid = document.getElementById('segmentGrid');
    var pickerBox = document.getElementById('userPickerBox');
    var pickerList = document.getElementById('userPickerList');
    var searchInput = document.getElementById('userSearchInput');
    var pickedCountEl = document.getElementById('pickedCount');
    var badgeEl = document.getElementById('audienceSummaryBadge');
    var summaryEl = document.getElementById('recipSummaryText');
    var previewFrame = document.getElementById('previewFrame');
    var statusBanner = document.getElementById('statusBanner');

    var subjectEl = document.getElementById('msgSubject');
    var msgBadgeEl = document.getElementById('msgBadge');
    var senderNameEl = document.getElementById('msgSenderName');
    var headlineEl = document.getElementById('msgHeadline');
    var bodyEl = document.getElementById('msgBody');
    var ctaLabelEl = document.getElementById('msgCtaLabel');
    var ctaUrlEl = document.getElementById('msgCtaUrl');
    var replyToEl = document.getElementById('msgReplyTo');
    var chipsWrap = document.getElementById('selectedChipsWrap');
    var historyListEl = document.getElementById('historyList');
    var confirmModal = document.getElementById('sendConfirmModal');
    var confirmDesc = document.getElementById('confirmModalDesc');
    var confirmCancelBtn = document.getElementById('confirmCancelBtn');
    var confirmProceedBtn = document.getElementById('confirmProceedBtn');

    var inboxFromEl = document.getElementById('inboxPreviewFrom');
    var inboxSubjEl = document.getElementById('inboxPreviewSubject');
    var clearDraftBtn = document.getElementById('clearDraftBtn');

    // Mobile drawer controls + body scroll lock + Escape key
    var mobBtn = document.getElementById('msgMobileMenuBtn');
    var mobDrawer = document.getElementById('msgMobileDrawer');
    var mobClose = document.getElementById('msgMobileCloseBtn');
    function setMobileDrawer(open) {
      if (!mobDrawer) return;
      mobDrawer.classList.toggle('open', open);
      mobDrawer.setAttribute('aria-hidden', open ? 'false' : 'true');
      if (mobBtn) mobBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (document.body && document.body.style) document.body.style.overflow = open ? 'hidden' : '';
    }
    if (mobBtn) mobBtn.addEventListener('click', function() { setMobileDrawer(true); });
    if (mobClose) mobClose.addEventListener('click', function() { setMobileDrawer(false); });
    if (mobDrawer) mobDrawer.addEventListener('click', function(e) { if (e.target === mobDrawer) setMobileDrawer(false); });
    if (document.addEventListener) {
      document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape') {
          if (mobDrawer && mobDrawer.classList.contains('open')) setMobileDrawer(false);
        }
      });
    }

    function esc(s) {
      return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function renderSelectedChips() {
      if (!chipsWrap) return;
      if (selectedIds.size === 0) {
        chipsWrap.classList.remove('has-chips');
        chipsWrap.innerHTML = '';
        return;
      }
      chipsWrap.classList.add('has-chips');
      var selectedUsers = allUsers.filter(function(u) { return selectedIds.has(u.id); });
      chipsWrap.innerHTML = selectedUsers.map(function(u) {
        return '<span class="user-chip">' + esc(u.email) + '<button type="button" data-remove-uid="' + esc(u.id) + '" aria-label="Remove">&times;</button></span>';
      }).join('') + '<button type="button" class="clear-chips-btn" id="clearAllChipsBtn">Clear all</button>';

      chipsWrap.querySelectorAll('button[data-remove-uid]').forEach(function(btn) {
        btn.addEventListener('click', function() {
          selectedIds.delete(btn.getAttribute('data-remove-uid'));
          renderSelectedChips();
          renderUserPicker(searchInput.value);
          updateAudienceSummary();
        });
      });
      var clearBtn = document.getElementById('clearAllChipsBtn');
      if (clearBtn) {
        clearBtn.addEventListener('click', function() {
          selectedIds.clear();
          renderSelectedChips();
          renderUserPicker(searchInput.value);
          updateAudienceSummary();
        });
      }
    }

    if (previewFrame) previewFrame.srcdoc = initialPreview;

    function getCsrfToken() {
      var m = document.cookie.match(/(?:^|;\\s*)playsole_csrf=([^;]+)/);
      return m ? decodeURIComponent(m[1]) : '';
    }

    var statusBannerText = document.getElementById('statusBannerText');
    var statusBannerClose = document.getElementById('statusBannerClose');
    if (statusBannerClose) {
      statusBannerClose.addEventListener('click', function() {
        if (statusBanner) statusBanner.style.display = 'none';
      });
    }

    function showBanner(type, text) {
      statusBanner.className = 'alert-banner ' + (type === 'ok' ? 'alert-ok' : type === 'warn' ? 'alert-warn' : 'alert-err');
      if (statusBannerText) statusBannerText.textContent = text;
      else statusBanner.textContent = text;
      statusBanner.style.display = 'flex';
      statusBanner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    function getRecipientCount() {
      if (activeSeg === 'selected') return selectedIds.size;
      return segCounts[activeSeg] || 0;
    }

    function updateAudienceSummary() {
      var count = getRecipientCount();
      if (pickedCountEl) pickedCountEl.textContent = String(selectedIds.size);
      if (badgeEl) badgeEl.textContent = count + (count === 1 ? ' recipient' : ' recipients');
      if (summaryEl) summaryEl.textContent = 'Ready to send to ' + count + (count === 1 ? ' user' : ' users');
      if (sendRealBtn) {
        sendRealBtn.textContent = count > 0 ? ('Send to ' + count + (count === 1 ? ' User' : ' Users')) : 'Send Message';
        sendRealBtn.disabled = !resendConfigured || count === 0;
      }
      if (sendTestBtn) {
        sendTestBtn.disabled = !resendConfigured;
      }
    }

    function renderUserPicker(query) {
      var q = (query || '').trim().toLowerCase();
      var matches = allUsers.filter(function(u) {
        if (!q) return true;
        return (u.email || '').toLowerCase().indexOf(q) !== -1 || (u.displayName || '').toLowerCase().indexOf(q) !== -1;
      });
      var filtered = matches.slice(0, 80);
      var moreNote = matches.length > 80
        ? '<div style="font-size:11.5px;color:var(--text-muted);padding:6px 8px;">Showing first 80 of ' + matches.length + ' matches. Refine search to narrow down.</div>'
        : '';

      pickerList.innerHTML = (filtered.map(function(u) {
        var checked = selectedIds.has(u.id) ? 'checked' : '';
        var tag = u.emailVerified ? '<span class="picker-tag tag-v">Verified</span>' : '<span class="picker-tag tag-u">Unverified</span>';
        return '<div class="picker-item"><label><input type="checkbox" data-uid="' + esc(u.id) + '" ' + checked + '><div><div class="picker-email">' + esc(u.email) + '</div><div class="picker-name">' + esc(u.displayName) + '</div></div></label>' + tag + '</div>';
      }).join('') + moreNote) || '<div style="font-size:12px;color:var(--text-muted);padding:6px;">No matching users.</div>';

      pickerList.querySelectorAll('input[type="checkbox"]').forEach(function(cb) {
        cb.addEventListener('change', function() {
          var uid = cb.getAttribute('data-uid');
          if (cb.checked) selectedIds.add(uid);
          else selectedIds.delete(uid);
          renderSelectedChips();
          updateAudienceSummary();
        });
      });
    }

    if (segGrid) {
      segGrid.querySelectorAll('.seg-btn').forEach(function(btn) {
        btn.addEventListener('click', function() {
          segGrid.querySelectorAll('.seg-btn').forEach(function(b) { b.classList.remove('active'); });
          btn.classList.add('active');
          activeSeg = btn.getAttribute('data-seg') || 'active';
          if (activeSeg === 'selected') {
            pickerBox.classList.add('open');
            renderUserPicker(searchInput.value);
          } else {
            pickerBox.classList.remove('open');
          }
          updateAudienceSummary();
        });
      });
    }

    if (searchInput) {
      searchInput.addEventListener('input', function() { renderUserPicker(searchInput.value); });
    }

    // Accent color swatches
    document.querySelectorAll('#accentRow .swatch').forEach(function(sw) {
      sw.addEventListener('click', function() {
        document.querySelectorAll('#accentRow .swatch').forEach(function(s) { s.classList.remove('active'); });
        sw.classList.add('active');
        activeAccent = sw.getAttribute('data-accent') || 'blue';
        schedulePreview();
      });
    });

    // Presets
    var PRESETS = {
      announcement: {
        accent: 'blue', badge: 'ANNOUNCEMENT', subject: 'New updates in Playsole One',
        headline: 'Hello {{name}},',
        body: 'We just shipped new improvements to **Playsole One**:\\n\\n- Faster sign-in and passwordless passkey support\\n- Improved session and device controls in Security\\n\\n> Thank you for being part of the Playsole ecosystem.',
        ctaLabel: 'Open Dashboard', ctaUrl: 'https://one.playsole.xyz/dashboard'
      },
      security: {
        accent: 'rose', badge: 'SECURITY NOTICE', subject: 'Action recommended: Secure your Playsole One account',
        headline: 'Protect your account with 2FA or a Passkey',
        body: 'Hi {{name}},\\n\\nTo keep your Playsole One account and connected apps safe, we strongly recommend enabling **Passkeys** or an **Authenticator App**.\\n\\n> You can review your active sessions and recognized devices anytime from the Security tab.',
        ctaLabel: 'Review Security Settings', ctaUrl: 'https://one.playsole.xyz/security'
      },
      maintenance: {
        accent: 'amber', badge: 'MAINTENANCE', subject: 'Scheduled Maintenance Notice — Playsole One',
        headline: 'Planned Infrastructure Upgrade',
        body: 'Hi {{name}},\\n\\nWe will perform a brief maintenance window to upgrade our infrastructure.\\n\\n- **Expected Impact:** Minimal (most sessions remain active)\\n- **Live Updates:** Track real-time status on our Status page',
        ctaLabel: 'View System Status', ctaUrl: 'https://one.playsole.xyz/status'
      },
      verify: {
        accent: 'emerald', badge: 'ACCOUNT ACTION', subject: 'Please verify your Playsole One email address',
        headline: 'Verify your email, {{name}}',
        body: 'Your account (**{{email}}**) has not been verified yet.\\n\\nVerifying your email unlocks full account recovery, security notifications, and uninterrupted access across Playsole apps.',
        ctaLabel: 'Verify Account', ctaUrl: 'https://one.playsole.xyz/dashboard'
      }
    };

    document.querySelectorAll('.preset-btn').forEach(function(btn) {
      btn.addEventListener('click', function() {
        var p = PRESETS[btn.getAttribute('data-preset')];
        if (!p) return;
        activeAccent = p.accent;
        document.querySelectorAll('#accentRow .swatch').forEach(function(s) {
          s.classList.toggle('active', s.getAttribute('data-accent') === activeAccent);
        });
        msgBadgeEl.value = p.badge;
        subjectEl.value = p.subject;
        headlineEl.value = p.headline;
        bodyEl.value = p.body;
        ctaLabelEl.value = p.ctaLabel;
        ctaUrlEl.value = p.ctaUrl;
        schedulePreview();
      });
    });

    // Formatting toolbar
    function wrapSelection(prefix, suffix, placeholder) {
      var start = bodyEl.selectionStart;
      var end = bodyEl.selectionEnd;
      var sel = bodyEl.value.slice(start, end) || placeholder;
      bodyEl.setRangeText(prefix + sel + suffix, start, end, 'end');
      bodyEl.focus();
      schedulePreview();
    }

    document.querySelectorAll('.tb-btn[data-fmt]').forEach(function(btn) {
      btn.addEventListener('click', function() {
        var fmt = btn.getAttribute('data-fmt');
        if (fmt === 'h1') wrapSelection('# ', '', 'Heading');
        else if (fmt === 'h2') wrapSelection('## ', '', 'Subheading');
        else if (fmt === 'bold') wrapSelection('**', '**', 'bold text');
        else if (fmt === 'italic') wrapSelection('*', '*', 'italic text');
        else if (fmt === 'code') wrapSelection('\`', '\`', 'code');
        else if (fmt === 'link') wrapSelection('[', '](https://one.playsole.xyz)', 'Link text');
        else if (fmt === 'list') wrapSelection('- ', '', 'List item');
        else if (fmt === 'callout') wrapSelection('> ', '', 'Important note');
        else if (fmt === 'hr') wrapSelection('\\n---\\n', '', '');
      });
    });

    document.querySelectorAll('.tb-btn[data-insert]').forEach(function(btn) {
      btn.addEventListener('click', function() {
        var val = btn.getAttribute('data-insert') || '';
        wrapSelection(val, '', '');
      });
    });

    // Instant 0ms client-side branded email preview (mirrors adminMailer.ts 1:1)
    var PREVIEW_PALETTES = {
      blue:    { primary: '#0076FE', badgeBg: '#EFF6FF', badgeText: '#1D4ED8', calloutBg: '#F0F7FF', calloutBorder: '#0076FE' },
      emerald: { primary: '#10B981', badgeBg: '#ECFDF5', badgeText: '#047857', calloutBg: '#ECFDF5', calloutBorder: '#10B981' },
      amber:   { primary: '#D97706', badgeBg: '#FFFBEB', badgeText: '#B45309', calloutBg: '#FFFBEB', calloutBorder: '#F59E0B' },
      rose:    { primary: '#E11D48', badgeBg: '#FFF1F2', badgeText: '#BE123C', calloutBg: '#FFF1F2', calloutBorder: '#E11D48' },
      slate:   { primary: '#0F172A', badgeBg: '#F1F5F9', badgeText: '#334155', calloutBg: '#F8FAFC', calloutBorder: '#475569' }
    };

    function personalizePreview(str) {
      var name = (currentAdminInfo && currentAdminInfo.displayName) || 'there';
      var email = (currentAdminInfo && currentAdminInfo.email) || '';
      return String(str || '').replace(/\\{\\{\\s*name\\s*\\}\\}/gi, name).replace(/\\{\\{\\s*email\\s*\\}\\}/gi, email);
    }

    function isSafeUrl(u) {
      try {
        var p = new URL(String(u || '').trim());
        return p.protocol === 'https:' || p.protocol === 'http:' || p.protocol === 'mailto:';
      } catch (_) { return false; }
    }

    function formatInlinePreview(escapedLine, primary) {
      var out = escapedLine;
      out = out.replace(/\\[([^\\]]+)\\]\\(([^)]+)\\)/g, function(_m, label, rawUrl) {
        var unescaped = rawUrl.replace(/&amp;/g, '&').trim();
        if (!isSafeUrl(unescaped)) return label;
        return '<a href="' + esc(unescaped) + '" style="color:' + primary + ';text-decoration:underline;font-weight:500;" target="_blank" rel="noopener noreferrer">' + label + '</a>';
      });
      out = out.replace(/\`([^\`]+)\`/g, '<code style="background:#F1F5F9;color:#0F172A;padding:2px 6px;border-radius:4px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13px;">$1</code>');
      out = out.replace(/\\*\\*([^*]+)\\*\\*/g, '<strong style="color:#0F172A;font-weight:600;">$1</strong>');
      out = out.replace(/\\*([^*]+)\\*/g, '<em>$1</em>');
      return out;
    }

    function renderBodyPreviewHtml(rawBody, palette) {
      var lines = String(rawBody || '').split('\\r\\n').join('\\n').split('\\n');
      var blocks = [];
      var i = 0;
      while (i < lines.length) {
        var trimmed = lines[i].trim();
        if (!trimmed) { i++; continue; }
        if (trimmed.indexOf('# ') === 0) {
          blocks.push('<h2 style="margin:20px 0 10px;font-size:20px;line-height:1.3;font-weight:700;color:#0F172A;letter-spacing:-0.02em;">' + formatInlinePreview(esc(trimmed.slice(2).trim()), palette.primary) + '</h2>');
          i++; continue;
        }
        if (trimmed.indexOf('## ') === 0) {
          blocks.push('<h3 style="margin:18px 0 8px;font-size:16px;line-height:1.35;font-weight:700;color:#0F172A;">' + formatInlinePreview(esc(trimmed.slice(3).trim()), palette.primary) + '</h3>');
          i++; continue;
        }
        if (trimmed === '---' || trimmed === '***') {
          blocks.push('<hr style="border:none;border-top:1px solid #E2E8F0;margin:20px 0;">');
          i++; continue;
        }
        if (trimmed.indexOf('> ') === 0) {
          var qLines = [];
          while (i < lines.length && lines[i].trim().indexOf('> ') === 0) {
            qLines.push(formatInlinePreview(esc(lines[i].trim().slice(2).trim()), palette.primary));
            i++;
          }
          blocks.push('<div style="margin:16px 0;padding:14px 16px;background:' + palette.calloutBg + ';border-left:3px solid ' + palette.calloutBorder + ';border-radius:0 8px 8px 0;font-size:14px;line-height:1.6;color:#1E293B;">' + qLines.join('<br>') + '</div>');
          continue;
        }
        if (trimmed.indexOf('- ') === 0 || trimmed.indexOf('* ') === 0) {
          var items = [];
          while (i < lines.length && (lines[i].trim().indexOf('- ') === 0 || lines[i].trim().indexOf('* ') === 0)) {
            items.push('<li style="margin:0 0 6px;color:#334155;">' + formatInlinePreview(esc(lines[i].trim().slice(2).trim()), palette.primary) + '</li>');
            i++;
          }
          blocks.push('<ul style="margin:12px 0 16px;padding-left:20px;font-size:15px;line-height:1.65;">' + items.join('') + '</ul>');
          continue;
        }
        var pLines = [];
        while (i < lines.length) {
          var t = lines[i].trim();
          if (!t || t.indexOf('# ') === 0 || t.indexOf('## ') === 0 || t.indexOf('> ') === 0 || t.indexOf('- ') === 0 || t.indexOf('* ') === 0 || t === '---' || t === '***') break;
          pLines.push(formatInlinePreview(esc(t), palette.primary));
          i++;
        }
        blocks.push('<p style="margin:0 0 14px;font-size:15px;line-height:1.68;color:#334155;">' + pLines.join('<br>') + '</p>');
      }
      return blocks.join('\\n');
    }

    function renderLivePreviewHtml(p) {
      var palette = PREVIEW_PALETTES[p.accent] || PREVIEW_PALETTES.blue;
      var subject = personalizePreview(p.subject || 'Message from Playsole One');
      var badge = p.badge ? personalizePreview(p.badge) : '';
      var headline = p.headline ? personalizePreview(p.headline) : '';
      var bodyHtml = renderBodyPreviewHtml(personalizePreview(p.body || ''), palette);
      var hasCta = Boolean(p.ctaLabel && p.ctaUrl && isSafeUrl(p.ctaUrl));
      var ctaHtml = hasCta
        ? '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 8px;"><tr><td style="border-radius:9999px;background:' + palette.primary + ';"><a href="' + esc(p.ctaUrl) + '" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 26px;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;font-size:14px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:9999px;">' + esc(personalizePreview(p.ctaLabel)) + '</a></td></tr></table>'
        : '';
      var adminEmail = (currentAdminInfo && currentAdminInfo.email) ? ' (' + esc(currentAdminInfo.email) + ')' : '';
      return '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>' + esc(subject) + '</title></head>'
        + '<body style="margin:0;padding:0;background-color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">'
        + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F8FAFC;padding:28px 14px;"><tr><td align="center">'
        + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden;box-shadow:0 4px 20px rgba(15,23,42,0.05);">'
        + '<tr><td style="height:4px;background:' + palette.primary + ';font-size:0;line-height:0;">&nbsp;</td></tr>'
        + '<tr><td style="padding:22px 28px 14px;border-bottom:1px solid #F1F5F9;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>'
        + '<td style="vertical-align:middle;"><img src="' + esc(previewBaseUrl) + '/logo.png" alt="Playsole One" width="26" height="26" style="vertical-align:middle;border-radius:6px;margin-right:10px;"><span style="font-size:16px;font-weight:700;color:#0F172A;vertical-align:middle;letter-spacing:-0.02em;">Playsole One</span></td>'
        + (badge ? '<td align="right" style="vertical-align:middle;"><span style="display:inline-block;padding:4px 10px;border-radius:9999px;background:' + palette.badgeBg + ';color:' + palette.badgeText + ';font-size:11px;font-weight:700;letter-spacing:0.05em;text-transform:uppercase;">' + esc(badge) + '</span></td>' : '')
        + '</tr></table></td></tr>'
        + '<tr><td style="padding:26px 28px 22px;">'
        + (headline ? '<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;font-weight:700;color:#0F172A;letter-spacing:-0.025em;">' + esc(headline) + '</h1>' : '')
        + bodyHtml + ctaHtml + '</td></tr>'
        + '<tr><td style="padding:16px 28px 22px;background-color:#F8FAFC;border-top:1px solid #F1F5F9;">'
        + '<p style="margin:0 0 6px;font-size:12px;line-height:1.5;color:#64748B;">This message was sent by <strong>Playsole One</strong> regarding your account' + adminEmail + '.</p>'
        + '<p style="margin:0;font-size:12px;line-height:1.5;color:#94A3B8;"><a href="' + esc(previewBaseUrl) + '/dashboard" style="color:#64748B;text-decoration:underline;">Account Dashboard</a> &nbsp;&bull;&nbsp; <a href="' + esc(previewBaseUrl) + '/security" style="color:#64748B;text-decoration:underline;">Security</a> &nbsp;&bull;&nbsp; <a href="' + esc(previewBaseUrl) + '/status" style="color:#64748B;text-decoration:underline;">System Status</a></p>'
        + '</td></tr></table></td></tr></table></bo' + 'dy></ht' + 'ml>';
    }

    function getPayload() {
      return {
        audience: activeSeg,
        userIds: Array.from(selectedIds),
        subject: subjectEl.value.trim(),
        senderName: senderNameEl ? senderNameEl.value.trim() : defaultSenderName,
        badge: msgBadgeEl.value.trim(),
        headline: headlineEl.value.trim(),
        body: bodyEl.value,
        ctaLabel: ctaLabelEl.value.trim(),
        ctaUrl: ctaUrlEl.value.trim(),
        replyTo: replyToEl ? replyToEl.value.trim() : '',
        accent: activeAccent
      };
    }

    if (clearDraftBtn) {
      clearDraftBtn.addEventListener('click', function() {
        subjectEl.value = '';
        msgBadgeEl.value = '';
        if (senderNameEl) senderNameEl.value = defaultSenderName;
        headlineEl.value = '';
        bodyEl.value = '';
        ctaLabelEl.value = '';
        ctaUrlEl.value = '';
        schedulePreview();
        subjectEl.focus();
      });
    }

    if (bodyEl) {
      bodyEl.addEventListener('keydown', function(e) {
        if ((e.ctrlKey || e.metaKey) && !e.shiftKey) {
          if (e.key === 'b' || e.key === 'B') { e.preventDefault(); wrapSelection('**', '**', 'bold text'); }
          else if (e.key === 'i' || e.key === 'I') { e.preventDefault(); wrapSelection('*', '*', 'italic text'); }
        }
      });
    }

    var previewTimer = null;
    function applyPreviewNow() {
      var payload = getPayload();
      if (inboxFromEl) {
        var dispName = payload.senderName || defaultSenderName || 'Playsole One';
        inboxFromEl.textContent = 'From: ' + dispName + ' <' + fromAddress + '>';
      }
      if (inboxSubjEl) inboxSubjEl.textContent = personalizePreview(payload.subject || '(No subject)');
      if (!previewFrame) return;
      var savedScroll = 0;
      try { savedScroll = previewFrame.contentWindow ? (previewFrame.contentWindow.scrollY || 0) : 0; } catch (_) {}
      previewFrame.srcdoc = renderLivePreviewHtml(payload);
      if (savedScroll > 0) {
        previewFrame.onload = function() {
          try { if (previewFrame.contentWindow) previewFrame.contentWindow.scrollTo(0, savedScroll); } catch (_) {}
        };
      }
    }

    function schedulePreview() {
      if (typeof setTimeout === 'undefined') { applyPreviewNow(); return; }
      clearTimeout(previewTimer);
      previewTimer = setTimeout(applyPreviewNow, 50);
    }

    [subjectEl, msgBadgeEl, senderNameEl, headlineEl, bodyEl, ctaLabelEl, ctaUrlEl].forEach(function(el) {
      if (el) {
        el.addEventListener('input', applyPreviewNow);
        el.addEventListener('change', applyPreviewNow);
      }
    });

    document.getElementById('vpDesktop').addEventListener('click', function() {
      previewFrame.classList.remove('mobile');
      this.classList.add('active');
      document.getElementById('vpMobile').classList.remove('active');
    });
    document.getElementById('vpMobile').addEventListener('click', function() {
      previewFrame.classList.add('mobile');
      this.classList.add('active');
      document.getElementById('vpDesktop').classList.remove('active');
    });

    // Send Test & Send Real with styled confirmation modal + live history prepend
    var sendTestBtn = document.getElementById('sendTestBtn');
    var sendRealBtn = document.getElementById('sendRealBtn');

    function askConfirm(message) {
      return new Promise(function(resolve) {
        if (!confirmModal || !confirmDesc) { resolve(true); return; }
        confirmDesc.textContent = message;
        confirmModal.classList.add('open');
        function cleanup(ans) {
          confirmModal.classList.remove('open');
          confirmCancelBtn.removeEventListener('click', onCancel);
          confirmProceedBtn.removeEventListener('click', onProceed);
          confirmModal.removeEventListener('click', onBackdrop);
          if (document.removeEventListener) document.removeEventListener('keydown', onKey);
          resolve(ans);
        }
        function onCancel() { cleanup(false); }
        function onProceed() { cleanup(true); }
        function onBackdrop(e) { if (e.target === confirmModal) cleanup(false); }
        function onKey(e) { if (e.key === 'Escape') cleanup(false); }
        confirmCancelBtn.addEventListener('click', onCancel);
        confirmProceedBtn.addEventListener('click', onProceed);
        confirmModal.addEventListener('click', onBackdrop);
        if (document.addEventListener) document.addEventListener('keydown', onKey);
      });
    }

    function prependHistoryItem(h) {
      if (!historyListEl || !h) return;
      var empty = historyListEl.querySelector('.hist-empty');
      if (empty) empty.remove();
      var badgeClass = h.status === 'sent' ? 'pill-ok' : h.status === 'test' ? 'pill-info' : h.status === 'partial' ? 'pill-warn' : 'pill-err';
      var row = document.createElement('div');
      row.className = 'hist-row';
      row.innerHTML = '<div class="hist-main"><div class="hist-subject">' + esc(h.subject) + '</div><div class="hist-meta"><span>' + esc(h.audienceLabel) + '</span> &middot; <span>' + h.sentCount + '/' + h.recipientCount + ' delivered</span> &middot; <span>' + esc(new Date(h.createdAt).toLocaleString()) + '</span></div></div><span class="hist-pill ' + badgeClass + '">' + esc(h.status) + '</span>';
      historyListEl.insertBefore(row, historyListEl.firstChild);
    }

    async function dispatchSend(mode) {
      var payload = getPayload();
      payload.mode = mode;
      if (!payload.subject || !payload.body.trim()) {
        showBanner('err', 'Subject and message body are required.');
        return;
      }
      if ((payload.ctaLabel && !payload.ctaUrl) || (!payload.ctaLabel && payload.ctaUrl)) {
        showBanner('err', 'Please provide both CTA Button Label and CTA Button URL, or leave both empty.');
        return;
      }
      if (mode === 'send') {
        var count = getRecipientCount();
        if (count === 0) {
          showBanner('err', 'No recipients match the selected audience.');
          return;
        }
        var ok = await askConfirm('Send "' + payload.subject + '" to ' + count + (count === 1 ? ' user' : ' users') + '?');
        if (!ok) return;
      }

      sendTestBtn.disabled = true;
      sendRealBtn.disabled = true;
      var activeBtn = mode === 'test' ? sendTestBtn : sendRealBtn;
      var origLabel = activeBtn.textContent;
      activeBtn.textContent = mode === 'test' ? 'Sending Test...' : 'Sending...';

      try {
        var res = await fetch('/admin/messages/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-csrf-token': getCsrfToken() },
          body: JSON.stringify(payload)
        });
        var result = await res.json();
        if (!res.ok || !result.ok) {
          showBanner('err', result.error_description || result.message || 'Failed to send email.');
          return;
        }
        showBanner('ok', result.message || 'Email sent successfully.');
        if (result.historyItem) prependHistoryItem(result.historyItem);
      } catch (err) {
        showBanner('err', (err && err.message) || 'Network error while sending.');
      } finally {
        activeBtn.textContent = origLabel;
        updateAudienceSummary();
      }
    }

    sendTestBtn.addEventListener('click', function() { dispatchSend('test'); });
    sendRealBtn.addEventListener('click', function() { dispatchSend('send'); });
    updateAudienceSummary();

    document.querySelectorAll('time.local-time[datetime]').forEach(function(el) {
      var d = new Date(el.getAttribute('datetime'));
      if (!isNaN(d.getTime())) el.textContent = d.toLocaleString();
    });
  })();
  </script>
</body>
</html>`);
}
