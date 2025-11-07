# B2B SaaS PDF RAG Application

A production-ready B2B SaaS application that allows companies to upload PDF documents and use AI-powered RAG (Retrieval-Augmented Generation) to query and extract insights from their documents. Built with the T3 Stack (Next.js, TypeScript, tRPC, Prisma) and Supabase.

## Features

- **Multi-Tenant Architecture**: Complete data isolation between companies
- **PDF Upload & Management**: Drag-and-drop interface for uploading PDFs
- **AI-Powered Chat**: Ask questions and get answers from your documents using OpenAI
- **Vector Search**: Fast and accurate document retrieval using pgvector
- **Secure Authentication**: Company-based authentication with Supabase
- **Real-time Processing**: Automatic text extraction and embedding generation

## Tech Stack

- **Frontend**: Next.js 15 (App Router), TypeScript, Tailwind CSS, shadcn/ui
- **Backend**: tRPC for type-safe APIs
- **Database**: Prisma ORM + Supabase PostgreSQL with pgvector extension
- **Authentication**: Supabase Authentication
- **Storage**: Supabase Storage for PDF files
- **State Management**: Zustand
- **AI/RAG**: OpenAI API for embeddings and chat
- **PDF Processing**: pdf-parse library

## Prerequisites

- Node.js 18+
- npm or yarn
- Supabase account
- OpenAI API key

## Getting Started

### 1. Clone and Install Dependencies

```bash
git clone <your-repo-url>
cd pdf-rag-saas
npm install
```

### 2. Set Up Supabase

1. Create a new project at [supabase.com](https://supabase.com)
2. In the SQL Editor, run the following to enable pgvector:

```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

3. Create a storage bucket named `pdfs`:
   - Go to Storage in Supabase dashboard
   - Click "New bucket"
   - Name it `pdfs`
   - Make it public or configure RLS policies

4. Get your Supabase credentials:
   - Project URL
   - Anon/Public key
   - Service Role key (from Settings > API)

### 3. Configure Environment Variables

Create a `.env` file in the root directory:

```bash
cp .env.example .env
```

Fill in your environment variables:

```env
# Database (Supabase PostgreSQL Connection String)
DATABASE_URL="postgresql://postgres:[YOUR-PASSWORD]@db.[YOUR-PROJECT-REF].supabase.co:5432/postgres"

# Supabase
NEXT_PUBLIC_SUPABASE_URL="https://[YOUR-PROJECT-REF].supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="your-anon-key"
SUPABASE_SERVICE_ROLE_KEY="your-service-role-key"

# OpenAI
OPENAI_API_KEY="sk-..."

# App
NEXT_PUBLIC_APP_URL="http://localhost:3000"
```

### 4. Set Up Database

Run Prisma migrations to create the database schema:

```bash
npx prisma generate
npx prisma db push
```

### 5. Run the Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Database Schema

The application uses the following data models:

- **Company**: Organization entity with isolated data
- **User**: Users belonging to companies
- **PDF**: PDF document metadata and storage references
- **Embedding**: Vector embeddings for RAG search (using pgvector)

## Key Features Explained

### Multi-Tenancy

Every database query is automatically filtered by `companyId` to ensure complete data isolation between companies. This is enforced at both the application level (Prisma) and database level (RLS policies).

### PDF Processing Pipeline

1. User uploads PDF → Stored in Supabase Storage
2. Server extracts text using pdf-parse
3. Text is chunked into smaller pieces (500 words with 50-word overlap)
4. OpenAI generates embeddings for each chunk
5. Embeddings stored in PostgreSQL with pgvector

### RAG Query Flow

1. User asks a question
2. Question is converted to an embedding
3. Vector similarity search finds relevant chunks (using cosine similarity)
4. Top chunks are injected into LLM prompt as context
5. OpenAI generates an answer based on the context
6. Response is streamed back to the user with source references

## Project Structure

```
src/
├── app/                    # Next.js app router pages
│   ├── dashboard/         # Protected dashboard pages
│   ├── login/            # Login page
│   └── register/         # Registration page
├── components/           # React components
│   └── ui/              # shadcn/ui components
├── lib/                 # Utility libraries
│   ├── ai/             # AI/RAG utilities
│   ├── auth/           # Authentication helpers
│   └── supabase/       # Supabase clients
├── server/             # Backend code
│   └── api/           # tRPC routers
└── styles/            # Global styles
```

## Available Scripts

```bash
# Development
npm run dev          # Start dev server with Turbo
npm run build        # Build for production
npm run start        # Start production server

# Database
npm run db:push      # Push schema to database
npm run db:studio    # Open Prisma Studio
npm run db:generate  # Generate Prisma client

# Code Quality
npm run lint         # Run ESLint
npm run lint:fix     # Fix ESLint errors
npm run typecheck    # Run TypeScript compiler
npm run format:check # Check formatting
npm run format:write # Fix formatting
```

## Deployment

### Deploy to Vercel

1. Push your code to GitHub
2. Import project in Vercel
3. Add environment variables in Vercel dashboard
4. Deploy

### Database Setup for Production

1. Use your Supabase production database URL
2. Run migrations: `npx prisma db push`
3. Ensure pgvector extension is enabled

## Security Considerations

- Row Level Security (RLS) policies should be configured in Supabase
- Service role keys are only used server-side
- All API routes require authentication (except register/login)
- Multi-tenant data isolation at database level

## Future Enhancements

- [ ] Streaming chat responses
- [ ] Multi-file upload
- [ ] PDF viewer integration
- [ ] Conversation history
- [ ] Team collaboration features
- [ ] Usage analytics
- [ ] Subscription/billing integration

## Troubleshooting

### Database Connection Issues

Ensure your `DATABASE_URL` has the correct format and includes the password.

### OpenAI API Errors

Check that your API key is valid and has sufficient credits.

### Supabase Storage Issues

Verify that the `pdfs` bucket exists and has appropriate policies.

## Contributing

Contributions are welcome! Please open an issue or submit a pull request.

## License

MIT

## Support

For issues and questions, please open a GitHub issue.
