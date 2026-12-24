-- Once, on 2026-12-24: no subtitle text in the inbox any more. After the new worker.js is online, or older Lombs fill it again:
-- wrangler d1 execute lomb-flags --remote --file=remove_text.sql
-- Flagged sentences and phrases go (their ids stay in gone, so that our own copy is deleted too), flagged words lose their line.
-- char(...): tab, line breaks, space, no-break space.
INSERT OR REPLACE INTO gone (id, day) SELECT id, date('now') FROM flags
  WHERE data ->> '$.where' = 'line' OR trim(data ->> '$.word') GLOB '*[' || char(9, 10, 13, 32, 160) || ']*';
DELETE FROM flags WHERE data ->> '$.where' = 'line' OR trim(data ->> '$.word') GLOB '*[' || char(9, 10, 13, 32, 160) || ']*';
UPDATE flags SET data = json_remove(data, '$.line', '$.at_word', '$.whole', '$.trans');
