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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      app_config: {
        Row: {
          key: string
          updated_at: string
          value: string | null
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value?: string | null
        }
        Update: {
          key?: string
          updated_at?: string
          value?: string | null
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          actor_email: string | null
          actor_id: string | null
          created_at: string
          details: NonNullable<Json>
          id: string
          organization_id: string | null
          target_email: string | null
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          organization_id?: string | null
          target_email?: string | null
          target_user_id?: string | null
        }
        Update: {
          action?: string
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          organization_id?: string | null
          target_email?: string | null
          target_user_id?: string | null
        }
        Relationships: []
      }
      event_payments: {
        Row: {
          amount_kobo: number
          created_at: string
          currency: string
          event_id: string
          id: string
          paid_at: string | null
          plan: string
          provider_transaction_id: string | null
          reference: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_kobo: number
          created_at?: string
          currency?: string
          event_id: string
          id?: string
          paid_at?: string | null
          plan: string
          provider_transaction_id?: string | null
          reference: string
          status?: string
          user_id: string
        }
        Update: {
          amount_kobo?: number
          created_at?: string
          currency?: string
          event_id?: string
          id?: string
          paid_at?: string | null
          plan?: string
          provider_transaction_id?: string | null
          reference?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_payments_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_photos: {
        Row: {
          caption: string | null
          cloudinary_public_id: string | null
          created_at: string
          event_id: string
          height: number | null
          id: string
          media_type: string
          thumbnail_url: string | null
          uploaded_by: string | null
          url: string
          width: number | null
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          cloudinary_public_id?: string | null
          created_at?: string
          event_id: string
          height?: number | null
          id?: string
          media_type?: string
          thumbnail_url?: string | null
          uploaded_by?: string | null
          url: string
          width?: number | null
        }
        Update: {
          caption?: string | null
          cloudinary_public_id?: string | null
          created_at?: string
          event_id?: string
          height?: number | null
          id?: string
          media_type?: string
          thumbnail_url?: string | null
          uploaded_by?: string | null
          url?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "event_photos_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          archived_at: string | null
          city: string | null
          country: string | null
          cover_url: string | null
          created_at: string
          currency: string | null
          description: string | null
          end_date: string
          format: Database["public"]["Enums"]["fixture_format"]
          id: string
          is_featured: boolean
          is_published: boolean
          lifecycle: Database["public"]["Enums"]["tournament_lifecycle"]
          name: string
          organization_id: string | null
          plan: string
          registration_capacity: number | null
          registration_closes_at: string | null
          registration_fee_minor: number | null
          registration_opens_at: string | null
          season_label: string | null
          season_year: number | null
          slug: string | null
          sport: string
          start_date: string
          state_region: string | null
          status: Database["public"]["Enums"]["event_status"]
          venue: string | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          city?: string | null
          country?: string | null
          cover_url?: string | null
          created_at?: string
          currency?: string | null
          description?: string | null
          end_date: string
          format?: Database["public"]["Enums"]["fixture_format"]
          id?: string
          is_featured?: boolean
          is_published?: boolean
          lifecycle: Database["public"]["Enums"]["tournament_lifecycle"]
          name: string
          organization_id?: string | null
          plan?: string
          registration_capacity?: number | null
          registration_closes_at?: string | null
          registration_fee_minor?: number | null
          registration_opens_at?: string | null
          season_label?: string | null
          season_year?: number | null
          slug?: string | null
          sport: string
          start_date: string
          state_region?: string | null
          status?: Database["public"]["Enums"]["event_status"]
          venue?: string | null
        }
        Update: {
          archived_at?: string | null
          city?: string | null
          country?: string | null
          cover_url?: string | null
          created_at?: string
          currency?: string | null
          description?: string | null
          end_date?: string
          format?: Database["public"]["Enums"]["fixture_format"]
          id?: string
          is_featured?: boolean
          is_published?: boolean
          lifecycle?: Database["public"]["Enums"]["tournament_lifecycle"]
          name?: string
          organization_id?: string | null
          plan?: string
          registration_capacity?: number | null
          registration_closes_at?: string | null
          registration_fee_minor?: number | null
          registration_opens_at?: string | null
          season_label?: string | null
          season_year?: number | null
          slug?: string | null
          sport?: string
          start_date?: string
          state_region?: string | null
          status?: Database["public"]["Enums"]["event_status"]
          venue?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      groups: {
        Row: {
          created_at: string
          discipline_id: string | null
          event_id: string
          id: string
          name: string
          qualify_count: number
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          discipline_id?: string | null
          event_id: string
          id?: string
          name: string
          qualify_count?: number
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          discipline_id?: string | null
          event_id?: string
          id?: string
          name?: string
          qualify_count?: number
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "groups_discipline_id_fkey"
            columns: ["discipline_id"]
            isOneToOne: false
            referencedRelation: "tournament_disciplines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "groups_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      live_streams: {
        Row: {
          created_at: string
          created_by: string | null
          embed_url: string
          event_id: string
          id: string
          match_id: string | null
          provider: string
          sort_order: number
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          embed_url: string
          event_id: string
          id?: string
          match_id?: string | null
          provider?: string
          sort_order?: number
          status?: string
          title?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          embed_url?: string
          event_id?: string
          id?: string
          match_id?: string | null
          provider?: string
          sort_order?: number
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_streams_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "live_streams_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      match_events: {
        Row: {
          body: string
          created_at: string
          event_type: string
          id: string
          match_id: string
          minute: number | null
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          event_type?: string
          id?: string
          match_id: string
          minute?: number | null
        }
        Update: {
          body?: string
          created_at?: string
          event_type?: string
          id?: string
          match_id?: string
          minute?: number | null
        }
        Relationships: []
      }
      match_reactions: {
        Row: {
          client_id: string
          created_at: string
          emoji: string
          id: string
          match_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          emoji: string
          id?: string
          match_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          emoji?: string
          id?: string
          match_id?: string
        }
        Relationships: []
      }
      matches: {
        Row: {
          bracket: string
          created_at: string
          discipline_id: string | null
          event_id: string
          generated: boolean
          group_id: string | null
          id: string
          label: string | null
          leg: number
          locked: boolean
          match_number: number
          prediction_deadline: string | null
          result: string | null
          round: number
          scheduled_at: string | null
          score_a: number | null
          score_b: number | null
          status: Database["public"]["Enums"]["match_status"]
          summary: string | null
          team_a_id: string | null
          team_b_id: string | null
          venue: string | null
          winner_id: string | null
        }
        ComputedFields: never
        Insert: {
          bracket?: string
          created_at?: string
          discipline_id?: string | null
          event_id: string
          generated?: boolean
          group_id?: string | null
          id?: string
          label?: string | null
          leg?: number
          locked?: boolean
          match_number: number
          prediction_deadline?: string | null
          result?: string | null
          round: number
          scheduled_at?: string | null
          score_a?: number | null
          score_b?: number | null
          status?: Database["public"]["Enums"]["match_status"]
          summary?: string | null
          team_a_id?: string | null
          team_b_id?: string | null
          venue?: string | null
          winner_id?: string | null
        }
        Update: {
          bracket?: string
          created_at?: string
          discipline_id?: string | null
          event_id?: string
          generated?: boolean
          group_id?: string | null
          id?: string
          label?: string | null
          leg?: number
          locked?: boolean
          match_number?: number
          prediction_deadline?: string | null
          result?: string | null
          round?: number
          scheduled_at?: string | null
          score_a?: number | null
          score_b?: number | null
          status?: Database["public"]["Enums"]["match_status"]
          summary?: string | null
          team_a_id?: string | null
          team_b_id?: string | null
          venue?: string | null
          winner_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "matches_discipline_id_fkey"
            columns: ["discipline_id"]
            isOneToOne: false
            referencedRelation: "tournament_disciplines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_team_a_id_fkey"
            columns: ["team_a_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_team_b_id_fkey"
            columns: ["team_b_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_winner_id_fkey"
            columns: ["winner_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          event_id: string | null
          id: string
          match_id: string | null
          read_at: string | null
          team_id: string | null
          title: string
          type: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          event_id?: string | null
          id?: string
          match_id?: string | null
          read_at?: string | null
          team_id?: string | null
          title: string
          type: string
        }
        Update: {
          body?: string | null
          created_at?: string
          event_id?: string | null
          id?: string
          match_id?: string | null
          read_at?: string | null
          team_id?: string | null
          title?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_members: {
        Row: {
          created_at: string
          id: string
          organization_id: string
          role: Database["public"]["Enums"]["org_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          organization_id: string
          role?: Database["public"]["Enums"]["org_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          organization_id?: string
          role?: Database["public"]["Enums"]["org_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          city: string | null
          country: string | null
          created_at: string
          description: string | null
          id: string
          logo_url: string | null
          name: string
          org_type: string | null
          owner_id: string | null
          slug: string
          state_region: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          country?: string | null
          created_at?: string
          description?: string | null
          id?: string
          logo_url?: string | null
          name: string
          org_type?: string | null
          owner_id?: string | null
          slug: string
          state_region?: string | null
          updated_at?: string
        }
        Update: {
          city?: string | null
          country?: string | null
          created_at?: string
          description?: string | null
          id?: string
          logo_url?: string | null
          name?: string
          org_type?: string | null
          owner_id?: string | null
          slug?: string
          state_region?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      players: {
        Row: {
          created_at: string
          event_id: string
          id: string
          is_captain: boolean
          jersey_number: number | null
          name: string
          photo_url: string | null
          position: string | null
          team_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          is_captain?: boolean
          jersey_number?: number | null
          name: string
          photo_url?: string | null
          position?: string | null
          team_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          is_captain?: boolean
          jersey_number?: number | null
          name?: string
          photo_url?: string | null
          position?: string | null
          team_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "players_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      points: {
        Row: {
          created_at: string
          id: string
          match_id: string
          points: number
          reason: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          match_id: string
          points?: number
          reason?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          match_id?: string
          points?: number
          reason?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "points_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      predictions: {
        Row: {
          created_at: string
          id: string
          match_id: string
          prediction: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          match_id: string
          prediction: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          match_id?: string
          prediction?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "predictions_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          id: string
          updated_at: string
          user_id: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          updated_at?: string
          user_id: string
          username?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          updated_at?: string
          user_id?: string
          username?: string | null
        }
        Relationships: []
      }
      teams: {
        Row: {
          captain: string
          created_at: string
          department: string
          discipline_id: string | null
          event_id: string
          id: string
          logo_url: string | null
          name: string
          roster: string | null
        }
        ComputedFields: never
        Insert: {
          captain: string
          created_at?: string
          department: string
          discipline_id?: string | null
          event_id: string
          id?: string
          logo_url?: string | null
          name: string
          roster?: string | null
        }
        Update: {
          captain?: string
          created_at?: string
          department?: string
          discipline_id?: string | null
          event_id?: string
          id?: string
          logo_url?: string | null
          name?: string
          roster?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "teams_discipline_id_fkey"
            columns: ["discipline_id"]
            isOneToOne: false
            referencedRelation: "tournament_disciplines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teams_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_disciplines: {
        Row: {
          category: string | null
          config: NonNullable<Json>
          created_at: string
          event_id: string
          format: Database["public"]["Enums"]["fixture_format"]
          id: string
          is_default: boolean
          name: string
          registration_capacity: number | null
          sort_order: number
          sport: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          config?: NonNullable<Json>
          created_at?: string
          event_id: string
          format?: Database["public"]["Enums"]["fixture_format"]
          id?: string
          is_default?: boolean
          name: string
          registration_capacity?: number | null
          sort_order?: number
          sport: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          config?: NonNullable<Json>
          created_at?: string
          event_id?: string
          format?: Database["public"]["Enums"]["fixture_format"]
          id?: string
          is_default?: boolean
          name?: string
          registration_capacity?: number | null
          sort_order?: number
          sport?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_disciplines_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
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
      event_leaderboard: {
        Row: {
          accuracy: number | null
          correct_predictions: number | null
          event_id: string | null
          total_points: number | null
          total_predictions: number | null
          user_id: string | null
          username: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "matches_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      _apply_match_placements: {
        Args: { _allowed_teams: string[]; _event_id: string; _placements: Json }
        Returns: undefined
      }
      admin_exists: { Args: Record<PropertyKey, never>; Returns: boolean }
      apply_match_placements: {
        Args: { _event_id: string; _placements: Json }
        Returns: undefined
      }
      can_manage_event: { Args: { _event_id: string }; Returns: boolean }
      can_manage_org: { Args: { _org_id: string }; Returns: boolean }
      can_manage_team_logo_path: { Args: { _name: string }; Returns: boolean }
      can_predict: { Args: { _match_id: string }; Returns: boolean }
      can_staff_event: {
        Args: { _event_id: string; _roles?: string[] }
        Returns: boolean
      }
      can_view_member_profile: { Args: { _user_id: string }; Returns: boolean }
      complete_match: {
        Args: {
          _match_id: string
          _placements?: Json
          _result: string
          _score_a: number
          _score_b: number
          _winner_id: string
        }
        Returns: undefined
      }
      event_is_public: { Args: { _event_id: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_org_member: { Args: { _org_id: string }; Returns: boolean }
      is_super_admin: { Args: { _user_id: string }; Returns: boolean }
      org_role_in: {
        Args: { _org_id: string; _roles: string[] }
        Returns: boolean
      }
      owns_organization: { Args: { _org_id: string }; Returns: boolean }
      plan_team_limit: { Args: { _plan: string }; Returns: number }
      predictions_revealed: { Args: { _match_id: string }; Returns: boolean }
      profile_is_public: { Args: { _user_id: string }; Returns: boolean }
      profile_owner_is_active: { Args: { _user_id: string }; Returns: boolean }
      reopen_match: {
        Args: { _clears?: Json; _match_id: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "user"
      event_status: "upcoming" | "ongoing" | "completed" | "archived"
      fixture_format:
        | "single_elim"
        | "double_elim"
        | "round_robin"
        | "league"
        | "group_knockout"
        | "swiss"
        | "custom"
      match_status:
        | "pending"
        | "completed"
        | "bye"
        | "live"
        | "cancelled"
        | "ready"
        | "halftime"
        | "break"
        | "extra_time"
        | "penalties"
        | "walkover"
        | "postponed"
        | "abandoned"
      org_role:
        | "organizer"
        | "staff"
        | "viewer"
        | "referee"
        | "media"
        | "volunteer"
        | "owner"
        | "admin"
        | "manager"
        | "scorer"
      tournament_lifecycle:
        | "draft"
        | "registration_open"
        | "registration_closed"
        | "upcoming"
        | "active"
        | "completed"
        | "cancelled"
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
      app_role: ["admin", "user"],
      event_status: ["upcoming", "ongoing", "completed", "archived"],
      fixture_format: [
        "single_elim",
        "double_elim",
        "round_robin",
        "league",
        "group_knockout",
        "swiss",
        "custom",
      ],
      match_status: [
        "pending",
        "completed",
        "bye",
        "live",
        "cancelled",
        "ready",
        "halftime",
        "break",
        "extra_time",
        "penalties",
        "walkover",
        "postponed",
        "abandoned",
      ],
      org_role: [
        "organizer",
        "staff",
        "viewer",
        "referee",
        "media",
        "volunteer",
        "owner",
        "admin",
        "manager",
        "scorer",
      ],
      tournament_lifecycle: [
        "draft",
        "registration_open",
        "registration_closed",
        "upcoming",
        "active",
        "completed",
        "cancelled",
      ],
    },
  },
} as const
