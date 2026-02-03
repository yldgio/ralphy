# Express Server Setup

Set up a basic Express.js server with TypeScript support.

## Requirements

Create the following structure:

### 1. Server Entry Point (src/index.ts)

Update the main file to:
- Import and configure Express
- Add JSON body parsing middleware
- Add a health check endpoint at `GET /health`
- Start the server on port 3000 (or PORT env variable)
- Log when the server starts

### 2. Type Definitions

Ensure proper TypeScript types are used:
- Use `@types/express` for Express types
- Type all request handlers properly
- Use `Request`, `Response`, `NextFunction` types

### 3. Error Handling

Add basic error handling:
- 404 handler for unknown routes
- Global error handler middleware
- Proper error response format

## Expected Structure

```typescript
import express, { Request, Response, NextFunction } from 'express';

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());

// Routes
app.get('/health', (req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// 404 handler
app.use((req: Request, res: Response) => {
  res.status(404).json({ error: 'Not Found' });
});

// Error handler
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Internal Server Error' });
});

// Start server
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
```

## Dependencies to Install

```bash
pnpm add express
pnpm add -D @types/express
```

## Verification

After implementation, the following should work:
- `pnpm typecheck` passes
- `pnpm build` succeeds
- Server starts without errors
- `curl http://localhost:3000/health` returns status OK
