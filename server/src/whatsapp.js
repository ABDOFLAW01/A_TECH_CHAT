const crypto = require('crypto');
const { whatsappAccessToken, whatsappPhoneNumberId, whatsappApiVersion, isProduction } = require('./config');

const COUNTRY_CALLING_CODES = new Set([
  '1', '20', '27', '30', '31', '32', '33', '34', '36', '39', '40', '41', '43', '44', '45',
  '46', '47', '48', '49', '51', '52', '53', '54', '55', '56', '57', '58', '60', '61', '62',
  '63', '64', '65', '66', '81', '82', '84', '86', '90', '91', '92', '93', '94', '95', '98',
  '211', '212', '213', '216', '218', '220', '221', '234', '249', '254', '255', '256', '961',
  '962', '963', '964', '965', '966', '967', '968', '971', '973', '974', '975', '976', '977',
]);

function normalizePhone(countryCode, nationalNumber) {
  const callingCode = String(countryCode || '+20').replace(/\D/g, '');
  const digits = String(nationalNumber || '').replace(/\D/g, '').replace(/^0+/, '');
  if (!COUNTRY_CALLING_CODES.has(callingCode) || digits.length < 6 ||
      digits.length > 12 || (callingCode === '20' && !/^(10|11|12|15)\d{8}$/.test(digits))) {
    return null;
  }
  const phone = `+${callingCode}${digits}`;
  return /^\+[1-9]\d{7,14}$/.test(phone) ? phone : null;
}

function generateVerificationCode() {
  return String(crypto.randomInt(0, 1000000)).padStart(6, '0');
}

async function sendWhatsAppOtp(phone, code) {
  if (!whatsappAccessToken || !whatsappPhoneNumberId) {
    if (!isProduction) {
      console.info(`[DEV WhatsApp OTP] ${code}`);
      return { status: 'mock_sent', developmentMode: true };
    }
    return { status: 'fallback_queued' };
  }
  const response = await fetch(
    `https://graph.facebook.com/${whatsappApiVersion}/${encodeURIComponent(whatsappPhoneNumberId)}/messages`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${whatsappAccessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: phone.slice(1),
        type: 'template',
        template: {
          name: 'a_tech_chat_verification',
          language: { code: 'ar' },
          components: [{
            type: 'body',
            parameters: [{ type: 'text', text: code }],
          }],
        },
      }),
    },
  );
  if (!response.ok) return { status: 'fallback_queued' };
  return { status: 'sent' };
}

async function sendWhatsAppTemplate(phone, templateName, parameters = []) {
  if (!whatsappAccessToken || !whatsappPhoneNumberId) {
    return { status: isProduction ? 'fallback_queued' : 'mock_sent' };
  }
  const response = await fetch(
    `https://graph.facebook.com/${whatsappApiVersion}/${encodeURIComponent(whatsappPhoneNumberId)}/messages`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${whatsappAccessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: phone.slice(1),
        type: 'template',
        template: {
          name: templateName,
          language: { code: 'ar' },
          components: [{
            type: 'body',
            parameters: parameters.map((text) => ({ type: 'text', text: String(text) })),
          }],
        },
      }),
    },
  );
  return { status: response.ok ? 'sent' : 'fallback_queued' };
}

module.exports = {
  normalizePhone,
  generateVerificationCode,
  sendWhatsAppOtp,
  sendWhatsAppTemplate,
};
