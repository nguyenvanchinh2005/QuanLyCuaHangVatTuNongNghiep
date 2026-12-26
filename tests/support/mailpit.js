const { expect } = require('@playwright/test');

function getMailpitApiUrl() {
  const configuredUrl = process.env.MAILPIT_API_URL || '';
  if (!configuredUrl) return '';

  const url = new URL(configuredUrl);
  if (
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    || !['http:', 'https:'].includes(url.protocol)
  ) {
    throw new Error('MAILPIT_API_URL must point to a local Mailpit instance.');
  }
  return url.toString().replace(/\/$/, '');
}

function isMailpitEnabled() {
  return Boolean(getMailpitApiUrl());
}

async function clearMailpitMessages(request) {
  const api = getMailpitApiUrl();
  if (!api) return;
  const response = await request.delete(`${api}/api/v1/messages`);
  expect(response.ok(), 'Clearing the local Mailpit inbox must succeed').toBeTruthy();
}

async function getOtpFromMailpit(request, email) {
  const api = getMailpitApiUrl();
  if (!api) {
    throw new Error('MAILPIT_API_URL is not configured.');
  }

  let messageId = '';
  await expect.poll(async () => {
    const res = await request.get(`${api}/api/v1/search`, {
      params: { query: `to:${email}` },
    });
    if (!res.ok()) return false;
    const payload = await res.json();
    messageId = payload.messages?.[0]?.ID || '';
    return Boolean(messageId);
  }, { timeout: 15_000 }).toBe(true);

  const msgRes = await request.get(`${api}/api/v1/message/${encodeURIComponent(messageId)}`);
  expect(msgRes.ok()).toBeTruthy();
  const msg = await msgRes.json();
  const otp = String(msg.Text || msg.HTML || '').match(/\b(\d{6})\b/)?.[1] || '';
  if (!otp) {
    throw new Error(`Không tìm thấy OTP 6 chữ số trong email gửi tới ${email}.`);
  }
  return otp;
}

module.exports = {
  isMailpitEnabled,
  clearMailpitMessages,
  getOtpFromMailpit,
};
