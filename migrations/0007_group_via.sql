-- How a group came to be. 'challenge': made for the friends who answered its owner's 挑戦状 and chose to play against
-- them. NULL: made by its owner, from the result page or the 組 page.
ALTER TABLE groups ADD COLUMN via TEXT;
