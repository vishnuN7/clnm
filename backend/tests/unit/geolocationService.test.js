const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { extractClientIp, isLocalhost } = require('../../services/geolocationService');

describe('geolocationService', () => {
  describe('extractClientIp', () => {
    it('returns null when req is null or undefined', () => {
      assert.equal(extractClientIp(null), null);
      assert.equal(extractClientIp(undefined), null);
    });

    it('prioritizes cf-connecting-ip over other headers', () => {
      const req = {
        headers: {
          'cf-connecting-ip': '203.0.113.5',
          'x-real-ip': '198.51.100.2',
          'x-forwarded-for': '192.0.2.1, 10.0.0.1',
        },
      };
      assert.equal(extractClientIp(req), '203.0.113.5');
    });

    it('extracts left-most IP from x-forwarded-for', () => {
      const req = {
        headers: {
          'x-forwarded-for': ' 198.51.100.10 , 10.0.0.1 ',
        },
      };
      assert.equal(extractClientIp(req), '198.51.100.10');
    });

    it('strips ::ffff: prefix from IPv6-mapped IPv4 addresses', () => {
      const req = {
        headers: {},
        socket: { remoteAddress: '::ffff:127.0.0.1' },
      };
      assert.equal(extractClientIp(req), '127.0.0.1');
    });

    it('returns null for malformed IP strings', () => {
      const req = {
        headers: { 'x-real-ip': 'not-an-ip' },
      };
      assert.equal(extractClientIp(req), null);
    });
  });

  describe('isLocalhost', () => {
    it('identifies localhost addresses', () => {
      assert.equal(isLocalhost('127.0.0.1'), true);
      assert.equal(isLocalhost('::1'), true);
      assert.equal(isLocalhost(null), true);
    });

    it('returns false for public IPv4 addresses', () => {
      assert.equal(isLocalhost('8.8.8.8'), false);
    });
  });
});
