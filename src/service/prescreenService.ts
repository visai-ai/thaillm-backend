import appConfig from "@/config/appConfig";
import logger from "@/config/logger";

// ============================================================================
// Types — mirror prescreen-rulesets API models
// ============================================================================

export interface SessionInfo {
  user_id: string;
  session_id: string;
  status: string;
  current_phase: number;
  created_at: string;
  updated_at: string;
}

export interface QuestionOption {
  id: string;
  label: string;
}

export interface QuestionField {
  id: string;
  label: string;
  kind: string;
}

export interface QuestionConstraints {
  min: number;
  max: number;
  step: number;
  default: number;
}

export interface QuestionPayload {
  qid: string;
  question: string;
  question_type: string;
  options?: QuestionOption[];
  fields?: QuestionField[];
  constraints?: QuestionConstraints;
  image?: string;
  metadata?: Record<string, any>;
  answer_schema?: Record<string, any>;
}

export interface QuestionsStep {
  type: "questions";
  phase: number;
  phase_name: string;
  questions: QuestionPayload[];
  submission_schema?: Record<string, any>;
}

export interface LLMQuestionsStep {
  type: "llm_questions";
  questions: string[];
}

export interface Department {
  id: string;
  name: string;
  name_th: string;
  description: string;
}

export interface Severity {
  id: string;
  name: string;
  name_th: string;
  description: string;
}

export interface DiagnosisResult {
  disease_id: string;
  disease_name?: string;
  name_th?: string;
}

export interface QAPair {
  question: string;
  answer: any;
  source: "rule_based" | "llm_generated";
  qid: string | null;
  question_type: string | null;
  phase: number | null;
}

export interface PipelineResult {
  type: "pipeline_result";
  departments: Department[];
  severity: Severity | null;
  diagnoses: DiagnosisResult[];
  reason: string | null;
  terminated_early: boolean;
  history: QAPair[];
  skipped_terminations?: Array<Record<string, any>>;
  tool_content?: {
    differential_diagnosis: Array<{ name: string; name_th: string; description: string }>;
    severity: { name: string; name_th: string; description: string } | null;
    department: Array<{ name: string; name_th: string; description: string }>;
    note: string | null;
  } | null;
}

export type PipelineStep = QuestionsStep | LLMQuestionsStep | PipelineResult;


// ============================================================================
// HTTP Client
// ============================================================================

function getBaseURL(): string {
  return appConfig.prescreenApiURL;
}

function headers(userId: string): Record<string, string> {
  const h: Record<string, string> = {
    "Content-Type": "application/json",
    "X-User-ID": userId,
  };
  const proxySecret = process.env.PRESCREEN_PROXY_SECRET;
  if (proxySecret) {
    h["X-Proxy-Secret"] = proxySecret;
  }
  return h;
}

async function fetchWithLog(
  url: string,
  init: RequestInit,
  context: string
): Promise<Response> {
  logger.debug(
    {
      context,
      method: init.method ?? "GET",
      url,
      body: init.body ? JSON.parse(init.body as string) : undefined,
    },
    `Prescreen API request: ${context}`
  );
  return fetch(url, init);
}

async function handleResponse<T>(response: Response, context: string): Promise<T> {
  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    logger.error(
      { status: response.status, statusText: response.statusText, error: errorText, context },
      `Prescreen API error: ${context}`
    );
    throw new Error(`Prescreen API error (${response.status}): ${errorText || response.statusText}`);
  }
  const data = await response.json() as T;
  logger.debug({ context, response: data }, `Prescreen API response: ${context}`);
  return data;
}

// ============================================================================
// Service
// ============================================================================

