const crypto = require('node:crypto');

/** Mã hóa tương đương urlencode() (RFC1738) của PHP để tạo chữ ký VNPay khớp VnPayService. */
function phpUrlEncode(value) {
  return encodeURIComponent(String(value))
    .replace(/[!'()*~]/g, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`)
    .replace(/%20/g, '+');
}

function buildSignedParams(params, hashSecret = process.env.QA_VNPAY_HASH_SECRET || '') {
  if (!hashSecret) {
    throw new Error('Set QA_VNPAY_HASH_SECRET to the sandbox key before signing an IPN.');
  }

  const filtered = {};
  for (const key of Object.keys(params).sort()) {
    if (key === 'vnp_SecureHash' || key === 'vnp_SecureHashType') continue;
    const val = params[key];
    if (val === null || val === undefined || String(val) === '') continue;
    filtered[key] = String(val);
  }
  const hashData = Object.keys(filtered)
    .map((key) => `${phpUrlEncode(key)}=${phpUrlEncode(filtered[key])}`)
    .join('&');
  const secureHash = crypto
    .createHmac('sha512', hashSecret)
    .update(hashData, 'utf8')
    .digest('hex');
  return `${hashData}&vnp_SecureHash=${secureHash}`;
}

function getVnPayTestConfig() {
  return {
    tmnCode: process.env.QA_VNPAY_TMN_CODE || '',
    hashSecret: process.env.QA_VNPAY_HASH_SECRET || '',
  };
}

module.exports = {
  phpUrlEncode,
  buildSignedParams,
  getVnPayTestConfig,
};
