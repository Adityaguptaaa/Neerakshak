// NEERAKSHAK Next.js MongoDB Client Engine
// Implements connection pooling and singleton caching optimized for Next.js App Router

import { MongoClient } from 'mongodb';
import fs from 'fs';
import path from 'path';

// Automatically load environment variables from .env / .env.local if not already populated
if (!process.env.MONGODB_URI) {
  try {
    const candidates = [
      path.resolve(process.cwd(), '.env.local'),
      path.resolve(process.cwd(), '.env'),
      path.resolve(process.cwd(), 'server', '.env.local'),
      path.resolve(process.cwd(), 'server', '.env'),
    ];
    for (const file of candidates) {
      if (fs.existsSync(file)) {
        const raw = fs.readFileSync(file, 'utf8');
        raw.split(/\r?\n/).forEach(line => {
          const l = line.trim();
          if (l && !l.startsWith('#') && l.includes('=')) {
            const idx = l.indexOf('=');
            const key = l.slice(0, idx).trim();
            const val = l.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
            if (!process.env[key]) {
              process.env[key] = val;
            }
          }
        });
        if (process.env.MONGODB_URI) break;
      }
    }
  } catch (e) {}
}

const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/neerakshak_db';
const isAtlas = uri.includes('mongodb+srv://') || uri.includes('mongodb.net');

const options = {
  maxPoolSize: 10,
  minPoolSize: 2,
  serverSelectionTimeoutMS: isAtlas ? 15000 : 2500, // Cloud Atlas TLS handshake timeout
  connectTimeoutMS: isAtlas ? 15000 : 3000
};

let client;
let clientPromise;

if (process.env.NODE_ENV === 'development') {
  if (!global._mongoClientPromise) {
    client = new MongoClient(uri, options);
    global._mongoClientPromise = client.connect().then(c => {
      console.log('✅ [NEERAKSHAK Next.js Backend] MongoDB Connected Successfully to:', uri.split('@').pop());
      return c;
    }).catch(err => {
      console.warn('⚠️ [NEERAKSHAK Next.js Backend] Notice: MongoDB local service not running or connection pending (' + err.message + '). Operating in resilient auto-sync memory mode.');
      return null;
    });
  }
  clientPromise = global._mongoClientPromise;
} else {
  client = new MongoClient(uri, options);
  clientPromise = client.connect().then(c => {
    console.log('✅ [NEERAKSHAK Next.js Backend] Production MongoDB Connected.');
    return c;
  }).catch(err => {
    console.warn('⚠️ [NEERAKSHAK Next.js Backend] MongoDB connection warning:', err.message);
    return null;
  });
}

export default clientPromise;

export async function getDatabase(dbName = 'neerakshak_db') {
  try {
    const c = await clientPromise;
    if (c) {
      return c.db(dbName);
    }
  } catch (err) {
    console.warn('getDatabase error:', err.message);
  }
  return null;
}
