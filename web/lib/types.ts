export type DealSource =
  | "akakce"
  | "donanimarsivi"
  | "donanimhaber"
  | "amazon"
  | "trendyol"
  | "hepsiburada"
  | "n11";

export type CheckInterval = 5 | 15 | 30 | 60;

export interface Profile {
  id: string;
  whatsapp_phone: string;
  created_at?: string;
}

export interface Tracker {
  id: string;
  user_id?: string | null;
  keyword: string;
  sources: DealSource[];
  max_price: number | null;
  interval_minutes: CheckInterval;
  is_active: boolean;
  created_at?: string;
}

export interface SellerResearchSource {
  title: string;
  url: string;
}

export interface FoundDeal {
  id: string;
  tracker_id?: string | null;
  title?: string | null;
  keyword?: string | null;
  price: number;
  ai_reason?: string | null;
  ai_note?: string | null;
  product_url?: string | null;
  url?: string | null;
  link?: string | null;
  source?: string | null;
  seller?: string | null;
  seller_reputation_score?: number | null;
  seller_reputation_summary?: string | null;
  seller_research_sources?: SellerResearchSource[] | null;
  warranty_type?: string | null;
  warranty_summary?: string | null;
  listing_details?: string | null;
  created_at?: string;
}
