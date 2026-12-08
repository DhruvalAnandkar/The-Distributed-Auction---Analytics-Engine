import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createFakeDb } from './helpers/fakeDb.js';
import openapi from '../src/docs/openapi.js';

/**
 * Full list of all registered HTTP method and path pairs across the entire API.
 */
const REGISTERED_ROUTES = [
  { method: 'GET', path: '/health' },
  { method: 'GET', path: '/health/ready' },
  { method: 'GET', path: '/metrics' },
  { method: 'GET', path: '/api/openapi.json' },
  { method: 'POST', path: '/api/users/register' },
  { method: 'POST', path: '/api/users/login' },
  { method: 'POST', path: '/api/users/token/refresh' },
  { method: 'POST', path: '/api/users/logout' },
  { method: 'GET', path: '/api/users/me' },
  { method: 'PATCH', path: '/api/users/me' },
  { method: 'GET', path: '/api/users/me/auctions' },
  { method: 'GET', path: '/api/users/me/bids' },
  { method: 'POST', path: '/api/users/me/password' },
  { method: 'GET', path: '/api/users/{id}' },
  { method: 'GET', path: '/api/users/{id}/ratings' },
  { method: 'GET', path: '/api/auctions' },
  { method: 'POST', path: '/api/auctions' },
  { method: 'GET', path: '/api/auctions/{id}' },
  { method: 'PATCH', path: '/api/auctions/{id}' },
  { method: 'GET', path: '/api/auctions/{id}/events' },
  { method: 'GET', path: '/api/auctions/{id}/bids' },
  { method: 'POST', path: '/api/auctions/{id}/bids' },
  { method: 'GET', path: '/api/auctions/{id}/price-history' },
  { method: 'POST', path: '/api/auctions/{id}/buy-now' },
  { method: 'POST', path: '/api/auctions/{id}/rating' },
  { method: 'POST', path: '/api/admin/auctions/close-expired' },
  { method: 'GET', path: '/api/admin/users' },
  { method: 'GET', path: '/api/watchlist' },
  { method: 'POST', path: '/api/watchlist/{auctionId}' },
  { method: 'DELETE', path: '/api/watchlist/{auctionId}' },
  { method: 'GET', path: '/api/analytics/top-auctions' },
  { method: 'GET', path: '/api/users/me/notifications' },
  { method: 'POST', path: '/api/users/me/notifications/{id}/read' },
];

/**
 * Routes protected by requireAuth middleware that must declare bearerAuth security.
 */
const REQUIRE_AUTH_ROUTES = [
  { method: 'GET', path: '/api/users/me' },
  { method: 'PATCH', path: '/api/users/me' },
  { method: 'GET', path: '/api/users/me/auctions' },
  { method: 'GET', path: '/api/users/me/bids' },
  { method: 'POST', path: '/api/users/me/password' },
  { method: 'POST', path: '/api/auctions' },
  { method: 'PATCH', path: '/api/auctions/{id}' },
  { method: 'POST', path: '/api/auctions/{id}/bids' },
  { method: 'POST', path: '/api/auctions/{id}/buy-now' },
  { method: 'POST', path: '/api/auctions/{id}/rating' },
  { method: 'GET', path: '/api/admin/users' },
  { method: 'GET', path: '/api/watchlist' },
  { method: 'POST', path: '/api/watchlist/{auctionId}' },
  { method: 'DELETE', path: '/api/watchlist/{auctionId}' },
  { method: 'GET', path: '/api/users/me/notifications' },
  { method: 'POST', path: '/api/users/me/notifications/{id}/read' },
];

test('GET /api/openapi.json returns 200 with openapi version 3.1.0', async () => {
  const db = createFakeDb([]);
  const app = createApp({ db });

  const res = await request(app).get('/api/openapi.json');

  assert.equal(res.status, 200);
  assert.equal(res.body.openapi, '3.1.0');
  assert.ok(res.body.info);
  assert.equal(typeof res.body.info.title, 'string');
  assert.ok(res.body.paths);
  assert.deepEqual(res.body, openapi);
});

