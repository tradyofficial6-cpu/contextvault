export type PlanTier = "free" | "pro";
export type SourceType = "file" | "url" | "text";
export type ByokProvider = "default" | "openai" | "google" | "groq";

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  plan: PlanTier;
  messages_used: number;
  message_limit: number;
  is_admin: boolean;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  widget_title: string;
  widget_greeting: string;
  widget_system_prompt: string;
  widget_brand_label: boolean;
  quota_reset_at: string;
  created_at: string;
  updated_at: string;
}

export interface Vault {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  is_default: boolean;
  widget_title: string;
  widget_greeting: string;
  widget_system_prompt: string;
  widget_brand_label: boolean;
  require_email_gate: boolean;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeSource {
  id: string;
  vault_id: string;
  user_id: string;
  title: string;
  source_type: SourceType;
  source_url: string | null;
  file_name: string | null;
  char_count: number;
  chunk_count: number;
  embedding_model: string;
  last_synced_at: string | null;
  created_at: string;
}

export interface SourceCitation {
  id: string;
  source_id: string;
  title: string;
  source_type: SourceType;
  source_url?: string | null;
  similarity: number;
  excerpt: string;
}

export interface Conversation {
  id: string;
  vault_id: string;
  user_id: string;
  title: string;
  system_prompt: string;
  is_embed: boolean;
  visitor_session_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  user_id: string;
  role: "user" | "assistant" | "system";
  content: string;
  sources: SourceCitation[];
  created_at: string;
}

export interface SavedPrompt {
  id: string;
  user_id: string;
  title: string;
  prompt: string;
  category: string;
  created_at: string;
  updated_at: string;
}

export interface ApiKeyRecord {
  id: string;
  user_id: string;
  name: string;
  key_prefix: string;
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

export interface VaultQueryLog {
  id: string;
  vault_id: string;
  user_id: string;
  conversation_id: string | null;
  source: "embed" | "api" | "dashboard";
  query: string;
  top_similarity: number | null;
  visitor_email: string | null;
  created_at: string;
}

export interface VaultLead {
  id: string;
  vault_id: string;
  user_id: string;
  email: string;
  session_id: string | null;
  created_at: string;
}

export interface ByokSettingsSummary {
  preferred_provider: ByokProvider;
  has_openai: boolean;
  has_google: boolean;
  has_groq: boolean;
  openai_key_hint: string | null;
  google_key_hint: string | null;
  groq_key_hint: string | null;
  byok_active: boolean;
}

export interface VaultAnalytics {
  totalEmbedMessages: number;
  totalApiQueries: number;
  totalLeads: number;
  knowledgeGapCount: number;
  topQuestions: Array<{ query: string; count: number; avgSimilarity: number | null }>;
  knowledgeGaps: Array<{
    id: string;
    query: string;
    top_similarity: number | null;
    source: string;
    visitor_email: string | null;
    created_at: string;
  }>;
  leads: VaultLead[];
}

export interface PublicWidgetConfig {
  vaultId: string;
  title: string;
  greeting: string;
  showBranding: boolean;
  requireEmailGate: boolean;
  plan: PlanTier;
  hasKnowledge: boolean;
}

export interface MatchedChunk {
  id: string;
  source_id: string;
  content: string;
  metadata: {
    title?: string;
    source_type?: SourceType;
    source_url?: string | null;
    file_name?: string | null;
    chunk_index?: number;
  };
  similarity: number;
}
