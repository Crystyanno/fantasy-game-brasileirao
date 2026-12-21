/**
 * Tipos das tabelas usadas pela aplicação, conforme supabase/migrations.
 * Quando houver um projeto, podem ser gerados com `supabase gen types`.
 */
import type { Formation, Position } from "@/domain/lineup/rules";
import type { Participation, SlotReason } from "@/domain/scoring/lineup";
import type { EventType } from "@/domain/scoring/types";

type LegalDocument = {
  id: number;
  kind: "terms" | "privacy";
  version: string;
  published_at: string;
};

/** Linha de ranking: só nome do time e pontos, nunca o id de outra conta. */
type RankingRow = { place: number; team_name: string; points: number; is_me: boolean };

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
      rulesets: ReadOnly<{
        version: number;
        captain_percent: number;
        clean_sheet_min_minutes: number;
        created_at: string;
      }>;
      scoring_runs: ReadOnly<{
        id: number;
        round_id: number;
        ruleset_version: number;
        reason: string;
        created_at: string;
      }>;
      athlete_round_scores: ReadOnly<{
        run_id: number;
        athlete_id: number;
        participation: Participation;
        points: number;
      }>;
      score_lines: ReadOnly<{
        run_id: number;
        event_key: string;
        event_revision: number;
        athlete_id: number;
        match_id: number;
        rule: EventType | "match_result";
        quantity: number;
        unit_points: number;
        points: number;
        note: "replaced_by_red_card" | "too_few_minutes" | null;
      }>;
      team_round_scores: ReadOnly<{
        run_id: number;
        user_id: string;
        captain_id: number;
        captain_played: boolean;
        captain_bonus: number;
        total: number;
      }>;
      team_round_slots: ReadOnly<{
        run_id: number;
        user_id: string;
        athlete_id: number;
        role: "starter" | "coach";
        counted_id: number | null;
        reason: SlotReason;
        points: number;
      }>;
      leagues: ReadOnly<{
        id: number;
        season_id: number;
        name: string;
        owner_id: string;
        invite_code: string;
        created_at: string;
      }>;
      league_members: ReadOnly<{ league_id: number; user_id: string; joined_at: string }>;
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
      round_deadlines: {
        Args: Record<string, never>;
        Returns: { round_id: number; closes_at: string | null; corrections_until: string | null }[];
      };
      round_ranking: {
        Args: { p_round_id: number };
        Returns: RankingRow[];
      };
      season_ranking: {
        Args: { p_season_id: number };
        Returns: (RankingRow & { best_round: number })[];
      };
      league_ranking: {
        Args: { p_league_id: number };
        Returns: (RankingRow & { best_round: number | null })[];
      };
      create_league: { Args: { p_name: string }; Returns: number };
      join_league: { Args: { p_code: string }; Returns: number };
      leave_league: { Args: { p_league_id: number }; Returns: undefined };
      delete_league: { Args: { p_league_id: number }; Returns: undefined };
    };
  };
};
