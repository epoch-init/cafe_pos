import { describe, it, expect, beforeEach, vi } from 'vitest';
import api from './axios';

describe('Axios API Client Interceptors', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('attaches Authorization Bearer token when token is present in localStorage', async () => {
    localStorage.setItem('access_token', 'test_bearer_jwt_token');

    // Simulate request interceptor execution
    const requestHandler = api.interceptors.request.handlers[0].fulfilled;
    const config = { headers: {} };
    const modifiedConfig = await requestHandler(config);

    expect(modifiedConfig.headers.Authorization).toBe('Bearer test_bearer_jwt_token');
  });

  it('leaves headers unchanged when access_token is absent', async () => {
    const requestHandler = api.interceptors.request.handlers[0].fulfilled;
    const config = { headers: {} };
    const modifiedConfig = await requestHandler(config);

    expect(modifiedConfig.headers.Authorization).toBeUndefined();
  });

  it('passes request errors through the rejection handler', async () => {
    const errorHandler = api.interceptors.request.handlers[0].rejected;
    const mockError = new Error('Network Setup Failed');

    await expect(errorHandler(mockError)).rejects.toThrow('Network Setup Failed');
  });
});