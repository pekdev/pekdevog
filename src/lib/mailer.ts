import nodemailer from 'nodemailer';
import { db } from '../db/index.ts';
import { emailLogs } from '../db/schema.ts';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isSmtpConfigured(): boolean {
  return Boolean(
    process.env['SMTP_HOST'] &&
      process.env['SMTP_USER'] &&
      process.env['SMTP_PASS'],
  );
}

function getLogoUrl(): string {
  const baseUrl = (process.env['APP_URL'] || '').replace(/\/$/, '');
  return baseUrl
    ? `${baseUrl}/assets/aistudio/pekdev_logo_trans_2a9c45c6.png`
    : '';
}

export interface SendPekdevEmailInput {
  to: string;
  recipientName: string;
  subject: string;
  emailType:
    | 'account_created'
    | 'invitation'
    | 'application_status'
    | 'quote_ack'
    | 'attestation';
  heading: string;
  paragraphs: string[];
  highlightRows?: Array<{ label: string; value: string }>;
  ctaLabel?: string;
  ctaUrl?: string;
  sentByUserId?: number | null;
  gmailAccessToken?: string | null;
}

function encodeMimeHeader(value: string): string {
  const sanitized = value.replace(/[\r\n]+/g, ' ').trim();
  return `=?UTF-8?B?${Buffer.from(sanitized, 'utf8').toString('base64')}?=`;
}

function buildBase64UrlMime(to: string, subject: string, html: string): string {
  const safeTo = to.replace(/[\r\n<>]+/g, '').trim();
  const raw = [
    `To: ${safeTo}`,
    `Subject: ${encodeMimeHeader(subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(html, 'utf8').toString('base64'),
  ].join('\r\n');

  return Buffer.from(raw, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export async function sendRawViaGmail(
  gmailAccessToken: string,
  to: string,
  subject: string,
  html: string,
): Promise<{ ok: boolean; error?: string; messageId?: string }> {
  try {
    const raw = buildBase64UrlMime(to, subject, html);
    const response = await fetch(
      'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${gmailAccessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ raw }),
      },
    );
    const json = (await response.json().catch(() => ({}))) as {
      id?: string;
      error?: { message?: string };
    };
    if (!response.ok) {
      return {
        ok: false,
        error: json.error?.message || `Erreur Gmail API (${response.status})`,
      };
    }
    return { ok: true, messageId: json.id };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Erreur réseau Gmail API',
    };
  }
}

export function renderPekdevEmailHtml(input: SendPekdevEmailInput): string {
  const logoUrl = getLogoUrl();
  const safeHeading = escapeHtml(input.heading);
  const safeName = escapeHtml(input.recipientName || 'Cher partenaire');
  const rowsHtml = (input.highlightRows ?? [])
    .map(
      (r) =>
        `<tr>
          <td style="padding:8px 12px;border-bottom:1px solid #e5e9f0;font-size:13px;color:#6c7b8f;font-weight:600;">${escapeHtml(r.label)}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e5e9f0;font-size:13px;color:#062b55;font-weight:700;">${escapeHtml(r.value)}</td>
        </tr>`,
    )
    .join('');

  const paragraphsHtml = input.paragraphs
    .map(
      (p) =>
        `<p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#24344a;">${escapeHtml(p)}</p>`,
    )
    .join('');

  const safeCtaUrl =
    input.ctaUrl && /^https?:\/\//i.test(input.ctaUrl) ? input.ctaUrl : '';
  const ctaHtml =
    input.ctaLabel && safeCtaUrl
      ? `<div style="margin:24px 0 8px;">
          <a href="${escapeHtml(safeCtaUrl)}" style="display:inline-block;padding:12px 24px;background:#ff7a00;color:#ffffff;text-decoration:none;border-radius:10px;font-size:14px;font-weight:700;">
            ${escapeHtml(input.ctaLabel)}
          </a>
        </div>`
      : '';

  return `<!doctype html>
<html lang="fr">
  <body style="margin:0;padding:24px;background:#f4f6f9;font-family:'Plus Jakarta Sans',Arial,sans-serif;">
    <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid rgba(6,43,85,0.12);">
      <div style="background:#062b55;padding:24px 28px;border-bottom:4px solid #ff7a00;">
        ${logoUrl ? `<img src="${escapeHtml(logoUrl)}" alt="PEKDEV" style="height:38px;background:#ffffff;padding:6px 10px;border-radius:8px;margin-bottom:10px;display:block;" />` : ''}
        <div style="color:#ffffff;font-size:20px;font-weight:800;letter-spacing:-0.3px;">PEKDEV</div>
        <div style="color:#cbd9eb;font-size:11px;letter-spacing:1.2px;text-transform:uppercase;">Digital Solutions &amp; Innovation</div>
      </div>
      <div style="padding:28px;">
        <h1 style="margin:0 0 12px;font-size:22px;color:#062b55;">${safeHeading}</h1>
        <p style="margin:0 0 16px;font-size:14px;color:#24344a;">Bonjour <strong>${safeName}</strong>,</p>
        ${paragraphsHtml}
        ${rowsHtml ? `<table style="width:100%;border-collapse:collapse;margin:18px 0;background:#fffaf2;border:1px solid rgba(6,43,85,0.08);border-radius:8px;">${rowsHtml}</table>` : ''}
        ${ctaHtml}
      </div>
      <div style="padding:18px 28px;background:#f8fafc;border-top:1px solid #e5e9f0;font-size:12px;color:#6c7b8f;">
        PEKDEV — Votre vision, notre expertise.<br />
        Bujumbura, Burundi · Email envoyé depuis la plateforme officielle PEKDEV.
      </div>
    </div>
  </body>
</html>`;
}

