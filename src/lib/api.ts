export interface ServerConfig {
  access: { required: boolean; ok: boolean };
  providers: { gemini: boolean; eleven: boolean; deepl: boolean };
  models: { gemini: string; eleven: string; deepl: string };
  iceServers: RTCIceServer[] | null;
  peer: { host: string | null; port: number | null; path: string | null; key: string | null };
  /** The AI practice partner is available (needs the Gemini key). */
  practice?: boolean;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
    /** The error response's JSON, when it carries more (e.g. a translation whose voice failed). */
    public data?: unknown,
  ) {
    super(message);
  }
}

const CODE_KEY = 'tolmacs.accessCode';

export class ApiClient {
  accessCode: string = localStorage.getItem(CODE_KEY) ?? '';

  setAccessCode(code: string): void {
    this.accessCode = code.trim();
    localStorage.setItem(CODE_KEY, this.accessCode);
  }

  private headers(): HeadersInit {
    return this.accessCode ? { 'x-access-code': this.accessCode } : {};
  }

  async config(): Promise<ServerConfig> {
    const res = await fetch('/api/config', { headers: this.headers(), cache: 'no-store' });
    if (!res.ok) throw new ApiError(`Server config failed (${res.status})`, res.status);
    return res.json();
  }

  async post<T>(path: string, body: unknown = {}): Promise<T> {
    let res: Response;
    try {
      res = await fetch(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...this.headers() },
        body: JSON.stringify(body),
      });
    } catch {
      throw new ApiError('No internet connection to the app server', 0);
    }
    const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
    if (!res.ok) throw new ApiError(data.error || `Request failed (${res.status})`, res.status, data.code);
    return data as T;
  }

  /** POST and hand back the streaming response (errors still come back as JSON). */
  async stream(path: string, body: unknown, signal?: AbortSignal): Promise<Response> {
    let res: Response;
    try {
      res = await fetch(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...this.headers() },
        body: JSON.stringify(body),
        signal,
      });
    } catch (err) {
      if ((err as Error).name === 'AbortError') throw err;
      throw new ApiError('No internet connection to the app server', 0);
    }
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
      throw new ApiError(data.error || `Request failed (${res.status})`, res.status, data.code, data);
    }
    return res;
  }
}
