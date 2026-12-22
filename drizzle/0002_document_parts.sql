CREATE TABLE document_parts (
  owner TEXT NOT NULL,
  document_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('original','pages')),
  part INTEGER NOT NULL,
  payload TEXT NOT NULL,
  PRIMARY KEY (owner, document_id, kind, part),
  FOREIGN KEY (owner, document_id) REFERENCES documents(owner, id) ON DELETE CASCADE
);