export const prescreenService = {
  async createSession(
    userId: string,
    sessionId: string,
    options?: { rulesetVersion?: string },
  ): Promise<SessionInfo> {
    const body: Record<string, any> = { session_id: sessionId };
    if (options?.rulesetVersion) {
      body.ruleset_version = options.rulesetVersion;
    }
    const res = await fetchWithLog(`${getBaseURL()}/sessions`, {
      method: "POST",
      headers: headers(userId),
      body: JSON.stringify(body),
    }, "createSession");
    return handleResponse<SessionInfo>(res, "createSession");
  },

  async getSession(userId: string, sessionId: string): Promise<SessionInfo> {
    const res = await fetchWithLog(`${getBaseURL()}/sessions/${sessionId}`, {
      method: "GET",
      headers: headers(userId),
    }, "getSession");
    return handleResponse<SessionInfo>(res, "getSession");
  },

  async getCurrentStep(userId: string, sessionId: string): Promise<PipelineStep> {
    const res = await fetchWithLog(`${getBaseURL()}/sessions/${sessionId}/step`, {
      method: "GET",
      headers: headers(userId),
    }, "getCurrentStep");
    return handleResponse<PipelineStep>(res, "getCurrentStep");
  },

  async submitAnswer(
    userId: string,
    sessionId: string,
    body: { qid?: string | null; value: any }
  ): Promise<PipelineStep> {
    const res = await fetchWithLog(`${getBaseURL()}/sessions/${sessionId}/step`, {
      method: "POST",
      headers: headers(userId),
      body: JSON.stringify(body),
    }, "submitAnswer");
    return handleResponse<PipelineStep>(res, "submitAnswer");
  },

  async stepBack(userId: string, sessionId: string): Promise<PipelineStep> {
    const res = await fetchWithLog(`${getBaseURL()}/sessions/${sessionId}/step-back`, {
      method: "POST",
      headers: headers(userId),
    }, "stepBack");
    return handleResponse<PipelineStep>(res, "stepBack");
  },

  async backEdit(
    userId: string,
    sessionId: string,
    targetPhase: number,
    targetQid?: string,
  ): Promise<PipelineStep> {
    const body: Record<string, any> = { target_phase: targetPhase };
    if (targetQid) body.target_qid = targetQid;
    const res = await fetchWithLog(`${getBaseURL()}/sessions/${sessionId}/back-edit`, {
      method: "POST",
      headers: headers(userId),
      body: JSON.stringify(body),
    }, "backEdit");
    return handleResponse<PipelineStep>(res, "backEdit");
  },

  async getHistory(userId: string, sessionId: string): Promise<QAPair[]> {
    const res = await fetchWithLog(`${getBaseURL()}/sessions/${sessionId}/history`, {
      method: "GET",
      headers: headers(userId),
    }, "getHistory");
    return handleResponse<QAPair[]>(res, "getHistory");
  },

  async getUnderlyingDiseases(): Promise<{ name: string; name_th: string }[]> {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    const proxySecret = process.env.PRESCREEN_PROXY_SECRET;
    if (proxySecret) h["X-Proxy-Secret"] = proxySecret;
    const res = await fetchWithLog(`${getBaseURL()}/reference/underlying-diseases`, {
      method: "GET",
      headers: h,
    }, "getUnderlyingDiseases");
    return handleResponse<{ name: string; name_th: string }[]>(res, "getUnderlyingDiseases");
  },

  async getSymptoms(): Promise<{ name: string; name_th: string }[]> {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    const proxySecret = process.env.PRESCREEN_PROXY_SECRET;
    if (proxySecret) h["X-Proxy-Secret"] = proxySecret;
    const res = await fetchWithLog(`${getBaseURL()}/reference/symptoms`, {
      method: "GET",
      headers: h,
    }, "getSymptoms");
    return handleResponse<{ name: string; name_th: string }[]>(res, "getSymptoms");
  },

  async deleteSession(userId: string, sessionId: string): Promise<void> {
    const res = await fetchWithLog(`${getBaseURL()}/sessions/${sessionId}`, {
      method: "DELETE",
      headers: headers(userId),
    }, "deleteSession");
    if (!res.ok && res.status !== 204) {
      const errorText = await res.text().catch(() => "");
      logger.error(
        { status: res.status, error: errorText },
        "Prescreen API error: deleteSession"
      );
    }
  },
};
