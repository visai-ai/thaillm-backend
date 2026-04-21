#!/usr/bin/env bun

/**
 * Manual session cleanup script
 * This script can be run manually to clean up expired sessions
 * Usage: bun run scripts/cleanup-sessions.ts
 */

import 'dotenv/config';
import { sessionRepository } from '../src/repository/sessionRepository';
import logger from '../src/config/logger';

async function main() {
  try {
    logger.info('Starting manual session cleanup...');
    
    const cleanedCount = await sessionRepository.cleanupExpiredSessions();
    
    logger.info({ cleanedCount }, 'Session cleanup completed');
    
    if (cleanedCount > 0) {
      console.log(`✅ Successfully cleaned up ${cleanedCount} expired sessions`);
    } else {
      console.log('✅ No expired sessions found to clean up');
    }
    
    process.exit(0);
  } catch (error) {
    logger.error({ error }, 'Session cleanup failed');
    console.error('❌ Session cleanup failed:', error);
    process.exit(1);
  }
}

main();
