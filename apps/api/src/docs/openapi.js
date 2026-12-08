/**
 * @fileoverview Plain-object OpenAPI 3.1 description of the Auction Platform API.
 */

export const openapi = {
  openapi: '3.1.0',
  info: {
    title: 'Auction Platform API',
    version: '1.0.0',
    description: 'Express 5 + PostgreSQL auction platform API',
  },
  servers: [
    {
      url: '/',
      description: 'Default server',
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'HS256 JWT Authorization header: Bearer <token>',
      },
      adminToken: {
        type: 'apiKey',
        in: 'header',
        name: 'X-Admin-Token',
        description: 'Administrative secret header: X-Admin-Token',
      },
      apiKeyAuth: {
        type: 'apiKey',
        in: 'header',
        name: 'X-Admin-Token',
        description: 'Administrative secret header: X-Admin-Token',
      },
    },
  },
  paths: {
    '/health': {
      get: {
        summary: 'Liveness health check',
        responses: {
          '200': {
            description: 'Application is live',
          },
        },
      },
    },
    '/health/ready': {
      get: {
        summary: 'Readiness probe checking database connectivity',
        responses: {
          '200': {
            description: 'Application and database are ready',
          },
          '503': {
            description: 'Database is unavailable',
          },
        },
      },
    },
    '/metrics': {
      get: {
        summary: 'Prometheus metrics exposition',
        responses: {
          '200': {
            description: 'Prometheus metrics in text format',
          },
          '401': {
            description: 'Missing or invalid metrics token',
          },
        },
      },
    },
    '/api/openapi.json': {
      get: {
        summary: 'OpenAPI 3.1 description document',
        responses: {
          '200': {
            description: 'OpenAPI 3.1 document in JSON format',
          },
        },
      },
    },
    '/api/users/register': {
      post: {
        summary: 'Register a new user',
        responses: {
          '201': {
            description: 'User registered successfully',
          },
          '400': {
            description: 'Validation failed or username/email already taken',
          },
        },
      },
    },
    '/api/users/login': {
      post: {
        summary: 'Authenticate user credentials and obtain JWT',
        responses: {
          '200': {
            description: 'Authentication successful',
          },
          '401': {
            description: 'Invalid credentials or account locked',
          },
          '429': {
            description: 'Too many requests',
          },
        },
      },
    },
    '/api/users/token/refresh': {
      post: {
        summary: 'Rotate refresh token and obtain new access token',
        responses: {
          '200': {
            description: 'Token rotated successfully',
          },
          '400': {
            description: 'Validation failed',
          },
          '401': {
            description: 'Invalid, revoked, or expired refresh token',
          },
        },
      },
    },
    '/api/users/logout': {
      post: {
        summary: 'Revoke refresh token and log out',
        responses: {
          '200': {
            description: 'Logged out successfully',
          },
          '400': {
            description: 'Validation failed',
          },
          '401': {
            description: 'Invalid refresh token',
          },
        },
      },
    },
    '/api/users/me': {
      get: {
        summary: 'Get profile of authenticated user',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'User profile retrieved',
          },
          '401': {
            description: 'Unauthorized',
          },
          '404': {
            description: 'User not found',
          },
        },
      },
      patch: {
        summary: 'Update profile of authenticated user',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'User profile updated',
          },
          '400': {
            description: 'Validation failed',
          },
          '401': {
            description: 'Unauthorized',
          },
          '409': {
            description: 'Username or email already in use',
          },
        },
      },
    },
    '/api/users/me/auctions': {
      get: {
        summary: 'List auctions created by authenticated user',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'Auctions retrieved',
          },
          '400': {
            description: 'Validation failed',
          },
          '401': {
            description: 'Unauthorized',
          },
        },
      },
    },
    '/api/users/me/bids': {
      get: {
        summary: 'List bids placed by authenticated user',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'Bids retrieved',
          },
          '400': {
            description: 'Validation failed',
          },
          '401': {
            description: 'Unauthorized',
          },
        },
      },
    },
    '/api/users/me/password': {
      post: {
        summary: 'Change password for authenticated user',
        security: [{ bearerAuth: [] }],
        responses: {
          '204': {
            description: 'Password changed successfully',
          },
          '400': {
            description: 'Validation failed',
          },
          '401': {
            description: 'Unauthorized or invalid current password',
          },
        },
      },
    },
    '/api/users/{id}': {
      get: {
        summary: 'Get public user profile',
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'integer' },
          },
        ],
        responses: {
          '200': {
            description: 'Public profile retrieved',
          },
          '400': {
            description: 'Invalid user ID',
          },
          '404': {
            description: 'User not found',
          },
        },
      },
    },
    '/api/users/{id}/ratings': {
      get: {
        summary: 'Get seller rating aggregates for a user',
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'integer' },
          },
        ],
        responses: {
          '200': {
            description: 'Seller ratings aggregate retrieved',
          },
          '400': {
            description: 'Invalid user ID',
          },
          '404': {
            description: 'User not found',
          },
        },
      },
    },
    '/api/auctions': {
      get: {
        summary: 'List and search auctions with keyset pagination',
        responses: {
          '200': {
            description: 'Auctions list retrieved',
          },
          '400': {
            description: 'Validation failed',
          },
        },
      },
      post: {
        summary: 'Create a new auction',
        security: [{ bearerAuth: [] }],
        responses: {
          '201': {
            description: 'Auction created',
          },
          '400': {
            description: 'Validation failed',
          },
          '401': {
            description: 'Unauthorized',
          },
        },
      },
    },
    '/api/auctions/{id}': {
      get: {
        summary: 'Get auction details by ID with ETag support',
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'integer' },
          },
        ],
        responses: {
          '200': {
            description: 'Auction details retrieved',
          },
          '304': {
            description: 'Not Modified',
          },
          '400': {
            description: 'Invalid auction ID',
          },
          '404': {
            description: 'Auction not found',
          },
        },
      },
      patch: {
        summary: 'Update auction details before bidding begins',
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'integer' },
          },
        ],
        responses: {
          '200': {
            description: 'Auction updated',
          },
          '400': {
            description: 'Validation failed',
          },
          '401': {
            description: 'Unauthorized',
          },
          '403': {
            description: 'Forbidden - only seller may edit',
          },
          '404': {
            description: 'Auction not found',
          },
          '409': {
            description: 'Auction cannot be edited in current status or has bids',
          },
        },
      },
    },
    '/api/auctions/{id}/events': {
      get: {
        summary: 'Stream Server-Sent Events for auction updates',
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'integer' },
          },
        ],
        responses: {
          '200': {
            description: 'SSE event stream established',
          },
          '400': {
            description: 'Invalid auction ID',
          },
          '404': {
            description: 'Auction not found',
          },
        },
      },
    },
    '/api/auctions/{id}/bids': {
      get: {
        summary: 'Get bid history for an auction',
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'integer' },
          },
        ],
        responses: {
          '200': {
            description: 'Bid history retrieved',
          },
          '400': {
            description: 'Validation failed',
          },
          '404': {
            description: 'Auction not found',
          },
        },
      },
      post: {
        summary: 'Place a bid on an active auction',
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'integer' },
          },
        ],
        responses: {
          '201': {
            description: 'Bid placed successfully',
          },
          '400': {
            description: 'Validation failed',
          },
          '401': {
            description: 'Unauthorized',
          },
          '403': {
            description: 'Seller cannot bid on own auction',
          },
          '404': {
            description: 'Auction not found',
          },
          '409': {
            description: 'Auction not active, expired, or bid below minimum increment',
          },
          '429': {
            description: 'Rate limit exceeded',
          },
        },
      },
    },
    '/api/auctions/{id}/price-history': {
      get: {
        summary: 'Get bucketed price history for an auction',
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'integer' },
          },
        ],
        responses: {
          '200': {
            description: 'Price history retrieved',
          },
          '400': {
            description: 'Validation failed or invalid bucket',
          },
          '404': {
            description: 'Auction not found',
          },
        },
      },
    },
    '/api/auctions/{id}/buy-now': {
      post: {
        summary: 'Purchase auction immediately at buy-now price',
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'integer' },
          },
        ],
        responses: {
          '200': {
            description: 'Buy now completed and auction closed',
          },
          '400': {
            description: 'Auction does not have buy now price',
          },
          '401': {
            description: 'Unauthorized',
          },
          '403': {
            description: 'Seller cannot buy own auction',
          },
          '404': {
            description: 'Auction not found',
          },
          '409': {
            description: 'Auction not active or already closed',
          },
        },
      },
    },
    '/api/auctions/{id}/rating': {
      post: {
        summary: 'Rate seller of a closed auction (winning bidder only)',
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'integer' },
          },
        ],
        responses: {
          '201': {
            description: 'Rating submitted',
          },
          '400': {
            description: 'Validation failed',
          },
          '401': {
            description: 'Unauthorized',
          },
          '403': {
            description: 'Forbidden - only winning bidder of closed auction may rate',
          },
          '404': {
            description: 'Auction not found',
          },
          '409': {
            description: 'Auction already rated',
          },
        },
      },
    },
    '/api/admin/auctions/close-expired': {
      post: {
        summary: 'Close active expired auctions and determine winners',
        security: [{ adminToken: [] }],
        responses: {
          '200': {
            description: 'Expired auctions closed',
          },
          '401': {
            description: 'Missing or invalid admin token',
          },
        },
      },
    },
    '/api/admin/users': {
      get: {
        summary: 'List users with pagination and role filter (Admin only)',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'Users list retrieved',
          },
          '400': {
            description: 'Validation failed',
          },
          '401': {
            description: 'Unauthorized',
          },
          '403': {
            description: 'Forbidden - admin role required',
          },
        },
      },
    },
    '/api/watchlist': {
      get: {
        summary: 'Get auctions on authenticated user watchlist',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'Watchlist retrieved',
          },
          '401': {
            description: 'Unauthorized',
          },
        },
      },
    },
    '/api/watchlist/{auctionId}': {
      post: {
        summary: 'Add auction to watchlist',
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: 'auctionId',
            in: 'path',
            required: true,
            schema: { type: 'integer' },
          },
        ],
        responses: {
          '200': {
            description: 'Auction already in watchlist',
          },
          '201': {
            description: 'Auction added to watchlist',
          },
          '400': {
            description: 'Invalid auction ID',
          },
          '401': {
            description: 'Unauthorized',
          },
          '404': {
            description: 'Auction not found',
          },
        },
      },
      delete: {
        summary: 'Remove auction from watchlist',
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: 'auctionId',
            in: 'path',
            required: true,
            schema: { type: 'integer' },
          },
        ],
        responses: {
          '204': {
            description: 'Auction removed from watchlist',
          },
          '400': {
            description: 'Invalid auction ID',
          },
          '401': {
            description: 'Unauthorized',
          },
        },
      },
    },
    '/api/analytics/top-auctions': {
      get: {
        summary: 'Get top auctions by bid activity in time window',
        responses: {
          '200': {
            description: 'Top auctions retrieved',
          },
          '400': {
            description: 'Validation failed',
          },
        },
      },
    },
    '/api/users/me/notifications': {
      get: {
        summary: 'List notifications for authenticated user',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'Notifications retrieved',
          },
          '400': {
            description: 'Validation failed',
          },
          '401': {
            description: 'Unauthorized',
          },
        },
      },
    },
    '/api/users/me/notifications/{id}/read': {
      post: {
        summary: 'Mark notification as read',
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'integer' },
          },
        ],
        responses: {
          '200': {
            description: 'Notification marked as read',
          },
          '400': {
            description: 'Invalid notification ID',
          },
          '401': {
            description: 'Unauthorized',
          },
          '404': {
            description: 'Notification not found',
          },
        },
      },
    },
  },
};

export default openapi;
