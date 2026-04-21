export interface HealthStatus {
  status: string;
  timestamp: string;
  uptime: number;
}

export class HealthService {
  async getHealthStatus(): Promise<HealthStatus> {
    return {
      status: "healthy",
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    };
  }
}

export const healthService = new HealthService();
