import type { ErrorBody } from './types';

// Client-safe: reads the contract error body ({error:{code,message,url?}}) from a BFF response.
export async function readApiError(res: Response): Promise<{ code: string; message: string; url?: string }> {
  const body = (await res.json().catch(() => null)) as ErrorBody | null;
  return {
    code: body?.error?.code ?? `http_${res.status}`,
    message: body?.error?.message ?? res.statusText,
    url: body?.error?.url,
  };
}
