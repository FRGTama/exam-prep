CREATE TABLE profiles (owner TEXT PRIMARY KEY, prefs TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE TABLE courses (owner TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(owner,id));
--> statement-breakpoint
CREATE TABLE documents (owner TEXT NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL, pages INTEGER NOT NULL, size INTEGER NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(owner,id));
