/**
 * Tipos das tabelas usadas pela aplicação, conforme supabase/migrations.
 * Quando houver um projeto, podem ser gerados com `supabase gen types`.
 */
import type { Formation, Position } from "@/domain/lineup/rules";

type LegalDocument = {
  id: number;
  kind: "terms" | "privacy";
  version: string;
  published_at: string;
};

type ReadOnly<Row> = {
  Row: Row;
  Insert: never;
  Update: never;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string;
          created_at: string;
          updated_at: string;
        };
        Insert: never;
        Update: { display_name: string };
        Relationships: [];
      };
      legal_acceptances: {
        Row: { user_id: string; document_id: number; accepted_at: string };
        Insert: { document_id: number };
        Update: never;
        Relationships: [];
      };
      seasons: ReadOnly<{
        id: number;
        name: string;
        starts_on: string;
        ends_on: string;
        is_synthetic: boolean;
      }>;
      rounds: ReadOnly<{
        id: number;
        season_id: number;
        number: number;
        market_status: "open" | "closed";
      }>;
      clubs: ReadOnly<{ id: number; name: string; is_synthetic: boolean }>;
      athletes: ReadOnly<{
        id: number;
        name: string;
        position: Position;
        is_synthetic: boolean;
      }>;
      athlete_round_prices: {
        Row: {
          round_id: number;
          athlete_id: number;
          club_id: number;
          price: number;
          is_synthetic: boolean;
        };
        Insert: never;
        Update: never;
        Relationships: [
          {
            foreignKeyName: "athlete_round_prices_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "athlete_round_prices_club_id_fkey";
            columns: ["club_id"];
            isOneToOne: false;
            referencedRelation: "clubs";
            referencedColumns: ["id"];
          },
        ];
      };
      teams: {
        Row: { user_id: string; name: string; created_at: string };
        Insert: { name: string };
        Update: { name: string };
        Relationships: [];
      };
      lineups: ReadOnly<{
        user_id: string;
        round_id: number;
        formation: Formation;
        captain_id: number;
        saved_at: string;
      }>;
      lineup_players: ReadOnly<{
        user_id: string;
        round_id: number;
        athlete_id: number;
        role: "starter" | "coach" | "reserve";
      }>;
    };
    Views: {
      current_legal_documents: { Row: LegalDocument; Relationships: [] };
    };
    Functions: {
      save_lineup: {
        Args: {
          p_round_id: number;
          p_formation: string;
          p_starters: number[];
          p_coach: number | null;
          p_reserves: number[];
          p_captain: number | null;
        };
        Returns: undefined;
      };
    };
  };
};
