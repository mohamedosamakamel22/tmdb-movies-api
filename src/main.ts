import { ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory, Reflector } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: ['error', 'warn', 'log'],
  });

  const configService = app.get(ConfigService);
  const port = configService.get<number>('port') || 8080;
  const apiPrefix = configService.get<string>('apiPrefix') || 'api/v1';

  // Global prefix
  app.setGlobalPrefix(apiPrefix);

  // CORS
  app.enableCors({
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  // Validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // JWT Guard globally (uses @Public() to opt-out)
  const reflector = app.get(Reflector);
  app.useGlobalGuards(new JwtAuthGuard(reflector));

  // Swagger
  const swaggerConfig = new DocumentBuilder()
    .setTitle('TMDB Movies API')
    .setDescription(
      `## Overview
A production-grade REST API for managing movies sourced from The Movie Database (TMDB).

## Features
- **Browse Movies**: List, search, filter, and paginate movies
- **Filter by Genre**: Filter movies by genre (Action, Thriller, Horror, etc.)
- **Rate Movies**: Rate movies 1-10; see average community ratings
- **Watchlist**: Add/remove movies from your personal watchlist; mark as favorites
- **Authentication**: JWT-based auth (register/login)
- **Auto-Sync**: Movies are auto-synced from TMDB daily; trigger manually via /sync

## Authentication
Most read endpoints are public. Write actions (rating, watchlist) require a Bearer token.
Register at \`POST /api/v1/auth/register\`, then login at \`POST /api/v1/auth/login\`.`,
    )
    .setVersion('1.0')
    .addBearerAuth()
    .addTag('Auth', 'Authentication endpoints')
    .addTag('Movies', 'Movie CRUD, rating, and watchlist')
    .addTag('Genres', 'Movie genres')
    .addTag('Sync', 'TMDB data synchronization')
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document, {
    swaggerOptions: {
      persistAuthorization: true,
      tagsSorter: 'alpha',
      operationsSorter: 'alpha',
    },
    customSiteTitle: 'TMDB Movies API Docs',
  });

  await app.listen(port, '0.0.0.0');
  console.log(`Application running on: http://localhost:${port}`);
  console.log(`API: http://localhost:${port}/${apiPrefix}`);
  console.log(`Swagger docs: http://localhost:${port}/docs`);
}

bootstrap();
