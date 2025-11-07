# Supabase Setup Guide with Screenshots Instructions

This guide walks you through setting up Supabase for your PDF RAG SaaS application.

---

## Step 1: Create a Supabase Account and Project

### 1.1 Go to Supabase
- Visit: **https://supabase.com**
- Click **"Start your project"** or **"Sign in"**

### 1.2 Sign Up
- Choose sign-in method:
  - GitHub (recommended)
  - Google
  - Email
- Complete authentication

### 1.3 Create New Project
Once logged in, you'll see the dashboard:

1. Click **"New Project"** (green button)
2. If you don't have an organization, create one first
3. Fill in the project details:

```
Project Name: pdf-rag-saas
Database Password: [CREATE A STRONG PASSWORD - SAVE THIS!]
Region: [Choose closest to you, e.g., "US East (North Virginia)"]
Pricing Plan: Free (for development)
```

4. Click **"Create new project"**
5. ⏱️ Wait 2-3 minutes for initialization (grab a coffee!)

---

## Step 2: Enable pgvector Extension

### Why?
pgvector allows PostgreSQL to store and search vector embeddings efficiently.

### How to Enable:

1. **Navigate to SQL Editor**
   - Look at the left sidebar
   - Click on **"SQL Editor"** icon (looks like `</>`)

2. **Create New Query**
   - Click **"+ New query"** button at the top

3. **Run This Command**
   ```sql
   CREATE EXTENSION IF NOT EXISTS vector;
   ```

4. **Execute**
   - Click **"Run"** button (or press `Ctrl+Enter`)
   - You should see: ✅ **"Success. No rows returned"**

5. **Verify (Optional)**
   ```sql
   SELECT * FROM pg_extension WHERE extname = 'vector';
   ```
   - Should return 1 row showing the vector extension

✅ **pgvector is now enabled!**

---

## Step 3: Create Storage Bucket for PDFs

### 3.1 Navigate to Storage

1. Click **"Storage"** in left sidebar (folder icon)
2. Click **"Create a new bucket"** button

### 3.2 Configure Bucket

```
Name: pdfs (MUST be exactly "pdfs")
Public bucket: ON (toggle to enable)
File size limit: 10485760 (10 MB in bytes)
Allowed MIME types: (leave blank or add "application/pdf")
```

3. Click **"Create bucket"**

### 3.3 Verify Bucket Created

- You should see "pdfs" bucket in the list
- Status should show as "Public" or "Private" based on your selection

### 3.4 Set Up Storage Policies (Recommended)

For production security, add these policies:

1. Click on the **"pdfs"** bucket
2. Click **"Policies"** tab at the top
3. Click **"New Policy"**
4. Select **"For full customization"**
5. Paste these policies one by one:

**Policy 1: Allow Uploads**
```sql
CREATE POLICY "Allow authenticated uploads"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'pdfs');
```

**Policy 2: Allow Reads**
```sql
CREATE POLICY "Allow authenticated reads"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'pdfs');
```

**Policy 3: Allow Deletes**
```sql
CREATE POLICY "Allow authenticated deletes"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'pdfs');
```

✅ **Storage bucket is ready!**

---

## Step 4: Get Your Credentials

### 4.1 Navigate to Project Settings

1. Click **gear icon (⚙️)** at the bottom of left sidebar
2. Select **"API"** under "Project Settings"

### 4.2 Copy API Credentials

You'll see a page with your API settings. Copy these values:

#### A. Project URL
- **Location**: Top of the page, under "Config"
- **Label**: "Project URL"
- **Format**: `https://xxxxxxxxxxxxx.supabase.co`
- **Use for**: `NEXT_PUBLIC_SUPABASE_URL`

