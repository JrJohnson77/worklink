export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api";

export type Role = "hirer" | "worker" | "admin";

export type User = {
  id: number;
  name: string;
  email: string;
  phone?: string;
  role: Role;
  accountType: "individual" | "business" | "abroad";
  trustScore: number;
  categoryId?: number | null;
  trade?: string | null;
  location?: string | null;
};

export type Category = { id: number; name: string; icon: string; needsLicence: boolean };

export type Worker = {
  id: number;
  name: string;
  trade: string | null;
  bio: string | null;
  hourlyRate: number | null;
  location: string | null;
  category: string | null;
  categoryId: number | null;
  trustScore: number;
  isAvailable: boolean;
  rating: number | null;
  reviewCount: number;
  jobsDone: number;
  verification: { id: boolean; licensed: boolean };
  match?: { score: number; reasons: string[] };
};

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const TOKEN_KEY = "fiwi_token";
const USER_KEY = "fiwi_user";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function saveSession(token: string, user: User) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  window.dispatchEvent(new Event("fiwi-auth"));
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  window.dispatchEvent(new Event("fiwi-auth"));
}

export function getStoredUser(): User | null {
  if (typeof window === "undefined") {
    return null;
  }

  const raw = localStorage.getItem(USER_KEY);
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw) as User;
  } catch (error) {
    return null;
  }
}

type ApiOptions = {
  method?: string;
  body?: unknown;
};

export async function api<T = unknown>(path: string, options: ApiOptions = {}): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };

  const token = getToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const request: RequestInit = {
    method: options.method || "GET",
    headers: headers,
  };
  if (options.body !== undefined) {
    request.body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(API_URL + path, request);
  } catch (error) {
    throw new ApiError(0, "Can't reach the WorkLink server. Is the backend running?");
  }

  let data: any = {};
  try {
    data = await response.json();
  } catch (error) {
    data = {};
  }

  if (response.status === 401 && token) {
    clearSession();
  }

  if (!response.ok) {
    let message = data.error || "Request failed";
    if (data.fields && data.fields.length > 0) {
      const firstField = data.fields[0];
      message += ` (${firstField.field}: ${firstField.message})`;
    }
    throw new ApiError(response.status, message);
  }

  return data as T;
}

export async function apiFile(path: string): Promise<{ url: string; mimeType: string }> {
  const headers: Record<string, string> = {};

  const token = getToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(API_URL + path, { headers: headers });
  } catch (error) {
    throw new ApiError(0, "Can't reach the WorkLink server. Is the backend running?");
  }

  if (!response.ok) {
    let message = "Could not load the file.";
    try {
      const data = await response.json();
      if (data.error) {
        message = data.error;
      }
    } catch (error) {
      message = "Could not load the file.";
    }
    throw new ApiError(response.status, message);
  }

  const blob = await response.blob();
  return { url: URL.createObjectURL(blob), mimeType: blob.type };
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Could not read the file."));
    reader.readAsDataURL(file);
  });
}
