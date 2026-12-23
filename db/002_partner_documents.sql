CREATE TABLE IF NOT EXISTS partner_documents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 partner_id uuid NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
 document_type text NOT NULL CHECK (document_type IN ('AADHAAR','PAN')),
 content_type text NOT NULL CHECK (content_type IN ('application/pdf','image/jpeg','image/png')),
 file_data bytea NOT NULL CHECK (octet_length(file_data) <= 5242880),
 status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','VERIFIED','REJECTED')),
 review_note text, uploaded_by uuid NOT NULL REFERENCES users(id), reviewed_by uuid REFERENCES users(id),
 created_at timestamptz NOT NULL DEFAULT now(), reviewed_at timestamptz,
 UNIQUE(partner_id, document_type)
);