test('OpenAPI specification declares securitySchemes (bearerAuth and apiKey)', () => {
  assert.ok(openapi.components?.securitySchemes?.bearerAuth, 'bearerAuth scheme must be declared');
  assert.equal(openapi.components.securitySchemes.bearerAuth.type, 'http');
  assert.equal(openapi.components.securitySchemes.bearerAuth.scheme, 'bearer');
  assert.equal(openapi.components.securitySchemes.bearerAuth.bearerFormat, 'JWT');

  const adminScheme = openapi.components.securitySchemes.adminToken || openapi.components.securitySchemes.apiKeyAuth;
  assert.ok(adminScheme, 'Admin apiKey scheme must be declared');
  assert.equal(adminScheme.type, 'apiKey');
  assert.equal(adminScheme.in, 'header');
  assert.equal(adminScheme.name, 'X-Admin-Token');
});

test('OpenAPI specification describes every registered route+method pair', () => {
  for (const { method, path } of REGISTERED_ROUTES) {
    const pathItem = openapi.paths[path];
    assert.ok(pathItem, `Expected path ${path} to exist in OpenAPI document`);

    const operation = pathItem[method.toLowerCase()];
    assert.ok(
      operation,
      `Expected method ${method} to exist under path ${path} in OpenAPI document`
    );
  }
});

test('Every route in OpenAPI specification exists in the registered route list (no phantom routes)', () => {
  for (const [docPath, pathItem] of Object.entries(openapi.paths)) {
    for (const docMethod of ['get', 'post', 'patch', 'delete', 'put']) {
      if (pathItem[docMethod]) {
        const match = REGISTERED_ROUTES.some(
          (r) => r.path === docPath && r.method.toLowerCase() === docMethod
        );
        assert.ok(
          match,
          `OpenAPI document contains unexpected route: ${docMethod.toUpperCase()} ${docPath}`
        );
      }
    }
  }
});

test('Routes using requireAuth declare bearerAuth security', () => {
  for (const { method, path } of REQUIRE_AUTH_ROUTES) {
    const operation = openapi.paths[path]?.[method.toLowerCase()];
    assert.ok(operation, `Expected operation ${method} ${path} to exist`);
    assert.ok(
      Array.isArray(operation.security),
      `Route ${method} ${path} must declare security array`
    );
    const hasBearer = operation.security.some((sec) => 'bearerAuth' in sec);
    assert.ok(
      hasBearer,
      `Route ${method} ${path} must declare bearerAuth security scheme`
    );
  }
});

test('X-Admin-Token route declares an apiKey security scheme', () => {
  const operation = openapi.paths['/api/admin/auctions/close-expired']?.post;
  assert.ok(operation, 'Expected POST /api/admin/auctions/close-expired to exist');
  assert.ok(Array.isArray(operation.security), 'Admin route must declare security array');

  const schemeNames = operation.security.flatMap((sec) => Object.keys(sec));
  assert.ok(schemeNames.length > 0, 'Admin route must declare at least one security scheme');

  const isApiKeyScheme = schemeNames.some((name) => {
    const scheme = openapi.components?.securitySchemes?.[name];
    return scheme && scheme.type === 'apiKey' && scheme.name === 'X-Admin-Token';
  });

  assert.ok(isApiKeyScheme, 'Admin route security scheme must be an apiKey with X-Admin-Token');
});

test('Each registered route is actually mounted and responds without the generic 404', async () => {
  const db = createFakeDb([]);
  const app = createApp({ db });

  for (const { method, path } of REGISTERED_ROUTES) {
    const samplePath = path.replace(/\{[^}]+\}/g, '1');
    const res = await request(app)[method.toLowerCase()](samplePath);

    assert.notDeepEqual(
      res.body,
      { error: 'Not found' },
      `Route ${method} ${samplePath} received generic { error: 'Not found' } 404; route is not mounted properly`
    );
  }
});
