export type DatabaseStatus = 'connected' | 'disconnected' | 'connecting' | 'disconnecting';

export interface HealthResponse {
  success: boolean;
  message: string;
  environment: string;
  database: DatabaseStatus;
  timestamp: string;
}
