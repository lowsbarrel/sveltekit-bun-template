import { checkHealth } from '@template/core/health/service';
import { endpoint } from '#lib/server/endpoint.js';

export const GET = endpoint(({ health }) => checkHealth(health));
