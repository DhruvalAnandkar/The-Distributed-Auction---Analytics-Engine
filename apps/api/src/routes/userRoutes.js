import express from 'express';
import { createUserController } from '../controllers/userController.js';
import { validate } from '../middleware/validate.js';
import {
  registerSchema,
  loginSchema,
  userIdParamSchema,
  updateProfileSchema,
  changePasswordSchema,
  myAuctionsQuerySchema,
  myBidsQuerySchema,
  refreshTokenSchema,
} from '../validators/userValidators.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';

/**
 * Builds the /api/users router.
 *
 * @param {Object} deps
 * @param {{ query: Function, connect?: Function }} deps.db - node-postgres compatible query interface.
 * @returns {import('express').Router}
 */
export function createUserRouter({ db }) {
  const router = express.Router();
  const users = createUserController({ db });

  const loginRateLimiter = createRateLimiter({
    capacity: 5,
    refillPerSecond: 0.2, // 1 token every 5 seconds
    key: (req) => req.ip || req.socket.remoteAddress || 'unknown-ip',
  });

  // POST /api/users/register
  router.post('/register', validate(registerSchema), users.registerUser);

  // POST /api/users/login
  router.post('/login', loginRateLimiter, validate(loginSchema), users.loginUser);

  // POST /api/users/token/refresh
  router.post('/token/refresh', validate(refreshTokenSchema), users.refreshToken);

  // POST /api/users/logout
  router.post('/logout', validate(refreshTokenSchema), users.logoutUser);

  // GET /api/users/me
  router.get('/me', requireAuth, users.getCurrentUser);

  // GET /api/users/me/auctions
  router.get(
    '/me/auctions',
    requireAuth,
    validate(myAuctionsQuerySchema, 'query'),
    users.getMyAuctions
  );

  // GET /api/users/me/bids
  router.get(
    '/me/bids',
    requireAuth,
    validate(myBidsQuerySchema, 'query'),
    users.getMyBids
  );

  // PATCH /api/users/me
  router.patch('/me', requireAuth, validate(updateProfileSchema), users.updateProfile);

  // POST /api/users/me/password
  router.post('/me/password', requireAuth, validate(changePasswordSchema), users.changePassword);

  // GET /api/users/:id/ratings (must be registered before /:id)
  router.get('/:id/ratings', validate(userIdParamSchema, 'params'), users.getUserRatings);

  // GET /api/users/:id
  router.get('/:id', validate(userIdParamSchema, 'params'), users.getUserProfile);

  return router;
}

export default createUserRouter;
