import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { createFakeDb } from './helpers/fakeDb.js';
import { createCache } from '../src/services/cache.js';
import { createEventBus } from '../src/services/eventBus.js';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const sellerId = 10;
const buyerId = 42;
const prevBidderId = 88;

const buyerToken = jwt.sign({ sub: buyerId, username: 'buyer' }, process.env.JWT_SECRET);
const sellerToken = jwt.sign({ sub: sellerId, username: 'seller' }, process.env.JWT_SECRET);

const futureDate = new Date(Date.now() + 3600 * 1000).toISOString();
const pastDate = new Date(Date.now() - 3600 * 1000).toISOString();

test('POST /api/auctions/:id/buy-now inserts bid at buy_now_price, closes auction, and awards buyer as winner in one transaction', async () => {
  const cache = createCache();
  cache.set(1, { id: 1, title: 'Cached Auction' });
  const eventBus = createEventBus();

  let eventEmitted = false;
  eventBus.on('auction:1', (payload) => {
    if (payload.auction && payload.auction.status === 'CLOSED') {
      eventEmitted = true;
    }
  });

  const db = createFakeDb([
    { match: 'BEGIN', rows: [] },
    {
      match: /FOR UPDATE/,
      rows: [
        {
          id: 1,
          currentPrice: 100.0,
          buyNowPrice: 250.0,
          status: 'ACTIVE',
          sellerId,
          endsAt: futureDate,
        },
      ],
    },
    {
      match: /SELECT bidder_id as "bidderId" FROM bids WHERE auction_id/,
      rows: [{ bidderId: prevBidderId }],
    },
    {
      match: /INSERT INTO bids/,
      respond: (sql, params) => ({
        rows: [
          {
            id: 99,
            auctionId: params[0],
            bidderId: params[1],
            amount: params[2],
            createdAt: new Date().toISOString(),
          },
        ],
      }),
    },
    { match: /UPDATE auctions SET current_price/,
      respond: (sql, params) => {
        assert.equal(params[0], 250.0);
        assert.equal(params[1], 1);
        return { rows: [] };
      },
    },
    { match: /INSERT INTO domain_events/,
      respond: (sql, params) => {
        return { rows: [{ id: 1 }] };
      },
    },
    { match: /INSERT INTO notifications/,
      respond: (sql, params) => {
        assert.equal(params[0], prevBidderId);
        return { rows: [{ id: 1 }] };
      },
    },
    { match: 'COMMIT', rows: [] },
  ]);

  const res = await request(createApp({ db, cache, eventBus }))
    .post('/api/auctions/1/buy-now')
    .set('Authorization', `Bearer ${buyerToken}`);

  assert.equal(res.status, 200);
  assert.ok(res.body.auction);
  assert.ok(res.body.bid);
  assert.equal(res.body.auction.id, 1);
  assert.equal(res.body.auction.status, 'CLOSED');
  assert.equal(res.body.auction.winnerId, buyerId);
  assert.equal(res.body.auction.winningAmount, 250.0);
  assert.equal(res.body.bid.amount, 250.0);
  assert.equal(res.body.bid.bidderId, buyerId);

  // Verify FOR UPDATE locking query was used
  const selectCalls = db.callsMatching(/FOR UPDATE/);
  assert.equal(selectCalls.length, 1);

  // Verify domain events were written
  const eventCalls = db.callsMatching(/INSERT INTO domain_events/);
  assert.equal(eventCalls.length, 2);
  const eventTypes = eventCalls.map((c) => c.params[0]);
  assert.ok(eventTypes.includes('BidPlaced'));
  assert.ok(eventTypes.includes('AuctionClosed'));

  // Verify cache invalidation & eventBus emission
  assert.equal(cache.has(1), false);
  assert.equal(eventEmitted, true);
  assert.equal(db.released, 1);
});

test('POST /api/auctions/:id/buy-now returns 403 when the seller attempts to buy now', async () => {
  const db = createFakeDb([
    { match: 'BEGIN', rows: [] },
    {
      match: /FOR UPDATE/,
      rows: [
        {
          id: 1,
          currentPrice: 100.0,
          buyNowPrice: 250.0,
          status: 'ACTIVE',
          sellerId,
          endsAt: futureDate,
        },
      ],
    },
    { match: 'ROLLBACK', rows: [] },
  ]);

  const res = await request(createApp({ db }))
    .post('/api/auctions/1/buy-now')
    .set('Authorization', `Bearer ${sellerToken}`);

  assert.equal(res.status, 403);
  assert.equal(res.body.error, 'Sellers cannot buy now on their own auctions');
  assert.equal(db.callsMatching(/INSERT INTO bids/).length, 0);
  assert.equal(db.released, 1);
});

