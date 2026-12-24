const crypto = require('crypto');

function buildIceServers({
  stunUrls,
  turnUrls,
  turnSharedSecret,
  turnCredentialTtlSeconds,
  userId,
  nowSeconds = Math.floor(Date.now() / 1000),
}) {
  const iceServers = [];
  if (stunUrls.length) iceServers.push({ urls: stunUrls });
  if (turnUrls.length) {
    const username = `${nowSeconds + turnCredentialTtlSeconds}:${userId}`;
    const credential = crypto
      .createHmac('sha1', turnSharedSecret)
      .update(username)
      .digest('base64');
    iceServers.push({ urls: turnUrls, username, credential });
  }
  return iceServers;
}

module.exports = { buildIceServers };
