import { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';
import { apiClient, cleanParams, setSessionExpiredHandler, tokenStore } from './client';
import { ApiError } from './errors';

type Handler = (config: InternalAxiosRequestConfig) => { status: number; data: unknown };

/** Fake transport: lets tests answer each request and inspect what was sent. */
function useFakeAdapter(handler: Handler) {
  const seen: InternalAxiosRequestConfig[] = [];
  const adapter: AxiosAdapter = async (config) => {
    seen.push(config);
    const { status, data } = handler(config);
    const response = { status, statusText: '', headers: {}, config, data };
    if (status >= 400) {
      throw new AxiosError('Request failed', 'ERR_BAD_REQUEST', config, null, response);
    }
    return response;
  };
  apiClient.defaults.adapter = adapter;
  return seen;
}

const tokenPayload = (token: string) => ({
  success: true,
  message: 'ok',
  data: { access_token: token, token_type: 'bearer', expires_in: 900, user: { id: 1 } },
});

afterEach(() => {
  tokenStore.clear();
  setSessionExpiredHandler(null);
});

describe('apiClient', () => {
  it('attaches the bearer token and JSON headers', async () => {
    tokenStore.set('abc123');
    const seen = useFakeAdapter(() => ({ status: 200, data: { success: true, data: null } }));
    await apiClient.get('/auth/me');
    expect(seen[0].headers.get('Authorization')).toBe('Bearer abc123');
    expect(seen[0].headers.get('Accept')).toBe('application/json');
    expect(seen[0].withCredentials).toBe(true);
  });

  it('serialises list params as repeated keys', () => {
    const uri = apiClient.getUri({ url: '/tickets', params: { status: ['open', 'assigned'] } });
    expect(uri).toContain('status=open&status=assigned');
  });

  it('refreshes the token once on 401 and retries the request', async () => {
    tokenStore.set('expired');
    const seen = useFakeAdapter((config) => {
      if (config.url === '/auth/refresh') return { status: 200, data: tokenPayload('fresh') };
      const auth = config.headers.get('Authorization');
      return auth === 'Bearer fresh'
        ? { status: 200, data: { success: true, data: 'ok' } }
        : { status: 401, data: { success: false, message: 'expired', error: { code: 'TOKEN_EXPIRED' } } };
    });
    const response = await apiClient.get('/tickets');
    expect(response.data.data).toBe('ok');
    expect(seen.map((c) => c.url)).toEqual(['/tickets', '/auth/refresh', '/tickets']);
    expect(tokenStore.get()).toBe('fresh');
  });

  it('calls the session-expired handler when refresh fails', async () => {
    tokenStore.set('expired');
    const onExpired = vi.fn();
    setSessionExpiredHandler(onExpired);
    useFakeAdapter(() => ({
      status: 401,
      data: { success: false, message: 'Session expired', error: { code: 'INVALID_REFRESH_TOKEN' } },
    }));
    await expect(apiClient.get('/tickets')).rejects.toBeInstanceOf(ApiError);
    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(tokenStore.get()).toBeNull();
  });

  it('does not try to refresh after a failed login', async () => {
    const seen = useFakeAdapter(() => ({
      status: 401,
      data: { success: false, message: 'Invalid email or password', error: { code: 'INVALID_CREDENTIALS' } },
    }));
    await expect(apiClient.post('/auth/login', {})).rejects.toMatchObject({
      status: 401,
      message: 'Invalid email or password',
    });
    expect(seen).toHaveLength(1);
  });

  it('rejects with ApiError for 403 without refreshing', async () => {
    const seen = useFakeAdapter(() => ({
      status: 403,
      data: { success: false, message: 'Forbidden', error: { code: 'INSUFFICIENT_ROLE' } },
    }));
    await expect(apiClient.get('/admin/dashboard')).rejects.toMatchObject({ code: 'INSUFFICIENT_ROLE' });
    expect(seen).toHaveLength(1);
  });
});

describe('cleanParams', () => {
  it('drops empty values', () => {
    expect(cleanParams({ a: '', b: undefined, c: [], d: 'x', e: 0, f: false })).toEqual({ d: 'x', e: 0, f: false });
  });
});
