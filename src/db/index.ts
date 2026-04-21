import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import logger from "../config/logger";
import appConfig from "../config/appConfig";

// Establish database connection with better error handling
let pool: Pool;

try {
  // Explicitly use the configured connection string from appConfig
  const connectionString = appConfig.postgresURL;
  
  logger.info("Initializing PostgreSQL connection pool");
  
  pool = new Pool({
    connectionString,
    // Add connection timeout to fail fast if DB is unavailable
    connectionTimeoutMillis: 5000,
    // Add better connection management settings
    max: 20, // Maximum number of clients in the pool
    idleTimeoutMillis: 30000, // Close idle clients after 30 seconds
  });
  
  // Add error handler to the pool
  pool.on('error', (err) => {
    logger.error({ error: err }, "Unexpected PostgreSQL pool error");
  });
  
  logger.info("PostgreSQL connection pool initialized");
} catch (error) {
  logger.error({ error }, "Failed to initialize PostgreSQL connection pool");
  throw new Error(`Database connection failed: ${error}`);
}

// Export the drizzle instance
export const db = drizzle(pool);

// Clean up database connections
export const onCloseDB = async () => {
  try {
    logger.info("Closing PostgreSQL connection pool");
    await pool.end();
    logger.info("PostgreSQL connection pool closed");
  } catch (error) {
    logger.error({ error }, "Error closing PostgreSQL connection pool");
  }
};

// Run database migrations
export async function runMigrations() {
  try {
    logger.info("Starting database migrations");
    await migrate(db, { migrationsFolder: "./drizzle" });
    logger.info("Database migrations completed successfully");
  } catch (error) {
    logger.error({ error }, "Database migration failed");
    throw error;
  }
}

// Function to test database connectivity
export async function testDatabaseConnection(): Promise<boolean> {
  try {
    const client = await pool.connect();
    try {
      await client.query('SELECT 1');
      logger.info("Database connection test successful");
      return true;
    } finally {
      client.release();
    }
  } catch (error) {
    logger.error({ error }, "Database connection test failed");
    return false;
  }
}
