# Test Criteria File

This file is used for testing the criteria loader.

## 1. Structure

### 1.1 ✅ CORRECT: Has authentication section
```markdown
## Authentication

This API uses JWT-based authentication.
```

### 1.2 ❌ INCORRECT: Missing authentication section
```markdown
## API Endpoints

GET /api/users
```

## 2. Content

### 2.1 ✅ CORRECT: Explains token usage
```markdown
Include the token in the Authorization header:
Authorization: Bearer <your-token>
```

### 2.2 ❌ INCORRECT: No token explanation
```markdown
See the code for authentication details.
```

## 3. Code Examples

### 3.1 ✅ CORRECT: Uses environment variables
```typescript
const secret = process.env.JWT_SECRET;
```

### 3.2 ❌ INCORRECT: Hardcoded secret
```typescript
const secret = "my-secret-key";
```
