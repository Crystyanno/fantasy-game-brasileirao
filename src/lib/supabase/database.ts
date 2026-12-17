/**
 * Tipos das tabelas usadas pela aplicação, conforme supabase/migrations.
 * Quando houver um projeto, podem ser gerados com `supabase gen types`.
 */
type LegalDocument = {
  id: number;
  kind: "terms" | "privacy";
  version: string;
  published_at: string;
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
    };
    Views: {
      current_legal_documents: { Row: LegalDocument; Relationships: [] };
    };
    Functions: Record<never, never>;
  };
};
