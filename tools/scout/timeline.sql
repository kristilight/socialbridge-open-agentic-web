CREATE TABLE IF NOT EXISTS source_versions (
  url text REFERENCES observations, revision integer, digest text NOT NULL,
  title text NOT NULL, excerpts jsonb NOT NULL, seen timestamptz NOT NULL,
  PRIMARY KEY(url,revision)
);
INSERT INTO source_versions SELECT url,revision,digest,title,excerpts,last_seen FROM observations
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS trails (id text PRIMARY KEY CHECK(trim(id)<>''));
CREATE TABLE IF NOT EXISTS milestones (
  trail text REFERENCES trails, id text CHECK(trim(id)<>''), stage text NOT NULL,
  PRIMARY KEY(trail,id), UNIQUE(trail,id,stage),
  CHECK(stage IN ('funding','procurement','contractor','program','registration','participation'))
);
CREATE TABLE IF NOT EXISTS assertions (
  trail text, id text, stage text NOT NULL, version integer CHECK(version>0),
  parent text, parent_stage text, url text NOT NULL, revision integer NOT NULL,
  checked_at timestamptz NOT NULL, recorded_at timestamptz NOT NULL DEFAULT now(),
  confidence numeric NOT NULL CHECK(confidence BETWEEN 0 AND 1),
  kind text NOT NULL CHECK(kind IN ('forecast','verified')),
  status text NOT NULL CHECK(status IN ('observed','planned','open','closed','cancelled')),
  PRIMARY KEY(trail,id,version),
  FOREIGN KEY(trail,id,stage) REFERENCES milestones(trail,id,stage),
  FOREIGN KEY(trail,parent,parent_stage) REFERENCES milestones(trail,id,stage),
  FOREIGN KEY(url,revision) REFERENCES source_versions,
  CHECK((parent IS NULL)=(parent_stage IS NULL)),
  CHECK(parent IS NULL OR array_position(ARRAY['funding','procurement','contractor','program','registration','participation'],parent_stage)
    < array_position(ARRAY['funding','procurement','contractor','program','registration','participation'],stage)),
  CHECK(status NOT IN ('open','closed') OR (stage='registration' AND kind='verified'))
);
CREATE TABLE IF NOT EXISTS translations (
  trail text,id text,version integer,language text,title text NOT NULL,
  PRIMARY KEY(trail,id,version,language), FOREIGN KEY(trail,id,version) REFERENCES assertions
);
CREATE TABLE IF NOT EXISTS coverage_areas (
  trail text,id text,version integer,country text CHECK(country ~ '^[A-Z]{2}$'),
  subdivision text CHECK(subdivision='' OR (left(subdivision,3)=country||'-' AND subdivision ~ '^[A-Z]{2}-[A-Z0-9]{1,3}$')),
  city text, PRIMARY KEY(trail,id,version,country,subdivision,city),
  FOREIGN KEY(trail,id,version) REFERENCES assertions
);

-- The directory is a dated snapshot, separate from observations and intake assertions.
CREATE TABLE IF NOT EXISTS directory_entries (
  id text PRIMARY KEY CHECK(trim(id)<>''),
  trail text NOT NULL UNIQUE REFERENCES trails(id),
  source_url text NOT NULL, checked_at date NOT NULL,
  title text NOT NULL, provider text NOT NULL,
  scope text NOT NULL CHECK(scope IN ('municipal','national','mobility','online','unknown')),
  country text CHECK(country ~ '^[A-Z]{2}$'), city text,
  active boolean NOT NULL DEFAULT true, snapshot jsonb NOT NULL,
  CHECK(trail='catalog:'||id)
);
CREATE INDEX IF NOT EXISTS directory_source ON directory_entries(source_url);
ALTER TABLE directory_entries ADD COLUMN IF NOT EXISTS subdivision text;
CREATE TABLE IF NOT EXISTS scout_entries (
  id text PRIMARY KEY, trail text NOT NULL REFERENCES trails,
  catalog_id text REFERENCES directory_entries, checked_at date NOT NULL,
  proof_url text, proof_kind text, evidence jsonb NOT NULL, active boolean NOT NULL DEFAULT true,
  CHECK ((catalog_id IS NULL)=(proof_url IS NULL)),
  CHECK (trail=coalesce('catalog:'||catalog_id,'signal:'||id))
);
