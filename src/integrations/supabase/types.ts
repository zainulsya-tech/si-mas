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
      account_requests: {
        Row: {
          created_at: string
          division: string | null
          full_name: string | null
          id: string
          kind: string
          nip: string | null
          note: string | null
          phone: string | null
          status: string
          username: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          division?: string | null
          full_name?: string | null
          id?: string
          kind: string
          nip?: string | null
          note?: string | null
          phone?: string | null
          status?: string
          username: string
        }
        Update: {
          created_at?: string
          division?: string | null
          full_name?: string | null
          id?: string
          kind?: string
          nip?: string | null
          note?: string | null
          phone?: string | null
          status?: string
          username?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          key: string
          value: string
        }
        ComputedFields: never
        Insert: {
          key: string
          value?: string
        }
        Update: {
          key?: string
          value?: string
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          actor_name: string | null
          created_at: string
          detail: string | null
          entity: string | null
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_name?: string | null
          created_at?: string
          detail?: string | null
          entity?: string | null
          id?: string
          user_id: string
        }
        Update: {
          action?: string
          actor_name?: string | null
          created_at?: string
          detail?: string | null
          entity?: string | null
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      buildings: {
        Row: {
          code: string
          floors: number
          id: string
          kind: string
          name: string
          zone_id: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          floors?: number
          id?: string
          kind?: string
          name: string
          zone_id?: string | null
        }
        Update: {
          code?: string
          floors?: number
          id?: string
          kind?: string
          name?: string
          zone_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "buildings_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "zones"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          sender_name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          sender_name: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          sender_name?: string
          user_id?: string
        }
        Relationships: []
      }
      clearances: {
        Row: {
          created_at: string
          findings: string | null
          fine: number
          id: string
          reservation_id: string
          status: string
          unit_code: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          findings?: string | null
          fine?: number
          id?: string
          reservation_id: string
          status?: string
          unit_code: string
        }
        Update: {
          created_at?: string
          findings?: string | null
          fine?: number
          id?: string
          reservation_id?: string
          status?: string
          unit_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "clearances_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_cleaning_tasks: {
        Row: {
          building_code: string | null
          checklist: NonNullable<Json>
          completed_at: string | null
          completed_by: string | null
          created_at: string
          id: string
          notes: string | null
          photo_paths: string[]
          skip_reason: string | null
          source_id: string | null
          status: string
          task_date: string
          task_type: string
          unit_code: string
        }
        ComputedFields: never
        Insert: {
          building_code?: string | null
          checklist?: NonNullable<Json>
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          photo_paths?: string[]
          skip_reason?: string | null
          source_id?: string | null
          status?: string
          task_date: string
          task_type: string
          unit_code: string
        }
        Update: {
          building_code?: string | null
          checklist?: NonNullable<Json>
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          photo_paths?: string[]
          skip_reason?: string | null
          source_id?: string | null
          status?: string
          task_date?: string
          task_type?: string
          unit_code?: string
        }
        Relationships: []
      }
      facilities: {
        Row: {
          active: boolean
          building_id: string | null
          capacity: number
          code: string
          id: string
          kind: string
          name: string
          rate: number
          status: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          building_id?: string | null
          capacity?: number
          code: string
          id?: string
          kind: string
          name: string
          rate?: number
          status?: string
        }
        Update: {
          active?: boolean
          building_id?: string | null
          capacity?: number
          code?: string
          id?: string
          kind?: string
          name?: string
          rate?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "facilities_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_items: {
        Row: {
          category: string
          code: string
          condition: string
          id: string
          location: string | null
          min_qty: number
          name: string
          qty: number
          unit: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          code: string
          condition?: string
          id?: string
          location?: string | null
          min_qty?: number
          name: string
          qty?: number
          unit?: string
        }
        Update: {
          category?: string
          code?: string
          condition?: string
          id?: string
          location?: string | null
          min_qty?: number
          name?: string
          qty?: number
          unit?: string
        }
        Relationships: []
      }
      item_units: {
        Row: {
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          name: string
        }
        Update: {
          id?: string
          name?: string
        }
        Relationships: []
      }
      maintenance_tickets: {
        Row: {
          assignee: string | null
          building_code: string | null
          category: string
          code: string
          created_at: string
          description: string
          id: string
          reported_by: string | null
          resolved_at: string | null
          severity: string
          status: string
          unit_code: string
        }
        ComputedFields: never
        Insert: {
          assignee?: string | null
          building_code?: string | null
          category?: string
          code?: string
          created_at?: string
          description: string
          id?: string
          reported_by?: string | null
          resolved_at?: string | null
          severity?: string
          status?: string
          unit_code: string
        }
        Update: {
          assignee?: string | null
          building_code?: string | null
          category?: string
          code?: string
          created_at?: string
          description?: string
          id?: string
          reported_by?: string | null
          resolved_at?: string | null
          severity?: string
          status?: string
          unit_code?: string
        }
        Relationships: []
      }
      notes: {
        Row: {
          author_name: string | null
          body: string | null
          created_at: string
          id: string
          kind: string
          note_date: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          author_name?: string | null
          body?: string | null
          created_at?: string
          id?: string
          kind?: string
          note_date?: string
          title: string
          user_id: string
        }
        Update: {
          author_name?: string | null
          body?: string | null
          created_at?: string
          id?: string
          kind?: string
          note_date?: string
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          id: string
          method: string
          note: string | null
          paid_at: string
          receipt_no: string
          reservation_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          id?: string
          method?: string
          note?: string | null
          paid_at?: string
          receipt_no?: string
          reservation_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          method?: string
          note?: string | null
          paid_at?: string
          receipt_no?: string
          reservation_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      period_rates: {
        Row: {
          end_date: string
          id: string
          name: string
          percent: number
          start_date: string
        }
        ComputedFields: never
        Insert: {
          end_date: string
          id?: string
          name: string
          percent?: number
          start_date: string
        }
        Update: {
          end_date?: string
          id?: string
          name?: string
          percent?: number
          start_date?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          active: boolean
          building_code: string | null
          created_at: string
          full_name: string
          id: string
          nip: string | null
          phone: string | null
          username: string
          zone_code: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          building_code?: string | null
          created_at?: string
          full_name: string
          id: string
          nip?: string | null
          phone?: string | null
          username: string
          zone_code?: string | null
        }
        Update: {
          active?: boolean
          building_code?: string | null
          created_at?: string
          full_name?: string
          id?: string
          nip?: string | null
          phone?: string | null
          username?: string
          zone_code?: string | null
        }
        Relationships: []
      }
      public_areas: {
        Row: {
          active: boolean
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      reservation_items: {
        Row: {
          building_code: string | null
          end_date: string
          facility_id: string | null
          id: string
          nights: number
          price: number
          reservation_id: string
          room_id: string | null
          service_code: string | null
          service_name: string | null
          start_date: string
          tab: string
          total: number
          transit: boolean
          unit_code: string | null
        }
        ComputedFields: never
        Insert: {
          building_code?: string | null
          end_date: string
          facility_id?: string | null
          id?: string
          nights?: number
          price?: number
          reservation_id: string
          room_id?: string | null
          service_code?: string | null
          service_name?: string | null
          start_date: string
          tab: string
          total?: number
          transit?: boolean
          unit_code?: string | null
        }
        Update: {
          building_code?: string | null
          end_date?: string
          facility_id?: string | null
          id?: string
          nights?: number
          price?: number
          reservation_id?: string
          room_id?: string | null
          service_code?: string | null
          service_name?: string | null
          start_date?: string
          tab?: string
          total?: number
          transit?: boolean
          unit_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reservation_items_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservation_items_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservation_items_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      reservations: {
        Row: {
          address: string | null
          category: string
          code: string
          created_at: string
          created_by: string | null
          discount: number
          guest_name: string
          id: string
          id_number: string | null
          id_type: string | null
          kind: string
          letter_no: string | null
          notes: string | null
          paid: number
          pax_count: number
          phone: string
          phone2: string | null
          pic_name: string | null
          reserved_at: string
          status: string
          subtotal: number
          total: number
          verify_code: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          category?: string
          code?: string
          created_at?: string
          created_by?: string | null
          discount?: number
          guest_name: string
          id?: string
          id_number?: string | null
          id_type?: string | null
          kind?: string
          letter_no?: string | null
          notes?: string | null
          paid?: number
          pax_count?: number
          phone: string
          phone2?: string | null
          pic_name?: string | null
          reserved_at?: string
          status?: string
          subtotal?: number
          total?: number
          verify_code?: string
        }
        Update: {
          address?: string | null
          category?: string
          code?: string
          created_at?: string
          created_by?: string | null
          discount?: number
          guest_name?: string
          id?: string
          id_number?: string | null
          id_type?: string | null
          kind?: string
          letter_no?: string | null
          notes?: string | null
          paid?: number
          pax_count?: number
          phone?: string
          phone2?: string | null
          pic_name?: string | null
          reserved_at?: string
          status?: string
          subtotal?: number
          total?: number
          verify_code?: string
        }
        Relationships: []
      }
      role_permissions: {
        Row: {
          allowed: boolean
          perm: string
          role: string
        }
        ComputedFields: never
        Insert: {
          allowed: boolean
          perm: string
          role: string
        }
        Update: {
          allowed?: boolean
          perm?: string
          role?: string
        }
        Relationships: []
      }
      room_rates: {
        Row: {
          bed_type: string
          category: string
          code: string
          id: string
          rate: number
          room_type: string
          unit: string
        }
        ComputedFields: never
        Insert: {
          bed_type: string
          category: string
          code: string
          id?: string
          rate?: number
          room_type: string
          unit?: string
        }
        Update: {
          bed_type?: string
          category?: string
          code?: string
          id?: string
          rate?: number
          room_type?: string
          unit?: string
        }
        Relationships: []
      }
      rooms: {
        Row: {
          bed_type: string
          building_id: string
          capacity: number
          cleaning_checklist: string | null
          cleaning_photo_path: string | null
          code: string
          floor: number
          id: string
          notes: string | null
          rate: number
          rate_unit: string
          room_type: string
          status: string
        }
        ComputedFields: never
        Insert: {
          bed_type?: string
          building_id: string
          capacity?: number
          cleaning_checklist?: string | null
          cleaning_photo_path?: string | null
          code: string
          floor?: number
          id?: string
          notes?: string | null
          rate?: number
          rate_unit?: string
          room_type?: string
          status?: string
        }
        Update: {
          bed_type?: string
          building_id?: string
          capacity?: number
          cleaning_checklist?: string | null
          cleaning_photo_path?: string | null
          code?: string
          floor?: number
          id?: string
          notes?: string | null
          rate?: number
          rate_unit?: string
          room_type?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "rooms_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
        ]
      }
      service_packages: {
        Row: {
          code: string
          id: string
          kind: string
          name: string
          price: number
          unit: string
        }
        ComputedFields: never
        Insert: {
          code: string
          id?: string
          kind: string
          name: string
          price?: number
          unit?: string
        }
        Update: {
          code?: string
          id?: string
          kind?: string
          name?: string
          price?: number
          unit?: string
        }
        Relationships: []
      }
      user_active_roles: {
        Row: {
          role: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          role: string
          updated_at?: string
          user_id: string
        }
        Update: {
          role?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: string
          user_id: string
        }
        Update: {
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      user_sessions: {
        Row: {
          device: string | null
          id: string
          last_seen: string
          started_at: string
          user_id: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          device?: string | null
          id?: string
          last_seen?: string
          started_at?: string
          user_id: string
          username?: string | null
        }
        Update: {
          device?: string | null
          id?: string
          last_seen?: string
          started_at?: string
          user_id?: string
          username?: string | null
        }
        Relationships: []
      }
      zones: {
        Row: {
          code: string
          description: string | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          code: string
          description?: string | null
          id?: string
          name: string
        }
        Update: {
          code?: string
          description?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      active_role_key: { Args: { _user_id: string }; Returns: string }
      active_role_of: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      admin_session_has_aal2: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      dashboard_monthly: {
        Args: { _year: number }
        Returns: {
          month: number
          series: string
          value: number
        }[]
      }
      has_permission: { Args: { _perm: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      login_identity: { Args: { _identifier: string }; Returns: string }
      prepare_daily_cleaning: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      set_active_role: { Args: { _role: string }; Returns: boolean }
      staff_directory: {
        Args: Record<PropertyKey, never>
        Returns: {
          active: boolean
          building_code: string
          created_at: string
          full_name: string
          id: string
          nip: string
          username: string
          zone_code: string
        }[]
      }
      verify_document: {
        Args: { _code: string }
        Returns: {
          amount: number
          doc_code: string
          doc_date: string
          doc_kind: string
          doc_status: string
          guest_name: string
        }[]
      }
      verify_document_with_code: {
        Args: { _code: string; _number: string }
        Returns: {
          amount: number
          doc_code: string
          doc_date: string
          doc_kind: string
          doc_status: string
          guest_name: string
        }[]
      }
    }
    Enums: {
      app_role:
        | "SUPER_ADMIN"
        | "ADMIN"
        | "MANAGER_ZONA"
        | "ASISTEN_MANAGER"
        | "KOORD_RESEPSIONIS"
        | "KOORD_KEUANGAN"
        | "KOORD_QC"
        | "KOORD_TEKNISI"
        | "RESEPSIONIS"
        | "BENDAHARA"
        | "STAFF_KEUANGAN"
        | "QC"
        | "TEKNISI"
        | "PETUGAS_GEDUNG"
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
      app_role: [
        "SUPER_ADMIN",
        "ADMIN",
        "MANAGER_ZONA",
        "ASISTEN_MANAGER",
        "KOORD_RESEPSIONIS",
        "KOORD_KEUANGAN",
        "KOORD_QC",
        "KOORD_TEKNISI",
        "RESEPSIONIS",
        "BENDAHARA",
        "STAFF_KEUANGAN",
        "QC",
        "TEKNISI",
        "PETUGAS_GEDUNG",
      ],
    },
  },
} as const
