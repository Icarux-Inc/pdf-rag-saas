# Quick Setup Guide

This guide will help you get your PDF RAG SaaS application up and running quickly.

## Prerequisites Checklist

Before starting, make sure you have:

- [ ] Node.js 18 or higher installed
- [ ] A Supabase account ([sign up here](https://supabase.com))
- [ ] An OpenAI API key ([get one here](https://platform.openai.com/api-keys))
- [ ] Git installed on your machine

## Step-by-Step Setup

### 1. Install Dependencies

```bash
npm install
```

This will install all required packages including Next.js, tRPC, Prisma, OpenAI SDK, and more.

### 2. Set Up Supabase Project

#### Create a New Project

1. Go to [supabase.com](https://supabase.com)
2. Click "New Project"
3. Enter project details (name, database password, region)
4. Wait for project to be created (~2 minutes)

#### Enable pgvector Extension

1. In your Supabase dashboard, go to "SQL Editor"
2. Click "New Query"
3. Paste and run:

```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

#### Create Storage Bucket

1. Go to "Storage" in the sidebar
2. Click "Create a new bucket"
3. Name it `pdfs`
4. Choose "Public bucket" or configure custom policies
5. Click "Create bucket"

#### Optional: Configure Row Level Security

For production, add RLS policies:

```sql
-- Enable RLS on tables
ALTER TABLE "Company" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PDF" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Embedding" ENABLE ROW LEVEL SECURITY;

-- Example policy for PDF table
CREATE POLICY "Users can only access their company's PDFs"
  ON "PDF"
  FOR ALL
  USING ("companyId" = (SELECT "companyId" FROM "User" WHERE id = auth.uid()));
```

#### Get Your Credentials

1. Go to "Settings" > "API" in Supabase
2. Copy the following values:
   - **Project URL** (NEXT_PUBLIC_SUPABASE_URL)
   - **anon/public key** (NEXT_PUBLIC_SUPABASE_ANON_KEY)
   - **service_role key** (SUPABASE_SERVICE_ROLE_KEY) - Keep this secret!
3. Go to "Settings" > "Database"
4. Copy the **Connection String** (DATABASE_URL) and replace `[YOUR-PASSWORD]` with your database password

### 3. Get OpenAI API Key

1. Go to [platform.openai.com](https://platform.openai.com)
2. Sign up or log in
3. Go to "API Keys" section
4. Click "Create new secret key"
5. Copy the key (starts with `sk-...`)
6. Add credits to your account if needed

### 4. Configure Environment Variables

Create a `.env` file in the project root:

```bash
cp .env.example .env
```

Edit `.env` and fill in your values:

```env
# Database - From Supabase Dashboard > Settings > Database
DATABASE_URL="postgresql://postgres:[YOUR-PASSWORD]@db.[YOUR-PROJECT-REF].supabase.co:5432/postgres"

# Supabase - From Supabase Dashboard > Settings > API
NEXT_PUBLIC_SUPABASE_URL="https://[YOUR-PROJECT-REF].supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="your-anon-key-here"
SUPABASE_SERVICE_ROLE_KEY="your-service-role-key-here"

# OpenAI
OPENAI_API_KEY="sk-..."

# App URL
NEXT_PUBLIC_APP_URL="http://localhost:3000"
```

### 5. Initialize Database

Run Prisma to create your database tables:

```bash
# Generate Prisma client
npx prisma generate

# Push schema to database
npx prisma db push
```

You should see output like:
```
✔ Generated Prisma Client
✔ Database synchronized
```

### 6. Start Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

You should see the landing page!

## Testing the Application

### 1. Register a Company

1. Click "Get Started Free"
2. Fill in:
   - Company Name: "Test Company"
   - Your Name: "Test User"
   - Email: "test@example.com"
   - Password: "password123"
3. Click "Sign Up"

### 2. Upload a PDF

1. After login, go to "Upload PDFs"
2. Drag and drop a PDF file (or click to browse)
3. Click "Upload"
4. Wait for processing to complete

### 3. Chat with Your PDF

1. Go to "Chat with PDFs"
2. Type a question about your PDF
3. Press Enter or click "Send"
4. See AI-generated answer with sources

## Common Issues & Solutions

### Issue: Database Connection Failed

**Solution**:
- Check your `DATABASE_URL` is correct
- Ensure you replaced `[YOUR-PASSWORD]` with actual password
- Verify your IP is allowed in Supabase (Settings > Database > Connection Pooling)

### Issue: Supabase Storage Error

**Solution**:
- Verify the `pdfs` bucket exists in Supabase Storage
- Check bucket permissions (make it public or configure RLS)
- Ensure `SUPABASE_SERVICE_ROLE_KEY` is correct

### Issue: OpenAI API Error

**Solution**:
- Verify your API key is valid
- Check you have credits in your OpenAI account
- Ensure `OPENAI_API_KEY` environment variable is set correctly

### Issue: "Module not found" errors

**Solution**:
```bash
# Clean install
rm -rf node_modules package-lock.json
npm install

# Regenerate Prisma client
npx prisma generate
```

### Issue: pgvector extension not found

**Solution**:
- Make sure you ran `CREATE EXTENSION IF NOT EXISTS vector;` in Supabase SQL Editor
- Check you're connected to the correct database
- Note: pgvector might not be available in all Supabase plans (check their docs)

## Next Steps

Now that your app is running:

1. **Explore the Dashboard**: Check out all the features
2. **Customize the UI**: Modify components in `src/components/`
3. **Add More Features**: Extend tRPC routers in `src/server/api/routers/`
4. **Deploy**: Follow the README for deployment instructions

## Development Tips

- Use `npx prisma studio` to view/edit database records
- Check browser console and terminal for error messages
- Use `npm run typecheck` to catch TypeScript errors
- Format code with `npm run format:write`

## Getting Help

If you encounter issues:

1. Check the [README.md](README.md) for detailed documentation
2. Review error messages carefully
3. Check Supabase logs (Logs & Analytics in dashboard)
4. Verify all environment variables are set correctly

Happy coding!
