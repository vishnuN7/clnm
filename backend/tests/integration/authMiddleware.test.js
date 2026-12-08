const { describe, it, before, after, beforeEach, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const express = require('express');
const jwt = require('jsonwebtoken');

const db = require('../../config/db');
const { verifyToken } = require('../../middleware/auth');

function dispatch(app, { method = 'GET', url = '/', headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const normalizedHeaders = {};
    for (const [k, v] of Object.entries(headers)) {
      normalizedHeaders[k.toLowerCase()] = v;
    }

    const req = new EventEmitter();
    req.method = method;
    req.url = url;
    req.originalUrl = url;
    req.headers = normalizedHeaders;
    req.socket = { remoteAddress: normalizedHeaders['x-real-ip'] || '127.0.0.1' };
    req.connection = req.socket;
    req.query = {};

    const res = new EventEmitter();
    res.statusCode = 200;
    res._headers = {};
    res.setHeader = (k, v) => { res._headers[k.toLowerCase()] = v; };
    res.getHeader = (k) => res._headers[k.toLowerCase()];
    res.status = (code) => { res.statusCode = code; return res; };
    res.json = (body) => {
      res.body = body;
      res.emit('finish');
      resolve({ status: res.statusCode, body });
      return res;
    };
    res.send = (body) => {
      res.body = body;
      res.emit('finish');
      resolve({ status: res.statusCode, body });
      return res;
    };

    app.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: res.statusCode, body: res.body });
    });
  });
}

describe('Auth Middleware Integration (Express)', () => {
  let app;
  let originalJwtSecret;
  let originalAllowedIps;

  before(() => {
    originalJwtSecret = process.env.JWT_SECRET;
    originalAllowedIps = process.env.OFFICE_ALLOWED_IPS;
    process.env.JWT_SECRET = 'test-integration-secret';

    app = express();
    app.use(express.json());
    app.get('/api/protected', verifyToken, (req, res) => {
      res.json({ success: true, user: req.user });
    });
  });

  after(() => {
    if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalJwtSecret;

    if (originalAllowedIps === undefined) delete process.env.OFFICE_ALLOWED_IPS;
    else process.env.OFFICE_ALLOWED_IPS = originalAllowedIps;
  });

  beforeEach(() => {
    delete process.env.OFFICE_ALLOWED_IPS;
  });

  afterEach(() => {
    mock.restoreAll();
  });

  it('returns 401 when no Authorization token is provided', async () => {
    const res = await dispatch(app, { url: '/api/protected' });

    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
    assert.match(res.body.message, /No token provided/i);
  });

  it('returns 401 when JWT signature is invalid', async () => {
    const badToken = jwt.sign({ id: 1, role: 'admin' }, 'wrong-secret');
    const res = await dispatch(app, {
      url: '/api/protected',
      headers: { Authorization: `Bearer ${badToken}` },
    });

    assert.equal(res.status, 401);
  });

  it('allows active admin with valid token and matching token_version', async () => {
    mock.method(db, 'query', async (sql) => {
      if (sql.includes('SELECT id, role, is_active')) {
        return [[{
          id: 1,
          role: 'admin',
          is_active: 1,
          auto_deactivated: 0,
          manual_override: 0,
          token_version: 2,
          must_change_password: 0,
        }]];
      }
      return [[]];
    });

    const token = jwt.sign({ id: 1, role: 'admin', token_version: 2 }, process.env.JWT_SECRET);
    const res = await dispatch(app, {
      url: '/api/protected',
      headers: { Authorization: `Bearer ${token}` },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.user.id, 1);
    assert.equal(res.body.user.role, 'admin');
  });

  it('returns 401 when token_version is revoked', async () => {
    mock.method(db, 'query', async (sql) => {
      if (sql.includes('SELECT id, role, is_active')) {
        return [[{
          id: 1,
          role: 'admin',
          is_active: 1,
          auto_deactivated: 0,
          manual_override: 0,
          token_version: 5,
          must_change_password: 0,
        }]];
      }
      return [[]];
    });

    const staleToken = jwt.sign({ id: 1, role: 'admin', token_version: 1 }, process.env.JWT_SECRET);
    const res = await dispatch(app, {
      url: '/api/protected',
      headers: { Authorization: `Bearer ${staleToken}` },
    });

    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
    assert.match(res.body.message, /expired or was terminated/i);
  });

  it('returns 403 OFFICE_NETWORK_REQUIRED for employee outside allowed office IPs', async () => {
    process.env.OFFICE_ALLOWED_IPS = '103.21.4.55';

    mock.method(db, 'query', async (sql) => {
      if (sql.includes('SELECT id, role, is_active')) {
        return [[{
          id: 42,
          role: 'employee',
          is_active: 1,
          auto_deactivated: 0,
          manual_override: 1,
          token_version: 1,
          must_change_password: 0,
        }]];
      }
      return [[]];
    });

    const token = jwt.sign({ id: 42, role: 'employee', token_version: 1 }, process.env.JWT_SECRET);
    const res = await dispatch(app, {
      url: '/api/protected',
      headers: {
        Authorization: `Bearer ${token}`,
        'x-real-ip': '198.51.100.77',
      },
    });

    assert.equal(res.status, 403);
    assert.equal(res.body.success, false);
    assert.equal(res.body.code, 'OFFICE_NETWORK_REQUIRED');
  });
});
