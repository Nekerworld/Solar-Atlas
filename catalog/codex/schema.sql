PRAGMA user_version = 3;
PRAGMA foreign_keys = ON;

CREATE TABLE category (
    code TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    position INTEGER NOT NULL UNIQUE
) STRICT;

CREATE TABLE object (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL
) STRICT;

CREATE TABLE object_alias (
    object_id TEXT NOT NULL REFERENCES object(id) ON DELETE CASCADE,
    alias TEXT NOT NULL,
    PRIMARY KEY (object_id, alias)
) STRICT;

CREATE TABLE entry (
    key TEXT PRIMARY KEY,
    object_id TEXT NOT NULL REFERENCES object(id),
    category_code TEXT NOT NULL REFERENCES category(code),
    parent_key TEXT REFERENCES entry(key) DEFERRABLE INITIALLY DEFERRED,
    title TEXT NOT NULL,
    type_label TEXT NOT NULL,
    description TEXT NOT NULL CHECK (length(trim(description)) > 0)
) STRICT;
CREATE INDEX entry_category ON entry(category_code, parent_key, title);
CREATE INDEX entry_parent ON entry(parent_key);
CREATE INDEX entry_object ON entry(object_id);

CREATE TABLE article (
    id INTEGER PRIMARY KEY,
    object_id TEXT NOT NULL REFERENCES object(id),
    language TEXT NOT NULL,
    title TEXT NOT NULL,
    UNIQUE (object_id, language)
) STRICT;

CREATE TABLE source (
    id INTEGER PRIMARY KEY,
    provider TEXT NOT NULL,
    title TEXT NOT NULL,
    url TEXT NOT NULL UNIQUE,
    language TEXT,
    revision TEXT,
    license_url TEXT,
    credit TEXT,
    dataset TEXT
) STRICT;

CREATE TABLE object_reference (
    object_id TEXT NOT NULL REFERENCES object(id) ON DELETE CASCADE,
    source_id INTEGER NOT NULL REFERENCES source(id),
    section_hint TEXT,
    PRIMARY KEY (object_id, source_id)
) STRICT;

CREATE TABLE section (
    id INTEGER PRIMARY KEY,
    article_id INTEGER NOT NULL REFERENCES article(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    heading TEXT NOT NULL,
    body TEXT NOT NULL,
    language TEXT NOT NULL,
    license_url TEXT,
    UNIQUE (article_id, position)
) STRICT;

CREATE TABLE citation (
    article_id INTEGER NOT NULL REFERENCES article(id) ON DELETE CASCADE,
    source_id INTEGER NOT NULL REFERENCES source(id),
    use TEXT NOT NULL CHECK (use IN ('excerpt', 'reference')),
    PRIMARY KEY (article_id, source_id, use)
) STRICT;

CREATE TABLE section_source (
    section_id INTEGER NOT NULL REFERENCES section(id) ON DELETE CASCADE,
    source_id INTEGER NOT NULL REFERENCES source(id),
    PRIMARY KEY (section_id, source_id)
) STRICT;

CREATE TABLE fact (
    article_id INTEGER NOT NULL REFERENCES article(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    label TEXT NOT NULL,
    display_value TEXT NOT NULL,
    PRIMARY KEY (article_id, position)
) STRICT;

CREATE TABLE media (
    article_id INTEGER NOT NULL REFERENCES article(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    path TEXT NOT NULL,
    alt TEXT NOT NULL,
    source_id INTEGER NOT NULL REFERENCES source(id),
    PRIMARY KEY (article_id, position)
) STRICT;

CREATE TABLE related_object (
    article_id INTEGER NOT NULL REFERENCES article(id) ON DELETE CASCADE,
    object_id TEXT NOT NULL REFERENCES object(id),
    PRIMARY KEY (article_id, object_id)
) STRICT;
