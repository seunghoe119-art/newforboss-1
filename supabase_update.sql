-- 아래 내용을 복사해서 Supabase SQL Editor에 붙여넣고 [Run] 버튼을 누르세요.

-- 1. 세션 기록을 저장할 컬럼 추가
ALTER TABLE drill_counts ADD COLUMN IF NOT EXISTS session_history JSONB DEFAULT '[]'::jsonb;

-- 2. 마지막 기록 시간을 저장할 컬럼 추가
ALTER TABLE drill_counts ADD COLUMN IF NOT EXISTS last_duration INTEGER DEFAULT 0;

-- 3. 기존 데이터가 NULL인 경우 기본값으로 채우기
UPDATE drill_counts SET session_history = '[]'::jsonb WHERE session_history IS NULL;
UPDATE drill_counts SET last_duration = 0 WHERE last_duration IS NULL;
