"""IDs accepted from Atlas navigation and the RAG catalog."""

ITEM_ID_PATTERN = r"^(?:Q[1-9][0-9]*|(?:sol|system|star|cluster|nebula|galaxy|arm|black-hole|space|surface-place|con|concept|mission):[^\x00-\x1f\x7f<>]+)$"
ITEM_ID_LIMIT = 200
ANSWER_LANGUAGES = ("ko", "en", "ja", "fr", "de", "es")
