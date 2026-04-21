import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';
import appConfig from './src/config/appConfig';

export default defineConfig({
  out: './drizzle',
  schema: ['./drizzle/schema.ts',"./drizzle/auth-schema.ts"],
  dialect: 'postgresql',
  dbCredentials: {
    url: appConfig.postgresURL,
  },
});
