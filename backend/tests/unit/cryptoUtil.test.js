const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { encrypt, decrypt } = require('../../utils/cryptoUtil');

describe('cryptoUtil', () => {
  describe('encrypt & decrypt', () => {
    it('encrypts and decrypts a plaintext string round-trip', () => {
      const plaintext = 'SuperSecretDocPass!2026';
      const encrypted = encrypt(plaintext);

      assert.equal(typeof encrypted, 'string');
      assert.notEqual(encrypted, plaintext);
      assert.equal(encrypted.split(':').length, 3);

      const decrypted = decrypt(encrypted);
      assert.equal(decrypted, plaintext);
    });

    it('produces unique ciphertexts for the same plaintext due to random IV', () => {
      const plaintext = 'same-password';
      const a = encrypt(plaintext);
      const b = encrypt(plaintext);

      assert.notEqual(a, b);
      assert.equal(decrypt(a), plaintext);
      assert.equal(decrypt(b), plaintext);
    });

    it('returns null for null, undefined, or empty string on encrypt', () => {
      assert.equal(encrypt(null), null);
      assert.equal(encrypt(undefined), null);
      assert.equal(encrypt(''), null);
    });

    it('returns null for null, undefined, or non-string on decrypt', () => {
      assert.equal(decrypt(null), null);
      assert.equal(decrypt(undefined), null);
      assert.equal(decrypt(12345), null);
    });

    it('returns legacy unencrypted value as-is when not in iv:tag:data format', () => {
      assert.equal(decrypt('legacy-plain-password'), 'legacy-plain-password');
    });

    it('returns null when ciphertext or authTag is tampered', () => {
      const encrypted = encrypt('sensitive');
      const [iv, authTag, data] = encrypted.split(':');
      const tampered = `${iv}:${authTag}:${data.slice(0, -2)}00`;

      assert.equal(decrypt(tampered), null);
    });
  });
});
