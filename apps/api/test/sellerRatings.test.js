import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { createFakeDb } from './helpers/fakeDb.js';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const sellerId = 10;
const winnerId = 42;
const otherId = 99;

const winnerToken = jwt.sign({ sub: winnerId, username: 'winner' }, process.env.JWT_SECRET);
const otherToken = jwt.sign({ sub: otherId, username: 'other' }, process.env.JWT_SECRET);

test('POST /api/auctions/:id/rating allows winning bidder of CLOSED auction to rate seller', async () => {
  const db = createFakeDb([
    {
      match: /FROM auctions/,
      rows: [{ id: 1, status: 'CLOSED', sellerId }],
      once: true,
    },
    {
      match: /FROM bids/,
      rows: [{ bidderId: winnerId }],
      once: true,
    },
    {
      match: /FROM seller_ratings WHERE auction_id/,
      rows: [],
      once: true,
    },
    {
      match: /INSERT INTO seller_ratings/,
      respond: (sql, params) => ({
        rows: [
          {
            auctionId: params[0],
            raterId: params[1],
            sellerId: params[2],
            score: params[3],
            comment: params[4],
            createdAt: '2026-12-08T12:00:00.000Z',
          },
        ],
      }),
    },
  ]);

  const res = await request(createApp({ db }))
    .post('/api/auctions/1/rating')
    .set('Authorization', `Bearer ${winnerToken}`)
    .send({ score: 5, comment: 'Great seller' });

  assert.equal(res.status, 201);
  assert.equal(res.body.rating.auctionId, 1);
  assert.equal(res.body.rating.raterId, winnerId);
  assert.equal(res.body.rating.sellerId, sellerId);
  assert.equal(res.body.rating.score, 5);
  assert.equal(res.body.rating.comment, 'Great seller');
});

test('POST /api/auctions/:id/rating returns 404 for unknown auction', async () => {
  const db = createFakeDb([{ match: /FROM auctions/, rows: [] }]);
  const res = await request(createApp({ db }))
    .post('/api/auctions/999/rating')
    .set('Authorization', `Bearer ${winnerToken}`)
    .send({ score: 4 });
  assert.equal(res.status, 404);
});

test('POST /api/auctions/:id/rating returns 403 when auction is ACTIVE or PENDING', async () => {
  const db = createFakeDb([
    { match: /FROM auctions/, rows: [{ id: 1, status: 'ACTIVE', sellerId }] },
  ]);
  const res = await request(createApp({ db }))
    .post('/api/auctions/1/rating')
    .set('Authorization', `Bearer ${winnerToken}`)
    .send({ score: 4 });
  assert.equal(res.status, 403);
});

test('POST /api/auctions/:id/rating returns 403 when caller is not highest bidder', async () => {
  const db = createFakeDb([
    { match: /FROM auctions/, rows: [{ id: 1, status: 'CLOSED', sellerId }], once: true },
    { match: /FROM bids/, rows: [{ bidderId: winnerId }], once: true },
  ]);
  const res = await request(createApp({ db }))
    .post('/api/auctions/1/rating')
    .set('Authorization', `Bearer ${otherToken}`)
    .send({ score: 3 });
  assert.equal(res.status, 403);
});

test('POST /api/auctions/:id/rating returns 403 when auction closed with no bids', async () => {
  const db = createFakeDb([
    { match: /FROM auctions/, rows: [{ id: 1, status: 'CLOSED', sellerId }], once: true },
    { match: /FROM bids/, rows: [], once: true },
  ]);
  const res = await request(createApp({ db }))
    .post('/api/auctions/1/rating')
    .set('Authorization', `Bearer ${winnerToken}`)
    .send({ score: 3 });
  assert.equal(res.status, 403);
});

test('POST /api/auctions/:id/rating returns 409 when auction has already been rated', async () => {
  const db = createFakeDb([
    { match: /FROM auctions/, rows: [{ id: 1, status: 'CLOSED', sellerId }], once: true },
    { match: /FROM bids/, rows: [{ bidderId: winnerId }], once: true },
    { match: /FROM seller_ratings WHERE auction_id/, rows: [{ auction_id: 1 }], once: true },
  ]);
  const res = await request(createApp({ db }))
    .post('/api/auctions/1/rating')
    .set('Authorization', `Bearer ${winnerToken}`)
    .send({ score: 5 });
  assert.equal(res.status, 409);
});

test('POST /api/auctions/:id/rating returns 400 when score is outside 1-5', async () => {
  const db = createFakeDb([]);
  const res = await request(createApp({ db }))
    .post('/api/auctions/1/rating')
    .set('Authorization', `Bearer ${winnerToken}`)
    .send({ score: 9 });
  assert.equal(res.status, 400);
});

test('GET /api/users/:id/ratings returns aggregates and null average when empty', async () => {
  const db = createFakeDb([
    { match: /FROM users WHERE id/, rows: [{ id: sellerId }], once: true },
    {
      match: /FROM seller_ratings/,
      rows: [{ ratingCount: 0, ratingAverage: null }],
      once: true,
    },
  ]);
  const res = await request(createApp({ db })).get(`/api/users/${sellerId}/ratings`);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, {
    sellerId,
    ratingAverage: null,
    ratingCount: 0,
  });
});

test('GET /api/users/:id/ratings returns rounded average when ratings exist', async () => {
  const db = createFakeDb([
    { match: /FROM users WHERE id/, rows: [{ id: sellerId }], once: true },
    {
      match: /FROM seller_ratings/,
      rows: [{ ratingCount: 2, ratingAverage: '4.50' }],
      once: true,
    },
  ]);
  const res = await request(createApp({ db })).get(`/api/users/${sellerId}/ratings`);
  assert.equal(res.status, 200);
  assert.equal(res.body.sellerId, sellerId);
  assert.equal(res.body.ratingCount, 2);
  assert.equal(res.body.ratingAverage, 4.5);
});

test('GET /api/users/:id remains unchanged (profile shape only)', async () => {
  const db = createFakeDb([
    {
      match: /FROM users u/,
      rows: [
        {
          id: sellerId,
          username: 'seller',
          createdAt: '2026-01-01T00:00:00.000Z',
          auctionCount: 3,
        },
      ],
    },
  ]);
  const res = await request(createApp({ db })).get(`/api/users/${sellerId}`);
  assert.equal(res.status, 200);
  assert.deepEqual(Object.keys(res.body.user).sort(), [
    'auctionCount',
    'createdAt',
    'id',
    'username',
  ]);
  assert.equal(res.body.user.ratingAverage, undefined);
  assert.equal(res.body.user.ratingCount, undefined);
});
