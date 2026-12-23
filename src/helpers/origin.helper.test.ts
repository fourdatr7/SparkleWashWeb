import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {isAllowedOrigin} from './origin.helper';
test('accepts the configured origin with a trailing slash', () => assert.equal(isAllowedOrigin('http://localhost:3000', 'http://localhost:3000/', 'development'), true));
test('uses localhost only as a development default', () => {assert.equal(isAllowedOrigin('http://localhost:3000', undefined, 'development'), true); assert.equal(isAllowedOrigin('http://localhost:3000', undefined, 'production'), false)});
test('rejects cross-origin and invalid configuration', () => {assert.equal(isAllowedOrigin('http://evil.test', 'http://localhost:3000', 'development'), false); assert.equal(isAllowedOrigin(null, 'http://localhost:3000', 'development'), false); assert.equal(isAllowedOrigin('http://localhost:3000', 'http://localhost:3000/path', 'development'), false)});