export async function sendPekdevEmail(input: SendPekdevEmailInput) {
  const html = renderPekdevEmailHtml(input);
  const textPreview = [
    input.heading,
    `Bonjour ${input.recipientName},`,
    ...input.paragraphs,
    ...(input.highlightRows ?? []).map((r) => `${r.label}: ${r.value}`),
  ].join('\n\n');

  let deliveryStatus: 'sent' | 'queued_no_smtp' | 'failed' = 'queued_no_smtp';
  let errorMessage: string | null = null;
  let channel: 'gmail' | 'smtp' | 'preview' = 'preview';

  if (input.gmailAccessToken) {
    const gmailRes = await sendRawViaGmail(
      input.gmailAccessToken,
      input.to,
      input.subject,
      html,
    );
    if (gmailRes.ok) {
      deliveryStatus = 'sent';
      channel = 'gmail';
    } else {
      deliveryStatus = 'failed';
      errorMessage = gmailRes.error ?? 'Erreur Gmail API';
    }
  } else if (isSmtpConfigured()) {
    try {
      const transporter = nodemailer.createTransport({
        host: process.env['SMTP_HOST'],
        port: Number(process.env['SMTP_PORT'] || 587),
        secure: Number(process.env['SMTP_PORT'] || 587) === 465,
        auth: {
          user: process.env['SMTP_USER'],
          pass: process.env['SMTP_PASS'],
        },
      });
      await transporter.sendMail({
        from: process.env['SMTP_FROM'] || process.env['SMTP_USER'],
        to: input.to,
        subject: input.subject,
        text: textPreview,
        html,
      });
      deliveryStatus = 'sent';
      channel = 'smtp';
    } catch (error) {
      console.error('SMTP delivery failed:', error);
      deliveryStatus = 'failed';
      errorMessage =
        error instanceof Error ? error.message : 'Erreur SMTP inconnue';
    }
  }

  try {
    const [log] = await db
      .insert(emailLogs)
      .values({
        recipientEmail: input.to,
        recipientName: input.recipientName,
        subject: input.subject,
        emailType: input.emailType,
        bodyPreview: textPreview,
        deliveryStatus,
        sentByUserId: input.sentByUserId ?? null,
        errorMessage,
      })
      .returning();
    return {
      log,
      deliveryStatus,
      channel,
      errorMessage,
      smtpConfigured: isSmtpConfigured(),
    };
  } catch (error) {
    console.error('Failed to record email log:', error);
    return {
      log: null,
      deliveryStatus,
      channel,
      errorMessage,
      smtpConfigured: isSmtpConfigured(),
    };
  }
}
