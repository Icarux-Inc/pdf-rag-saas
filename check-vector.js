import { PrismaClient } from './generated/prisma/index.js';

const prisma = new PrismaClient();

async function checkVectorExtension() {
  try {
    // Check if vector extension is installed
    const result = await prisma.$queryRaw`
      SELECT * FROM pg_extension WHERE extname = 'vector';
    `;

    console.log('✅ pgvector extension check:', result);

    if (result.length === 0) {
      console.log('⚠️  pgvector extension NOT found. Attempting to install...');
      await prisma.$executeRaw`CREATE EXTENSION IF NOT EXISTS vector;`;
      console.log('✅ pgvector extension installed');
    } else {
      console.log('✅ pgvector extension already installed');
    }

    // Test vector operations
    console.log('\nTesting vector operations...');
    const testResult = await prisma.$queryRaw`SELECT '[1,2,3]'::vector(3) as test_vector;`;
    console.log('✅ Vector operations working:', testResult);

  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error('\nYou need to manually enable pgvector in Supabase:');
    console.error('1. Go to your Supabase Dashboard');
    console.error('2. Navigate to SQL Editor');
    console.error('3. Run: CREATE EXTENSION IF NOT EXISTS vector;');
  } finally {
    await prisma.$disconnect();
  }
}

checkVectorExtension();
