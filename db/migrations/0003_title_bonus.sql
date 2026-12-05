ALTER TABLE challenge_rounds ADD COLUMN title_bonus_seat INTEGER
  CHECK (title_bonus_seat IN (0, 1, 2));
