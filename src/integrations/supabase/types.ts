export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      api_usage: {
        Row: {
          count: number
          day: string
          service: string
        }
        ComputedFields: never
        Insert: {
          count?: number
          day: string
          service: string
        }
        Update: {
          count?: number
          day?: string
          service?: string
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          created_at: string
          details: NonNullable<Json>
          entity: string
          entity_id: string | null
          id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          details?: NonNullable<Json>
          entity: string
          entity_id?: string | null
          id?: string
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          details?: NonNullable<Json>
          entity?: string
          entity_id?: string | null
          id?: string
          user_id?: string | null
        }
        Relationships: []
      }
      companies: {
        Row: {
          address: string | null
          city: string | null
          collected_at: string
          country: string | null
          created_by: string | null
          id: string
          instagram: string | null
          lat: number | null
          legal_basis: string
          lng: number | null
          maps_url: string | null
          name: string
          phone: string | null
          place_id: string
          purpose: string
          rating: number | null
          reviews_count: number | null
          segment: string
          source: string
          state: string | null
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          city?: string | null
          collected_at?: string
          country?: string | null
          created_by?: string | null
          id?: string
          instagram?: string | null
          lat?: number | null
          legal_basis?: string
          lng?: number | null
          maps_url?: string | null
          name: string
          phone?: string | null
          place_id: string
          purpose?: string
          rating?: number | null
          reviews_count?: number | null
          segment?: string
          source?: string
          state?: string | null
          updated_at?: string
          website?: string | null
        }
        Update: {
          address?: string | null
          city?: string | null
          collected_at?: string
          country?: string | null
          created_by?: string | null
          id?: string
          instagram?: string | null
          lat?: number | null
          legal_basis?: string
          lng?: number | null
          maps_url?: string | null
          name?: string
          phone?: string | null
          place_id?: string
          purpose?: string
          rating?: number | null
          reviews_count?: number | null
          segment?: string
          source?: string
          state?: string | null
          updated_at?: string
          website?: string | null
        }
        Relationships: []
      }
      conversations: {
        Row: {
          content: string
          created_at: string
          created_by: string | null
          id: string
          kind: string
          lead_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          lead_id: string
        }
        Update: {
          content?: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          lead_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      followups: {
        Row: {
          created_at: string
          created_by: string | null
          done: boolean
          due_at: string
          id: string
          lead_id: string
          note: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          done?: boolean
          due_at: string
          id?: string
          lead_id: string
          note?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          done?: boolean
          due_at?: string
          id?: string
          lead_id?: string
          note?: string
        }
        Relationships: [
          {
            foreignKeyName: "followups_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          analyzed_at: string | null
          company_id: string
          contact_name: string | null
          created_at: string
          favorite: boolean
          id: string
          justification: string | null
          last_contact_at: string | null
          list_id: string | null
          next_action: string | null
          next_activity: string | null
          next_activity_at: string | null
          notes: string
          owner_id: string | null
          potential: string | null
          potential_value_cents: number
          product_interest: string | null
          recommended_products: string[]
          sales_argument: string | null
          score: number | null
          stage: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          analyzed_at?: string | null
          company_id: string
          contact_name?: string | null
          created_at?: string
          favorite?: boolean
          id?: string
          justification?: string | null
          last_contact_at?: string | null
          list_id?: string | null
          next_action?: string | null
          next_activity?: string | null
          next_activity_at?: string | null
          notes?: string
          owner_id?: string | null
          potential?: string | null
          potential_value_cents?: number
          product_interest?: string | null
          recommended_products?: string[]
          sales_argument?: string | null
          score?: number | null
          stage?: string
          updated_at?: string
        }
        Update: {
          analyzed_at?: string | null
          company_id?: string
          contact_name?: string | null
          created_at?: string
          favorite?: boolean
          id?: string
          justification?: string | null
          last_contact_at?: string | null
          list_id?: string | null
          next_action?: string | null
          next_activity?: string | null
          next_activity_at?: string | null
          notes?: string
          owner_id?: string | null
          potential?: string | null
          potential_value_cents?: number
          product_interest?: string | null
          recommended_products?: string[]
          sales_argument?: string | null
          score?: number | null
          stage?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leads_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "prospecting_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          body: string
          created_at: string
          created_by: string | null
          id: string
          lead_id: string
          product_slug: string | null
          sent_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          body: string
          created_at?: string
          created_by?: string | null
          id?: string
          lead_id: string
          product_slug?: string | null
          sent_at?: string | null
          status?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          body?: string
          created_at?: string
          created_by?: string | null
          id?: string
          lead_id?: string
          product_slug?: string | null
          sent_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      opt_out_list: {
        Row: {
          company_name: string | null
          created_at: string
          created_by: string | null
          id: string
          phone: string
          reason: string
          request_type: string
        }
        ComputedFields: never
        Insert: {
          company_name?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          phone: string
          reason?: string
          request_type?: string
        }
        Update: {
          company_name?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          phone?: string
          reason?: string
          request_type?: string
        }
        Relationships: []
      }
      products: {
        Row: {
          active: boolean
          benefits: string[]
          created_at: string
          description: string
          id: string
          kind: string
          name: string
          price_cents: number
          slug: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          benefits?: string[]
          created_at?: string
          description?: string
          id?: string
          kind: string
          name: string
          price_cents: number
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          benefits?: string[]
          created_at?: string
          description?: string
          id?: string
          kind?: string
          name?: string
          price_cents?: number
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          email: string | null
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string | null
          email?: string | null
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          email?: string | null
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      prospecting_campaigns: {
        Row: {
          created_at: string
          created_by: string | null
          description: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      sales: {
        Row: {
          created_by: string | null
          description: string
          id: string
          lead_id: string
          sold_at: string
          total_cents: number
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          description?: string
          id?: string
          lead_id: string
          sold_at?: string
          total_cents: number
        }
        Update: {
          created_by?: string | null
          description?: string
          id?: string
          lead_id?: string
          sold_at?: string
          total_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "sales_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      settings: {
        Row: {
          automations_paused: boolean
          daily_search_limit: number
          default_city: string
          default_country: string
          default_radius_km: number
          default_segments: string[]
          default_state: string
          hours_end: string
          hours_start: string
          id: boolean
          min_days_between_contacts: number
          min_score: number
          priority_products: string[]
          sender_name: string
          sender_person: string
          updated_at: string
          use_ai: boolean
        }
        ComputedFields: never
        Insert: {
          automations_paused?: boolean
          daily_search_limit?: number
          default_city?: string
          default_country?: string
          default_radius_km?: number
          default_segments?: string[]
          default_state?: string
          hours_end?: string
          hours_start?: string
          id?: boolean
          min_days_between_contacts?: number
          min_score?: number
          priority_products?: string[]
          sender_name?: string
          sender_person?: string
          updated_at?: string
          use_ai?: boolean
        }
        Update: {
          automations_paused?: boolean
          daily_search_limit?: number
          default_city?: string
          default_country?: string
          default_radius_km?: number
          default_segments?: string[]
          default_state?: string
          hours_end?: string
          hours_start?: string
          id?: boolean
          min_days_between_contacts?: number
          min_score?: number
          priority_products?: string[]
          sender_name?: string
          sender_person?: string
          updated_at?: string
          use_ai?: boolean
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      bump_api_usage: { Args: { _service: string }; Returns: number }
      dashboard_series: {
        Args: { _bucket: string; _points: number }
        Returns: {
          bucket: string
          companies: number
          contacts: number
          revenue_cents: number
          sales: number
        }[]
      }
      dashboard_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_member: { Args: Record<PropertyKey, never>; Returns: boolean }
    }
    Enums: {
      app_role: "admin" | "vendedor"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "vendedor"],
    },
  },
} as const