#### B. Anon (Public) Key
- **Location**: Under "Project API keys" section
- **Label**: "anon" "public"
- **Format**: `eyJhbGci...` (very long string)
- **Use for**: `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- ⚠️ **This is safe to expose in client-side code**

#### C. Service Role Key
- **Location**: Same section as anon key
- **Label**: "service_role" "secret"
- **Format**: `eyJhbGci...` (very long string)
- **Use for**: `SUPABASE_SERVICE_ROLE_KEY`
- 🔒 **KEEP THIS SECRET! Never expose in client-side code**

### 4.3 Get Database Connection String

1. Still in Settings, click **"Database"** (left sidebar under Project Settings)
2. Scroll down to **"Connection string"** section
3. Click **"URI"** tab
4. You'll see something like:

```
postgresql://postgres:[YOUR-PASSWORD]@db.xxxxxxxxxxxxx.supabase.co:5432/postgres
```

5. **Copy this entire string**
6. **IMPORTANT**: Replace `[YOUR-PASSWORD]` with the database password you created in Step 1
7. **Use for**: `DATABASE_URL`

---

## Step 5: Update Your .env File

Now you have all the pieces! Open your `.env` file and fill in the values:

```env
# Database URL
# From: Settings → Database → Connection String (URI)
DATABASE_URL="postgresql://postgres:YOUR_ACTUAL_PASSWORD@db.xxxxxxxxxxxxx.supabase.co:5432/postgres"

# Supabase URLs and Keys
# From: Settings → API
NEXT_PUBLIC_SUPABASE_URL="https://xxxxxxxxxxxxx.supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ..."
SUPABASE_SERVICE_ROLE_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ..."

# OpenAI API Key (get from platform.openai.com)
OPENAI_API_KEY="sk-..."

# App URL
NEXT_PUBLIC_APP_URL="http://localhost:3000"
```

---

## Step 6: Verify Your Setup

### Quick Checklist

- [ ] Supabase project created and running
- [ ] pgvector extension enabled
- [ ] "pdfs" storage bucket created
- [ ] All 4 credentials copied to .env file
- [ ] Database password replaced in DATABASE_URL
- [ ] .env file saved

### Test Database Connection

Run this to verify your database connection works:

```bash
npx prisma db push
```

You should see:
```
✔ Generated Prisma Client
✔ Database synchronized
```

If you see errors:
- ❌ **"Can't reach database server"**: Check your DATABASE_URL
- ❌ **"Authentication failed"**: Verify your database password
- ❌ **"vector extension not found"**: Re-run the pgvector SQL command

---

## Common Issues and Solutions

### Issue: "Cannot find module 'vector'"
**Solution**: Make sure you ran `CREATE EXTENSION IF NOT EXISTS vector;` in the SQL Editor.

### Issue: "Invalid connection string"
**Solution**:
- Check that you replaced `[YOUR-PASSWORD]` with your actual password
- Make sure there are no spaces or extra characters
- Format should be: `postgresql://postgres:password@db.xxx.supabase.co:5432/postgres`

### Issue: "Storage bucket not found"
**Solution**:
- Verify bucket is named exactly `pdfs` (lowercase, no spaces)
- Check that bucket was created successfully in Storage tab

### Issue: "Unauthorized" errors when uploading
**Solution**:
- Make sure you set up storage policies
- Verify `SUPABASE_SERVICE_ROLE_KEY` is correct in .env
- Check that authentication is working

---

## Security Best Practices

### DO ✅
- Keep your `SUPABASE_SERVICE_ROLE_KEY` secret
- Use environment variables for all sensitive data
- Set up Row Level Security (RLS) policies for production
- Use storage policies to restrict access
- Regularly rotate your API keys

### DON'T ❌
- Commit `.env` file to git (it's in .gitignore)
- Share your service role key
- Use production credentials in development
- Expose service role key in client-side code
- Use weak database passwords

---

## Next Steps

Once Supabase is set up:

1. Get your OpenAI API key from [platform.openai.com](https://platform.openai.com/api-keys)
2. Add it to your `.env` file
3. Run database migrations:
   ```bash
   npx prisma generate
   npx prisma db push
   ```
4. Start the development server:
   ```bash
   npm run dev
   ```
5. Open [http://localhost:3000](http://localhost:3000)

---

## Quick Reference

**Supabase Dashboard Locations**:
- Enable pgvector: `SQL Editor` → New Query
- Storage bucket: `Storage` → Create bucket
- API keys: `Settings (⚙️)` → `API`
- Database URL: `Settings (⚙️)` → `Database` → Connection String

**Your Credentials** (fill these in):
```
Project URL: https://________________.supabase.co
Anon Key: eyJ_________________________________
Service Key: eyJ_________________________________
Database URL: postgresql://postgres:________@db.________.supabase.co:5432/postgres
```

---

Need help? Check:
- [Supabase Documentation](https://supabase.com/docs)
- [pgvector Guide](https://supabase.com/docs/guides/ai/vector-databases)
- [Storage Guide](https://supabase.com/docs/guides/storage)

Good luck! 🚀
