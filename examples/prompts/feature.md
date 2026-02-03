# Feature Implementation Prompt

You are implementing a new feature for an existing codebase. Follow these guidelines to ensure a high-quality implementation.

## Task Context

You will be given a feature request with specific requirements. Your job is to:

1. **Understand** the requirements fully before coding
2. **Plan** the implementation approach
3. **Implement** the feature following best practices
4. **Test** that the feature works correctly
5. **Document** any important decisions or assumptions

## Implementation Checklist

### Before You Start
- [ ] Review existing code patterns in the project
- [ ] Identify files that need to be created or modified
- [ ] Consider edge cases and error scenarios

### During Implementation
- [ ] Follow existing naming conventions
- [ ] Use appropriate TypeScript types
- [ ] Handle errors gracefully
- [ ] Add necessary imports

### After Implementation
- [ ] Verify code compiles without errors
- [ ] Check that existing tests still pass
- [ ] Add new tests if applicable
- [ ] Update documentation if needed

## Code Style Guidelines

```typescript
// Use descriptive names
const userProfile = await fetchUserProfile(userId);

// Type function parameters and returns
function calculateTotal(items: CartItem[]): number {
  return items.reduce((sum, item) => sum + item.price, 0);
}

// Handle async errors
try {
  const result = await riskyOperation();
  return result;
} catch (error) {
  logger.error('Operation failed:', error);
  throw new OperationError('Failed to complete operation');
}

// Use interfaces for object shapes
interface UserProfile {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
}
```

## Common Patterns

### Creating a new module
```typescript
// src/modules/feature/index.ts
export { FeatureService } from './service.js';
export type { FeatureConfig, FeatureResult } from './types.js';
```

### Adding API routes
```typescript
// Use router for grouping related routes
const router = Router();

router.get('/', listHandler);
router.get('/:id', getHandler);
router.post('/', createHandler);
router.put('/:id', updateHandler);
router.delete('/:id', deleteHandler);

export { router as featureRouter };
```

### Writing tests
```typescript
describe('FeatureService', () => {
  describe('create', () => {
    it('should create a new item with valid input', async () => {
      const input = { name: 'Test' };
      const result = await service.create(input);
      expect(result.name).toBe('Test');
      expect(result.id).toBeDefined();
    });

    it('should throw on invalid input', async () => {
      await expect(service.create({})).rejects.toThrow('Name is required');
    });
  });
});
```

## Remember

- Quality over speed - take time to do it right
- Ask clarifying questions if requirements are unclear
- Document non-obvious decisions in code comments
- Keep changes focused on the requested feature
