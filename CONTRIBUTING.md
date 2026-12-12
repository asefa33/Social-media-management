# Contributing to Telegram AI Publisher

Thank you for your interest in contributing! This document provides guidelines and instructions for contributing to the project.

## Table of Contents

- [Code of Conduct](#code-of-conduct)
- [Getting Started](#getting-started)
- [Development Workflow](#development-workflow)
- [Coding Standards](#coding-standards)
- [Testing](#testing)
- [Submitting Changes](#submitting-changes)
- [Review Process](#review-process)

## Code of Conduct

### Our Pledge

We are committed to providing a welcoming and inclusive experience for everyone. We expect all contributors to:

- Be respectful and considerate
- Accept constructive criticism gracefully
- Focus on what is best for the community
- Show empathy towards other community members

### Unacceptable Behavior

- Harassment, discrimination, or offensive comments
- Trolling or insulting/derogatory comments
- Personal or political attacks
- Publishing others' private information
- Other conduct which could reasonably be considered inappropriate

## Getting Started

### Prerequisites

- Node.js 18+ installed
- MongoDB 6+ (local or cloud)
- Git
- Code editor (VS Code recommended)

### Setting Up Development Environment

1. **Fork the repository**

```bash
git clone https://github.com/yourusername/telegram-ai-publisher.git
cd telegram-ai-publisher
```

2. **Install dependencies**

```bash
# Backend
cd backend
npm install

# Frontend
cd ../frontend
npm install
```

3. **Configure environment**

```bash
# Backend
cd backend
cp .env.example .env
# Edit .env with your local configuration

# Frontend
cd ../frontend
cp .env.local.example .env.local
# Edit .env.local
```

4. **Start development servers**

```bash
# Backend (terminal 1)
cd backend
npm run dev

# Frontend (terminal 2)
cd frontend
npm run dev
```

5. **Verify setup**

- Backend: http://localhost:5000
- Frontend: http://localhost:3000
- API Health: http://localhost:5000/api/health

## Development Workflow

### Branch Strategy

We use a simplified Git Flow:

- `main` - Production-ready code
- `develop` - Integration branch for features
- `feature/*` - New features
- `bugfix/*` - Bug fixes
- `hotfix/*` - Critical production fixes

### Creating a New Feature

1. **Create a branch from develop**

```bash
git checkout develop
git pull origin develop
git checkout -b feature/your-feature-name
```

2. **Make your changes**

- Write clear, focused commits
- Follow coding standards
- Add tests for new functionality
- Update documentation if needed

3. **Commit your changes**

```bash
git add .
git commit -m "feat: add user profile page"
```

**Commit Message Convention:**

```
<type>: <subject>

<body (optional)>

<footer (optional)>
```

**Types:**
- `feat` - New feature
- `fix` - Bug fix
- `docs` - Documentation changes
- `style` - Code style changes (formatting)
- `refactor` - Code refactoring
- `test` - Adding or updating tests
- `chore` - Maintenance tasks

**Examples:**

```
feat: add pagination to posts list

Implements pagination with page size of 20 items.
Includes frontend UI and backend API changes.

Closes #123
```

```
fix: resolve authentication token expiry issue

Previously tokens would expire too quickly.
Increased default expiry to 7 days.

Fixes #456
```

4. **Push your branch**

```bash
git push origin feature/your-feature-name
```

## Coding Standards

### JavaScript/Node.js Style Guide

**General Principles:**
- Write clear, readable code
- Use meaningful variable and function names
- Keep functions small and focused
- Comment complex logic
- Avoid deep nesting

**Formatting:**
- Use 2 spaces for indentation
- Use semicolons
- Use single quotes for strings
- Maximum line length: 100 characters

**Example:**

```javascript
// Good
const calculateTotalPrice = (items) => {
  return items.reduce((total, item) => total + item.price, 0);
};

// Bad
const calc = (x) => { return x.reduce((a,b)=>a+b.price,0) }
```

**Naming Conventions:**

```javascript
// Variables and functions: camelCase
const userId = '123';
const getUserById = (id) => { /* ... */ };

// Classes: PascalCase
class UserService { /* ... */ }

// Constants: UPPER_SNAKE_CASE
const MAX_RETRY_ATTEMPTS = 3;

// Private variables: _prefixed
const _privateVar = 'internal';
```

**Async/Await:**

```javascript
// Good
const fetchUser = async (userId) => {
  try {
    const user = await User.findById(userId);
    return user;
  } catch (error) {
    console.error('Error fetching user:', error);
    throw error;
  }
};

// Avoid nested callbacks
```

### React/Next.js Best Practices

**Component Structure:**

```javascript
// Good - Functional component with hooks
const UserProfile = ({ userId }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchUser(userId);
  }, [userId]);

  if (loading) return <Spinner />;
  if (!user) return <NotFound />;

  return (
    <div>
      <h1>{user.name}</h1>
      {/* ... */}
    </div>
  );
};
```

**Props:**

```javascript
// Use destructuring
const Button = ({ onClick, children, variant = 'primary' }) => {
  return (
    <button onClick={onClick} className={variant}>
      {children}
    </button>
  );
};
```

### File Organization

**Backend:**

```
controllers/
  ├── authController.js        # Authentication logic
  ├── userController.js        # User management
  └── companyController.js     # Company operations

services/
  ├── emailService.js          # Email functionality
  └── ai/
      ├── geminiService.js     # Gemini integration
      └── openaiService.js     # OpenAI integration

models/
  └── User.js                  # Mongoose schema

routes/
  └── authRoutes.js            # Route definitions

middleware/
  └── authMiddleware.js        # Auth middleware
```

**Frontend:**

```
app/
  ├── (public)/                # Public routes
  │   ├── login/
  │   │   └── page.js
  │   └── register/
  │       └── page.js
  ├── dashboard/               # Protected routes
  │   └── page.js
  └── layout.js                # Root layout

components/
  ├── ui/                      # Reusable UI components
  │   ├── Button.jsx
  │   └── Input.jsx
  └── features/                # Feature-specific components
      └── UserProfile.jsx
```

## Testing

### Backend Testing

**Unit Tests:**

```javascript
// __tests__/unit/services/userService.test.js
describe('UserService', () => {
  describe('createUser', () => {
    it('should create a new user', async () => {
      const userData = { email: 'test@example.com', password: 'password123' };
      const user = await createUser(userData);
      
      expect(user).toBeDefined();
      expect(user.email).toBe(userData.email);
    });

    it('should throw error for duplicate email', async () => {
      await expect(createUser({ email: 'existing@example.com' }))
        .rejects
        .toThrow('Email already exists');
    });
  });
});
```

**Integration Tests:**

```javascript
// __tests__/integration/auth.test.js
const request = require('supertest');
const app = require('../../server');

describe('POST /api/auth/register', () => {
  it('should register a new user', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Test User',
        email: 'test@example.com',
        password: 'password123'
      })
      .expect(201);

    expect(response.body.success).toBe(true);
    expect(response.body.token).toBeDefined();
  });
});
```

**Running Tests:**

```bash
# All tests
npm test

# Watch mode
npm run test:watch

# Coverage
npm run test:coverage

# Specific test file
npm test -- __tests__/unit/services/userService.test.js
```

### Frontend Testing

**Component Tests:**

```javascript
import { render, screen, fireEvent } from '@testing-library/react';
import Button from './Button';

describe('Button', () => {
  it('renders with text', () => {
    render(<Button>Click me</Button>);
    expect(screen.getByText('Click me')).toBeInTheDocument();
  });

  it('calls onClick when clicked', () => {
    const handleClick = jest.fn();
    render(<Button onClick={handleClick}>Click me</Button>);
    
    fireEvent.click(screen.getByText('Click me'));
    expect(handleClick).toHaveBeenCalledTimes(1);
  });
});
```

### Test Coverage Requirements

- Aim for 80%+ code coverage
- All new features must include tests
- Bug fixes should include regression tests

## Submitting Changes

### Pull Request Process

1. **Update documentation**
   - README if features changed
   - API documentation if endpoints changed
   - CHANGELOG.md with your changes

2. **Ensure tests pass**

```bash
npm test
```

3. **Check for linting errors**

```bash
npm run lint
```

4. **Create pull request**

   - Use a clear, descriptive title
   - Reference related issues
   - Describe what changed and why
   - Include screenshots for UI changes
   - List any breaking changes

**Pull Request Template:**

```markdown
## Description
Brief description of changes

## Type of Change
- [ ] Bug fix
- [ ] New feature
- [ ] Breaking change
- [ ] Documentation update

## Related Issues
Closes #123

## Changes Made
- Added user profile page
- Updated authentication flow
- Fixed pagination bug

## Testing
- [ ] Unit tests added/updated
- [ ] Integration tests added/updated
- [ ] Manual testing completed

## Screenshots (if applicable)
![screenshot](url)

## Checklist
- [ ] Code follows project style guidelines
- [ ] Self-review completed
- [ ] Comments added for complex code
- [ ] Documentation updated
- [ ] Tests pass locally
- [ ] No new warnings generated
```

5. **Request review**

   - Tag relevant reviewers
   - Respond to feedback
   - Make requested changes

## Review Process

### For Reviewers

**What to Check:**
- Code quality and style
- Test coverage
- Documentation
- Performance implications
- Security considerations
- Breaking changes

**Review Checklist:**
- [ ] Code is clear and maintainable
- [ ] Tests are comprehensive
- [ ] No security vulnerabilities
- [ ] Documentation is accurate
- [ ] Follows project conventions
- [ ] No unnecessary complexity

**Providing Feedback:**
- Be constructive and respectful
- Explain why something should change
- Suggest specific improvements
- Approve when ready

### For Contributors

**Responding to Reviews:**
- Address all comments
- Ask questions if unclear
- Make requested changes
- Mark conversations as resolved
- Thank reviewers for their time

## Development Tips

### Debugging

**Backend:**

```javascript
// Use console.log for quick debugging
console.log('User data:', user);

// Use debugger statement
debugger;

// VS Code debugging: Add breakpoints and use F5
```

**Frontend:**

```javascript
// React DevTools for component inspection
// Browser console for state inspection
console.log('Component state:', state);
```

### Common Issues

**MongoDB Connection:**
```bash
# Ensure MongoDB is running
mongosh

# Check connection string in .env
```

**Port Already in Use:**
```bash
# Kill process on port 5000 (Windows)
netstat -ano | findstr :5000
taskkill /PID <PID> /F

# Kill process on port 5000 (Unix)
lsof -ti:5000 | xargs kill -9
```

**Module Not Found:**
```bash
# Clear node_modules and reinstall
rm -rf node_modules package-lock.json
npm install
```

## Questions or Need Help?

- Open an issue for bugs
- Start a discussion for questions
- Join our Discord/Slack (if applicable)
- Email: support@yourdomain.com

## Recognition

Contributors will be recognized in:
- README.md contributors section
- Release notes
- Project website (future)

Thank you for contributing! 🎉

---

**Last Updated:** December 2026
