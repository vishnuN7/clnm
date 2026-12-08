const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { checkOfficeNetwork } = require('../../middleware/officeNetwork');

describe('officeNetwork middleware', () => {
  const originalAllowed = process.env.OFFICE_ALLOWED_IPS;
  const originalRestriction = process.env.OFFICE_RESTRICTION;

  beforeEach(() => {
    delete process.env.OFFICE_ALLOWED_IPS;
    delete process.env.OFFICE_RESTRICTION;
  });

  afterEach(() => {
    if (originalAllowed === undefined) delete process.env.OFFICE_ALLOWED_IPS;
    else process.env.OFFICE_ALLOWED_IPS = originalAllowed;

    if (originalRestriction === undefined) delete process.env.OFFICE_RESTRICTION;
    else process.env.OFFICE_RESTRICTION = originalRestriction;
  });

  const makeReq = (ip) => ({
    headers: { 'x-real-ip': ip },
    socket: { remoteAddress: ip },
  });

  it('fails open when OFFICE_ALLOWED_IPS is empty', () => {
    const res = checkOfficeNetwork(makeReq('203.0.113.10'));
    assert.equal(res.allowed, true);
    assert.equal(res.ip, '203.0.113.10');
  });

  it('allows all IPs when OFFICE_RESTRICTION is off', () => {
    process.env.OFFICE_ALLOWED_IPS = '10.0.0.1';
    process.env.OFFICE_RESTRICTION = 'off';
    const res = checkOfficeNetwork(makeReq('203.0.113.99'));
    assert.equal(res.allowed, true);
  });

  it('allows exact matching IPv4 address', () => {
    process.env.OFFICE_ALLOWED_IPS = '103.21.4.55, 49.36.0.1';
    const res = checkOfficeNetwork(makeReq('103.21.4.55'));
    assert.equal(res.allowed, true);
  });

  it('allows IPv4 address within CIDR range', () => {
    process.env.OFFICE_ALLOWED_IPS = '49.36.0.0/24';
    assert.equal(checkOfficeNetwork(makeReq('49.36.0.42')).allowed, true);
    assert.equal(checkOfficeNetwork(makeReq('49.36.1.42')).allowed, false);
  });

  it('blocks non-matching IP when restriction is active', () => {
    process.env.OFFICE_ALLOWED_IPS = '103.21.4.55';
    const res = checkOfficeNetwork(makeReq('198.51.100.25'));
    assert.equal(res.allowed, false);
    assert.equal(res.ip, '198.51.100.25');
  });

  it('supports IPv6 CIDR matching', () => {
    process.env.OFFICE_ALLOWED_IPS = '2405:201::/32';
    assert.equal(checkOfficeNetwork(makeReq('2405:201::1')).allowed, true);
    assert.equal(checkOfficeNetwork(makeReq('2001:db8::1')).allowed, false);
  });
});
