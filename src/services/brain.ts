import { requireSupabase } from '../lib/supabase';

const BRAIN_URL = (import.meta.env.VITE_BRAIN_URL ?? (import.meta.env.PROD ? '' : 'http://127.0.0.1:8000')).replace(/\/+$/, '');

export interface BrainSkippedItem {
  file: string;
  reason: string;
}

export interface BrainRegisterResponse {
  usn: string;
  saved_embeddings: number;
  skipped: BrainSkippedItem[];
}

export interface BrainRegistrationCheck {
  face_count: number;
  box: [number, number, number, number] | null;
  pose: 'front' | 'left' | 'right' | 'up' | 'down' | null;
  yaw: number | null;
  pitch: number | null;
  width: number;
  sharpness: number;
  brightness: number;
  quality_ok: boolean;
  limits: {
    min_face_width: number;
    min_sharpness: number;
    min_brightness: number;
    max_brightness: number;
    steady_iou: number;
    stable_frames: number;
    samples_per_pose: number;
    pose_timeout_seconds: number;
  };
}

export interface BrainRecognizedFace {
  box: [number, number, number, number];
  usn: string;
  score: number;
  second_score: number;
}

export interface BrainRecognizeResponse {
  faces: BrainRecognizedFace[];
}

async function getAccessToken(): Promise<string> {
  const client = requireSupabase();
  const { data, error } = await client.auth.getSession();
  if (error || !data.session?.access_token) {
    throw new Error('Your session has expired. Please sign in again.');
  }
  return data.session.access_token;
}

async function extractErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as {
      detail?: string | { message?: string; skipped?: BrainSkippedItem[] };
    };
    if (typeof body.detail === 'string' && body.detail.trim()) {
      return body.detail;
    }
    if (body.detail && typeof body.detail === 'object') {
      const base = body.detail.message || fallback;
      const skipped = body.detail.skipped;
      if (Array.isArray(skipped) && skipped.length > 0) {
        const reasons = skipped.map((s) => `${s.file}: ${s.reason}`).join('; ');
        return `${base} (${reasons})`;
      }
      return base;
    }
  } catch {
    // Non-JSON error body
  }

  if (response.status === 401) return 'Unauthorized. Please sign in again.';
  if (response.status === 403) return 'You do not have permission for this face recognition action.';
  return `${fallback} (HTTP ${response.status})`;
}

async function postToBrain(path: string, formData: FormData, fallbackError: string): Promise<Response> {
  const token = await getAccessToken();
  let response: Response;
  try {
    response = await fetch(`${BRAIN_URL}${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
    });
  } catch {
    throw new Error(
      `Face recognition service (brain) is unavailable at ${BRAIN_URL}. Start it with "npm run dev:all" or uvicorn.`,
    );
  }

  if (!response.ok) {
    throw new Error(await extractErrorMessage(response, fallbackError));
  }

  return response;
}

export async function registerFaceWithBrain(
  usn: string,
  images: Blob[],
): Promise<BrainRegisterResponse> {
  if (!usn.trim()) {
    throw new Error('Student USN is required.');
  }
  if (images.length !== 15) {
    throw new Error('Capture all 15 guided samples before saving.');
  }

  const formData = new FormData();
  formData.append('usn', usn.trim().toUpperCase());
  images.forEach((blob, idx) => {
    formData.append('images', blob, `sample-${idx + 1}.jpg`);
  });

  const response = await postToBrain('/register', formData, 'Face registration failed.');
  return (await response.json()) as BrainRegisterResponse;
}

export async function checkRegistrationFrame(image: Blob): Promise<BrainRegistrationCheck> {
  const formData = new FormData();
  formData.append('image', image, 'scan-frame.jpg');
  const response = await postToBrain('/register/check', formData, 'Face scan check failed.');
  return (await response.json()) as BrainRegistrationCheck;
}

export async function recognizeFrameWithBrain(image: Blob): Promise<BrainRecognizeResponse> {
  const formData = new FormData();
  formData.append('image', image, 'frame.jpg');

  const response = await postToBrain('/recognize', formData, 'Face recognition failed.');
  return (await response.json()) as BrainRecognizeResponse;
}
