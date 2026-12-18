/**
 * Swagger API Documentation Configuration
 */

const swaggerDefinition = {
  openapi: '3.0.0',
  info: {
    title: 'Telegram AI Publisher API',
    version: '1.0.0',
    description: 'API documentation for Telegram AI Publisher - A SaaS platform for AI-powered content generation and automated Telegram publishing',
    contact: {
      name: 'API Support',
      email: 'support@yourdomain.com',
    },
    license: {
      name: 'ISC',
      url: 'https://opensource.org/licenses/ISC',
    },
  },
  servers: [
    {
      url: 'http://localhost:5000',
      description: 'Development server',
    },
    {
      url: 'https://api.yourdomain.com',
      description: 'Production server',
    },
  ],
  paths: {
    "/api/health": {
      get: {
        tags: ["System"],
        summary: "Check API health",
        responses: {
          200: {
            description: "API is healthy",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: { type: "boolean", example: true },
                    message: { type: "string", example: "Server is healthy" },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Enter JWT token obtained from login/register endpoint',
      },
    },
    schemas: {
      Error: {
        type: 'object',
        properties: {
          success: {
            type: 'boolean',
            example: false,
          },
          error: {
            type: 'object',
            properties: {
              code: {
                type: 'integer',
                example: 1001,
              },
              message: {
                type: 'string',
                example: 'Invalid credentials',
              },
              field: {
                type: 'string',
                nullable: true,
                example: 'email',
              },
            },
          },
        },
      },
      User: {
        type: 'object',
        properties: {
          _id: {
            type: 'string',
            example: '507f1f77bcf86cd799439011',
          },
          name: {
            type: 'string',
            example: 'John Doe',
          },
          email: {
            type: 'string',
            format: 'email',
            example: 'john@example.com',
          },
          role: {
            type: 'string',
            enum: ['user', 'admin'],
            example: 'user',
          },
          createdAt: {
            type: 'string',
            format: 'date-time',
          },
          updatedAt: {
            type: 'string',
            format: 'date-time',
          },
        },
      },
      Company: {
        type: 'object',
        properties: {
          _id: {
            type: 'string',
            example: '507f1f77bcf86cd799439012',
          },
          name: {
            type: 'string',
            example: 'Acme Corporation',
          },
          slug: {
            type: 'string',
            example: 'acme-corp',
          },
          description: {
            type: 'string',
            example: 'Technology company',
          },
          website: {
            type: 'string',
            example: 'https://acme.com',
          },
          isActive: {
            type: 'boolean',
            example: true,
          },
          createdAt: {
            type: 'string',
            format: 'date-time',
          },
        },
      },
      Post: {
        type: 'object',
        properties: {
          _id: {
            type: 'string',
          },
          companyId: {
            type: 'string',
          },
          title: {
            type: 'string',
            example: 'Product Launch Announcement',
          },
          content: {
            type: 'string',
            example: 'We are excited to announce...',
          },
          status: {
            type: 'string',
            enum: ['draft', 'pending_approval', 'approved', 'rejected', 'scheduled', 'publishing', 'published', 'failed'],
            example: 'draft',
          },
          scheduledFor: {
            type: 'string',
            format: 'date-time',
            nullable: true,
          },
          publishedAt: {
            type: 'string',
            format: 'date-time',
            nullable: true,
          },
          createdBy: {
            type: 'string',
          },
          createdAt: {
            type: 'string',
            format: 'date-time',
          },
        },
      },
    },
    responses: {
      UnauthorizedError: {
        description: 'Authentication token is missing or invalid',
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/Error',
            },
          },
        },
      },
      ForbiddenError: {
        description: 'Insufficient permissions to access this resource',
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/Error',
            },
          },
        },
      },
      NotFoundError: {
        description: 'The specified resource was not found',
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/Error',
            },
          },
        },
      },
      ValidationError: {
        description: 'Validation failed for one or more fields',
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/Error',
            },
          },
        },
      },
    },
  },
  security: [
    {
      bearerAuth: [],
    },
  ],
  tags: [
    {
      name: 'System',
      description: 'Service health and status',
    },
    {
      name: 'Authentication',
      description: 'User authentication and authorization',
    },
    {
      name: 'Companies',
      description: 'Company management operations',
    },
    {
      name: 'Posts',
      description: 'Content post management',
    },
    {
      name: 'Telegram',
      description: 'Telegram integration and publishing',
    },
    {
      name: 'AI',
      description: 'AI content generation',
    },
    {
      name: 'Admin',
      description: 'Administrative operations',
    },
  ],
};

const swaggerOptions = {
  swaggerDefinition,
  apis: ['./routes/*.js', './controllers/*.js'], // Path to API docs
};

module.exports = swaggerOptions;
