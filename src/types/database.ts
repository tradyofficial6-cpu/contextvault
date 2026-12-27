export type PlanTier = "free" | "pro";
export type SourceType = "file" | "url" | "text";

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

export interface KnowledgeSource {
  id: string;
  user_id: string;
  title: string;
  source_type: SourceType;
  source_url: string | null;
  file_name: string | null;
  char_count: number;
  chunk_count: number;
  embedding_model: string;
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

export interface PublicWidgetConfig {
  userId: string;
  title: string;
  greeting: string;
  showBranding: boolean;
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