test('POST /api/auctions/:id/buy-now returns 409 when the auction is already CLOSED', async () => {
  const db = createFakeDb([
    { match: 'BEGIN', rows: [] },
    {
      match: /FOR UPDATE/,
      rows: [
        {
          id: 1,
          currentPrice: 100.0,
          buyNowPrice: 250.0,
          status: 'CLOSED',
          sellerId,
          endsAt: futureDate,
        },
      ],
    },
    { match: 'ROLLBACK', rows: [] },
  ]);

  const res = await request(createApp({ db }))
    .post('/api/auctions/1/buy-now')
    .set('Authorization', `Bearer ${buyerToken}`);

  assert.equal(res.status, 409);
  assert.equal(res.body.error, 'Auction is not active or has ended');
  assert.equal(db.callsMatching(/INSERT INTO bids/).length, 0);
  assert.equal(db.released, 1);
});

test('POST /api/auctions/:id/buy-now returns 409 when the auction has expired (endsAt <= now)', async () => {
  const db = createFakeDb([
    { match: 'BEGIN', rows: [] },
    {
      match: /FOR UPDATE/,
      rows: [
        {
          id: 1,
          currentPrice: 100.0,
          buyNowPrice: 250.0,
          status: 'ACTIVE',
          sellerId,
          endsAt: pastDate,
        },
      ],
    },
    { match: 'ROLLBACK', rows: [] },
  ]);

  const res = await request(createApp({ db }))
    .post('/api/auctions/1/buy-now')
    .set('Authorization', `Bearer ${buyerToken}`);

  assert.equal(res.status, 409);
  assert.equal(res.body.error, 'Auction is not active or has ended');
  assert.equal(db.callsMatching(/INSERT INTO bids/).length, 0);
  assert.equal(db.released, 1);
});

test('POST /api/auctions/:id/buy-now returns 400 when auction does not have a buy_now_price', async () => {
  const db = createFakeDb([
    { match: 'BEGIN', rows: [] },
    {
      match: /FOR UPDATE/,
      rows: [
        {
          id: 1,
          currentPrice: 100.0,
          buyNowPrice: null,
          status: 'ACTIVE',
          sellerId,
          endsAt: futureDate,
        },
      ],
    },
    { match: 'ROLLBACK', rows: [] },
  ]);

  const res = await request(createApp({ db }))
    .post('/api/auctions/1/buy-now')
    .set('Authorization', `Bearer ${buyerToken}`);

  assert.equal(res.status, 400);
  assert.equal(res.body.error, 'Auction does not have a buy-now price');
  assert.equal(db.callsMatching(/INSERT INTO bids/).length, 0);
  assert.equal(db.released, 1);
});

test('POST /api/auctions/:id/buy-now returns 404 when auction does not exist', async () => {
  const db = createFakeDb([
    { match: 'BEGIN', rows: [] },
    {
      match: /FOR UPDATE/,
      rows: [],
    },
    { match: 'ROLLBACK', rows: [] },
  ]);

  const res = await request(createApp({ db }))
    .post('/api/auctions/999/buy-now')
    .set('Authorization', `Bearer ${buyerToken}`);

  assert.equal(res.status, 404);
  assert.equal(res.body.error, 'Auction not found');
  assert.equal(db.released, 1);
});

test('POST /api/auctions/:id/buy-now returns 401 without authentication header', async () => {
  const db = createFakeDb([]);

  const res = await request(createApp({ db }))
    .post('/api/auctions/1/buy-now');

  assert.equal(res.status, 401);
  assert.equal(res.body.error, 'Missing or malformed authorization token');
  assert.equal(db.calls.length, 0);
});

test('POST /api/auctions/:id/buy-now rolls back transaction and returns 500 on database error', async (t) => {
  t.mock.method(console, 'error', () => {});

  const db = createFakeDb([
    { match: 'BEGIN', rows: [] },
    {
      match: /FOR UPDATE/,
      error: new Error('Database deadlock'),
    },
    { match: 'ROLLBACK', rows: [] },
  ]);

  const res = await request(createApp({ db }))
    .post('/api/auctions/1/buy-now')
    .set('Authorization', `Bearer ${buyerToken}`);

  assert.equal(res.status, 500);
  assert.equal(res.body.error, 'Internal server error');
  assert.equal(db.callsMatching('ROLLBACK').length, 1);
  assert.equal(db.released, 1);
});
