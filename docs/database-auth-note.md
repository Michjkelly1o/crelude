# Database and Authentication Architecture Note

## Authentication (Clerk)
The application will utilize **Clerk** for authentication to handle user signups, logins, and session management. 
We will customize Clerk's pre-built components (e.g., `<SignIn />`, `<SignUp />`, `<UserProfile />`) to match our specific Tailwind/Figma design system so the experience feels completely native to the Tech Blueprint Architect platform.

## Database Strategy
Currently, some profile fields are mocked with dummy data (e.g., Name, Email, Joined Date, Last Active). 
Moving forward, we will implement a backend database (e.g., Supabase PostgreSQL or Vercel Postgres) with the following structure:

### User Table Schema
- `id` (UUID, Primary Key) - Matches the Clerk `userId`.
- `email` (String) - Synced from Clerk webhooks.
- `first_name` (String)
- `last_name` (String)
- `created_at` (Timestamp)
- `last_active` (Timestamp)

### Data Synchronization Flow
1. **User Sign Up**: Clerk fires a `user.created` webhook.
2. **Webhook Handler**: Our Next.js API route (`/api/webhooks/clerk`) catches the event and inserts the new user into our database.
3. **Application State**: The app strictly enforces that *only authenticated users* can access the dashboard and generate blueprints. Unauthenticated users will be redirected to the custom login screen.

### Next Steps for Implementation
1. Set up the SQL database instance.
2. Configure Clerk webhooks to point to a new Next.js API route.
3. Replace the dummy state in `ProfileModal.tsx` and other components with actual database queries or Clerk session data as appropriate.
4. Add middleware (`middleware.ts`) to protect all `/app` and `/dashboard` routes.
