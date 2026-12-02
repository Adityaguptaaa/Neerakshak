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

function initMongoClient() {
  if (!global._mongoClientPromise) {
    client = new MongoClient(uri, options);
    global._mongoClientPromise = client.connect().then(c => {
      global._mongoLastFailureAt = 0;
      console.log('✅ [NEERAKSHAK Backend] MongoDB Connected Successfully to:', uri.split('@').pop().split('?')[0]);
      return c;
    }).catch(err => {
      global._mongoLastFailureAt = Date.now();
      console.warn('⚠️ [NEERAKSHAK Backend] Notice: MongoDB connection pending or failed (' + err.message + '). Operating in resilient auto-sync memory mode.');
      return null;
    });
  }
  return global._mongoClientPromise;
}

clientPromise = initMongoClient();

export default clientPromise;

export async function getDatabase(dbName = 'neerakshak_db') {
  try {
    let c = await clientPromise;
    if (!c) {
      const elapsed = Date.now() - (global._mongoLastFailureAt || 0);
      if (elapsed > 15000) {
        global._mongoClientPromise = null;
        clientPromise = initMongoClient();
        c = await clientPromise;
      }
    }
    if (c) {
      return c.db(dbName);
    }
  } catch (err) {
    console.warn('getDatabase error:', err.message);
  }
  return null;
}
