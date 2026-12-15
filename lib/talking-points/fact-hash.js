'use strict';

const crypto = require('crypto');

function hashFactText(text) {
  return crypto.createHash('sha256').update(String(text || '').trim().toLowerCase()).digest('hex');
}

module.exports = { hashFactText };