import test from 'node:test';
import assert from 'node:assert/strict';
import { isAllowedRequestOrigin } from '../request-origin.js';

test('request origin allows same-host and configured Vercel origins only', () => {
  const frontendOrigin = 'https://tech-radar.vercel.app';
  assert.equal(isAllowedRequestOrigin('https://api.example.com', 'api.example.com', frontendOrigin), true);
  assert.equal(isAllowedRequestOrigin(frontendOrigin, 'tech-radar-t0bb.onrender.com', frontendOrigin), true);
  assert.equal(isAllowedRequestOrigin('https://attacker.example', 'tech-radar-t0bb.onrender.com', frontendOrigin), false);
  assert.equal(isAllowedRequestOrigin('invalid-origin', 'tech-radar-t0bb.onrender.com', frontendOrigin), false);
  assert.equal(isAllowedRequestOrigin(undefined, 'tech-radar-t0bb.onrender.com', frontendOrigin), true);
});
