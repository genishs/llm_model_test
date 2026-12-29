'use strict';

const { getDb } = require('./db');

function healthcheck() {
  const row = getDb().prepare('SELECT COUNT(*) AS c FROM users').get();
  return { ok: true, users: row ? row.c : 0 };
}

module.exports = { healthcheck };
